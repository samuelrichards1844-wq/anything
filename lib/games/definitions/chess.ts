import { Chess } from "chess.js";
import { GameDefinition, GamePlayer, GameAction, ActionResult, ActionError, PlayerResult } from "../types";
import { registerGame } from "../registry";

const CLOCK_MS      = 5 * 60 * 1000; // 5-minute clocks
const TURN_BUFFER   = 10_000;         // extra ms added to deadline so UI still shows clock
const MAX_TIMEOUTS  = 3;

export interface ChessState {
  phase:         "playing" | "done";
  fen:           string;
  colorByUser:   Record<string, "white" | "black">;
  clocks:        { white: number; black: number };   // ms remaining
  lastMoveAt:    string;                              // ISO
  moveHistory:   string[];                            // SAN
  result?:       { winner: "white" | "black" | "draw"; reason: string };
  forfeited?:    Record<string, true>;
  timeouts?:     Record<string, number>;
}

function colorOf(state: ChessState, userId: string): "white" | "black" | null {
  return state.colorByUser[userId] ?? null;
}

function activeColor(fen: string): "w" | "b" {
  return fen.split(" ")[1] as "w" | "b";
}

function clockKey(color: "white" | "black"): "white" | "black" { return color; }

function computeChessResults(state: ChessState, players: GamePlayer[]): PlayerResult[] {
  const r = state.result;
  const active = players.filter(p => p.status !== "left");
  if (!r) return active.map((p, i) => ({ userId: p.userId, score: 0, rank: i + 1, details: {} }));

  if (r.winner === "draw") {
    return active.map(p => ({
      userId:  p.userId,
      score:   50,
      rank:    1,
      details: { result: "draw", reason: r.reason, moves: state.moveHistory.length },
    }));
  }

  return active
    .sort((a, b) => {
      const aColor = state.colorByUser[a.userId];
      return aColor === r.winner ? -1 : 1;
    })
    .map((p, i) => ({
      userId:  p.userId,
      score:   i === 0 ? 100 : 0,
      rank:    i + 1,
      details: {
        result:    i === 0 ? "win" : "loss",
        reason:    r.reason,
        moves:     state.moveHistory.length,
        color:     state.colorByUser[p.userId],
      },
    }));
}

const chess: GameDefinition<ChessState> = {
  id:         "chess",
  minPlayers: 2,
  maxPlayers: 2,

  initialState(players) {
    const [p1, p2] = players;
    const flip     = Math.random() < 0.5;
    const colorByUser: Record<string, "white" | "black"> = {
      [p1.userId]: flip ? "white" : "black",
      [p2.userId]: flip ? "black" : "white",
    };
    const game = new Chess();
    return {
      phase:       "playing",
      fen:         game.fen(),
      colorByUser,
      clocks:      { white: CLOCK_MS, black: CLOCK_MS },
      lastMoveAt:  new Date().toISOString(),
      moveHistory: [],
      forfeited:   {},
      timeouts:    {},
    };
  },

  processAction(state, action, players): ActionResult<ChessState> | ActionError {
    const { type, userId, timestamp } = action;
    const payload = action.payload as Record<string, string>;

    if (state.phase === "done") {
      return { ok: false, error: "Game is over", code: "GAME_OVER" };
    }

    const myColor = colorOf(state, userId);
    if (!myColor) return { ok: false, error: "Not a player", code: "INVALID_ACTION" };

    // ── Forfeit ────────────────────────────────────────────────────
    if (type === "forfeit") {
      const winColor: "white" | "black" = myColor === "white" ? "black" : "white";
      const newState: ChessState = {
        ...state,
        phase:     "done",
        forfeited: { ...state.forfeited, [userId]: true },
        result:    { winner: winColor, reason: "forfeit" },
      };
      const results = computeChessResults(newState, players);
      return { ok: true, newState, status: "completed", events: [{ eventType: "game_completed", payload: { reason: "forfeit" } }], results };
    }

    // ── Tick (clock check) ─────────────────────────────────────────
    if (type === "tick") {
      const now          = new Date().toISOString();
      const elapsedMs    = new Date(now).getTime() - new Date(state.lastMoveAt).getTime();
      const active       = activeColor(state.fen) === "w" ? "white" : "black";
      const remaining    = state.clocks[active] - elapsedMs;

      if (remaining > 0) {
        return { ok: true, newState: state, status: "in_progress", events: [] };
      }

      // Out of time
      const winner: "white" | "black" = active === "white" ? "black" : "white";
      const newState: ChessState = {
        ...state,
        phase:  "done",
        clocks: { ...state.clocks, [active]: 0 },
        result: { winner, reason: "time" },
      };
      const results = computeChessResults(newState, players);
      return {
        ok: true, newState, status: "completed",
        events:  [{ eventType: "game_completed", payload: { reason: "time", winner } }],
        results,
      };
    }

    // ── Move ───────────────────────────────────────────────────────
    if (type !== "move") {
      return { ok: false, error: `Unknown action: ${type}`, code: "INVALID_ACTION" };
    }

    const active = activeColor(state.fen);
    if ((myColor === "white" && active !== "w") || (myColor === "black" && active !== "b")) {
      return { ok: false, error: "Not your turn", code: "NOT_YOUR_TURN" };
    }

    const game = new Chess(state.fen);
    let san: string;
    try {
      const moveResult = game.move({
        from:      payload.from,
        to:        payload.to,
        promotion: payload.promotion ?? "q",
      });
      if (!moveResult) throw new Error("illegal");
      san = moveResult.san;
    } catch {
      return { ok: false, error: "Illegal move", code: "INVALID_ACTION" };
    }

    const nowMs     = new Date(timestamp).getTime();
    const elapsed   = nowMs - new Date(state.lastMoveAt).getTime();
    const newClock  = Math.max(0, state.clocks[clockKey(myColor)] - elapsed);
    const newFen    = game.fen();

    // Check game-end conditions
    let result: ChessState["result"];
    let status: ActionResult<ChessState>["status"] = "in_progress";
    let events: ActionResult<ChessState>["events"] = [{ eventType: "move_made", payload: { san, from: payload.from, to: payload.to } }];

    if (game.isCheckmate()) {
      result = { winner: myColor, reason: "checkmate" };
      status = "completed";
      events.push({ eventType: "game_completed", payload: { reason: "checkmate", winner: myColor } });
    } else if (game.isDraw() || game.isStalemate() || game.isThreefoldRepetition() || game.isInsufficientMaterial()) {
      const reason = game.isStalemate() ? "stalemate"
        : game.isThreefoldRepetition()  ? "repetition"
        : game.isInsufficientMaterial() ? "insufficient_material"
        : "fifty_move";
      result = { winner: "draw", reason };
      status = "completed";
      events.push({ eventType: "game_completed", payload: { reason, winner: "draw" } });
    }

    const newState: ChessState = {
      ...state,
      fen:         newFen,
      clocks:      { ...state.clocks, [clockKey(myColor)]: newClock },
      lastMoveAt:  new Date(timestamp).toISOString(),
      moveHistory: [...state.moveHistory, san],
      phase:       status === "completed" ? "done" : "playing",
      result,
    };

    const results = status === "completed" ? computeChessResults(newState, players) : undefined;
    return { ok: true, newState, status, events, results };
  },

  isComplete(state) { return state.phase === "done"; },
  computeResults: computeChessResults,
};

registerGame(chess);
export default chess;
