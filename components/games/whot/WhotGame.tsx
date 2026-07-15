"use client";

import { useState, useEffect } from "react";
import type { ChallengeData } from "@/components/games/GameShell";
import type { WhotState } from "@/lib/games/definitions/whot";
import type { WhotCard, Shape } from "@/lib/games/definitions/whot-deck";
import { canPlay } from "@/lib/games/definitions/whot-deck";
import { WhotCardView, FaceDownCard } from "./WhotCard";

const SHAPE_NAMES: Shape[] = ["circle","triangle","cross","square","star"];
const SHAPE_LABEL: Record<Shape, string> = {
  circle: "Circle", triangle: "Triangle", cross: "Cross", square: "Square", star: "Star",
};
const SHAPE_COLOR: Record<Shape, string> = {
  circle: "#1A8FBF", triangle: "#22C55E", cross: "#EF4444", square: "#8B5CF6", star: "#D4A820",
};

interface Props {
  challenge: ChallengeData;
  myId:      string;
  onAction:  (type: string, payload?: Record<string, unknown>) => Promise<Record<string, unknown>>;
}

export default function WhotGame({ challenge, myId, onAction }: Props) {
  const state       = challenge.game_state as unknown as WhotState & { cardCounts?: Record<string, number> };
  const phase       = state?.phase ?? "playing";
  const pile        = state?.pile ?? [];
  const topCard     = pile[pile.length - 1];
  const calledShape = state?.calledShape;
  const myHand      = state?.hands?.[myId] ?? [];
  const marketCount = state?.market?.length ?? 0;
  const pendingPick = state?.pendingPick ?? 0;
  const turnOrder   = state?.turnOrder ?? [];
  const currentIdx  = state?.currentIdx ?? 0;
  const isMyTurn    = turnOrder[currentIdx] === myId;
  const cardCounts  = (state as unknown as Record<string, unknown>)?.cardCounts as Record<string, number> | undefined;

  const [selected,     setSelected]     = useState<number | null>(null);
  const [callSheet,    setCallSheet]     = useState(false);
  const [submitting,   setSubmitting]    = useState(false);
  const [lastEvent,    setLastEvent]     = useState<string | null>(null);

  const activePlayers = challenge.players.filter(p => p.status !== "left");

  useEffect(() => {
    setSelected(null);
    setCallSheet(false);
  }, [currentIdx, turnOrder]);

  function isPlayable(card: WhotCard): boolean {
    if (!isMyTurn) return false;
    if (pendingPick > 0) return card.number === 2 || card.number === 5 || card.number === 20;
    return topCard ? canPlay(card, topCard, calledShape ?? null) : true;
  }

  async function handlePlayCard(idx: number) {
    const card = myHand[idx];
    if (!card || !isPlayable(card) || submitting) return;

    if (card.number === 20) {
      setSelected(idx);
      setCallSheet(true);
      return;
    }

    setSubmitting(true);
    await onAction("play_card", { cardIndex: idx });
    setSubmitting(false);
    setSelected(null);
  }

  async function handleCallShape(shape: Shape) {
    if (selected === null || submitting) return;
    setCallSheet(false);
    setSubmitting(true);
    await onAction("play_card", { cardIndex: selected, callShape: shape });
    setSubmitting(false);
    setSelected(null);
  }

  async function handleDraw() {
    if (!isMyTurn || submitting) return;
    setSubmitting(true);
    await onAction("draw");
    setSubmitting(false);
  }

  if (phase === "done" || challenge.status === "completed") {
    const sorted = [...activePlayers].sort((a, b) => {
      const ha = (state?.hands?.[a.user_id] ?? []).length;
      const hb = (state?.hands?.[b.user_id] ?? []).length;
      return ha - hb;
    });
    const winner = sorted[0];
    return (
      <div style={{ padding: "32px 20px", maxWidth: 440, margin: "0 auto", textAlign: "center" }}>
        <div style={{ fontSize: 52, marginBottom: 10 }}>🃏</div>
        <div style={{ fontSize: 20, fontWeight: 800, color: "var(--text-primary)", marginBottom: 4 }}>
          {winner?.user_id === myId ? "You win!" : `${winner?.name?.split(" ")[0] ?? "Someone"} wins!`}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 20, marginBottom: 24 }}>
          {sorted.map((p, i) => (
            <div key={p.user_id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "11px 14px", borderRadius: 12, background: p.user_id === myId ? "rgba(139,92,246,0.08)" : "var(--bg-secondary)", border: `1px solid ${p.user_id === myId ? "rgba(139,92,246,0.25)" : "var(--border-subtle)"}` }}>
              <span style={{ fontSize: 16 }}>{["🥇","🥈","🥉","4️⃣"][i] ?? `${i+1}`}</span>
              <span style={{ flex: 1, fontSize: 14, fontWeight: 700, color: "var(--text-primary)" }}>{p.user_id === myId ? "You" : p.name}</span>
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>{(state?.hands?.[p.user_id] ?? []).length} cards left</span>
            </div>
          ))}
        </div>
        <button onClick={() => window.history.back()} style={{ padding: "12px 24px", borderRadius: 12, border: "none", background: "#8B5CF6", color: "#fff", fontSize: 14, fontWeight: 800, cursor: "pointer" }}>
          Back to Games Room
        </button>
      </div>
    );
  }

  const opponents = activePlayers.filter(p => p.user_id !== myId);

  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: 0, flex: 1, padding: "12px 16px", gap: 12 }}>

      {/* ── Opponents row ── */}
      <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
        {opponents.map(p => {
          const count   = cardCounts?.[p.user_id] ?? (state?.hands?.[p.user_id]?.length ?? 0);
          const isNext  = turnOrder[currentIdx] === p.user_id;
          return (
            <div key={p.user_id} style={{
              display: "flex", alignItems: "center", gap: 6,
              padding: "6px 12px", borderRadius: 20,
              background: isNext ? "rgba(212,168,32,0.12)" : "var(--bg-secondary)",
              border: `1px solid ${isNext ? "rgba(212,168,32,0.4)" : "var(--border-subtle)"}`,
            }}>
              {p.avatarUrl
                ? <img src={p.avatarUrl} alt="" style={{ width: 22, height: 22, borderRadius: "50%", objectFit: "cover" }}/>
                : <div style={{ width: 22, height: 22, borderRadius: "50%", background: "#64748B", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, color: "#fff", fontWeight: 800 }}>{p.name[0]}</div>
              }
              <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>{p.name.split(" ")[0]}</span>
              <div style={{ display: "flex", gap: 2 }}>
                {Array(Math.min(count, 8)).fill(null).map((_, i) => (
                  <div key={i} style={{ width: 8, height: 12, borderRadius: 2, background: "var(--bg-card)", border: "1px solid var(--border-subtle)" }}/>
                ))}
                {count > 8 && <span style={{ fontSize: 10, color: "var(--text-muted)" }}>+{count-8}</span>}
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Center: pile + market ── */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 28 }}>
        {/* Market */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
          <div
            onClick={isMyTurn && !submitting ? handleDraw : undefined}
            style={{ cursor: isMyTurn ? "pointer" : "default", position: "relative" }}
          >
            <FaceDownCard size="lg" />
            <div style={{ position: "absolute", bottom: -18, left: 0, right: 0, textAlign: "center", fontSize: 10, color: "var(--text-muted)", fontWeight: 700 }}>
              {marketCount} left
            </div>
          </div>
          {isMyTurn && !submitting && (
            <button onClick={handleDraw} style={{ marginTop: 22, padding: "6px 14px", borderRadius: 8, border: "none", background: "var(--bg-card)", color: "var(--text-muted)", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
              {pendingPick > 0 ? `Draw ${pendingPick}` : "Draw"}
            </button>
          )}
          {!isMyTurn && <div style={{ height: 46 }}/>}
        </div>

        {/* Pile + called shape */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
          {topCard && <WhotCardView card={topCard} size="lg" />}
          {calledShape && (
            <div style={{ padding: "4px 10px", borderRadius: 8, background: SHAPE_COLOR[calledShape] + "22", border: `1px solid ${SHAPE_COLOR[calledShape]}66`, fontSize: 11, fontWeight: 700, color: SHAPE_COLOR[calledShape] }}>
              Called: {SHAPE_LABEL[calledShape]}
            </div>
          )}
        </div>
      </div>

      {/* Pending pick badge */}
      {pendingPick > 0 && (
        <div style={{ textAlign: "center", padding: "6px 14px", borderRadius: 8, background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.3)", fontSize: 13, fontWeight: 800, color: "#EF4444" }}>
          +{pendingPick} pending!
        </div>
      )}

      {/* Turn indicator */}
      <div style={{ textAlign: "center", fontSize: 12, fontWeight: 700, color: isMyTurn ? "#22C55E" : "var(--text-muted)" }}>
        {isMyTurn ? "Your turn" : `${activePlayers.find(p => p.user_id === turnOrder[currentIdx])?.name?.split(" ")[0] ?? "…"}'s turn`}
      </div>

      {/* ── My hand ── */}
      <div style={{ overflowX: "auto", scrollbarWidth: "none", flex: 1, display: "flex", alignItems: "flex-end" }}>
        <div style={{ display: "flex", gap: 8, padding: "4px 4px 12px", alignItems: "flex-end" }}>
          {myHand.map((card, i) => (
            <WhotCardView
              key={i}
              card={card}
              size="md"
              playable={isPlayable(card)}
              selected={selected === i}
              onClick={() => handlePlayCard(i)}
            />
          ))}
          {myHand.length === 0 && (
            <div style={{ fontSize: 13, color: "var(--text-muted)", padding: 16 }}>No cards in hand</div>
          )}
        </div>
      </div>

      {/* ── Shape call sheet ── */}
      {callSheet && (
        <div style={{ position: "fixed", inset: 0, zIndex: 500, display: "flex", alignItems: "flex-end", justifyContent: "center" }} onClick={() => { setCallSheet(false); setSelected(null); }}>
          <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.6)" }}/>
          <div style={{ position: "relative", zIndex: 1, width: "100%", maxWidth: 480, background: "var(--bg-secondary)", borderRadius: "20px 20px 0 0", padding: "20px 16px 32px" }} onClick={e => e.stopPropagation()}>
            <div style={{ fontSize: 15, fontWeight: 800, color: "var(--text-primary)", marginBottom: 14 }}>Call a shape</div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              {SHAPE_NAMES.map(s => (
                <button key={s} onClick={() => handleCallShape(s)} style={{ padding: "10px 18px", borderRadius: 10, border: `2px solid ${SHAPE_COLOR[s]}`, background: SHAPE_COLOR[s] + "18", color: SHAPE_COLOR[s], fontSize: 13, fontWeight: 800, cursor: "pointer" }}>
                  {SHAPE_LABEL[s]}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
