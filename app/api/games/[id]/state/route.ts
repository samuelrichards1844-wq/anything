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

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: challengeId } = await params;

  const { data: challenge, error } = await supabaseAdmin
    .from("game_challenges")
    .select(`
      id, game_type_id, status, game_state, state_version, config,
      mode, players_needed, expires_at, started_at, ended_at, created_at, title, creator_id,
      game_challenge_players (user_id, status, joined_at, final_score, final_rank)
    `)
    .eq("id", challengeId)
    .single();

  if (error || !challenge) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Fetch profile data for each player
  const userIds: string[] = (challenge.game_challenge_players ?? []).map(
    (p: { user_id: string }) => p.user_id
  );

  const { data: profiles } = userIds.length
    ? await supabaseAdmin
        .from("profiles")
        .select("id, full_name, avatar_url")
        .in("id", userIds)
    : { data: [] };

  const profileMap = new Map((profiles ?? []).map((p: { id: string; full_name: string; avatar_url: string | null }) => [p.id, p]));

  const players = (challenge.game_challenge_players ?? []).map(
    (p: { user_id: string; status: string; joined_at: string; final_score: number | null; final_rank: number | null }) => ({
      ...p,
      name:      profileMap.get(p.user_id)?.full_name ?? "",
      avatarUrl: profileMap.get(p.user_id)?.avatar_url ?? null,
    })
  );

  let sanitizedState = challenge.game_state;

  // Trivia: strip correct answers during play
  if (challenge.game_type_id === "trivia_duel" && challenge.status !== "completed" && sanitizedState?.questions) {
    sanitizedState = {
      ...sanitizedState,
      questions: sanitizedState.questions.map((q: { id: string; question: string; options: string[]; category: string }) => ({
        id:       q.id,
        question: q.question,
        options:  q.options,
        category: q.category,
        // correctIndex intentionally omitted
      })),
    };
  }

  // Word games: strip opponent word lists during play
  const def = getGame(challenge.game_type_id);
  if (def?.sanitizeStateForClient && challenge.status === "in_progress" && sanitizedState) {
    sanitizedState = def.sanitizeStateForClient(sanitizedState, user.id);
  }

  return NextResponse.json({
    ...challenge,
    game_state: sanitizedState,
    players,
  });
}
