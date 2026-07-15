import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createClient } from "@supabase/supabase-js";
import { getGame } from "@/lib/games/registry";
import "@/lib/games/definitions/trivia-duel";
import "@/lib/games/definitions/anagrams";
import "@/lib/games/definitions/word-grid";
import "@/lib/games/definitions/word-builder";
import "@/lib/games/definitions/chess";
import "@/lib/games/definitions/whot";
import "@/lib/games/definitions/ludo";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { gameTypeId, communityId, title, config = {}, mode = "leisure" } = body;

  if (!gameTypeId || !communityId || !title) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  const def = getGame(gameTypeId);
  if (!def) {
    return NextResponse.json({ error: "Unknown game type" }, { status: 400 });
  }

  // Verify user is a member of this community
  const { data: membership } = await supabaseAdmin
    .from("community_members")
    .select("id")
    .eq("community_id", communityId)
    .eq("user_id", user.id)
    .single();

  if (!membership) {
    return NextResponse.json({ error: "Not a community member" }, { status: 403 });
  }

  // Fetch creator profile for initial state
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("full_name, avatar_url")
    .eq("id", user.id)
    .single();

  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString(); // 10 min

  const { data: challenge, error } = await supabaseAdmin
    .from("game_challenges")
    .insert({
      game_type_id:   gameTypeId,
      community_id:   communityId,
      creator_id:     user.id,
      title,
      config,
      mode,
      players_needed: Math.max(
        def.minPlayers,
        Math.min(def.maxPlayers, (config.playerCount as number) ?? def.minPlayers)
      ),
      status:         "open",
      game_state:     {},
      expires_at:     expiresAt,
    })
    .select("id")
    .single();

  if (error || !challenge) {
    return NextResponse.json({ error: error?.message ?? "Failed to create" }, { status: 500 });
  }

  // Auto-join creator
  await supabaseAdmin
    .from("game_challenge_players")
    .insert({
      challenge_id: challenge.id,
      user_id:      user.id,
      status:       "joined",
    });

  // Emit join event
  await supabaseAdmin.from("game_events").insert({
    challenge_id: challenge.id,
    user_id:      user.id,
    event_type:   "player_joined",
    payload:      { userId: user.id, name: profile?.full_name ?? "" },
  });

  return NextResponse.json({ challengeId: challenge.id });
}
