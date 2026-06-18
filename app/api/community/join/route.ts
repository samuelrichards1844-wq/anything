import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  sendNotification,
  sendNotificationToCommunity,
} from "@/lib/notifications/send";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();

  let userId = user?.id;
  const body = await req.json();
  const { code, user_id } = body;

  if (!userId && user_id) userId = user_id;
  if (!userId) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  if (!code?.trim()) return NextResponse.json({ error: "Community code is required" }, { status: 400 });

  // 4-month account age gate
  const { data: joinProfile } = await supabaseAdmin
    .from("profiles")
    .select("created_at, is_verified")
    .eq("id", userId)
    .single();

  if (joinProfile) {
    const fourMonthsAgo = new Date();
    fourMonthsAgo.setMonth(fourMonthsAgo.getMonth() - 4);
    if (new Date(joinProfile.created_at) > fourMonthsAgo) {
      const eligible = new Date(joinProfile.created_at);
      eligible.setMonth(eligible.getMonth() + 4);
      const eligibleStr = eligible.toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric" });
      return NextResponse.json(
        { error: `Your account must be at least 4 months old to join a community. You will be eligible on ${eligibleStr}.` },
        { status: 403 }
      );
    }
    if (!joinProfile.is_verified) {
      return NextResponse.json(
        { error: "Your identity must be verified before you can join a community. Complete KYC in your profile settings." },
        { status: 403 }
      );
    }
  }

  const { data, error } = await supabaseAdmin.rpc("join_community_by_code", {
    p_user_id: userId,
    p_code:    code.trim().toUpperCase(),
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data.success) return NextResponse.json({ error: data.error }, { status: 400 });

  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("full_name")
    .eq("id", userId)
    .single();

  // Notify the joining user
  await sendNotification({
    userId,
    title:     `You joined ${data.community_name}`,
    message:   `Welcome to ${data.community_name}. Your contribution schedule is ready. Check the Birthdays page to see upcoming celebrations in your community.`,
    type:      "community",
    actionUrl: "/dashboard/birthdays",
  });

  // Notify everyone already in the community
  if (data.community_id) {
    await sendNotificationToCommunity(data.community_id, userId, {
      title:     `${profile?.full_name || "A new member"} joined your community`,
      message:   `${profile?.full_name || "A new member"} is now a member of ${data.community_name}.`,
      type:      "community",
      actionUrl: "/dashboard/community",
    });
  }

  return NextResponse.json({ success: true, ...data });
}
