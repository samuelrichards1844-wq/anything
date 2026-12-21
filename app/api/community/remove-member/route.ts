import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createClient } from "@supabase/supabase-js";
import { sendNotification } from "@/lib/notifications/send";

const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  const sb = await createServerSupabaseClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { member_id } = await req.json();
  if (!member_id) return NextResponse.json({ error: "member_id required" }, { status: 400 });
  if (member_id === user.id) return NextResponse.json({ error: "You cannot remove yourself" }, { status: 400 });

  // Verify caller is mod of their community
  const { data: modProfile } = await admin
    .from("profiles")
    .select("community_id, full_name")
    .eq("id", user.id)
    .single();

  if (!modProfile?.community_id) return NextResponse.json({ error: "Not in a community" }, { status: 403 });

  const { data: comm } = await admin
    .from("sub_communities")
    .select("id, name")
    .eq("id", modProfile.community_id)
    .eq("mod_id", user.id)
    .single();

  if (!comm) return NextResponse.json({ error: "Mod access only" }, { status: 403 });

  // Verify target is in the same community
  const { data: target } = await admin
    .from("profiles")
    .select("id, full_name, community_id")
    .eq("id", member_id)
    .eq("community_id", modProfile.community_id)
    .single();

  if (!target) return NextResponse.json({ error: "Member not found in your community" }, { status: 404 });

  // Use the existing leave_community RPC — it handles member_count, community_members delete, and community_id null
  const { data, error } = await admin.rpc("leave_community", { p_user_id: member_id });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data?.success) return NextResponse.json({ error: data?.error || "Failed to remove member" }, { status: 400 });

  // Notify removed member
  await sendNotification({
    userId:    member_id,
    title:     `You were removed from ${comm.name}`,
    message:   `The moderator has removed you from ${comm.name}. You can join a different community from the search page.`,
    type:      "community",
    actionUrl: "/dashboard/search?tab=communities",
  });

  return NextResponse.json({ success: true, removed: target.full_name });
}
