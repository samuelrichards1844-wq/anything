import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  sendNotification,
  sendNotificationToCommunityMods,
} from "@/lib/notifications/send";

const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { community_id, message } = await req.json();
  if (!community_id) return NextResponse.json({ error: "community_id required" }, { status: 400 });

  const { data: existing } = await admin
    .from("community_members")
    .select("id")
    .eq("community_id", community_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (existing) return NextResponse.json({ error: "Already a member of this community" }, { status: 400 });

  const { data: existingReq } = await admin
    .from("community_join_requests")
    .select("id, status")
    .eq("community_id", community_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (existingReq?.status === "pending") {
    return NextResponse.json({ error: "You already have a pending request for this community" }, { status: 400 });
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("full_name, community_id")
    .eq("id", user.id)
    .single();

  const { data: community } = await admin
    .from("sub_communities")
    .select("name, member_count, max_members")
    .eq("id", community_id)
    .single();

  if (!community) return NextResponse.json({ error: "Community not found" }, { status: 404 });
  if ((community.member_count || 0) >= (community.max_members || 150)) {
    return NextResponse.json({ error: "This community is full" }, { status: 400 });
  }

  await admin.from("community_join_requests").upsert({
    user_id:      user.id,
    community_id: community_id,
    status:       "pending",
    message:      message || null,
  }, { onConflict: "user_id,community_id" });

  // Notify the requester
  await sendNotification({
    userId:  user.id,
    title:   "Join request sent",
    message: `Your request to join ${community.name} has been sent. You will be notified once a moderator reviews it.`,
    type:    "community",
  });

  // Notify mods (falls back to admins if no mods)
  await sendNotificationToCommunityMods(community_id, {
    title:     `New join request from ${profile?.full_name || "a user"}`,
    message:   `${profile?.full_name || "A user"} wants to join ${community.name}. Review their request.`,
    type:      "community",
    actionUrl: "/dashboard/community/requests",
  });

  return NextResponse.json({ success: true });
}
