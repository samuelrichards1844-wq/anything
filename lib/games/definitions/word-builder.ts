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

type WordBuilderRoundsSetup = { kind: "word_builder_rounds"; allMaterials: { kind: "word_builder"; tiles: string[] }[]; totalRounds: number };
type WordBuilderSetup       = { kind: "word_builder"; tiles: string[] };

const wordBuilder: GameDefinition<WordBuilderState> = {
  id:         "word_builder",
  minPlayers: 2,
  maxPlayers: 99,

  initialState(players, config, setup) {
    const s = setup?.[0] as WordBuilderRoundsSetup | WordBuilderSetup | undefined;

    let allMaterials: Record<string, unknown>[];
    let totalRounds:  number;

    if (s?.kind === "word_builder_rounds") {
      allMaterials = s.allMaterials as Record<string, unknown>[];
      totalRounds  = s.totalRounds;
    } else {
      const single = (s as WordBuilderSetup | undefined) ?? { kind: "word_builder", tiles: generateTileSet("default-seed").tiles };
      allMaterials = [single as Record<string, unknown>];
      totalRounds  = 1;
    }

    const durationMs = config.durationSeconds
      ? (config.durationSeconds as number) * 1000
      : DURATION_MS.word_builder;

    return buildInitialState(players, durationMs, allMaterials, totalRounds) as WordBuilderState;
  },

  async asyncValidate(state, action) {
    if (action.type !== "submit_word") return { ok: true };
    if (state.phase === "round_summary") return { ok: false, reason: "Round summary in progress" };

    const word  = String(action.payload.word ?? "").trim();
    const tiles = (state.material as { tiles?: string[] }).tiles ?? [];

    if (word.length < 3)           return { ok: false, reason: "Word too short" };
    if (!canBuildWord(word, tiles)) return { ok: false, reason: "not on the board" };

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
        if (!canBuildWord(word, tiles)) return { ok: false, error: "not on the board" };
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
