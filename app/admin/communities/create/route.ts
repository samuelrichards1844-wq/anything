import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  const supabase = createServerSupabaseClient();
  const { data: { user } } = await (await supabase).auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .single();

  if (!profile?.is_admin) {
    return NextResponse.json({ error: "Admin only" }, { status: 403 });
  }

  const body = await req.json();
  const { name, description, tier, max_members, banner_color, is_public } = body;

  if (!name?.trim()) {
    return NextResponse.json({ error: "Community name is required" }, { status: 400 });
  }

  // Generate unique code
  const { data: codeData } = await supabaseAdmin.rpc("generate_community_code");

  const { data: community, error } = await supabaseAdmin
    .from("sub_communities")
    .insert({
      name:           name.trim(),
      description:    description?.trim() || null,
      tier:           tier || "standard",
      max_members:    max_members || 150,
      community_code: codeData,
      is_public:      is_public ?? true,
      banner_color:   banner_color || "#D4A820",
      is_active:      true,
      member_count:   0,
      reserve_balance: 0,
      created_by:     user.id,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Log the action
  await supabaseAdmin.from("admin_logs").insert({
    admin_id:    user.id,
    action:      "COMMUNITY_CREATED",
    target_id:   community.id,
    target_type: "community",
    details:     `Created community "${name}" with code ${codeData}`,
  });

  return NextResponse.json({ success: true, community });
}