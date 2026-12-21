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
import { QUESTIONS_PER_GAME } from "@/lib/games/definitions/trivia-duel";
import { randomWordOfLength, generateBoggleBoard, generateTileSet } from "@/lib/games/word-utils";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: challengeId } = await params;

  const { data: challenge } = await supabaseAdmin
    .from("game_challenges")
    .select(`
      id, game_type_id, status, state_version, config, creator_id,
      game_challenge_players (user_id, status, joined_at)
    `)
    .eq("id", challengeId)
    .single();

  if (!challenge) {
    return NextResponse.json({ error: "Challenge not found" }, { status: 404 });
  }

  if (challenge.status !== "locked") {
    return NextResponse.json({ error: `Cannot start — status is ${challenge.status}` }, { status: 409 });
  }

  if (challenge.creator_id !== user.id) {
    return NextResponse.json({ error: "Only the creator can start the game" }, { status: 403 });
  }

  const def = getGame(challenge.game_type_id);
  if (!def) {
    return NextResponse.json({ error: "Unknown game type" }, { status: 400 });
  }

  const players = challenge.game_challenge_players
    .filter((p: { status: string }) => p.status !== "left")
    .map((p: { user_id: string; joined_at: string; status: string }) => ({
      userId:    p.user_id,
      name:      "",
      avatarUrl: null,
      joinedAt:  p.joined_at,
      status:    p.status as "joined" | "ready",
    }));

  const config      = (challenge.config ?? {}) as Record<string, unknown>;
  const totalRounds = Math.max(1, Math.min(10, Number(config.rounds ?? 1)));

  let setup: unknown[] = [];
  let eventPayload: Record<string, unknown> = {};

  if (challenge.game_type_id === "trivia_duel") {
    const category = (config.category as string) ?? "General Knowledge";
    const { data: questions, error: qErr } = await supabaseAdmin
      .from("trivia_questions")
      .select("id, question, options, correct_index, category")
      .eq("category", category)
      .eq("is_active", true)
      .order("random()")
      .limit(QUESTIONS_PER_GAME);

    if (qErr || !questions || questions.length < QUESTIONS_PER_GAME) {
      return NextResponse.json({
        error: `Not enough questions for category "${category}" (found ${questions?.length ?? 0}, need ${QUESTIONS_PER_GAME})`
      }, { status: 422 });
    }

    setup = questions.map(q => ({
      id:           q.id,
      question:     q.question,
      options:      q.options as string[],
      correctIndex: q.correct_index,
      category:     q.category,
    }));
    eventPayload = { category, questionCount: QUESTIONS_PER_GAME };

  } else if (challenge.game_type_id === "anagrams") {
    const allMaterials = [];
    for (let i = 0; i < totalRounds; i++) {
      const baseWord = await randomWordOfLength(7);
      const letters  = baseWord.toUpperCase().split("").sort(() => Math.random() - 0.5);
      allMaterials.push({ kind: "anagram", letters });
    }
    setup        = [{ kind: "anagram_rounds", allMaterials, totalRounds }];
    eventPayload = { totalRounds, firstLetters: allMaterials[0].letters };

  } else if (challenge.game_type_id === "word_grid") {
    const allMaterials = [];
    for (let i = 0; i < totalRounds; i++) {
      const board = generateBoggleBoard(`${challengeId}-r${i}`);
      allMaterials.push({ kind: "word_grid", board });
    }
    setup        = [{ kind: "word_grid_rounds", allMaterials, totalRounds }];
    eventPayload = { totalRounds, boardSeed: challengeId };

  } else if (challenge.game_type_id === "word_builder") {
    const allMaterials = [];
    for (let i = 0; i < totalRounds; i++) {
      const { tiles } = generateTileSet(`${challengeId}-r${i}`);
      allMaterials.push({ kind: "word_builder", tiles });
    }
    setup        = [{ kind: "word_builder_rounds", allMaterials, totalRounds }];
    eventPayload = { totalRounds, tileCount: allMaterials[0].tiles.length };
  } else if (challenge.game_type_id === "chess") {
    setup        = [];
    eventPayload = { kind: "chess" };
  } else if (challenge.game_type_id === "whot") {
    setup        = [challengeId]; // seed for deck shuffle
    eventPayload = { kind: "whot" };
  } else if (challenge.game_type_id === "ludo") {
    setup        = [];
    eventPayload = { kind: "ludo" };
  }

  const initialState = def.initialState(players, config, setup);

  const { data: casOk, error: casErr } = await supabaseAdmin.rpc("cas_game_state", {
    p_challenge_id:  challengeId,
    p_expected_ver:  challenge.state_version,
    p_new_state:     initialState,
    p_new_status:    "in_progress",
    p_started_at:    new Date().toISOString(),
    p_ended_at:      null,
  });

  if (casErr) return NextResponse.json({ error: casErr.message }, { status: 500 });
  if (!casOk)  return NextResponse.json({ error: "Concurrent write — retry" }, { status: 409 });

  await supabaseAdmin.from("game_events").insert({
    challenge_id: challengeId,
    user_id:      user.id,
    event_type:   "game_started",
    payload:      eventPayload,
  });

  return NextResponse.json({ ok: true });
}
