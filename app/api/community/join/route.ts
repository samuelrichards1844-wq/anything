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

  // Account age + KYC gate
  const [{ data: joinProfile }, { data: community }] = await Promise.all([
    supabaseAdmin
      .from("profiles")
      .select("is_verified, date_of_birth")
      .eq("id", userId)
      .single(),
    supabaseAdmin
      .from("sub_communities")
      .select("min_months_until_birthday")
      .eq("community_code", code.trim().toUpperCase())
      .single(),
  ]);

  if (joinProfile) {
    if (!joinProfile.is_verified) {
      return NextResponse.json(
        { error: "Your identity must be verified via NIMC before you can join a community. Complete verification in your profile settings." },
        { status: 403 }
      );
    }

    if (!joinProfile.date_of_birth) {
      return NextResponse.json(
        { error: "You must set your date of birth before joining a community. Update it in your profile settings." },
        { status: 403 }
      );
    }

    // Birthday proximity gate
    const minMonths = community?.min_months_until_birthday ?? 3;
    const today     = new Date();
    const dob       = new Date(joinProfile.date_of_birth);
    let nextBday    = new Date(today.getFullYear(), dob.getMonth(), dob.getDate());
    if (nextBday <= today) nextBday.setFullYear(today.getFullYear() + 1);

    const monthsUntil =
      (nextBday.getFullYear() - today.getFullYear()) * 12 +
      (nextBday.getMonth() - today.getMonth()) +
      (nextBday.getDate() < today.getDate() ? -1 : 0);

    if (monthsUntil < minMonths) {
      return NextResponse.json(
        { error: `Your birthday has to be at least ${minMonths} months away to join this community. Your next birthday is in ${monthsUntil} month${monthsUntil === 1 ? "" : "s"}.` },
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
