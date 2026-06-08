import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function GET(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const communityId = req.nextUrl.searchParams.get("community_id");
  if (!communityId) return NextResponse.json({ error: "community_id required" }, { status: 400 });

  const { data, count, error } = await admin
    .from("profiles")
    .select("id,full_name,username,role,tier,is_verified,engagement_score,cely_balance,wallet_balance", { count: "exact" })
    .eq("community_id", communityId)
    .order("engagement_score", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ members: data || [], count: count ?? (data?.length || 0) });
}
