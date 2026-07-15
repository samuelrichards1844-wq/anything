import { GameDefinition, GamePlayer, GameAction, ActionResult, ActionError, PlayerResult } from "../types";
import { registerGame } from "../registry";
import { isValidWord, validateGridPath, generateBoggleBoard } from "../word-utils";
import {
  WordGameState, buildInitialState, wordGameProcessAction,
  wordGameComputeResults, sanitizeWordGameState, DURATION_MS,
} from "./word-common";

interface WordGridState extends WordGameState {
  material: { kind: "word_grid"; board: string[] };
}

const wordGrid: GameDefinition<WordGridState> = {
  id:         "word_grid",
  minPlayers: 2,
  maxPlayers: 4,

  initialState(players, config, setup) {
    const material = (setup?.[0] as { kind: "word_grid"; board: string[] } | undefined) ?? {
      kind:  "word_grid",
      board: generateBoggleBoard("default-seed"),
    };
    const durationMs = config.durationSeconds
      ? (config.durationSeconds as number) * 1000
      : DURATION_MS.word_grid;
    return buildInitialState(
      players,
      durationMs,
      material as Record<string, unknown>
    ) as WordGridState;
  },

  async asyncValidate(state, action) {
    if (action.type !== "submit_word") return { ok: true };
    const word  = String(action.payload.word ?? "").trim();
    const path  = action.payload.path as number[] | undefined;
    if (!word || word.length < 3) return { ok: false, reason: "Word too short" };

    const board = (state.material as { board?: string[] }).board ?? [];
    if (!path || !validateGridPath(board, path, word)) {
      return { ok: false, reason: "not on the board" };
    }

    const valid = await isValidWord(word.replace("QU", "QU")); // QU → look up as is
    if (!valid) return { ok: false, reason: "not a word" };

    return { ok: true };
  },

  processAction(state, action, players): ActionResult<WordGridState> | ActionError {
    return wordGameProcessAction(
      state,
      action,
      players,
      (word, payload, st) => {
        const path  = payload.path as number[] | undefined;
        const board = (st.material as { board?: string[] }).board ?? [];
        if (!path || !validateGridPath(board, path, word)) {
          return { ok: false, error: "not on the board" };
        }
        return { ok: true };
      }
    ) as ActionResult<WordGridState> | ActionError;
  },

  isComplete(state) { return state.phase === "done"; },
  computeResults(state, players): PlayerResult[] { return wordGameComputeResults(state, players); },
  sanitizeStateForClient(state, viewerUserId) { return sanitizeWordGameState(state, viewerUserId) as WordGridState; },
};

registerGame(wordGrid);
export default wordGrid;
