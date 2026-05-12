import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";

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

  // Check if already a member
  const { data: existing } = await admin
    .from("community_members")
    .select("id")
    .eq("community_id", community_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (existing) return NextResponse.json({ error: "Already a member of this community" }, { status: 400 });

  // Check for existing pending request
  const { data: existingReq } = await admin
    .from("community_join_requests")
    .select("id, status")
    .eq("community_id", community_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (existingReq?.status === "pending") {
    return NextResponse.json({ error: "You already have a pending request for this community" }, { status: 400 });
  }

  // Get user + community info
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

  // Upsert join request
  await admin.from("community_join_requests").upsert({
    user_id:      user.id,
    community_id: community_id,
    status:       "pending",
    message:      message || null,
  }, { onConflict: "user_id,community_id" });

  // Notify all admins
  const { data: admins } = await admin
    .from("profiles")
    .select("id")
    .eq("is_admin", true);

  for (const a of admins || []) {
    await admin.from("notifications").insert({
      user_id:    a.id,
      title:      "New community join request",
      message:    `${profile?.full_name} wants to join ${community.name}.`,
      type:       "info",
      action_url: "/admin/communities",
    });
  }

  return NextResponse.json({ success: true });
}