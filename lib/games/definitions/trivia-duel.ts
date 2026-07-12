import { GameDefinition, GamePlayer, GameAction, ActionResult, ActionError, PlayerResult } from "../types";
import { registerGame } from "../registry";

const QUESTIONS_PER_GAME = 7;
const SECONDS_PER_QUESTION = 15;

interface TriviaQuestion {
  id:           string;
  question:     string;
  options:      string[];
  correctIndex: number;
  category:     string;
}

interface PlayerAnswers {
  [questionIndex: number]: {
    answerIndex: number;
    answeredAt:  number; // ms since game start
    isCorrect:   boolean;
  };
}

interface TriviaState {
  questions:       TriviaQuestion[];
  currentQuestion: number;
  questionStartMs: number;
  playerAnswers:   Record<string, PlayerAnswers>; // userId → answers
  scores:          Record<string, number>;
  phase:           "waiting" | "playing" | "finished";
}

function computeScore(isCorrect: boolean, elapsedMs: number): number {
  if (!isCorrect) return 0;
  const limitMs = SECONDS_PER_QUESTION * 1000;
  const speedBonus = Math.max(0, 1 - elapsedMs / limitMs);
  return Math.round(100 + speedBonus * 50);
}

const triviaDuel: GameDefinition<TriviaState> = {
  id:         "trivia_duel",
  minPlayers: 2,
  maxPlayers: 4,

  initialState(players, _config, questions = []) {
    const scores: Record<string, number> = {};
    const playerAnswers: Record<string, PlayerAnswers> = {};
    for (const p of players) {
      scores[p.userId]        = 0;
      playerAnswers[p.userId] = {};
    }
    return {
      questions:       questions as TriviaQuestion[],
      currentQuestion: 0,
      questionStartMs: Date.now(),
      playerAnswers,
      scores,
      phase: questions.length > 0 ? "playing" : "waiting",
    };
  },

  processAction(state, action, players): ActionResult<TriviaState> | ActionError {
    const { type, userId, payload, timestamp } = action;

    if (state.phase === "waiting") {
      return { ok: false, error: "Game not yet started", code: "INVALID_ACTION" };
    }
    if (state.phase === "finished") {
      return { ok: false, error: "Game is already over", code: "GAME_OVER" };
    }

    if (type !== "answer") {
      return { ok: false, error: `Unknown action: ${type}`, code: "INVALID_ACTION" };
    }

    const answerIndex = Number(payload.answerIndex);
    // -1 is a valid "timeout / no answer" (scores 0)
    if (isNaN(answerIndex) || answerIndex < -1 || answerIndex > 3) {
      return { ok: false, error: "Invalid answer index", code: "INVALID_ACTION" };
    }

    const qIdx = state.currentQuestion;
    if (qIdx >= state.questions.length) {
      return { ok: false, error: "No current question", code: "INVALID_ACTION" };
    }

    // Already answered this question
    if (state.playerAnswers[userId]?.[qIdx] !== undefined) {
      return { ok: false, error: "Already answered this question", code: "INVALID_ACTION" };
    }

    const q        = state.questions[qIdx];
    const isCorrect = answerIndex === q.correctIndex;
    const elapsedMs = new Date(timestamp).getTime() - state.questionStartMs;
    const earned    = computeScore(isCorrect, elapsedMs);

    const newState: TriviaState = {
      ...state,
      scores: {
        ...state.scores,
        [userId]: (state.scores[userId] ?? 0) + earned,
      },
      playerAnswers: {
        ...state.playerAnswers,
        [userId]: {
          ...state.playerAnswers[userId],
          [qIdx]: { answerIndex, answeredAt: elapsedMs, isCorrect },
        },
      },
    };

    const events: ActionResult<TriviaState>["events"] = [
      {
        eventType: "answer_submitted",
        payload:   { userId, questionIndex: qIdx, isCorrect, pointsEarned: earned },
      },
    ];

    // Check if all active players have answered this question
    const activePlayers = players.filter(p => p.status !== "left");
    const allAnswered    = activePlayers.every(
      p => newState.playerAnswers[p.userId]?.[qIdx] !== undefined
    );

    if (allAnswered) {
      const isLastQuestion = qIdx + 1 >= newState.questions.length;

      if (isLastQuestion) {
        // Game over
        const results = triviaDuel.computeResults(newState, players);
        events.push({ eventType: "game_completed", payload: { results } });

        return {
          ok:       true,
          newState: { ...newState, phase: "finished" },
          status:   "completed",
          events,
          results,
        };
      } else {
        // Advance to next question
        events.push({
          eventType: "question_advanced",
          payload:   { from: qIdx, to: qIdx + 1 },
        });
        return {
          ok:       true,
          newState: {
            ...newState,
            currentQuestion: qIdx + 1,
            questionStartMs: Date.now(),
          },
          status: "in_progress",
          events,
        };
      }
    }

    return {
      ok:       true,
      newState,
      status:   "in_progress",
      events,
    };
  },

  isComplete(state) {
    return state.phase === "finished";
  },

  computeResults(state, players): PlayerResult[] {
    const activePlayers = players.filter(p => p.status !== "left");

    const sorted = [...activePlayers].sort(
      (a, b) => (state.scores[b.userId] ?? 0) - (state.scores[a.userId] ?? 0)
    );

    return sorted.map((p, i) => ({
      userId:  p.userId,
      score:   state.scores[p.userId] ?? 0,
      rank:    i + 1,
      details: {
        answers:        state.playerAnswers[p.userId] ?? {},
        questionsTotal: state.questions.length,
      },
    }));
  },
};

registerGame(triviaDuel);

export default triviaDuel;
export { QUESTIONS_PER_GAME, SECONDS_PER_QUESTION };
export type { TriviaState, TriviaQuestion };
