import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function GET(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const communityId = req.nextUrl.searchParams.get("community_id");
  if (!communityId) return NextResponse.json({ error: "community_id required" }, { status: 400 });

  // Verify the requesting user belongs to this community
  const { data: prof } = await supabaseAdmin
    .from("profiles")
    .select("community_id")
    .eq("id", user.id)
    .single();

  if (prof?.community_id !== communityId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { data: memberRows } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .eq("community_id", communityId);

  const memberIds = (memberRows || []).map((m: any) => m.id);
  if (memberIds.length === 0) return NextResponse.json({ data: [] });

  const { data, error } = await supabaseAdmin
    .from("transactions")
    .select("id,type,amount,description,created_at,user_id,recipient_id")
    .in("type", ["contribution", "birthday_payout_unlocked"])
    .in("user_id", memberIds)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ data: data || [] });
}
