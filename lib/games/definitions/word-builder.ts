import { GameDefinition, GamePlayer, GameAction, ActionResult, ActionError, PlayerResult } from "../types";
import { registerGame } from "../registry";
import { isValidWord, canBuildWord, generateTileSet } from "../word-utils";
import {
  WordGameState, buildInitialState, wordGameProcessAction,
  wordGameComputeResults, sanitizeWordGameState, DURATION_MS,
} from "./word-common";

interface WordBuilderState extends WordGameState {
  material: { kind: "word_builder"; tiles: string[] };
}

const wordBuilder: GameDefinition<WordBuilderState> = {
  id:         "word_builder",
  minPlayers: 2,
  maxPlayers: 4,

  initialState(players, config, setup) {
    const material = (setup?.[0] as { kind: "word_builder"; tiles: string[] } | undefined) ?? {
      kind:  "word_builder",
      tiles: generateTileSet("default-seed").tiles,
    };
    const durationMs = config.durationSeconds
      ? (config.durationSeconds as number) * 1000
      : DURATION_MS.word_builder;
    return buildInitialState(
      players,
      durationMs,
      material as Record<string, unknown>
    ) as WordBuilderState;
  },

  async asyncValidate(state, action) {
    if (action.type !== "submit_word") return { ok: true };
    const word = String(action.payload.word ?? "").trim();
    if (word.length < 3) return { ok: false, reason: "Word too short" };

    const tiles = (state.material as { tiles?: string[] }).tiles ?? [];
    if (!canBuildWord(word, tiles)) {
      return { ok: false, reason: "not on the board" };
    }

    const valid = await isValidWord(word);
    if (!valid) return { ok: false, reason: "not a word" };

    return { ok: true };
  },

  processAction(state, action, players): ActionResult<WordBuilderState> | ActionError {
    return wordGameProcessAction(
      state,
      action,
      players,
      (word, _payload, st) => {
        const tiles = (st.material as { tiles?: string[] }).tiles ?? [];
        if (!canBuildWord(word, tiles)) {
          return { ok: false, error: "not on the board" };
        }
        return { ok: true };
      }
    ) as ActionResult<WordBuilderState> | ActionError;
  },

  isComplete(state) { return state.phase === "done"; },
  computeResults(state, players): PlayerResult[] { return wordGameComputeResults(state, players); },
  sanitizeStateForClient(state, viewerUserId) { return sanitizeWordGameState(state, viewerUserId) as WordBuilderState; },
};

registerGame(wordBuilder);
export default wordBuilder;
