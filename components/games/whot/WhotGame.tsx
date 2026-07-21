"use client";

import { useState, useEffect, useRef } from "react";
import type { ChallengeData } from "@/components/games/GameShell";
import type { WhotState } from "@/lib/games/definitions/whot";
import type { WhotCard, Shape } from "@/lib/games/definitions/whot-deck";
import { canPlay } from "@/lib/games/definitions/whot-deck";
import { WhotCardView, FaceDownCard } from "./WhotCard";
import soundManager from "@/lib/sound/SoundManager";
import Confetti from "@/components/games/Confetti";

// ── Constants ─────────────────────────────────────────────────────
const SHAPE_NAMES: Shape[] = ["circle", "triangle", "cross", "square", "star"];
const SHAPE_LABEL: Record<Shape, string> = {
  circle: "Circle", triangle: "Triangle", cross: "Cross", square: "Square", star: "Star",
};
const SHAPE_COLOR: Record<Shape, string> = {
  circle: "#1A8FBF", triangle: "#22C55E", cross: "#EF4444", square: "#8B5CF6", star: "#D4A820",
};
// Small rotation per hand-card index (mod 5) for the fan effect
const FAN_ROT = [-5, -2.5, 0, 2.5, 5];
// Rotation offsets for stacked pile depth layers
const PILE_TILTS = [-3.5, 2, -1.5];

interface Banner { text: string; bg: string; }
interface FlyCard {
  card:   WhotCard;
  left:   number; top:    number;
  width:  number; height: number;
  dx:     number; dy:     number;
  active: boolean;
}

interface Props {
  challenge: ChallengeData;
  myId:      string;
  onAction:  (type: string, payload?: Record<string, unknown>) => Promise<Record<string, unknown>>;
}

