import { GameDefinition, GamePlayer, GameAction, ActionResult, ActionError, PlayerResult } from "../types";
import { registerGame } from "../registry";

// ── Board constants ──────────────────────────────────────────────
const TRACK_LEN    = 52;   // squares on the main loop
const COL_LEN      = 6;    // home column squares (1–6, 6 = finished slot)
const TURN_MS      = 30_000;
const MAX_TIMEOUTS = 3;

// Each colour's start index on the 52-square track (0-indexed)
const START_IDX: Record<string, number> = { red: 0, green: 13, yellow: 26, blue: 39 };
// Safe squares (0-indexed track positions): start squares + the 8 star squares
const SAFE_TRACK: Set<number> = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

const COLOUR_ORDER = ["red", "green", "yellow", "blue"] as const;
export type Colour = typeof COLOUR_ORDER[number];

export interface Token {
  pos:   "home" | "track" | "column" | "finished";
  index: number; // track index (0–51), column index (1–6), or 0 for home/finished
}

export interface LudoState {
  phase:        "playing" | "done";
  tokens:       Record<string, Token[]>;   // userId → 4 tokens
  colourByUser: Record<string, Colour>;
  dice:         { value?: number; rolledAt?: string; sixStreak: number };
  awaitingMove: boolean;
  turnOrder:    string[];
  currentIdx:   number;
  turnDeadline: string;
  timeouts:     Record<string, number>;
  forfeited:    Record<string, true>;
}

function newDeadline(): string { return new Date(Date.now() + TURN_MS).toISOString(); }

function nextIdx(state: LudoState): number {
  const n = state.turnOrder.length;
  for (let i = 1; i <= n; i++) {
    const idx = (state.currentIdx + i) % n;
    if (!state.forfeited[state.turnOrder[idx]]) return idx;
  }
  return (state.currentIdx + 1) % n;
}

// How far along the track a token is relative to its colour's start
function trackProgress(colour: Colour, trackIdx: number): number {
  const start = START_IDX[colour];
  return (trackIdx - start + TRACK_LEN) % TRACK_LEN;
}

// Track index is safe for a token of the given colour (can't be captured there)
function isSafe(colour: Colour, trackIdx: number): boolean {
  if (SAFE_TRACK.has(trackIdx)) return true;
  return trackIdx === START_IDX[colour]; // own start is always safe
}

// Move a token by dice steps; returns null if can't move (overshoot)
function applyMove(token: Token, colour: Colour, dice: number): Token | null {
  if (token.pos === "home") {
    if (dice !== 6) return null;
    return { pos: "track", index: START_IDX[colour] };
  }

  if (token.pos === "finished") return null;

  if (token.pos === "track") {
    const start    = START_IDX[colour];
    const progress = trackProgress(colour, token.index);
    const newProg  = progress + dice;

    if (newProg < 52) {
      // Still on main track
      const newTrackIdx = (start + newProg) % TRACK_LEN;
      // Entering home column happens at progress 51 (the square before entering)
      // At progress 51: next square is column index 1
      // Actually: column entry is at track progress 51 for each colour
      // Once progress >= 51, they enter the home column
      if (progress < 51 && newProg >= 51) {
        const colIdx = newProg - 51;
        if (colIdx > COL_LEN) return null; // overshoot
        if (colIdx === COL_LEN) return { pos: "finished", index: 0 };
        return { pos: "column", index: colIdx };
      }
      return { pos: "track", index: newTrackIdx };
    }
    return null; // overshoot
  }

  if (token.pos === "column") {
    const newIdx = token.index + dice;
    if (newIdx > COL_LEN) return null; // overshoot
    if (newIdx === COL_LEN) return { pos: "finished", index: 0 };
    return { pos: "column", index: newIdx };
  }

  return null;
}

function legalMoves(tokens: Token[], colour: Colour, dice: number): number[] {
  return tokens
    .map((t, i) => ({ i, result: applyMove(t, colour, dice) }))
    .filter(x => x.result !== null)
    .map(x => x.i);
}

