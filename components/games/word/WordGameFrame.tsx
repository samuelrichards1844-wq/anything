"use client";

import { useEffect, useRef, useState } from "react";
import type { ChallengeData } from "@/components/games/GameShell";

interface FoundEntry { word: string; points: number; }

interface Props {
  challenge: ChallengeData;
  myId:      string;
  feedback:  { kind: "valid"; points: number; word: string } | { kind: "invalid"; reason: string } | null;
  children:  React.ReactNode;
}

const GOLD = "#D4A820";
const MEDALS = ["🥇", "🥈", "🥉"];

function fmtTime(s: number): string {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return m > 0 ? `${m}:${sec.toString().padStart(2, "0")}` : `${sec}s`;
}

export default function WordGameFrame({ challenge, myId, feedback, children }: Props) {
  const state          = challenge.game_state as Record<string, unknown>;
  const deadline       = state.deadline as string | undefined;
  const scores         = (state.scores as Record<string, number>) ?? {};
  const found          = (state.found  as Record<string, FoundEntry[]>) ?? {};
  const opponentCounts = (state as Record<string, unknown>).opponentCounts as Record<string, number> | undefined;
  const isDone         = state.phase === "done";

  const myFound = found[myId] ?? [];

  const [timeLeft,  setTimeLeft]  = useState(0);
  const [flashWord, setFlashWord] = useState<string | null>(null);
  const [prevScores, setPrevScores] = useState<Record<string, number>>({});
  const [bumped,    setBumped]    = useState<Set<string>>(new Set());
  const scrollRef = useRef<HTMLDivElement>(null);

  // Countdown (250ms tick keeps it smooth without hammering)
  useEffect(() => {
    if (!deadline) return;
    const update = () => {
      const ms = new Date(deadline).getTime() - Date.now();
      setTimeLeft(Math.max(0, Math.ceil(ms / 1000)));
    };
    update();
    const t = setInterval(update, 250);
    return () => clearInterval(t);
  }, [deadline]);

  // Flash newly added word
  useEffect(() => {
    if (feedback?.kind === "valid") {
      setFlashWord(feedback.word);
      const t = setTimeout(() => setFlashWord(null), 1200);
      return () => clearTimeout(t);
    }
  }, [feedback]);

  // Score bump animation — detect score changes
  useEffect(() => {
    const changed = new Set<string>();
    for (const uid of Object.keys(scores)) {
      if ((scores[uid] ?? 0) !== (prevScores[uid] ?? 0)) changed.add(uid);
    }
    if (changed.size > 0) {
      setBumped(changed);
      const t = setTimeout(() => setBumped(new Set()), 600);
      setPrevScores({ ...scores });
      return () => clearTimeout(t);
    }
  }, [scores]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-scroll found chips to newest
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollLeft = scrollRef.current.scrollWidth;
    }
  }, [myFound.length]);

  // Timer math
  const maxTime = state.phase === "playing" && deadline
    ? (new Date(deadline).getTime() - new Date(challenge.started_at ?? Date.now()).getTime()) / 1000
    : 60;
  const pct      = Math.max(0, Math.min(100, (timeLeft / Math.max(maxTime, 1)) * 100));
  const timerColor = timeLeft > 15 ? GOLD : timeLeft > 5 ? "#F97316" : "#EF4444";

  // Build ranked scoreboard
  const activePlayers = challenge.players.filter(p => p.status !== "left");
  const ranked = [...activePlayers].sort(
    (a, b) => (scores[b.user_id] ?? 0) - (scores[a.user_id] ?? 0)
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>

      {/* ══ Prominent timer ══════════════════════════════════════ */}
      <div style={{
        display: "flex", flexDirection: "column", alignItems: "center",
        padding: isDone ? "14px 16px 10px" : "14px 16px 0",
      }}>
        {isDone ? (
          <div style={{ fontSize: 18, fontWeight: 800, color: "var(--text-muted)", letterSpacing: "0.04em" }}>
            Time&apos;s Up!
          </div>
        ) : (
          <>
            <div style={{
              fontSize: 48, fontWeight: 900, lineHeight: 1,
              color: timerColor,
              transition: "color 0.4s",
              fontVariantNumeric: "tabular-nums",
              fontFamily: "var(--font-syne), sans-serif",
            }}>
              {fmtTime(timeLeft)}
            </div>
            <div style={{ width: "100%", maxWidth: 320, marginTop: 8 }}>
              <div style={{ height: 5, borderRadius: 3, background: "var(--bg-card)", overflow: "hidden" }}>
                <div style={{
                  height: "100%", borderRadius: 3,
                  width: `${pct}%`,
                  background: timerColor,
                  transition: "width 0.25s linear, background 0.4s",
                }} />
              </div>
            </div>
          </>
        )}
      </div>

      {/* ── Feedback toast ─────────────────────────────────────── */}
      {feedback?.kind === "invalid" && (
        <div
          key={feedback.reason}
          style={{
            margin: "6px 16px 0",
            padding: "7px 12px", borderRadius: 10,
            background: "rgba(239,68,68,0.10)", border: "1px solid rgba(239,68,68,0.25)",
            fontSize: 12, fontWeight: 700, color: "#EF4444",
            animation: "wg-shake 0.35s ease",
          }}
        >
          {feedback.reason}
        </div>
      )}

      {/* ── Game input area ─────────────────────────────────────── */}
      <div style={{ flex: 1, minHeight: 0 }}>
        {children}
      </div>

      {/* ── Found words ticker ──────────────────────────────────── */}
      <div
        ref={scrollRef}
        style={{
          display: "flex", gap: 6, overflowX: "auto",
          padding: "10px 16px 6px", scrollbarWidth: "none", flexShrink: 0,
        }}
      >
        {[...myFound].reverse().map((f, i) => (
          <div
            key={`${f.word}-${i}`}
            style={{
              display: "flex", alignItems: "center", gap: 4, flexShrink: 0,
              padding: "5px 10px", borderRadius: 20,
              background: f.word === flashWord ? "rgba(212,168,32,0.18)" : "var(--bg-secondary)",
              border: `1px solid ${f.word === flashWord ? "rgba(212,168,32,0.45)" : "var(--border-subtle)"}`,
              transition: "background 0.3s, border-color 0.3s",
              animation: i === 0 ? "wg-fadein 0.25s ease" : undefined,
            }}
          >
            <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>{f.word}</span>
            <span style={{ fontSize: 10, fontWeight: 700, color: GOLD }}>+{f.points}</span>
          </div>
        ))}
        {myFound.length === 0 && (
          <div style={{ fontSize: 12, color: "var(--text-muted)", padding: "5px 2px" }}>No words yet…</div>
        )}
      </div>

      {/* ══ Live scoreboard ══════════════════════════════════════ */}
      <div style={{
        margin: "8px 16px 16px",
        borderRadius: 14, overflow: "hidden",
        border: "1px solid var(--border-subtle)",
        background: "var(--bg-secondary)",
        flexShrink: 0,
      }}>
        {/* Header */}
        <div style={{
          display: "grid", gridTemplateColumns: "28px 1fr auto auto",
          gap: 8, alignItems: "center",
          padding: "8px 12px",
          borderBottom: "1px solid var(--border-subtle)",
          background: "var(--bg-card)",
        }}>
          <span />
          <span style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Player</span>
          <span style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", textAlign: "right", minWidth: 52 }}>Score</span>
          <span style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", textAlign: "right", minWidth: 44 }}>Words</span>
        </div>

        {ranked.map((p, i) => {
          const score    = scores[p.user_id] ?? 0;
          const wordCount = isDone
            ? (found[p.user_id]?.length ?? 0)
            : p.user_id === myId
              ? myFound.length
              : (opponentCounts?.[p.user_id] ?? 0);
          const isMe     = p.user_id === myId;
          const isBumped = bumped.has(p.user_id);

          return (
            <div
              key={p.user_id}
              style={{
                display: "grid", gridTemplateColumns: "28px 1fr auto auto",
                gap: 8, alignItems: "center",
                padding: "9px 12px",
                background: isMe ? "rgba(139,92,246,0.07)" : "transparent",
                borderBottom: i < ranked.length - 1 ? "1px solid var(--border-subtle)" : "none",
                transition: "background 0.3s",
              }}
            >
              {/* Rank / medal */}
              <span style={{ fontSize: i < 3 ? 15 : 11, textAlign: "center", lineHeight: 1 }}>
                {i < 3 ? MEDALS[i] : `${i + 1}`}
              </span>

              {/* Avatar + name */}
              <div style={{ display: "flex", alignItems: "center", gap: 7, minWidth: 0 }}>
                {p.avatarUrl
                  ? <img src={p.avatarUrl} alt="" style={{ width: 22, height: 22, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} />
                  : <div style={{ width: 22, height: 22, borderRadius: "50%", flexShrink: 0, background: isMe ? "#8B5CF6" : "#64748B", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, color: "#fff", fontWeight: 800 }}>
                      {p.name.charAt(0).toUpperCase() || "?"}
                    </div>
                }
                <span style={{
                  fontSize: 13, fontWeight: isMe ? 800 : 600,
                  color: isMe ? "var(--text-primary)" : "var(--text-secondary)",
                  overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                }}>
                  {isMe ? "You" : (p.name || "Player")}
                </span>
              </div>

              {/* Score — bumps gold briefly on change */}
              <span style={{
                fontSize: 14, fontWeight: 800, textAlign: "right", minWidth: 52,
                color: isBumped ? GOLD : "var(--text-primary)",
                transition: "color 0.5s",
                fontVariantNumeric: "tabular-nums",
              }}>
                {score.toLocaleString()}
              </span>

              {/* Word count */}
              <span style={{
                fontSize: 12, fontWeight: 600, textAlign: "right", minWidth: 44,
                color: "var(--text-muted)",
                fontVariantNumeric: "tabular-nums",
              }}>
                {wordCount}w
              </span>
            </div>
          );
        })}
      </div>

      <style>{`
        @keyframes wg-shake {
          0%,100% { transform: translateX(0); }
          20%      { transform: translateX(-5px); }
          40%      { transform: translateX(5px); }
          60%      { transform: translateX(-4px); }
          80%      { transform: translateX(4px); }
        }
        @keyframes wg-fadein {
          from { opacity: 0; transform: scale(0.85); }
          to   { opacity: 1; transform: scale(1); }
        }
        @media (prefers-reduced-motion: reduce) {
          * { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
        }
      `}</style>
    </div>
  );
}
