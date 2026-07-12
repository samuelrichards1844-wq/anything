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
    questions?: unknown[]
  ): TState;

  processAction(
    state:   TState,
    action:  GameAction,
    players: GamePlayer[]
  ): ActionResult<TState> | ActionError;

  isComplete(state: TState): boolean;

  computeResults(state: TState, players: GamePlayer[]): PlayerResult[];
}