function autoPickToken(tokens: Token[], colour: Colour, dice: number, allTokens: Record<string, Token[]>, colourByUser: Record<string, Colour>): number {
  const legal = legalMoves(tokens, colour, dice);
  if (legal.length === 0) return -1;

  // Priority: finishing move > capture > furthest token
  for (const i of legal) {
    const result = applyMove(tokens[i], colour, dice);
    if (result?.pos === "finished") return i;
  }

  // Capture check
  for (const i of legal) {
    const result = applyMove(tokens[i], colour, dice);
    if (!result || result.pos !== "track") continue;
    if (isSafe(colour, result.index)) continue;
    // Check if any opponent is there
    for (const [uid, uTokens] of Object.entries(allTokens)) {
      if (colourByUser[uid] === colour) continue;
      if (uTokens.some(t => t.pos === "track" && t.index === result.index)) return i;
    }
  }

  // Furthest token on track/column
  let best = legal[0];
  let bestProg = -1;
  for (const i of legal) {
    const t = tokens[i];
    const prog = t.pos === "finished" ? 999
      : t.pos === "column"  ? 51 + t.index
      : t.pos === "track"   ? trackProgress(colour, t.index)
      : -1;
    if (prog > bestProg) { bestProg = prog; best = i; }
  }
  return best;
}

function computeLudoResults(state: LudoState, players: GamePlayer[]): PlayerResult[] {
  const active = players.filter(p => !state.forfeited[p.userId]);
  const score = (uid: string) => {
    const toks = state.tokens[uid] ?? [];
    return toks.filter(t => t.pos === "finished").length * 1000
         + toks.filter(t => t.pos === "column").reduce((s, t) => s + t.index * 10, 0)
         + toks.filter(t => t.pos === "track").reduce((s, t) => s + trackProgress(state.colourByUser[uid], t.index), 0);
  };
  return [...active]
    .sort((a, b) => score(b.userId) - score(a.userId))
    .map((p, i) => ({
      userId:  p.userId,
      score:   score(p.userId),
      rank:    i + 1,
      details: { tokensFinished: (state.tokens[p.userId] ?? []).filter(t => t.pos === "finished").length },
    }));
}

function applyForfeit(state: LudoState, userId: string, players: GamePlayer[]): ActionResult<LudoState> {
  const newForfeited = { ...state.forfeited, [userId]: true as const };
  const remaining    = state.turnOrder.filter(uid => !newForfeited[uid]);

  const newState: LudoState = {
    ...state,
    forfeited:    newForfeited,
    currentIdx:   nextIdx({ ...state, forfeited: newForfeited }),
    turnDeadline: newDeadline(),
    awaitingMove: false,
    dice:         { sixStreak: 0 },
    phase:        remaining.length <= 1 ? "done" : "playing",
  };

  if (newState.phase === "done") {
    return {
      ok: true, newState, status: "completed",
      events:  [{ eventType: "game_completed", payload: { reason: "forfeit" } }],
      results: computeLudoResults(newState, players),
    };
  }
  return { ok: true, newState, status: "in_progress", events: [{ eventType: "player_forfeited", payload: { userId } }] };
}

