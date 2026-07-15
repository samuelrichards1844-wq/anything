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

type WordGridRoundsSetup = { kind: "word_grid_rounds"; allMaterials: { kind: "word_grid"; board: string[] }[]; totalRounds: number };
type WordGridSetup       = { kind: "word_grid"; board: string[] };

const wordGrid: GameDefinition<WordGridState> = {
  id:         "word_grid",
  minPlayers: 2,
  maxPlayers: 99,

  initialState(players, config, setup) {
    const s = setup?.[0] as WordGridRoundsSetup | WordGridSetup | undefined;

    let allMaterials: Record<string, unknown>[];
    let totalRounds:  number;

    if (s?.kind === "word_grid_rounds") {
      allMaterials = s.allMaterials as Record<string, unknown>[];
      totalRounds  = s.totalRounds;
    } else {
      const single = (s as WordGridSetup | undefined) ?? { kind: "word_grid", board: generateBoggleBoard("default-seed") };
      allMaterials = [single as Record<string, unknown>];
      totalRounds  = 1;
    }

    const durationMs = config.durationSeconds
      ? (config.durationSeconds as number) * 1000
      : DURATION_MS.word_grid;

    return buildInitialState(players, durationMs, allMaterials, totalRounds) as WordGridState;
  },

  async asyncValidate(state, action) {
    if (action.type !== "submit_word") return { ok: true };
    if (state.phase === "round_summary") return { ok: false, reason: "Round summary in progress" };

    const word  = String(action.payload.word ?? "").trim();
    const path  = action.payload.path as number[] | undefined;
    const board = (state.material as { board?: string[] }).board ?? [];

    if (!word || word.length < 3)                        return { ok: false, reason: "Word too short" };
    if (!path || !validateGridPath(board, path, word))   return { ok: false, reason: "not on the board" };

    const valid = await isValidWord(word.replace("QU", "QU"));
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
        if (!path || !validateGridPath(board, path, word)) return { ok: false, error: "not on the board" };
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
