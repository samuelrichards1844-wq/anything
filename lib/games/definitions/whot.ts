import { GameDefinition, GamePlayer, GameAction, ActionResult, ActionError, PlayerResult } from "../types";
import { registerGame } from "../registry";
import { WhotCard, Shape, buildDeck, seededShuffle, cardValue, canPlay } from "./whot-deck";

const HAND_SIZE     = 5;
const TURN_MS       = 30_000;
const MAX_TIMEOUTS  = 3;

export interface WhotState {
  phase:         "playing" | "done";
  hands:         Record<string, WhotCard[]>;
  market:        WhotCard[];
  pile:          WhotCard[];
  calledShape?:  Shape;
  turnOrder:     string[];
  currentIdx:    number;
  pendingPick:   number;
  turnDeadline:  string;
  timeouts:      Record<string, number>;
  forfeited:     Record<string, true>;
  lastEvent?:    string;
}

function nextIdx(state: WhotState): number {
  const n = state.turnOrder.length;
  for (let i = 1; i <= n; i++) {
    const idx  = (state.currentIdx + i) % n;
    const uid  = state.turnOrder[idx];
    if (!state.forfeited[uid]) return idx;
  }
  return (state.currentIdx + 1) % n;
}

function newDeadline(): string {
  return new Date(Date.now() + TURN_MS).toISOString();
}

function reshuffleIfNeeded(state: WhotState): WhotState {
  if (state.market.length > 0) return state;
  if (state.pile.length <= 1)  return state;
  const top        = state.pile[state.pile.length - 1];
  const newMarket  = state.pile.slice(0, state.pile.length - 1);
  return { ...state, pile: [top], market: newMarket };
}

function drawFrom(market: WhotCard[], count: number): { drawn: WhotCard[]; newMarket: WhotCard[] } {
  const take      = Math.min(count, market.length);
  const drawn     = market.slice(0, take);
  const newMarket = market.slice(take);
  return { drawn, newMarket };
}

function checkWinner(state: WhotState, players: GamePlayer[]): WhotState & { winner?: string } {
  for (const uid of state.turnOrder) {
    if (!state.forfeited[uid] && state.hands[uid].length === 0) {
      return { ...state, winner: uid };
    }
  }
  return state as WhotState & { winner?: string };
}

function computeWhotResults(state: WhotState, players: GamePlayer[]): PlayerResult[] {
  const active = players.filter(p => !state.forfeited[p.userId]);

  const sorted = [...active].sort((a, b) => {
    const ha = state.hands[a.userId] ?? [];
    const hb = state.hands[b.userId] ?? [];
    if (ha.length !== hb.length) return ha.length - hb.length;
    const va = ha.reduce((s, c) => s + cardValue(c), 0);
    const vb = hb.reduce((s, c) => s + cardValue(c), 0);
    return va - vb;
  });

  return sorted.map((p, i) => ({
    userId:  p.userId,
    score:   Math.max(0, 100 - (state.hands[p.userId] ?? []).reduce((s, c) => s + cardValue(c), 0)),
    rank:    i + 1,
    details: {
      cardsLeft: (state.hands[p.userId] ?? []).length,
      handValue: (state.hands[p.userId] ?? []).reduce((s, c) => s + cardValue(c), 0),
    },
  }));
}

function applyForfeit(state: WhotState, userId: string, players: GamePlayer[]): ActionResult<WhotState> {
  const newForfeited = { ...state.forfeited, [userId]: true as const };
  const remaining    = state.turnOrder.filter(uid => !newForfeited[uid]);

  if (remaining.length <= 1) {
    const finalState: WhotState = { ...state, phase: "done", forfeited: newForfeited };
    return {
      ok: true, newState: finalState, status: "completed",
      events:  [{ eventType: "game_completed", payload: { reason: "forfeit" } }],
      results: computeWhotResults(finalState, players),
    };
  }

  const newIdx = nextIdx({ ...state, forfeited: newForfeited });
  const newState: WhotState = {
    ...state,
    forfeited:    newForfeited,
    currentIdx:   newIdx,
    turnDeadline: newDeadline(),
  };
  return { ok: true, newState, status: "in_progress", events: [{ eventType: "player_forfeited", payload: { userId } }] };
}

