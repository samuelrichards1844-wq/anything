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

  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return NextResponse.json({ results: [] });

  // Get caller's community_id
  const { data: caller } = await supabaseAdmin
    .from("profiles")
    .select("community_id")
    .eq("id", user.id)
    .single();

  const callerCommunityId = caller?.community_id ?? null;

  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select(`
      id, full_name, username, role, avatar_url,
      account_health, is_verified, community_id,
      sub_communities!community_id (name, community_code)
    `)
    .or(`full_name.ilike.%${q}%,username.ilike.%${q}%`)
    .neq("id", user.id)
    .limit(30);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const results = (data || []).map((p: any) => {
    let communityLabel: string;
    let communityPill: "same" | "other" | "none";

    if (!p.community_id || !p.sub_communities) {
      communityLabel = "No community";
      communityPill  = "none";
    } else if (callerCommunityId && p.community_id === callerCommunityId) {
      communityLabel = "Your community";
      communityPill  = "same";
    } else {
      communityLabel = p.sub_communities.name ?? "Community";
      communityPill  = "other";
    }

    return {
      id:             p.id,
      full_name:      p.full_name,
      username:       p.username,
      role:           p.role,
      avatar_url:     p.avatar_url,
      account_health: p.account_health,
      is_verified:    p.is_verified,
      community_id:   p.community_id,
      community_name: p.sub_communities?.name ?? null,
      community_code: p.sub_communities?.community_code ?? null,
      community_label: communityLabel,
      community_pill:  communityPill,
    };
  });

  return NextResponse.json({ results });
}
