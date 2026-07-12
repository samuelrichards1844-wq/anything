import { GamePlayer, GameAction, ActionResult, ActionError, PlayerResult } from "../types";
import { scoreWord } from "../word-utils";

export interface FoundEntry {
  word:   string;
  points: number;
}

export interface WordGameState {
  phase:         "playing" | "done";
  deadline:      string;
  scores:        Record<string, number>;
  found:         Record<string, FoundEntry[]>;
  lastSubmitAt:  Record<string, number>;
  material:      Record<string, unknown>;
}

// ── Duration constants ────────────────────────────────────────
export const DURATION_MS = {
  anagrams:     60_000,
  word_grid:    80_000,
  word_builder: 90_000,
} as const;

// ── Initial state builder ─────────────────────────────────────
export function buildInitialState(
  players:    GamePlayer[],
  durationMs: number,
  material:   Record<string, unknown>
): WordGameState {
  const scores:  Record<string, number>        = {};
  const found:   Record<string, FoundEntry[]>  = {};
  const lastSubmitAt: Record<string, number>   = {};
  for (const p of players) {
    scores[p.userId]       = 0;
    found[p.userId]        = [];
    lastSubmitAt[p.userId] = 0;
  }
  return {
    phase:        "playing",
    deadline:     new Date(Date.now() + durationMs + 10_000).toISOString(), // +10s grace
    scores,
    found,
    lastSubmitAt,
    material,
  };
}

// ── Shared processAction for all word games ───────────────────
// The caller (each game definition) supplies a `validateStructure` function
// that does game-specific structural checks synchronously.
export function wordGameProcessAction(
  state:             WordGameState,
  action:            GameAction,
  players:           GamePlayer[],
  validateStructure: (word: string, payload: Record<string, unknown>, state: WordGameState) =>
                     { ok: true } | { ok: false; error: string }
): ActionResult<WordGameState> | ActionError {

  const { type, userId, payload, timestamp } = action;

  // Always check deadline first (handles timeout regardless of action type)
  const now = new Date().toISOString();
  if (state.phase === "playing" && now >= state.deadline) {
    const wordGameDef = { computeResults: wordGameComputeResults };
    const results = wordGameDef.computeResults(state, players);
    return {
      ok:       true,
      newState: { ...state, phase: "done" },
      status:   "completed",
      events:   [{ eventType: "game_completed", payload: { scores: state.scores } }],
      results,
    };
  }

  if (state.phase === "done") {
    return { ok: false, error: "Game is already over", code: "GAME_OVER" };
  }

  // Tick action — deadline not yet reached, nothing to do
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

  // Rate limit: 400ms between submissions
  const nowMs = new Date(timestamp).getTime();
  const lastMs = state.lastSubmitAt?.[userId] ?? 0;
  if (nowMs - lastMs < 400) {
    return { ok: false, error: "too fast", code: "INVALID_ACTION" };
  }

  // Duplicate check
  if (state.found[userId]?.some(f => f.word === word)) {
    return { ok: false, error: "already found", code: "INVALID_ACTION" };
  }

  // Game-specific structural validation
  const structural = validateStructure(word, payload, state);
  if (!structural.ok) {
    return { ok: false, error: structural.error, code: "INVALID_ACTION" };
  }

  // Compute score — for word_grid, word is the traced word (letter count, not path length)
  const wordLen = word.replace("QU", "QQ").length; // QU counts as 2
  const pts = scoreWord(wordLen);

  const newState: WordGameState = {
    ...state,
    scores: {
      ...state.scores,
      [userId]: (state.scores[userId] ?? 0) + pts,
    },
    found: {
      ...state.found,
      [userId]: [...(state.found[userId] ?? []), { word, points: pts }],
    },
    lastSubmitAt: {
      ...state.lastSubmitAt,
      [userId]: nowMs,
    },
  };

  return {
    ok:       true,
    newState,
    status:   "in_progress",
    events:   [{ eventType: "word_found", payload: { userId, word, points: pts } }],
  };
}

// ── Shared computeResults ─────────────────────────────────────
export function wordGameComputeResults(
  state:   WordGameState,
  players: GamePlayer[]
): PlayerResult[] {
  const active = players.filter(p => p.status !== "left");
  const sorted = [...active].sort(
    (a, b) => (state.scores[b.userId] ?? 0) - (state.scores[a.userId] ?? 0)
  );
  return sorted.map((p, i) => ({
    userId:  p.userId,
    score:   state.scores[p.userId] ?? 0,
    rank:    i + 1,
    details: { found: state.found[p.userId] ?? [] },
  }));
}

// ── State sanitizer: strip opponent word lists during play ────
export function sanitizeWordGameState(
  state:          WordGameState,
  viewerUserId:   string
): WordGameState {
  if (state.phase !== "playing") return state;

  const sanitizedFound: Record<string, FoundEntry[]> = {};
  for (const uid of Object.keys(state.found)) {
    if (uid === viewerUserId) {
      sanitizedFound[uid] = state.found[uid];
    } else {
      // Return empty array but keep count accessible via scores
      sanitizedFound[uid] = [];
    }
  }

  // Also carry over found counts (not words) as opponentCounts for UI display
  const opponentCounts: Record<string, number> = {};
  for (const uid of Object.keys(state.found)) {
    if (uid !== viewerUserId) {
      opponentCounts[uid] = (state.found[uid] ?? []).length;
    }
  }

  return {
    ...state,
    found:          sanitizedFound,
    // Attach counts so the client can render "12 words" without revealing the words
    ...(Object.keys(opponentCounts).length > 0 ? { opponentCounts } : {}),
  } as WordGameState;
}