const ludo: GameDefinition<LudoState> = {
  id:         "ludo",
  minPlayers: 2,
  maxPlayers: 4,

  initialState(players) {
    const order       = players.map(p => p.userId);
    const colourByUser: Record<string, Colour> = {};
    order.forEach((uid, i) => { colourByUser[uid] = COLOUR_ORDER[i % 4]; });

    const tokens: Record<string, Token[]> = {};
    for (const uid of order) tokens[uid] = Array(4).fill(null).map(() => ({ pos: "home" as const, index: 0 }));

    return {
      phase:        "playing",
      tokens,
      colourByUser,
      dice:         { sixStreak: 0 },
      awaitingMove: false,
      turnOrder:    order,
      currentIdx:   0,
      turnDeadline: newDeadline(),
      timeouts:     Object.fromEntries(order.map(uid => [uid, 0])),
      forfeited:    {},
    };
  },

  processAction(state, action, players): ActionResult<LudoState> | ActionError {
    const { type, userId } = action;
    const payload = action.payload as Record<string, number>;

    if (state.phase === "done") return { ok: false, error: "Game over", code: "GAME_OVER" };
    if (type === "forfeit") return applyForfeit(state, userId, players);

    if (type === "tick") {
      const now = new Date().toISOString();
      if (now < state.turnDeadline) return { ok: true, newState: state, status: "in_progress", events: [] };

      const currentUid   = state.turnOrder[state.currentIdx];
      const newTimeouts  = { ...state.timeouts, [currentUid]: (state.timeouts[currentUid] ?? 0) + 1 };

      if ((newTimeouts[currentUid] ?? 0) >= MAX_TIMEOUTS) {
        return applyForfeit({ ...state, timeouts: newTimeouts }, currentUid, players);
      }

      let newState: LudoState;
      if (!state.awaitingMove) {
        // Auto-roll
        const diceVal = Math.floor(Math.random() * 6) + 1;
        const colour  = state.colourByUser[currentUid];
        const myTokens = state.tokens[currentUid] ?? [];
        const legal    = legalMoves(myTokens, colour, diceVal);

        if (legal.length === 0 || diceVal !== 6) {
          newState = { ...state, timeouts: newTimeouts, dice: { value: diceVal, sixStreak: diceVal === 6 ? state.dice.sixStreak + 1 : 0 }, awaitingMove: false, currentIdx: diceVal === 6 && legal.length > 0 ? state.currentIdx : nextIdx(state), turnDeadline: newDeadline() };
        } else {
          newState = { ...state, timeouts: newTimeouts, dice: { value: diceVal, sixStreak: diceVal === 6 ? state.dice.sixStreak + 1 : 0 }, awaitingMove: true, turnDeadline: newDeadline() };
        }
      } else {
        // Auto-move
        const colour   = state.colourByUser[currentUid];
        const diceVal  = state.dice.value ?? 1;
        const myTokens = state.tokens[currentUid] ?? [];
        const pick     = autoPickToken(myTokens, colour, diceVal, state.tokens, state.colourByUser);

        if (pick === -1) {
          newState = { ...state, timeouts: newTimeouts, awaitingMove: false, dice: { sixStreak: 0 }, currentIdx: nextIdx(state), turnDeadline: newDeadline() };
        } else {
          const result = applyMove(myTokens[pick], colour, diceVal)!;
          const newTokens = myTokens.map((t, i) => i === pick ? result : t);
          newState = { ...state, timeouts: newTimeouts, tokens: { ...state.tokens, [currentUid]: newTokens }, awaitingMove: false, dice: { sixStreak: 0 }, currentIdx: diceVal === 6 ? state.currentIdx : nextIdx(state), turnDeadline: newDeadline() };
        }
      }
      return { ok: true, newState, status: "in_progress", events: [{ eventType: "auto_play", payload: { userId: currentUid } }] };
    }

    if (state.turnOrder[state.currentIdx] !== userId) {
      return { ok: false, error: "Not your turn", code: "NOT_YOUR_TURN" };
    }

    const colour   = state.colourByUser[userId];
    const myTokens = state.tokens[userId] ?? [];

    // ── Roll ────────────────────────────────────────────────────────
    if (type === "roll") {
      if (state.awaitingMove) return { ok: false, error: "Must move first", code: "INVALID_ACTION" };

      const diceVal     = Math.floor(Math.random() * 6) + 1;
      const newStreak   = diceVal === 6 ? state.dice.sixStreak + 1 : 0;

      // Three 6s voids the turn
      if (newStreak >= 3) {
        const newState: LudoState = {
          ...state,
          dice:         { sixStreak: 0 },
          awaitingMove: false,
          currentIdx:   nextIdx(state),
          turnDeadline: newDeadline(),
        };
        return { ok: true, newState, status: "in_progress", events: [{ eventType: "three_sixes", payload: { userId } }] };
      }

      const legal = legalMoves(myTokens, colour, diceVal);

      if (legal.length === 0) {
        // No moves — auto-pass
        const newState: LudoState = {
          ...state,
          dice:         { value: diceVal, sixStreak: newStreak },
          awaitingMove: false,
          currentIdx:   diceVal === 6 ? state.currentIdx : nextIdx(state),
          turnDeadline: newDeadline(),
        };
        return { ok: true, newState, status: "in_progress", events: [{ eventType: "no_legal_moves", payload: { userId, dice: diceVal } }] };
      }

      const newState: LudoState = {
        ...state,
        dice:         { value: diceVal, sixStreak: newStreak },
        awaitingMove: true,
        turnDeadline: newDeadline(),
      };
      return { ok: true, newState, status: "in_progress", events: [{ eventType: "dice_rolled", payload: { userId, value: diceVal } }] };
    }

    // ── Move ────────────────────────────────────────────────────────
    if (type !== "move") return { ok: false, error: `Unknown action: ${type}`, code: "INVALID_ACTION" };
    if (!state.awaitingMove) return { ok: false, error: "Roll first", code: "INVALID_ACTION" };

    const tokenIdx = Number(payload.tokenIndex);
    if (isNaN(tokenIdx) || tokenIdx < 0 || tokenIdx >= myTokens.length) {
      return { ok: false, error: "Invalid token", code: "INVALID_ACTION" };
    }

    const diceVal = state.dice.value ?? 1;
    const result  = applyMove(myTokens[tokenIdx], colour, diceVal);
    if (!result)  return { ok: false, error: "Illegal move (overshoot or can't move)", code: "INVALID_ACTION" };

    let newTokens = myTokens.map((t, i) => i === tokenIdx ? result : t);
    let events: ActionResult<LudoState>["events"] = [{ eventType: "token_moved", payload: { userId, tokenIndex: tokenIdx, to: result } }];

    // Capture: check if result lands on track (not safe, not column/finished)
    if (result.pos === "track" && !isSafe(colour, result.index)) {
      let newAllTokens = { ...state.tokens, [userId]: newTokens };
      for (const [uid, uTokens] of Object.entries(newAllTokens)) {
        if (uid === userId) continue;
        const uColour = state.colourByUser[uid];
        // Can only capture single tokens (stack of 2+ own = block, don't capture)
        const onSquare = uTokens.filter(t => t.pos === "track" && t.index === result.index);
        const ownOnSquare = newTokens.filter(t => t.pos === "track" && t.index === result.index);
        if (onSquare.length === 1 && ownOnSquare.length <= 1) {
          // Send to home
          const captured = uTokens.map(t => t.pos === "track" && t.index === result.index ? { pos: "home" as const, index: 0 } : t);
          newAllTokens = { ...newAllTokens, [uid]: captured };
          events.push({ eventType: "capture", payload: { by: userId, captured: uid } });
        }
      }
      newTokens = newAllTokens[userId];
      const stateWithCaptures: LudoState = {
        ...state,
        tokens: newAllTokens,
      };

      const finished   = newTokens.filter(t => t.pos === "finished").length;
      const grantExtra = diceVal === 6;
      const newState: LudoState = {
        ...stateWithCaptures,
        tokens:       { ...stateWithCaptures.tokens, [userId]: newTokens },
        dice:         { sixStreak: grantExtra ? state.dice.sixStreak : 0 },
        awaitingMove: false,
        currentIdx:   grantExtra ? state.currentIdx : nextIdx(state),
        turnDeadline: newDeadline(),
      };

      if (finished === 4) {
        newState.phase = "done";
        const results = computeLudoResults(newState, players);
        return { ok: true, newState, status: "completed", events: [...events, { eventType: "game_completed", payload: { winner: userId } }], results };
      }
      return { ok: true, newState, status: "in_progress", events };
    }

    const grantExtra = diceVal === 6;
    const allTokens  = { ...state.tokens, [userId]: newTokens };
    const finished   = newTokens.filter(t => t.pos === "finished").length;

    const newState: LudoState = {
      ...state,
      tokens:       allTokens,
      dice:         { sixStreak: grantExtra ? state.dice.sixStreak : 0 },
      awaitingMove: false,
      currentIdx:   grantExtra ? state.currentIdx : nextIdx(state),
      turnDeadline: newDeadline(),
    };

    if (finished === 4) {
      newState.phase = "done";
      const results = computeLudoResults(newState, players);
      return { ok: true, newState, status: "completed", events: [...events, { eventType: "game_completed", payload: { winner: userId } }], results };
    }
    return { ok: true, newState, status: "in_progress", events };
  },

  isComplete(state) { return state.phase === "done"; },
  computeResults:  computeLudoResults,
};

registerGame(ludo);
export default ludo;
