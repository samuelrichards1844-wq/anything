import { GamePlayer, GameAction, ActionResult, ActionError, PlayerResult } from "../types";
import { scoreWord } from "../word-utils";

export interface FoundEntry {
  word:   string;
  points: number;
}

export interface RoundRecord {
  round:       number;                        // 0-indexed round number
  found:       Record<string, FoundEntry[]>; // snapshot of all players' words that round
  roundScores: Record<string, number>;       // points scored per player that round
  winnerId?:   string;                       // userId who won this round
}

export interface WordGameState {
  phase:         "playing" | "round_summary" | "done";
  deadline:      string;
  scores:        Record<string, number>;        // accumulated total across all rounds
  found:         Record<string, FoundEntry[]>;  // current round found words
  lastSubmitAt:  Record<string, number>;
  material:      Record<string, unknown>;       // current round material
  // Round tracking (optional for backward compat with single-round games in DB)
  currentRound?: number;
  totalRounds?:  number;
  roundScores?:  Record<string, number>;        // current round scores only
  roundWins?:    Record<string, number>;        // how many rounds each player won
  durationMs?:   number;                        // stored for round transitions
  allMaterials?: Record<string, unknown>[];     // pre-generated for all rounds
  roundWinner?:  string;                        // userId of last round's winner
  roundEndTime?: string;                        // ISO - fallback auto-advance time
  readyVotes?:   Record<string, boolean>;       // userId → true when player clicks "Ready"
  roundHistory?: RoundRecord[];                 // snapshot of each completed round
}

export const DURATION_MS = {
  anagrams:     60_000,
  word_grid:    80_000,
  word_builder: 90_000,
} as const;

// Fallback: auto-advance to next round if not all players vote within 90s
const ROUND_FALLBACK_MS = 90_000;

// ── Initial state builder ─────────────────────────────────────
export function buildInitialState(
  players:      GamePlayer[],
  durationMs:   number,
  allMaterials: Record<string, unknown>[],
  totalRounds:  number = 1,
): WordGameState {
  const scores:       Record<string, number>       = {};
  const roundScores:  Record<string, number>       = {};
  const roundWins:    Record<string, number>       = {};
  const found:        Record<string, FoundEntry[]> = {};
  const lastSubmitAt: Record<string, number>       = {};
  for (const p of players) {
    scores[p.userId]       = 0;
    roundScores[p.userId]  = 0;
    roundWins[p.userId]    = 0;
    found[p.userId]        = [];
    lastSubmitAt[p.userId] = 0;
  }
  return {
    phase:        "playing",
    deadline:     new Date(Date.now() + durationMs + 10_000).toISOString(),
    scores,
    roundScores,
    roundWins,
    found,
    lastSubmitAt,
    material:     allMaterials[0] ?? {},
    currentRound: 0,
    totalRounds:  Math.max(1, totalRounds),
    durationMs,
    allMaterials,
    readyVotes:   {},
  };
}

// ── Internal helper: advance to the next round ────────────────
function doAdvanceRound(
  state:        WordGameState,
  currentRound: number,
  totalRounds:  number,
  durationMs:   number,
  allMaterials: Record<string, unknown>[],
  roundWins:    Record<string, number>
): ActionResult<WordGameState> {
  // Snapshot this round before resetting
  const history = state.roundHistory ?? [];
  const record: RoundRecord = {
    round:       currentRound,
    found:       { ...state.found },
    roundScores: { ...(state.roundScores ?? {}) },
    winnerId:    state.roundWinner,
  };

  const nextRound    = currentRound + 1;
  const nextMaterial = allMaterials[nextRound] ?? allMaterials[allMaterials.length - 1];
  const nextDeadline = new Date(Date.now() + durationMs + 10_000).toISOString();
  const resetRoundScores: Record<string, number>       = {};
  const resetFound:       Record<string, FoundEntry[]> = {};
  for (const uid of Object.keys(state.scores)) {
    resetRoundScores[uid] = 0;
    resetFound[uid]       = [];
  }
  const nextState: WordGameState = {
    ...state,
    phase:        "playing",
    currentRound: nextRound,
    deadline:     nextDeadline,
    material:     nextMaterial,
    roundScores:  resetRoundScores,
    found:        resetFound,
    roundWinner:  undefined,
    roundEndTime: undefined,
    readyVotes:   {},
    totalRounds,
    durationMs,
    allMaterials,
    roundWins,
    roundHistory: [...history, record],
  };
  return {
    ok:       true,
    newState: nextState,
    status:   "in_progress",
    events:   [{ eventType: "round_started", payload: { round: nextRound + 1, totalRounds } }],
  };
}

