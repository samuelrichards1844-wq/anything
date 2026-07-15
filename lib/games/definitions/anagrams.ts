import { GameDefinition, GamePlayer, GameAction, ActionResult, ActionError, PlayerResult } from "../types";
import { registerGame } from "../registry";
import { isValidWord, usesOnlyAvailableLetters } from "../word-utils";
import {
  WordGameState, buildInitialState, wordGameProcessAction,
  wordGameComputeResults, sanitizeWordGameState, DURATION_MS,
} from "./word-common";

interface AnagramsState extends WordGameState {
  material: { kind: "anagram"; letters: string[] };
}

type AnagramRoundsSetup = { kind: "anagram_rounds"; allMaterials: { kind: "anagram"; letters: string[] }[]; totalRounds: number };
type AnagramSetup      = { kind: "anagram"; letters: string[] };

const anagrams: GameDefinition<AnagramsState> = {
  id:         "anagrams",
  minPlayers: 2,
  maxPlayers: 99,

  initialState(players, config, setup) {
    const s = setup?.[0] as AnagramRoundsSetup | AnagramSetup | undefined;

    let allMaterials: Record<string, unknown>[];
    let totalRounds:  number;

    if (s?.kind === "anagram_rounds") {
      allMaterials = s.allMaterials as Record<string, unknown>[];
      totalRounds  = s.totalRounds;
    } else {
      const single = (s as AnagramSetup | undefined) ?? { kind: "anagram", letters: ["A","N","G","R","A","M","S"] };
      allMaterials = [single as Record<string, unknown>];
      totalRounds  = 1;
    }

    const durationMs = config.durationSeconds
      ? (config.durationSeconds as number) * 1000
      : DURATION_MS.anagrams;

    return buildInitialState(players, durationMs, allMaterials, totalRounds) as AnagramsState;
  },

  async asyncValidate(state, action) {
    if (action.type !== "submit_word") return { ok: true };
    if (state.phase === "round_summary") return { ok: false, reason: "Round summary in progress" };

    const word    = String(action.payload.word ?? "").trim();
    const letters = (state.material as { letters?: string[] }).letters ?? [];

    if (word.length < 3)                           return { ok: false, reason: "Word too short" };
    if (!usesOnlyAvailableLetters(word, letters))  return { ok: false, reason: "not on the board" };

    const valid = await isValidWord(word);
    if (!valid) return { ok: false, reason: "not a word" };

    return { ok: true };
  },

  processAction(state, action, players): ActionResult<AnagramsState> | ActionError {
    return wordGameProcessAction(
      state,
      action,
      players,
      (word, _payload, st) => {
        const letters = (st.material as { letters?: string[] }).letters ?? [];
        if (!usesOnlyAvailableLetters(word, letters)) return { ok: false, error: "not on the board" };
        return { ok: true };
      }
    ) as ActionResult<AnagramsState> | ActionError;
  },

  isComplete(state) { return state.phase === "done"; },
  computeResults(state, players): PlayerResult[] { return wordGameComputeResults(state, players); },
  sanitizeStateForClient(state, viewerUserId) { return sanitizeWordGameState(state, viewerUserId) as AnagramsState; },
};

registerGame(anagrams);
export default anagrams;
