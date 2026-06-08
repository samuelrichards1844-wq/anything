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

  const [membersRes, commRes] = await Promise.all([
    admin
      .from("profiles")
      .select("id,full_name,username,role,tier,is_verified,engagement_score,account_health,bio,cely_balance,wallet_balance", { count: "exact" })
      .eq("community_id", communityId)
      .order("engagement_score", { ascending: false }),
    admin
      .from("sub_communities")
      .select("*")
      .eq("id", communityId)
      .single(),
  ]);

  return NextResponse.json({
    members: membersRes.data || [],
    count: membersRes.count ?? (membersRes.data?.length || 0),
    community: commRes.data || null,
  });
}