// ── Shared processAction for all word games ───────────────────
export function wordGameProcessAction(
  state:             WordGameState,
  action:            GameAction,
  players:           GamePlayer[],
  validateStructure: (word: string, payload: Record<string, unknown>, state: WordGameState) =>
                     { ok: true } | { ok: false; error: string }
): ActionResult<WordGameState> | ActionError {

  const { type, userId, payload, timestamp } = action;
  const now   = new Date().toISOString();
  const nowMs = new Date(timestamp).getTime();

  // Backward-compat defaults for games created before round support
  const currentRound  = state.currentRound  ?? 0;
  const totalRounds   = state.totalRounds   ?? 1;
  const roundScores   = state.roundScores   ?? { ...state.scores };
  const roundWins     = state.roundWins     ?? {};
  const durationMs    = state.durationMs    ?? 60_000;
  const allMaterials  = state.allMaterials  ?? [state.material];
  const readyVotes    = state.readyVotes    ?? {};

  // ── Round summary phase ───────────────────────────────────────
  if (state.phase === "round_summary") {

    // "Ready for next round" vote
    if (type === "ready_next_round") {
      const newReadyVotes = { ...readyVotes, [userId]: true };
      // Active players: exclude anyone who has left
      const activePlayers = players.filter(p => p.status !== "left").map(p => p.userId);
      const allReady      = activePlayers.length > 0 && activePlayers.every(uid => newReadyVotes[uid]);

      if (allReady) {
        return doAdvanceRound(
          { ...state, readyVotes: newReadyVotes },
          currentRound, totalRounds, durationMs, allMaterials, roundWins
        );
      }

      return {
        ok:       true,
        newState: { ...state, readyVotes: newReadyVotes, currentRound, totalRounds, durationMs, allMaterials, roundWins },
        status:   "in_progress",
        events:   [{ eventType: "player_ready", payload: { userId, readyCount: Object.values(newReadyVotes).filter(Boolean).length } }],
      };
    }

    // Tick: only used as a fallback auto-advance if timeout exceeded
    if (type === "tick") {
      if (!state.roundEndTime || now < state.roundEndTime) {
        return { ok: true, newState: state, status: "in_progress", events: [] };
      }
      return doAdvanceRound(state, currentRound, totalRounds, durationMs, allMaterials, roundWins);
    }

    // Any other action (submit_word etc.) is rejected during round summary
    return { ok: false, error: "Round summary in progress", code: "INVALID_ACTION" };
  }

  // ── Deadline passed in playing phase → end of round ──────────
  if (state.phase === "playing" && now >= state.deadline) {
    const sortedByRound = Object.entries(roundScores).sort(([, a], [, b]) => (b ?? 0) - (a ?? 0));
    const roundWinnerId = sortedByRound[0]?.[0] as string | undefined;

    const newRoundWins = { ...roundWins };
    if (roundWinnerId) newRoundWins[roundWinnerId] = (newRoundWins[roundWinnerId] ?? 0) + 1;

    const isLastRound = currentRound + 1 >= totalRounds;

    if (isLastRound) {
      const finalRoundRecord: RoundRecord = {
        round:       currentRound,
        found:       { ...state.found },
        roundScores: { ...roundScores },
        winnerId:    roundWinnerId,
      };
      const finalState: WordGameState = {
        ...state,
        phase:        "done",
        roundWins:    newRoundWins,
        roundWinner:  roundWinnerId,
        currentRound, totalRounds, durationMs, allMaterials, roundScores,
        roundHistory: [...(state.roundHistory ?? []), finalRoundRecord],
      };
      const results = wordGameComputeResults(finalState, players);
      return {
        ok:       true,
        newState: finalState,
        status:   "completed",
        events:   [{ eventType: "game_completed", payload: { scores: state.scores, roundWins: newRoundWins } }],
        results,
      };
    }

    // More rounds remain — go to round_summary; players vote to continue
    const roundEndTime = new Date(Date.now() + ROUND_FALLBACK_MS).toISOString();
    const summaryState: WordGameState = {
      ...state,
      phase:        "round_summary",
      roundWins:    newRoundWins,
      roundWinner:  roundWinnerId,
      roundEndTime,
      readyVotes:   {},
      currentRound, totalRounds, durationMs, allMaterials, roundScores,
    };
    return {
      ok:       true,
      newState: summaryState,
      status:   "in_progress",
      events:   [{
        eventType: "round_complete",
        payload:   { round: currentRound + 1, totalRounds, winnerId: roundWinnerId, roundWins: newRoundWins },
      }],
    };
  }

  if (state.phase === "done") {
    return { ok: false, error: "Game is already over", code: "GAME_OVER" };
  }

  if (type === "tick") {
    return { ok: true, newState: state, status: "in_progress", events: [] };
  }

  if (type !== "submit_word") {
    return { ok: false, error: `Unknown action: ${type}`, code: "INVALID_ACTION" };
  }

  const word = String(payload.word ?? "").toUpperCase().trim();
  if (word.length < 3) {
    return { ok: false, error: "Word too short", code: "INVALID_ACTION" };
  }

  const lastMs = state.lastSubmitAt?.[userId] ?? 0;
  if (nowMs - lastMs < 400) {
    return { ok: false, error: "too fast", code: "INVALID_ACTION" };
  }

  if (state.found[userId]?.some(f => f.word === word)) {
    return { ok: false, error: "already found", code: "INVALID_ACTION" };
  }

  const structural = validateStructure(word, payload, state);
  if (!structural.ok) {
    return { ok: false, error: structural.error, code: "INVALID_ACTION" };
  }

  const wordLen = word.replace("QU", "QQ").length;
  const pts     = scoreWord(wordLen);

  const newState: WordGameState = {
    ...state,
    scores:      { ...state.scores,      [userId]: (state.scores[userId]      ?? 0) + pts },
    roundScores: { ...roundScores,        [userId]: (roundScores[userId]        ?? 0) + pts },
    found:       { ...state.found,        [userId]: [...(state.found[userId]   ?? []), { word, points: pts }] },
    lastSubmitAt:{ ...state.lastSubmitAt, [userId]: nowMs },
    currentRound, totalRounds, durationMs, allMaterials, roundWins,
  };

  return {
    ok:       true,
    newState,
    status:   "in_progress",
    events:   [{ eventType: "word_found", payload: { userId, word, points: pts } }],
  };
}

