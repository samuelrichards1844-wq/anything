import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/db/client";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { sendNotification } from "@/lib/notifications/send";

const supabaseAdmin = createClient();

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { data: adminProfile } = await supabaseAdmin
    .from("profiles").select("is_admin").eq("id", user.id).single();
  if (!adminProfile?.is_admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const { request_id } = await req.json();
  if (!request_id) return NextResponse.json({ error: "request_id required" }, { status: 400 });

  const { data: request } = await supabaseAdmin
    .from("community_join_requests")
    .select("user_id, community_id, sub_communities(name)")
    .eq("id", request_id)
    .single();

  if (!request) return NextResponse.json({ error: "Request not found" }, { status: 404 });

  await supabaseAdmin
    .from("community_join_requests")
    .update({ status: "declined" })
    .eq("id", request_id);

  const communityName = (request.sub_communities as any)?.name || "the community";

  await sendNotification({
    userId:    request.user_id,
    title:     "Join request not approved",
    message:   `Your request to join ${communityName} was not approved at this time. You can search for other communities to join.`,
    type:      "community",
    actionUrl: "/dashboard/search?tab=communities",
  });

  return NextResponse.json({ success: true });
}
