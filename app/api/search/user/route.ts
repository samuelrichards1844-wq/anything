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

  const username       = req.nextUrl.searchParams.get("username")?.trim().replace("@", "");
  const wallet_address = req.nextUrl.searchParams.get("wallet_address")?.trim();

  if (!username) return NextResponse.json({ error: "username is required" }, { status: 400 });

  // Get caller's community_id
  const { data: caller } = await supabaseAdmin
    .from("profiles")
    .select("community_id")
    .eq("id", user.id)
    .single();

  // Search profiles by username (case-insensitive) using service role so it crosses all communities
  const { data: found, error } = await supabaseAdmin
    .from("profiles")
    .select("id, full_name, username, wallet_address, role, account_health, date_of_birth, community_id, avatar_url, is_verified, tier")
    .ilike("username", username)
    .neq("id", user.id)
    .maybeSingle();

  if (error || !found) {
    return NextResponse.json({ error: `No user found with username @${username}` }, { status: 404 });
  }

  const same_community = found.community_id === caller?.community_id && !!caller?.community_id;

  // Verify wallet address if provided
  let verified = false;
  if (wallet_address) {
    verified = found.wallet_address === wallet_address;
  }

  return NextResponse.json({
    same_community,
    verified,
    profile: {
      id:            found.id,
      full_name:     found.full_name,
      username:      found.username,
      wallet_address: found.wallet_address,
      role:          found.role,
      account_health: found.account_health,
      date_of_birth: found.date_of_birth,
      community_id:  found.community_id,
      avatar_url:    found.avatar_url,
      is_verified:   found.is_verified,
      tier:          found.tier,
    },
  });
}