// ── Compute results: rank by round wins, then total score ─────
export function wordGameComputeResults(
  state:   WordGameState,
  players: GamePlayer[]
): PlayerResult[] {
  const roundWins = state.roundWins ?? {};
  const active    = players.filter(p => p.status !== "left");
  const sorted    = [...active].sort((a, b) => {
    const winsA = roundWins[a.userId] ?? 0;
    const winsB = roundWins[b.userId] ?? 0;
    if (winsB !== winsA) return winsB - winsA;
    return (state.scores[b.userId] ?? 0) - (state.scores[a.userId] ?? 0);
  });
  return sorted.map((p, i) => ({
    userId:  p.userId,
    score:   state.scores[p.userId] ?? 0,
    rank:    i + 1,
    details: {
      found:     state.found[p.userId]  ?? [],
      roundWins: roundWins[p.userId]    ?? 0,
    },
  }));
}

// ── Sanitize: strip opponent word lists during active play ─────
export function sanitizeWordGameState(
  state:        WordGameState,
  viewerUserId: string
): WordGameState {
  if (state.phase !== "playing") return state;

  const sanitizedFound: Record<string, FoundEntry[]> = {};
  const opponentCounts: Record<string, number>       = {};
  for (const uid of Object.keys(state.found)) {
    if (uid === viewerUserId) {
      sanitizedFound[uid] = state.found[uid];
    } else {
      sanitizedFound[uid]  = [];
      opponentCounts[uid]  = (state.found[uid] ?? []).length;
    }
  }

  return {
    ...state,
    found: sanitizedFound,
    ...(Object.keys(opponentCounts).length > 0 ? { opponentCounts } : {}),
  } as WordGameState;
}