export default function WhotGame({ challenge, myId, onAction }: Props) {

  // ── Game state derivation ──────────────────────────────────────
  const state       = challenge.game_state as unknown as WhotState & { cardCounts?: Record<string, number> };
  const phase       = state?.phase ?? "playing";
  const pile        = state?.pile ?? [];
  const topCard     = pile[pile.length - 1] as WhotCard | undefined;
  const calledShape = state?.calledShape;
  const myHand      = state?.hands?.[myId] ?? [];
  const marketCount = state?.market?.length ?? 0;
  const pendingPick = state?.pendingPick ?? 0;
  const turnOrder   = state?.turnOrder ?? [];
  const currentIdx  = state?.currentIdx ?? 0;
  const isMyTurn    = turnOrder[currentIdx] === myId;
  const cardCounts  = state?.cardCounts as Record<string, number> | undefined;

  const activePlayers = challenge.players.filter(p => p.status !== "left");
  const opponents     = activePlayers.filter(p => p.user_id !== myId);

  // Pre-sorted for results screen (fewest cards first = winner)
  const sorted = [...activePlayers].sort((a, b) => {
    const ha = (state?.hands?.[a.user_id] ?? []).length;
    const hb = (state?.hands?.[b.user_id] ?? []).length;
    return ha - hb;
  });
  const gameWinner = sorted[0];
  const isWinner   = gameWinner?.user_id === myId;

  // ── UI state ───────────────────────────────────────────────────
  const [selected,       setSelected]       = useState<number | null>(null);
  const [callSheet,      setCallSheet]      = useState(false);
  const [submitting,     setSubmitting]     = useState(false);
  const [dealDone,       setDealDone]       = useState(false);
  const [banner,         setBanner]         = useState<Banner | null>(null);
  const [shakingCard,    setShakingCard]    = useState<number | null>(null);
  const [lastCardIds,    setLastCardIds]    = useState<Set<string>>(new Set());
  const [flyCard,        setFlyCard]        = useState<FlyCard | null>(null);
  const [flyingIdx,      setFlyingIdx]      = useState<number | null>(null);
  const [winSoundPlayed, setWinSoundPlayed] = useState(false);

  // ── Refs ───────────────────────────────────────────────────────
  const handRefs     = useRef<(HTMLDivElement | null)[]>([]);
  const pileAreaRef  = useRef<HTMLDivElement | null>(null);
  const bannerTimer  = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dealPlayed   = useRef(false);
  const prevPileLen  = useRef(pile.length);
  const prevTopNum   = useRef<number | undefined>(topCard?.number);
  const prevIsMyTurn = useRef(isMyTurn);
  const prevCounts   = useRef<Record<string, number>>({});

  // ── Effects ────────────────────────────────────────────────────

  // Reset selection when turn changes
  useEffect(() => {
    setSelected(null);
    setCallSheet(false);
  }, [currentIdx, turnOrder.join(",")]);

  // Deal animation — fires once on mount
  useEffect(() => {
    if (myHand.length > 0 && !dealPlayed.current) {
      dealPlayed.current = true;
      soundManager.playSound("card_deal");
      const t = setTimeout(() => setDealDone(true), myHand.length * 60 + 600);
      return () => clearTimeout(t);
    }
    setDealDone(true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // State change detection — banners, sounds, turn notification
  useEffect(() => {
    const newPileLen = pile.length;
    const newTopNum  = topCard?.number;

    // Build counts for all players
    const allCounts: Record<string, number> = {};
    for (const p of activePlayers) {
      allCounts[p.user_id] = cardCounts?.[p.user_id] ?? (state?.hands?.[p.user_id]?.length ?? 0);
    }
    allCounts[myId] = myHand.length;

    // Detect new card played to pile → show special-card banner
    if (newPileLen > prevPileLen.current && topCard && newTopNum !== prevTopNum.current) {
      if (topCard.number === 2) {
        doShowBanner({ text: "😤 PICK 2!", bg: "linear-gradient(135deg,#EF4444,#F97316)" });
        soundManager.playSound("pick_penalty");
      } else if (topCard.number === 5) {
        doShowBanner({ text: "😤 PICK 3!", bg: "linear-gradient(135deg,#EF4444,#F97316)" });
        soundManager.playSound("pick_penalty");
      } else if (topCard.number === 1) {
        doShowBanner({ text: "🔁 HOLD ON!", bg: "linear-gradient(135deg,#D4A820,#F0C93A)" });
      } else if (topCard.number === 8) {
        doShowBanner({ text: "⏭️ SKIPPED!", bg: "linear-gradient(135deg,#8B5CF6,#7C3AED)" });
      } else if (topCard.number === 14) {
        doShowBanner({ text: "🏪 MARKET FOR ALL!", bg: "linear-gradient(135deg,#22C55E,#16A34A)" });
        soundManager.playSound("pick_penalty");
      } else if (topCard.number === 20) {
        doShowBanner({ text: "🎴 WHOT! Call it!", bg: "linear-gradient(135deg,#D4A820,#B8910F)" });
      }
    }

    // Detect players reaching exactly 1 card
    const newLastIds = new Set<string>();
    for (const [uid, count] of Object.entries(allCounts)) {
      if (count === 1) {
        newLastIds.add(uid);
        if ((prevCounts.current[uid] ?? -1) !== 1) {
          soundManager.playSound("last_card_alert");
          doShowBanner({ text: "LAST CARD! 🔥", bg: "linear-gradient(135deg,#D4A820,#EF4444)" });
        }
      }
    }
    setLastCardIds(newLastIds);

    // Own-turn notification sound
    if (isMyTurn && !prevIsMyTurn.current) {
      soundManager.playSound("turn_notify");
    }

    prevPileLen.current  = newPileLen;
    prevTopNum.current   = newTopNum;
    prevIsMyTurn.current = isMyTurn;
    prevCounts.current   = allCounts;
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  // Win/lose sound when game ends
  useEffect(() => {
    if (phase === "done" && !winSoundPlayed) {
      setWinSoundPlayed(true);
      if (isWinner) {
        soundManager.playSound("win_fanfare");
      } else {
        soundManager.playSound("lose_sting", { volume: 0.65 });
      }
    }
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Helpers ────────────────────────────────────────────────────

  function doShowBanner(b: Banner) {
    if (bannerTimer.current) clearTimeout(bannerTimer.current);
    setBanner(b);
    bannerTimer.current = setTimeout(() => setBanner(null), 1800);
  }

  function isPlayable(card: WhotCard): boolean {
    if (!isMyTurn) return false;
    if (pendingPick > 0) return card.number === 2 || card.number === 5 || card.number === 20;
    return topCard ? canPlay(card, topCard, calledShape ?? null) : true;
  }

  function startFly(idx: number, card: WhotCard) {
    const fromEl = handRefs.current[idx];
    const toEl   = pileAreaRef.current;
    if (!fromEl || !toEl) return;
    const fr = fromEl.getBoundingClientRect();
    const tr = toEl.getBoundingClientRect();
    const dx = (tr.left + tr.width / 2) - (fr.left + fr.width / 2);
    const dy = (tr.top  + tr.height / 2) - (fr.top  + fr.height / 2);
    setFlyingIdx(idx);
    setFlyCard({ card, left: fr.left, top: fr.top, width: fr.width, height: fr.height, dx, dy, active: false });
    // Double RAF to give browser a chance to commit the non-animated position before transitioning
    requestAnimationFrame(() => requestAnimationFrame(() => {
      setFlyCard(f => f ? { ...f, active: true } : null);
    }));
    setTimeout(() => { setFlyCard(null); setFlyingIdx(null); }, 420);
  }

  async function handlePlayCard(idx: number) {
    const card = myHand[idx];
    if (!card || submitting) return;

    if (!isPlayable(card)) {
      setShakingCard(idx);
      soundManager.playSound("invalid_action");
      setTimeout(() => setShakingCard(null), 500);
      return;
    }

    if (card.number === 20) {
      setSelected(idx);
      setCallSheet(true);
      return;
    }

    startFly(idx, card);
    soundManager.playSound("card_play");
    setSubmitting(true);
    await onAction("play_card", { cardIndex: idx });
    setSubmitting(false);
    setSelected(null);
  }

  async function handleCallShape(shape: Shape) {
    if (selected === null || submitting) return;
    setCallSheet(false);
    const card = myHand[selected];
    if (card) startFly(selected, card);
    soundManager.playSound("card_play");
    setSubmitting(true);
    await onAction("play_card", { cardIndex: selected, callShape: shape });
    setSubmitting(false);
    setSelected(null);
  }

  async function handleDraw() {
    if (!isMyTurn || submitting) return;
    soundManager.playSound("card_draw");
    setSubmitting(true);
    await onAction("draw");
    setSubmitting(false);
  }

  // ── Results screen (phase 6) ───────────────────────────────────
  if (phase === "done" || challenge.status === "completed") {
    return (
      <div style={{ padding: "32px 20px", maxWidth: 440, margin: "0 auto", textAlign: "center", position: "relative", overflow: "hidden" }}>
        {isWinner && <Confetti />}

        <div style={{
          fontSize: 56, marginBottom: 10, lineHeight: 1,
          animation: "role-breathe 0.7s cubic-bezier(0.34,1.56,0.64,1) both",
        }}>🃏</div>

        <div style={{
          fontSize:   isWinner ? 28 : 20,
          fontWeight: 900,
          color:      isWinner ? "#D4A820" : "var(--text-primary)",
          marginBottom: 4,
          textShadow: isWinner ? "0 0 24px rgba(212,168,32,0.6)" : "none",
          animation:  "celeray-fade-in 0.5s ease 0.1s both",
        }}>
          {isWinner ? "You win! 🎉" : `${gameWinner?.name?.split(" ")[0] ?? "Someone"} wins!`}
        </div>

        {isWinner && (
          <div style={{ fontSize: 13, color: "rgba(255,255,255,0.5)", marginBottom: 4, animation: "celeray-fade-in 0.5s ease 0.2s both" }}>
            Empty hand first — you did it!
          </div>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 20, marginBottom: 28 }}>
          {sorted.map((p, i) => (
            <div key={p.user_id} style={{
              display:    "flex", alignItems: "center", gap: 10,
              padding:    "11px 14px", borderRadius: 12,
              background: p.user_id === myId ? "rgba(139,92,246,0.08)" : "var(--bg-secondary)",
              border:     `1px solid ${p.user_id === myId ? "rgba(139,92,246,0.25)" : "var(--border-subtle)"}`,
              boxShadow:  i === 0 ? "var(--game-gold-pop)" : "none",
              animation:  `celeray-fade-in 0.4s ease ${0.15 + i * 0.08}s both`,
            }}>
              <span style={{ fontSize: 16 }}>{["🥇","🥈","🥉","4️⃣"][i] ?? `${i+1}`}</span>
              <span style={{ flex: 1, fontSize: 14, fontWeight: 700, color: i === 0 ? "#D4A820" : "var(--text-primary)" }}>
                {p.user_id === myId ? "You" : p.name}
              </span>
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                {(state?.hands?.[p.user_id] ?? []).length} cards left
              </span>
            </div>
          ))}
        </div>

        <button onClick={() => window.history.back()} style={{
          padding: "12px 28px", borderRadius: 12, border: "none",
          background: "#8B5CF6", color: "#fff", fontSize: 14, fontWeight: 800, cursor: "pointer",
        }}>
          Back to Games Room
        </button>
      </div>
    );
  }

  // ── Play surface ───────────────────────────────────────────────
  const topPileTilt = PILE_TILTS[pile.length % PILE_TILTS.length];

  return (
    <div style={{
      display:        "flex",
      flexDirection:  "column",
      minHeight:      0,
      flex:           1,
      position:       "relative",
      borderRadius:   20,
      overflow:       "hidden",
      // Felt surface: highlight on top, green base below
      background:     "#0A2820",
      backgroundImage: "radial-gradient(ellipse at top, rgba(34,197,94,0.12), transparent 70%), linear-gradient(160deg, #0F3D2E, #0A2820)",
      margin:         "10px 10px 8px",
      padding:        "14px 12px 10px",
      gap:            12,
    }}>

      {/* Texture overlay */}
      <div style={{
        position:    "absolute", inset: 0, pointerEvents: "none", borderRadius: "inherit",
        backgroundImage: "repeating-linear-gradient(45deg, rgba(255,255,255,0.04) 0px, rgba(255,255,255,0.04) 1px, transparent 1px, transparent 10px)",
      }} />

      {/* Gold surface glow */}
      <div style={{
        position:   "absolute", inset: 0, pointerEvents: "none", borderRadius: "inherit",
        background: "radial-gradient(circle at 30% 20%, rgba(212,168,32,0.12), transparent 60%)",
      }} />

      {/* Flying card (FLIP portal) */}
      {flyCard && (
        <div style={{
          position:   "fixed",
          left:       flyCard.left,
          top:        flyCard.top,
          width:      flyCard.width,
          height:     flyCard.height,
          zIndex:     1000,
          pointerEvents: "none",
          transform:  flyCard.active
            ? `translate(${flyCard.dx}px,${flyCard.dy}px) scale(0.85)`
            : "translate(0,0) scale(1)",
          transition: flyCard.active
            ? "transform 380ms cubic-bezier(0.34,1.56,0.64,1)"
            : "none",
        }}>
          <WhotCardView card={flyCard.card} size="md" />
        </div>
      )}

      {/* Event banner */}
      {banner && (
        <div style={{
          position:  "absolute",
          top: 12, left: 12, right: 12,
          zIndex:    50,
          background: banner.bg,
          borderRadius: 16,
          padding:   "13px 18px",
          textAlign: "center",
          fontSize:  18, fontWeight: 900, color: "#fff",
          boxShadow: "0 8px 32px rgba(0,0,0,0.45)",
          animation: "banner-in 0.35s cubic-bezier(0.34,1.56,0.64,1) both",
          letterSpacing: "0.02em",
          textShadow: "0 2px 8px rgba(0,0,0,0.3)",
        }}>
          {banner.text}
        </div>
      )}

      {/* ── Opponents row ───────────────────────────────────────── */}
      <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap", position: "relative", zIndex: 2 }}>
        {opponents.map(p => {
          const count      = cardCounts?.[p.user_id] ?? (state?.hands?.[p.user_id]?.length ?? 0);
          const isCurrent  = turnOrder[currentIdx] === p.user_id;
          const hasLast    = lastCardIds.has(p.user_id);

          return (
            <div key={p.user_id} style={{
              display:      "flex", alignItems: "center", gap: 7,
              padding:      "6px 12px", borderRadius: 20,
              background:   isCurrent ? "rgba(212,168,32,0.18)" : "rgba(0,0,0,0.35)",
              border:       `2px solid ${isCurrent ? "rgba(212,168,32,0.65)" : hasLast ? "rgba(239,68,68,0.55)" : "rgba(255,255,255,0.12)"}`,
              boxShadow:    isCurrent ? "0 0 0 0 rgba(212,168,32,0.5)" : "none",
              animation:    isCurrent ? "gold-pulse-ring 1.4s ease-out infinite" : "none",
              backdropFilter: "blur(8px)",
            }}>
              {p.avatarUrl
                ? <img src={p.avatarUrl} alt="" style={{ width: 22, height: 22, borderRadius: "50%", objectFit: "cover" }}/>
                : <div style={{ width: 22, height: 22, borderRadius: "50%", background: "#64748B", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, color: "#fff", fontWeight: 800 }}>{p.name[0]}</div>
              }
              <span style={{ fontSize: 12, fontWeight: 700, color: "#fff" }}>{p.name.split(" ")[0]}</span>

              {/* Mini card-back fan showing hand size */}
              <div style={{ display: "flex", alignItems: "flex-end" }}>
                {Array(Math.min(count, 6)).fill(null).map((_, ci) => (
                  <div key={ci} style={{
                    width: 9, height: 14, borderRadius: 2, flexShrink: 0,
                    background: "linear-gradient(135deg,#8B5CF6,#6D28D9)",
                    border: "1px solid rgba(139,92,246,0.55)",
                    marginLeft: ci === 0 ? 0 : -5,
                    transform: `rotate(${(ci - Math.min(count, 6) / 2) * 5}deg)`,
                    transformOrigin: "bottom center",
                  }}/>
                ))}
                {count > 6 && <span style={{ fontSize: 9, color: "rgba(255,255,255,0.7)", marginLeft: 4, fontWeight: 800 }}>+{count-6}</span>}
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Center: market + pile ───────────────────────────────── */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 36, position: "relative", zIndex: 2 }}>

        {/* Market: stacked card-back tower */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
          <div
            onClick={isMyTurn && !submitting ? handleDraw : undefined}
            style={{ position: "relative", width: 62, height: 87, cursor: isMyTurn ? "pointer" : "default" }}
          >
            {[4, 3, 2, 1, 0].map(depth => (
              <div key={depth} style={{
                position: "absolute",
                left: depth * 1.5,
                top:  depth * -1.5,
                width: 62, height: 87,
                borderRadius: 7,
                background: "linear-gradient(135deg,#8B5CF6,#6D28D9)",
                border: "1.5px solid rgba(139,92,246,0.5)",
                boxShadow: "var(--game-card-shadow)",
                overflow: "hidden",
              }}>
                <div style={{
                  position: "absolute", top: 0, left: 0, right: 0, height: "55%",
                  borderRadius: "7px 7px 40% 40%",
                  background: "linear-gradient(to bottom, rgba(255,255,255,0.18), rgba(255,255,255,0))",
                  pointerEvents: "none",
                }}/>
              </div>
            ))}
            {/* Card count chip */}
            <div style={{
              position: "absolute", bottom: -9, right: -9, zIndex: 10,
              background: "#EF4444", borderRadius: 10, padding: "2px 7px",
              fontSize: 10, fontWeight: 800, color: "#fff", minWidth: 20, textAlign: "center",
              boxShadow: "0 2px 8px rgba(0,0,0,0.3)",
            }}>
              {marketCount}
            </div>
          </div>

          {isMyTurn && !submitting ? (
            <button onClick={handleDraw} style={{
              marginTop:    16,
              padding:      "7px 16px", borderRadius: 10, border: "none",
              background:   pendingPick > 0 ? "rgba(239,68,68,0.85)" : "rgba(0,0,0,0.5)",
              color:        "#fff", fontSize: 12, fontWeight: 800, cursor: "pointer",
              backdropFilter: "blur(8px)",
              boxShadow:    pendingPick > 0 ? "0 0 16px rgba(239,68,68,0.45)" : "none",
            }}>
              {pendingPick > 0 ? `Draw +${pendingPick}` : "Draw"}
            </button>
          ) : <div style={{ height: 38 }}/>}
        </div>

        {/* Discard pile: stacked depth layers */}
        <div ref={pileAreaRef} style={{ position: "relative", width: 80, height: 112 }}>
          {/* Depth layers (below top card) */}
          {pile.slice(-3, -1).map((card, di) => (
            <div key={`depth-${di}`} style={{
              position: "absolute", inset: 0, zIndex: di,
              transform: `rotate(${PILE_TILTS[di]}deg)`,
            }}>
              <WhotCardView card={card} size="lg" />
            </div>
          ))}

          {/* Top card */}
          {topCard ? (
            <div style={{
              position:  "absolute", inset: 0, zIndex: 10,
              animation: "pile-stack-settle 0.38s cubic-bezier(0.34,1.56,0.64,1) both",
              "--card-tilt": `${topPileTilt}deg`,
            } as React.CSSProperties}>
              <WhotCardView card={topCard} size="lg" />
            </div>
          ) : (
            <div style={{
              width: 80, height: 112, borderRadius: 10,
              border: "2px dashed rgba(255,255,255,0.2)",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}>
              <span style={{ fontSize: 10, color: "rgba(255,255,255,0.3)" }}>Pile</span>
            </div>
          )}

          {/* Called shape tag */}
          {calledShape && (
            <div style={{
              position: "absolute", bottom: -24, left: 0, right: 0,
              display:  "flex", justifyContent: "center",
            }}>
              <div style={{
                padding:    "3px 10px", borderRadius: 8,
                background: SHAPE_COLOR[calledShape] + "33",
                border:     `1px solid ${SHAPE_COLOR[calledShape]}66`,
                fontSize:   10, fontWeight: 700, color: SHAPE_COLOR[calledShape],
              }}>
                Called: {SHAPE_LABEL[calledShape]}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Pending pick badge */}
      {pendingPick > 0 && (
        <div style={{
          textAlign:  "center", padding: "7px 16px", borderRadius: 10,
          background: "rgba(239,68,68,0.2)", border: "1.5px solid rgba(239,68,68,0.5)",
          fontSize:   13, fontWeight: 800, color: "#EF4444",
          boxShadow:  "0 0 16px rgba(239,68,68,0.25)",
          position:   "relative", zIndex: 2,
        }}>
          +{pendingPick} penalty cards pending!
        </div>
      )}

      {/* Turn indicator */}
      <div style={{
        textAlign:  "center", fontSize: 12, fontWeight: 800,
        color:      isMyTurn ? "#22C55E" : "rgba(255,255,255,0.55)",
        position:   "relative", zIndex: 2,
        letterSpacing: "0.04em", textTransform: "uppercase",
        animation:  isMyTurn ? "gold-pulse-ring 1.4s ease-out infinite" : "none",
      }}>
        {isMyTurn
          ? "🟢 YOUR TURN"
          : `${activePlayers.find(p => p.user_id === turnOrder[currentIdx])?.name?.split(" ")[0] ?? "…"}'s turn`}
      </div>

      {/* ── My hand (fan) ──────────────────────────────────────── */}
      <div style={{
        position:   "relative", zIndex: 2,
        borderRadius: 16, padding: "14px 8px 8px",
        border:      lastCardIds.has(myId) ? "2px solid rgba(212,168,32,0.5)" : "2px solid transparent",
        animation:   lastCardIds.has(myId) ? "gold-pulse-ring 1.2s ease-out infinite" : "none",
      }}>
        <div style={{
          display:    "flex",
          justifyContent: "center",
          alignItems: "flex-end",
          overflowX:  "auto",
          scrollbarWidth: "none",
          paddingBottom: 4,
          minHeight:  100,
        }}>
          {myHand.map((card, i) => {
            const rotation  = FAN_ROT[i % FAN_ROT.length];
            const isShaking = shakingCard === i;
            const isFlying  = flyingIdx === i;

            return (
              <div
                key={`${i}-${card.shape}-${card.number}`}
                ref={el => { handRefs.current[i] = el; }}
                style={{
                  marginLeft:      i === 0 ? 0 : -24,
                  transform:       `rotate(${rotation}deg)`,
                  transformOrigin: "bottom center",
                  zIndex:          selected === i ? 30 : (i + 1),
                  opacity:         isFlying ? 0 : 1,
                  transition:      "opacity 0.08s",
                  // Deal arc animation on mount; dropped once dealDone=true
                  animation: isShaking
                    ? "card-shake-invalid 0.4s ease both"
                    : !dealDone
                      ? `card-deal-arc 0.45s cubic-bezier(0.34,1.56,0.64,1) ${i * 60}ms both`
                      : undefined,
                  "--deal-from-x": "0px",
                  "--deal-from-y": "-80px",
                } as React.CSSProperties}
              >
                <WhotCardView
                  card={card}
                  size="md"
                  playable={isPlayable(card)}
                  selected={selected === i}
                  shaking={isShaking}
                  onClick={() => handlePlayCard(i)}
                />
              </div>
            );
          })}

          {myHand.length === 0 && (
            <div style={{ fontSize: 13, color: "rgba(255,255,255,0.45)", padding: 16 }}>
              No cards in hand
            </div>
          )}
        </div>
      </div>

      {/* ── Shape call sheet ────────────────────────────────────── */}
      {callSheet && (
        <div
          style={{ position: "fixed", inset: 0, zIndex: 500, display: "flex", alignItems: "flex-end", justifyContent: "center" }}
          onClick={() => { setCallSheet(false); setSelected(null); }}
        >
          <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.72)" }}/>
          <div
            style={{
              position:     "relative", zIndex: 1,
              width:        "100%", maxWidth: 480,
              background:   "var(--bg-secondary)",
              borderRadius: "20px 20px 0 0",
              padding:      "20px 16px 36px",
              animation:    "sheet-enter 0.3s cubic-bezier(0.34,1.56,0.64,1) both",
            }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ fontSize: 15, fontWeight: 800, color: "var(--text-primary)", marginBottom: 14 }}>
              🎴 Call a shape
            </div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              {SHAPE_NAMES.map(s => (
                <button key={s} onClick={() => handleCallShape(s)} style={{
                  padding:      "10px 20px", borderRadius: 10,
                  border:       `2px solid ${SHAPE_COLOR[s]}`,
                  background:   SHAPE_COLOR[s] + "18",
                  color:        SHAPE_COLOR[s],
                  fontSize:     13, fontWeight: 800, cursor: "pointer",
                  transition:   "transform 0.15s, box-shadow 0.15s",
                }}>
                  {SHAPE_LABEL[s]}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Scoped keyframes */}
      <style>{`
        @keyframes banner-in {
          from { opacity: 0; transform: translateY(-12px) scale(0.92); }
          to   { opacity: 1; transform: translateY(0) scale(1); }
        }
      `}</style>
    </div>
  );
}
