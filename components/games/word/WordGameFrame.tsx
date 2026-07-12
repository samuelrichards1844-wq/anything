"use client";

import { useEffect, useRef, useState } from "react";
import type { ChallengeData } from "@/components/games/GameShell";

interface FoundEntry { word: string; points: number; }

interface Props {
  challenge:    ChallengeData;
  myId:         string;
  feedback:     { kind: "valid"; points: number; word: string } | { kind: "invalid"; reason: string } | null;
  children:     React.ReactNode; // the game-specific input area
}

const GOLD = "#D4A820";

export default function WordGameFrame({ challenge, myId, feedback, children }: Props) {
  const state       = challenge.game_state as Record<string, unknown>;
  const deadline    = state.deadline as string | undefined;
  const scores      = (state.scores  as Record<string, number>)   ?? {};
  const found       = (state.found   as Record<string, FoundEntry[]>) ?? {};
  const opponentCounts = (state as Record<string, unknown>).opponentCounts as Record<string, number> | undefined;

  const myFound     = found[myId] ?? [];
  const [timeLeft,  setTimeLeft]  = useState(0);
  const [flashWord, setFlashWord] = useState<string | null>(null);
  const scrollRef   = useRef<HTMLDivElement>(null);

  // Countdown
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

  // Flash new word
  useEffect(() => {
    if (feedback?.kind === "valid") {
      setFlashWord(feedback.word);
      const t = setTimeout(() => setFlashWord(null), 1200);
      return () => clearTimeout(t);
    }
  }, [feedback]);

  // Auto-scroll found chips
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollLeft = scrollRef.current.scrollWidth;
    }
  }, [myFound.length]);

  const maxTime   = state.phase === "playing" && deadline
    ? (new Date(deadline).getTime() - (new Date(challenge.started_at ?? Date.now()).getTime()))  / 1000
    : 60;
  const pct       = Math.max(0, Math.min(100, (timeLeft / Math.max(maxTime, 1)) * 100));
  const barColor  = timeLeft > 15 ? GOLD : timeLeft > 5 ? "#F97316" : "#EF4444";

  const activePlayers = challenge.players.filter(p => p.status !== "left");
  const opponents     = activePlayers.filter(p => p.user_id !== myId);
  const isDone        = state.phase === "done";

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>

      {/* ── Timer bar ── */}
      {!isDone && (
        <div style={{ padding: "10px 16px 0" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
              {isDone ? "Time's up" : `${timeLeft}s`}
            </span>
            <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
              {myFound.length} word{myFound.length !== 1 ? "s" : ""}
            </span>
          </div>
          <div style={{ height: 5, borderRadius: 3, background: "var(--bg-card)", overflow: "hidden" }}>
            <div
              style={{
                height: "100%", borderRadius: 3,
                width: `${pct}%`,
                background: barColor,
                transition: "width 0.25s linear, background 0.4s",
              }}
            />
          </div>
        </div>
      )}

      {/* ── Opponent strip ── */}
      {opponents.length > 0 && (
        <div style={{ display: "flex", gap: 8, padding: "10px 16px 0", flexWrap: "wrap" }}>
          {opponents.map(p => {
            const score = scores[p.user_id] ?? 0;
            const count = isDone
              ? (found[p.user_id]?.length ?? 0)
              : (opponentCounts?.[p.user_id] ?? 0);
            return (
              <div
                key={p.user_id}
                style={{
                  display: "flex", alignItems: "center", gap: 7,
                  padding: "6px 10px", borderRadius: 20,
                  background: "var(--bg-secondary)", border: "1px solid var(--border-subtle)",
                }}
              >
                {p.avatarUrl
                  ? <img src={p.avatarUrl} alt="" style={{ width: 20, height: 20, borderRadius: "50%", objectFit: "cover" }} />
                  : <div style={{ width: 20, height: 20, borderRadius: "50%", background: "#8B5CF6", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, color: "#fff", fontWeight: 800 }}>{p.name.charAt(0)}</div>
                }
                <div>
                  <div style={{ fontSize: 12, fontWeight: 800, color: "var(--text-primary)", lineHeight: 1 }}>{score}</div>
                  <div style={{ fontSize: 10, color: "var(--text-muted)", lineHeight: 1 }}>{count} words</div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Feedback toast ── */}
      {feedback?.kind === "invalid" && (
        <div
          key={feedback.reason}
          style={{
            margin: "8px 16px 0",
            padding: "7px 12px", borderRadius: 10,
            background: "rgba(239,68,68,0.10)", border: "1px solid rgba(239,68,68,0.25)",
            fontSize: 12, fontWeight: 700, color: "#EF4444",
            animation: "wg-shake 0.35s ease",
          }}
        >
          {feedback.reason}
        </div>
      )}

      {/* ── Game input area ── */}
      <div style={{ flex: 1, minHeight: 0 }}>
        {children}
      </div>

      {/* ── Found words ticker ── */}
      <div
        ref={scrollRef}
        style={{
          display: "flex", gap: 6, overflowX: "auto", padding: "10px 16px 14px",
          scrollbarWidth: "none", flexShrink: 0,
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
