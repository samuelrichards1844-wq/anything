import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function PATCH(req: NextRequest) {
  const sb   = await createServerSupabaseClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { min_contribution_amount, minimum_label, min_months_until_birthday } = body;

  if (
    min_contribution_amount === undefined ||
    typeof min_contribution_amount !== "number" ||
    min_contribution_amount < 0
  ) {
    return NextResponse.json({ error: "min_contribution_amount must be a non-negative number" }, { status: 400 });
  }

  if (
    min_months_until_birthday !== undefined &&
    (typeof min_months_until_birthday !== "number" ||
     min_months_until_birthday < 2 || min_months_until_birthday > 6)
  ) {
    return NextResponse.json({ error: "min_months_until_birthday must be between 2 and 6" }, { status: 400 });
  }

  // Verify caller is the mod of their community
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("community_id")
    .eq("id", user.id)
    .single();

  if (!profile?.community_id) {
    return NextResponse.json({ error: "You are not in a community" }, { status: 403 });
  }

  const patch: Record<string, unknown> = { min_contribution_amount };
  if (typeof minimum_label === "string" && minimum_label.trim()) patch.minimum_label = minimum_label.trim();
  if (typeof min_months_until_birthday === "number") patch.min_months_until_birthday = min_months_until_birthday;

  const { data: community, error } = await supabaseAdmin
    .from("sub_communities")
    .update(patch)
    .eq("id", profile.community_id)
    .eq("mod_id", user.id)
    .select("id, name, min_contribution_amount, minimum_label, min_months_until_birthday")
    .single();

  if (error || !community) {
    return NextResponse.json({ error: "Only the community mod can update settings" }, { status: 403 });
  }

  return NextResponse.json({ success: true, community });
}
