import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createClient } from "@supabase/supabase-js";
import { processAction } from "@/lib/games/kernel";
import { awardEngagement } from "@/lib/engagement/award";
import "@/lib/games/definitions/chess";
import "@/lib/games/definitions/whot";
import "@/lib/games/definitions/ludo";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const TICK_SECRET = process.env.GAME_TICK_SECRET;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  // Tick is called by a server-side cron/edge function — verify secret header
  const authHeader = req.headers.get("x-tick-secret");
  if (TICK_SECRET && authHeader !== TICK_SECRET) {
    // Fall back to user auth (lets the host player trigger a tick)
    const supabase = await createServerSupabaseClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: challengeId } = await params;

  const { data: challenge } = await supabaseAdmin
    .from("game_challenges")
    .select("id, game_type_id, status, game_state, state_version, game_challenge_players(user_id, status)")
    .eq("id", challengeId)
    .single();

  if (!challenge || challenge.status !== "in_progress") {
    return NextResponse.json({ ok: true, skipped: true });
  }

  const state = challenge.game_state ?? {};
  const gameType = challenge.game_type_id as string;

  // ── Turn-based games (chess, whot, ludo): send tick to first active player ──
  if (["chess", "whot", "ludo"].includes(gameType)) {
    const activePlayers: Array<{ user_id: string; status: string }> =
      (challenge.game_challenge_players ?? []).filter(
        (p: { status: string }) => p.status !== "left"
      );
    if (activePlayers.length === 0) return NextResponse.json({ ok: true, skipped: true });

    const result = await processAction(challengeId, {
      type:      "tick",
      userId:    activePlayers[0].user_id,
      payload:   {},
      timestamp: new Date().toISOString(),
    });

    if (result.ok && result.newStatus === "completed" && result.results) {
      const winner = (result.results as Array<{ userId: string; rank: number }>).find(r => r.rank === 1);
      for (const r of result.results as Array<{ userId: string; rank: number }>) {
        const pts = r.userId === winner?.userId ? 1.0 : 0.5;
        await awardEngagement(r.userId, "game_played", pts).catch(() => {});
      }
      return NextResponse.json({ ok: true, completed: true });
    }
    return NextResponse.json({ ok: true, ticked: true });
  }

  // ── Word games: check deadline ────────────────────────────────
  if (["anagrams", "word_grid", "word_builder"].includes(gameType)) {
    if (state.phase !== "playing" || !state.deadline) {
      return NextResponse.json({ ok: true, skipped: true });
    }
    if (new Date().toISOString() < (state.deadline as string)) {
      return NextResponse.json({ ok: true, timeRemaining: new Date(state.deadline as string).getTime() - Date.now() });
    }

    // Deadline passed — pick any active player to trigger completion via tick
    const activePlayers: Array<{ user_id: string; status: string }> =
      (challenge.game_challenge_players ?? []).filter(
        (p: { status: string }) => p.status !== "left"
      );
    if (activePlayers.length === 0) return NextResponse.json({ ok: true, skipped: true });

    const result = await processAction(challengeId, {
      type:      "tick",
      userId:    activePlayers[0].user_id,
      payload:   {},
      timestamp: new Date().toISOString(),
    });

    if (result.ok && result.newStatus === "completed" && result.results) {
      const winner = (result.results as Array<{ userId: string; rank: number }>).find(r => r.rank === 1);
      for (const r of result.results as Array<{ userId: string; rank: number }>) {
        const pts = r.userId === winner?.userId ? 1.0 : 0.5;
        await awardEngagement(r.userId, "game_played", pts).catch(() => {});
      }
      return NextResponse.json({ ok: true, completed: true });
    }

    return NextResponse.json({ ok: true, advanced: true });
  }

  // ── Trivia: check per-question timeout ───────────────────────
  if (!state.questionStartMs) return NextResponse.json({ ok: true, skipped: true });

  const SECONDS_PER_QUESTION = 15;
  const elapsedMs = Date.now() - (state.questionStartMs as number);
  if (elapsedMs < SECONDS_PER_QUESTION * 1000) {
    return NextResponse.json({ ok: true, timeRemaining: SECONDS_PER_QUESTION * 1000 - elapsedMs });
  }

  // Force-submit a blank answer for every player who hasn't answered this question yet
  const qIdx = state.currentQuestion ?? 0;
  const activePlayers: Array<{ user_id: string; status: string }> =
    (challenge.game_challenge_players ?? []).filter(
      (p: { status: string }) => p.status !== "left"
    );

  const unanswered = activePlayers.filter(
    p => (state.playerAnswers as Record<string, Record<number, unknown>>)?.[p.user_id]?.[qIdx as number] === undefined
  );

  if (unanswered.length === 0) {
    return NextResponse.json({ ok: true, skipped: true });
  }

  for (const p of unanswered) {
    const result = await processAction(challengeId, {
      type:      "answer",
      userId:    p.user_id,
      payload:   { answerIndex: -1 },
      timestamp: new Date().toISOString(),
    });

    if (result.ok && result.newStatus === "completed" && result.results) {
      const winner = (result.results as Array<{ userId: string; rank: number }>).find(r => r.rank === 1);
      for (const r of result.results as Array<{ userId: string; rank: number }>) {
        const pts = r.userId === winner?.userId ? 1.0 : 0.5;
        await awardEngagement(r.userId, "game_played", pts).catch(() => {});
      }
      return NextResponse.json({ ok: true, completed: true });
    }
  }

  return NextResponse.json({ ok: true, advanced: true });
}
