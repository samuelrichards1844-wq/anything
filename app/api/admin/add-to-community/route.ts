import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";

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

  const { data: adminProfile } = await supabaseAdmin
    .from("profiles")
    .select("is_admin, full_name")
    .eq("id", user.id)
    .single();

  if (!adminProfile?.is_admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const { user_id, community_id } = await req.json();

  if (!user_id || !community_id) {
    return NextResponse.json({ error: "user_id and community_id required" }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin.rpc("admin_add_to_community", {
    p_user_id:      user_id,
    p_community_id: community_id,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!data.success) {
    return NextResponse.json({ error: data.error }, { status: 400 });
  }

  // Log action
  const { data: targetUser } = await supabaseAdmin
    .from("profiles")
    .select("full_name")
    .eq("id", user_id)
    .single();

  await supabaseAdmin.from("admin_logs").insert({
    admin_id:    user.id,
    action:      "USER_ADDED_TO_COMMUNITY",
    target_id:   user_id,
    target_type: "profile",
    details:     `${adminProfile.full_name} added ${targetUser?.full_name} to ${data.community_name}`,
  });

  return NextResponse.json({ success: true, community_name: data.community_name });
}