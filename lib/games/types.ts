export type PlayerId = string;

export interface GamePlayer {
  userId:    PlayerId;
  name:      string;
  avatarUrl: string | null;
  joinedAt:  string;
  status:    "joined" | "ready" | "left";
}

export interface GameAction {
  type:      string;
  userId:    PlayerId;
  payload:   Record<string, unknown>;
  timestamp: string;
}

export interface PlayerResult {
  userId:  PlayerId;
  score:   number;
  rank:    number;
  details: Record<string, unknown>;
}

export interface ActionResult<TState> {
  ok:       true;
  newState: TState;
  status:   "open" | "locked" | "in_progress" | "completed" | "cancelled" | "expired";
  events:   Array<{ eventType: string; payload: Record<string, unknown> }>;
  results?: PlayerResult[];
}

export interface ActionError {
  ok:    false;
  error: string;
  code:  "INVALID_ACTION" | "NOT_YOUR_TURN" | "GAME_OVER" | "CONCURRENT_WRITE";
}

export interface GameDefinition<TState = Record<string, unknown>> {
  id:         string;
  minPlayers: number;
  maxPlayers: number;

  initialState(
    players:  GamePlayer[],
    config:   Record<string, unknown>,
    setup?:   unknown[]
  ): TState;

  processAction(
    state:   TState,
    action:  GameAction,
    players: GamePlayer[]
  ): ActionResult<TState> | ActionError;

  isComplete(state: TState): boolean;

  computeResults(state: TState, players: GamePlayer[]): PlayerResult[];

  // Optional: async validation run by kernel BEFORE processAction.
  // Used by word games for dictionary lookups. Trivia is unaffected (no asyncValidate).
  asyncValidate?(
    state:   TState,
    action:  GameAction,
    players: GamePlayer[]
  ): Promise<{ ok: true } | { ok: false; reason: string }>;

  // Optional: strip opponent data before sending state to a specific viewer.
  sanitizeStateForClient?(state: TState, viewerUserId: string): TState;
}