const whot: GameDefinition<WhotState> = {
  id:         "whot",
  minPlayers: 2,
  maxPlayers: 4,

  initialState(players, config, setup) {
    const seed     = (setup?.[0] as string | undefined) ?? "whot-default";
    const deck     = seededShuffle(buildDeck(), seed);
    const order    = players.map(p => p.userId);

    const hands: Record<string, WhotCard[]> = {};
    let   di = 0;
    for (const p of players) {
      hands[p.userId] = deck.slice(di, di + HAND_SIZE);
      di += HAND_SIZE;
    }

    // Market is the rest; find a non-20 for the pile top
    let market = deck.slice(di);
    let pileTop: WhotCard | undefined;
    for (let i = 0; i < market.length; i++) {
      if (market[i].number !== 20) {
        pileTop  = market[i];
        market   = [...market.slice(0, i), ...market.slice(i + 1)];
        break;
      }
    }
    if (!pileTop) { pileTop = market.shift()!; }

    return {
      phase:        "playing",
      hands,
      market,
      pile:         [pileTop],
      turnOrder:    order,
      currentIdx:   0,
      pendingPick:  0,
      turnDeadline: newDeadline(),
      timeouts:     Object.fromEntries(order.map(uid => [uid, 0])),
      forfeited:    {},
    };
  },

  processAction(state, action, players): ActionResult<WhotState> | ActionError {
    const { type, userId, payload } = action;

    if (state.phase === "done") return { ok: false, error: "Game over", code: "GAME_OVER" };

    if (type === "forfeit") return applyForfeit(state, userId, players);

    if (type === "tick") {
      const now = new Date().toISOString();
      if (now < state.turnDeadline) return { ok: true, newState: state, status: "in_progress", events: [] };

      // Timeout for current player
      const currentUid = state.turnOrder[state.currentIdx];
      const newTimeouts = { ...state.timeouts, [currentUid]: (state.timeouts[currentUid] ?? 0) + 1 };

      if ((newTimeouts[currentUid] ?? 0) >= MAX_TIMEOUTS) {
        return applyForfeit({ ...state, timeouts: newTimeouts }, currentUid, players);
      }

      // Auto-play: draw (or satisfy pendingPick)
      const drawCount = state.pendingPick > 0 ? state.pendingPick : 1;
      let st = reshuffleIfNeeded({ ...state, timeouts: newTimeouts });
      const { drawn, newMarket } = drawFrom(st.market, drawCount);
      const newHand = [...(st.hands[currentUid] ?? []), ...drawn];
      st = {
        ...st,
        hands:        { ...st.hands, [currentUid]: newHand },
        market:       newMarket,
        pendingPick:  0,
        currentIdx:   nextIdx(st),
        turnDeadline: newDeadline(),
      };
      return { ok: true, newState: st, status: "in_progress", events: [{ eventType: "auto_draw", payload: { userId: currentUid, count: drawn.length } }] };
    }

    // Validate it's your turn
    if (state.turnOrder[state.currentIdx] !== userId) {
      return { ok: false, error: "Not your turn", code: "NOT_YOUR_TURN" };
    }

    const hand = state.hands[userId] ?? [];
    const pile = state.pile;
    const topCard = pile[pile.length - 1];

    if (type === "draw") {
      if (state.pendingPick > 0) {
        // Must draw the accumulated total
        let st = reshuffleIfNeeded(state);
        const { drawn, newMarket } = drawFrom(st.market, state.pendingPick);
        const newHand = [...hand, ...drawn];
        st = {
          ...st,
          hands:        { ...st.hands, [userId]: newHand },
          market:       newMarket,
          pendingPick:  0,
          currentIdx:   nextIdx(st),
          turnDeadline: newDeadline(),
        };
        return { ok: true, newState: st, status: "in_progress", events: [{ eventType: "drew_cards", payload: { userId, count: drawn.length } }] };
      }

      // Normal draw one card; end turn
      let st = reshuffleIfNeeded(state);
      if (st.market.length === 0) {
        // No cards left — just pass
        st = { ...st, currentIdx: nextIdx(st), turnDeadline: newDeadline() };
        return { ok: true, newState: st, status: "in_progress", events: [{ eventType: "no_cards_left", payload: { userId } }] };
      }
      const { drawn, newMarket } = drawFrom(st.market, 1);
      const newHand = [...hand, ...drawn];
      st = {
        ...st,
        hands:        { ...st.hands, [userId]: newHand },
        market:       newMarket,
        currentIdx:   nextIdx(st),
        turnDeadline: newDeadline(),
      };
      return { ok: true, newState: st, status: "in_progress", events: [{ eventType: "drew_cards", payload: { userId, count: 1 } }] };
    }

    if (type !== "play_card") {
      return { ok: false, error: `Unknown action: ${type}`, code: "INVALID_ACTION" };
    }

    const cardIdx = Number(payload.cardIndex);
    if (isNaN(cardIdx) || cardIdx < 0 || cardIdx >= hand.length) {
      return { ok: false, error: "Invalid card index", code: "INVALID_ACTION" };
    }

    const card = hand[cardIdx];

    // If pendingPick: can only stack same pick-card or draw
    if (state.pendingPick > 0) {
      const isStack = (card.number === 2 && topCard.number === 2) ||
                      (card.number === 5 && topCard.number === 5);
      if (!isStack) {
        return { ok: false, error: "Must stack a pick card or draw", code: "INVALID_ACTION" };
      }
    }

    if (!canPlay(card, topCard, state.calledShape ?? null)) {
      return { ok: false, error: "Card cannot be played here", code: "INVALID_ACTION" };
    }

    // Whot 20: need callShape
    if (card.number === 20) {
      const cs = payload.callShape as Shape | undefined;
      if (!cs || !["circle","triangle","cross","square","star"].includes(cs)) {
        return { ok: false, error: "Must call a shape when playing Whot 20", code: "INVALID_ACTION" };
      }
    }

    const newHand   = hand.filter((_, i) => i !== cardIdx);
    const newPile   = [...pile, card];
    let   newState: WhotState = {
      ...state,
      hands:       { ...state.hands, [userId]: newHand },
      pile:        newPile,
      calledShape: card.number === 20 ? (payload.callShape as Shape) : undefined,
      pendingPick: 0,
      turnDeadline: newDeadline(),
    };
    let events: ActionResult<WhotState>["events"] = [{ eventType: "card_played", payload: { userId, card } }];

    if (newHand.length === 1) {
      events.push({ eventType: "last_card", payload: { userId } });
    }

    // Win condition
    if (newHand.length === 0) {
      newState = { ...newState, phase: "done" };
      const results = computeWhotResults(newState, players);
      return {
        ok: true, newState, status: "completed",
        events: [...events, { eventType: "game_completed", payload: { winner: userId } }],
        results,
      };
    }

    // Special effects
    if (card.number === 1) {
      // Hold On — same player goes again
      newState = { ...newState, currentIdx: state.currentIdx, turnDeadline: newDeadline() };
    } else if (card.number === 2) {
      newState = { ...newState, pendingPick: state.pendingPick + 2, currentIdx: nextIdx(newState) };
      events.push({ eventType: "pick_two", payload: { total: newState.pendingPick } });
    } else if (card.number === 5) {
      newState = { ...newState, pendingPick: state.pendingPick + 3, currentIdx: nextIdx(newState) };
      events.push({ eventType: "pick_three", payload: { total: newState.pendingPick } });
    } else if (card.number === 8) {
      // Suspension — skip next player
      const skipIdx   = nextIdx(newState);
      const afterSkip = { ...newState, currentIdx: skipIdx };
      newState = { ...newState, currentIdx: nextIdx(afterSkip) };
      events.push({ eventType: "suspension", payload: { skipped: state.turnOrder[skipIdx] } });
    } else if (card.number === 14) {
      // General Market — all others draw 1
      let st = reshuffleIfNeeded(newState);
      for (const uid of st.turnOrder) {
        if (uid === userId || st.forfeited[uid]) continue;
        const res = drawFrom(st.market, 1);
        st = {
          ...st,
          hands:  { ...st.hands, [uid]: [...(st.hands[uid] ?? []), ...res.drawn] },
          market: res.newMarket,
        };
        st = reshuffleIfNeeded(st);
      }
      newState = { ...st, currentIdx: nextIdx(newState) };
      events.push({ eventType: "general_market", payload: {} });
    } else {
      newState = { ...newState, currentIdx: nextIdx(newState) };
    }

    return { ok: true, newState, status: "in_progress", events };
  },

  isComplete(state) { return state.phase === "done"; },
  computeResults: computeWhotResults,

  sanitizeStateForClient(state, viewerUserId) {
    const sanitizedHands: Record<string, WhotCard[]> = {};
    for (const uid of Object.keys(state.hands)) {
      sanitizedHands[uid] = uid === viewerUserId ? state.hands[uid] : [];
    }
    const cardCounts: Record<string, number> = {};
    for (const uid of Object.keys(state.hands)) {
      cardCounts[uid] = state.hands[uid].length;
    }
    return { ...state, hands: sanitizedHands, cardCounts } as WhotState;
  },
};

registerGame(whot);
export default whot;
