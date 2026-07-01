import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { sendNotification, sendNotificationToCommunity } from "@/lib/notifications/send";
import { awardEngagement } from "@/lib/engagement/award";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  // Fetch contributor profile (verification, name, role, tier, community min)
  const { data: contribProfile } = await supabaseAdmin
    .from("profiles")
    .select("is_verified, full_name, role, tier, community_id, sub_communities!community_id(min_contribution_amount)")
    .eq("id", user.id)
    .single();

  if (!contribProfile?.is_verified) {
    return NextResponse.json(
      { error: "Identity verification required before contributing. Please verify your NIN on your profile page." },
      { status: 403 }
    );
  }

  const { recipient_id, amount, message } = await req.json();
  if (!recipient_id || !amount || Number(amount) <= 0) {
    return NextResponse.json(
      { error: "recipient_id and a positive amount are required" },
      { status: 400 }
    );
  }
  if (Number(amount) < 100) {
    return NextResponse.json({ error: "Minimum contribution is ₦100" }, { status: 400 });
  }
  if (Number(amount) > 1_000_000) {
    return NextResponse.json({ error: "Maximum contribution is ₦1,000,000 per transaction" }, { status: 400 });
  }

  // Enforce community-set minimum
  const communityMin = (contribProfile as any)?.sub_communities?.min_contribution_amount ?? 0;
  if (communityMin > 0 && Number(amount) < communityMin) {
    return NextResponse.json(
      { error: `Your community requires a minimum contribution of ₦${Number(communityMin).toLocaleString("en-NG")}` },
      { status: 400 }
    );
  }

  const { data, error } = await supabaseAdmin.rpc("submit_birthday_contribution", {
    p_contributor_id: user.id,
    p_recipient_id:   recipient_id,
    p_amount:         Number(amount),
    p_message:        message || null,
  });

  if (error) {
    console.error("[Contribution] DB error:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!data.success) {
    return NextResponse.json({ error: data.error }, { status: 400 });
  }

  // Fetch recipient info and shared community membership
  const [{ data: recipient }, { data: recipientCommunities }] = await Promise.all([
    supabaseAdmin.from("profiles").select("full_name").eq("id", recipient_id).single(),
    supabaseAdmin.from("community_members").select("community_id").eq("user_id", recipient_id),
  ]);

  // Health bonus for early contributions
  const { data: birthdayProgress } = await supabaseAdmin
    .from("birthday_progress")
    .select("birthday_date")
    .eq("user_id", recipient_id)
    .eq("birthday_year", new Date().getFullYear())
    .maybeSingle();

  const birthdayDate = birthdayProgress?.birthday_date ? new Date(birthdayProgress.birthday_date) : null;
  let healthReason = "contribution_on_due_date";
  if (birthdayDate) {
    const today    = new Date();
    const bd       = new Date(birthdayDate.getFullYear(), birthdayDate.getMonth(), birthdayDate.getDate());
    const td       = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const daysEarly = Math.max(0, Math.floor((bd.getTime() - td.getTime()) / 86400000));
    if      (daysEarly >= 3) healthReason = "contribution_3plus_days_early";
    else if (daysEarly >= 1) healthReason = "contribution_1_2_days_early";
    else                     healthReason = "contribution_on_due_date";
  }
  supabaseAdmin.rpc("calculate_health_change", { p_user_id: user.id, p_reason: healthReason })
    .then(() => {}, () => {});
  await awardEngagement(user.id, "birthday_contribution").catch(() => {});

  const recipientCommunityIds = (recipientCommunities ?? []).map((r: { community_id: string }) => r.community_id);
  const { data: sharedMemberships } = recipientCommunityIds.length > 0
    ? await supabaseAdmin
        .from("community_members")
        .select("community_id")
        .eq("user_id", user.id)
        .in("community_id", recipientCommunityIds)
        .limit(1)
    : { data: [] };

  const recipientName   = recipient?.full_name ?? "a community member";
  const contributorName = contribProfile?.full_name ?? "Someone";
  const amountFormatted = "₦" + Number(amount).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const communityId     = sharedMemberships?.[0]?.community_id ?? null;

  // Post a celebration message to the birthday channel
  if (communityId) {
    supabaseAdmin
      .from("community_channels")
      .select("id, name")
      .eq("community_id", communityId)
      .eq("type", "birthday")
      .maybeSingle()
      .then(({ data: bdayChannel }) => {
        if (!bdayChannel) return;
        supabaseAdmin.from("community_messages").insert({
          community_id:  communityId,
          channel:       bdayChannel.name,
          channel_id:    bdayChannel.id,
          user_id:       user.id,
          author_name:   contributorName,
          author_role:   contribProfile?.role ?? "newcomer",
          author_tier:   contribProfile?.tier ?? "starter",
          content:       JSON.stringify({ contributor_name: contributorName, recipient_name: recipientName, amount: amountFormatted }),
          cely_earned:   0,
          type:          "birthday_contribution",
        }).then(() => {}, () => {});
      }, () => {});
  }

  // Confirm to contributor
  sendNotification({
    userId:    user.id,
    title:     "Contribution confirmed for " + recipientName,
    message:   amountFormatted + " contributed for " + recipientName + "'s birthday. Ref: " + (data.transaction_id ?? ""),
    type:      "contribution",
    actionUrl: "/dashboard/wallet?tab=history",
  }).catch(() => {});

  // Notify other community members
  if (communityId) {
    sendNotificationToCommunity(communityId, user.id, {
      title:     contributorName + " contributed " + amountFormatted + " for " + recipientName + "!",
      message:   "Add your contribution before the birthday.",
      type:      "contribution",
      actionUrl: "/dashboard/contribute?recipient_id=" + recipient_id,
    }).catch(() => {});
  }

  return NextResponse.json({
    success:        true,
    amount:         data.amount,
    transaction_id: data.transaction_id,
    unlock_time:    data.unlock_time,
  });
}
