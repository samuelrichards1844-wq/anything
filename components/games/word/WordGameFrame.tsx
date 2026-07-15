"use client";

import { useEffect, useRef, useState } from "react";
import type { ChallengeData } from "@/components/games/GameShell";

interface FoundEntry { word: string; points: number; }

interface Props {
  challenge: ChallengeData;
  myId:      string;
  feedback:  { kind: "valid"; points: number; word: string } | { kind: "invalid"; reason: string } | null;
  onAction:  (type: string, payload?: Record<string, unknown>) => Promise<Record<string, unknown>>;
  children:  React.ReactNode;
}

const GOLD   = "#D4A820";
const MEDALS = ["🥇", "🥈", "🥉"];
const ROW_H  = 50;

function fmtTime(s: number): string {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return m > 0 ? `${m}:${sec.toString().padStart(2, "0")}` : `${sec}s`;
}

export default function WordGameFrame({ challenge, myId, feedback, onAction, children }: Props) {
  const state          = challenge.game_state as Record<string, unknown>;
  const deadline       = state.deadline        as string | undefined;
  const scores         = (state.scores         as Record<string, number>)  ?? {};
  const found          = (state.found          as Record<string, FoundEntry[]>) ?? {};
  const roundScores    = (state.roundScores    as Record<string, number>)  ?? scores;
  const roundWins      = (state.roundWins      as Record<string, number>)  ?? {};
  const readyVotes     = (state.readyVotes     as Record<string, boolean>) ?? {};
  const opponentCounts = (state.opponentCounts as Record<string, number>)  ?? {};
  const currentRound   = (state.currentRound   as number | undefined) ?? 0;
  const totalRounds    = (state.totalRounds    as number | undefined) ?? 1;
  const roundWinner    = state.roundWinner     as string | undefined;
  const phase          = state.phase           as string;
  const isMultiRound   = totalRounds > 1;
  const isDone         = phase === "done";
  const isRoundSummary = phase === "round_summary";

  const myFound    = found[myId] ?? [];
  const myReady    = readyVotes[myId] ?? false;
  const readyCount = Object.values(readyVotes).filter(Boolean).length;

  const activePlayers = challenge.players.filter(p => p.status !== "left");

  const [timeLeft,    setTimeLeft]    = useState(0);
  const [flashWord,   setFlashWord]   = useState<string | null>(null);
  const [prevScores,  setPrevScores]  = useState<Record<string, number>>({});
  const [bumped,      setBumped]      = useState<Set<string>>(new Set());
  const [readyLoading, setReadyLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Reset ready button state when phase changes
  useEffect(() => { setReadyLoading(false); }, [phase]);

  // Main countdown
  useEffect(() => {
    if (!deadline || isRoundSummary) return;
    const update = () => {
      const ms = new Date(deadline).getTime() - Date.now();
      setTimeLeft(Math.max(0, Math.ceil(ms / 1000)));
    };
    update();
    const t = setInterval(update, 250);
    return () => clearInterval(t);
  }, [deadline, isRoundSummary]);

  // Flash newly found word
  useEffect(() => {
    if (feedback?.kind === "valid") {
      setFlashWord(feedback.word);
      const t = setTimeout(() => setFlashWord(null), 1200);
      return () => clearTimeout(t);
    }
  }, [feedback]);

  // Score bump animation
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

  // Auto-scroll found chips
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollLeft = scrollRef.current.scrollWidth;
  }, [myFound.length]);

  const maxTime    = deadline ? (new Date(deadline).getTime() - new Date(challenge.started_at ?? Date.now()).getTime()) / 1000 : 60;
  const pct        = Math.max(0, Math.min(100, (timeLeft / Math.max(maxTime, 1)) * 100));
  const timerColor = timeLeft > 15 ? GOLD : timeLeft > 5 ? "#F97316" : "#EF4444";

  // Sorted by accumulated scores for the live leaderboard
  const ranked = [...activePlayers].sort(
    (a, b) => (scores[b.user_id] ?? 0) - (scores[a.user_id] ?? 0)
  );
  // Sorted by round wins for the overlay table
  const rankedByWins = [...activePlayers].sort(
    (a, b) => (roundWins[b.user_id] ?? 0) - (roundWins[a.user_id] ?? 0)
  );

  const winnerPlayer = roundWinner ? challenge.players.find(p => p.user_id === roundWinner) : undefined;
  const winnerName   = winnerPlayer
    ? (winnerPlayer.user_id === myId ? "You" : (winnerPlayer.name || "Player"))
    : null;

  async function handleReady() {
    setReadyLoading(true);
    await onAction("ready_next_round");
    setReadyLoading(false);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0, position: "relative" }}>

      {/* ══ Round summary overlay ══════════════════════════════════ */}
      {isRoundSummary && (
        <div style={{
          position: "absolute", inset: 0, zIndex: 200,
          background: "rgba(8,8,16,0.90)", backdropFilter: "blur(12px)",
          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
          padding: "24px 20px", overflowY: "auto",
          animation: "wg-fadein 0.35s ease",
        }}>
          {/* Trophy */}
          <div style={{ fontSize: 64, lineHeight: 1, marginBottom: 8, animation: "wg-bounce 0.75s ease-in-out infinite alternate" }}>
            🏆
          </div>

          <div style={{ fontSize: 12, fontWeight: 700, color: GOLD, letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 4 }}>
            Round {currentRound + 1}{isMultiRound ? ` of ${totalRounds}` : ""} complete
          </div>

          {winnerName && (
            <div style={{ fontSize: 22, fontWeight: 900, color: "#fff", marginBottom: 20, textAlign: "center" }}>
              {winnerName} wins this round!
            </div>
          )}

          {/* Round wins table */}
          {isMultiRound && (
            <div style={{
              background: "rgba(255,255,255,0.06)", borderRadius: 14,
              border: "1px solid rgba(255,255,255,0.10)",
              padding: "12px 18px", marginBottom: 20,
              width: "100%", maxWidth: 300,
            }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>
                Round Wins
              </div>
              {rankedByWins.map((p, i) => {
                const wins  = roundWins[p.user_id] ?? 0;
                const isMe  = p.user_id === myId;
                const isWin = p.user_id === roundWinner;
                return (
                  <div key={p.user_id} style={{
                    display: "flex", justifyContent: "space-between", alignItems: "center",
                    gap: 10, padding: "6px 0",
                    borderTop: i > 0 ? "1px solid rgba(255,255,255,0.06)" : "none",
                  }}>
                    <span style={{
                      fontSize: 14, fontWeight: isMe ? 800 : 500,
                      color: isWin ? GOLD : isMe ? "#fff" : "rgba(255,255,255,0.65)",
                    }}>
                      {MEDALS[i] ?? `${i+1}`} {isMe ? "You" : (p.name || "Player")}
                    </span>
                    <span style={{ fontSize: 14, fontWeight: 700, color: GOLD, fontVariantNumeric: "tabular-nums" }}>
                      {wins}W
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* ── Ready vote section ── */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, width: "100%", maxWidth: 300 }}>
            {/* Live ready count */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
              {activePlayers.map(p => {
                const voted = readyVotes[p.user_id] ?? false;
                const isMe  = p.user_id === myId;
                return (
                  <div key={p.user_id} style={{
                    display: "flex", alignItems: "center", gap: 5,
                    padding: "5px 10px", borderRadius: 20,
                    background: voted ? "rgba(34,197,94,0.15)" : "rgba(255,255,255,0.06)",
                    border: `1px solid ${voted ? "rgba(34,197,94,0.4)" : "rgba(255,255,255,0.10)"}`,
                    transition: "background 0.3s, border-color 0.3s",
                  }}>
                    <span style={{ fontSize: 11, color: voted ? "#22C55E" : "rgba(255,255,255,0.5)" }}>
                      {voted ? "✓" : "○"}
                    </span>
                    <span style={{ fontSize: 12, fontWeight: isMe ? 700 : 500, color: voted ? "#fff" : "rgba(255,255,255,0.5)" }}>
                      {isMe ? "You" : (p.name || "Player")}
                    </span>
                  </div>
                );
              })}
            </div>

            <div style={{ fontSize: 13, color: "rgba(255,255,255,0.45)" }}>
              {readyCount}/{activePlayers.length} ready for Round {currentRound + 2}
            </div>

            {myReady ? (
              <div style={{
                padding: "12px 24px", borderRadius: 12,
                background: "rgba(34,197,94,0.12)", border: "1px solid rgba(34,197,94,0.3)",
                fontSize: 14, fontWeight: 700, color: "#22C55E", textAlign: "center",
              }}>
                ✓ You&apos;re ready — waiting for others…
              </div>
            ) : (
              <button
                onClick={handleReady}
                disabled={readyLoading}
                style={{
                  width: "100%", padding: "14px", borderRadius: 12, border: "none",
                  background: "#22C55E", color: "#fff",
                  fontSize: 15, fontWeight: 800, cursor: readyLoading ? "default" : "pointer",
                  opacity: readyLoading ? 0.7 : 1,
                  transition: "opacity 0.2s",
                  letterSpacing: "0.02em",
                }}
              >
                {readyLoading ? "…" : "Ready for next round!"}
              </button>
            )}
          </div>
        </div>
      )}

      {/* ══ Prominent timer ══════════════════════════════════════ */}
      <div style={{
        display: "flex", flexDirection: "column", alignItems: "center",
        padding: isDone ? "14px 16px 10px" : "14px 16px 0",
      }}>
        {isMultiRound && !isDone && (
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 4 }}>
            Round {currentRound + 1} of {totalRounds}
          </div>
        )}

        {isDone ? (
          <div style={{ fontSize: 18, fontWeight: 800, color: "var(--text-muted)", letterSpacing: "0.04em" }}>
            Game Over!
          </div>
        ) : (
          <>
            <div style={{
              fontSize: 48, fontWeight: 900, lineHeight: 1,
              color: timerColor, transition: "color 0.4s",
              fontVariantNumeric: "tabular-nums",
              fontFamily: "var(--font-syne), sans-serif",
            }}>
              {fmtTime(timeLeft)}
            </div>
            <div style={{ width: "100%", maxWidth: 320, marginTop: 8 }}>
              <div style={{ height: 5, borderRadius: 3, background: "var(--bg-card)", overflow: "hidden" }}>
                <div style={{
                  height: "100%", borderRadius: 3,
                  width: `${pct}%`, background: timerColor,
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
            margin: "6px 16px 0", padding: "7px 12px", borderRadius: 10,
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
        margin: "8px 16px 16px", borderRadius: 14,
        border: "1px solid var(--border-subtle)",
        background: "var(--bg-secondary)", flexShrink: 0,
        overflow: "hidden",
      }}>
        {/* Header */}
        <div style={{
          display: "grid",
          gridTemplateColumns: isMultiRound ? "28px 1fr auto auto auto" : "28px 1fr auto auto",
          gap: 8, alignItems: "center",
          padding: "8px 12px",
          borderBottom: "1px solid var(--border-subtle)",
          background: "var(--bg-card)",
        }}>
          <span />
          <span style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Player</span>
          {isMultiRound && (
            <span style={{ fontSize: 10, fontWeight: 700, color: GOLD, textTransform: "uppercase", letterSpacing: "0.06em", textAlign: "right", minWidth: 36 }}>Wins</span>
          )}
          <span style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", textAlign: "right", minWidth: 52 }}>Score</span>
          <span style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", textAlign: "right", minWidth: 44 }}>Words</span>
        </div>

        {/* Animated rows */}
        <div style={{ position: "relative", height: ranked.length * ROW_H }}>
          {ranked.map((p, i) => {
            const score     = scores[p.user_id] ?? 0;
            const wordCount = isDone || isRoundSummary
              ? (found[p.user_id]?.length ?? 0)
              : p.user_id === myId
                ? myFound.length
                : (opponentCounts[p.user_id] ?? 0);
            const wins     = roundWins[p.user_id] ?? 0;
            const isMe     = p.user_id === myId;
            const isBumped = bumped.has(p.user_id);

            return (
              <div
                key={p.user_id}
                style={{
                  position: "absolute",
                  top:   i * ROW_H,
                  width: "100%",
                  height: ROW_H,
                  transition: "top 0.45s cubic-bezier(0.25, 0.46, 0.45, 0.94)",
                  display: "grid",
                  gridTemplateColumns: isMultiRound ? "28px 1fr auto auto auto" : "28px 1fr auto auto",
                  gap: 8, alignItems: "center",
                  padding: "0 12px",
                  background: isMe ? "rgba(139,92,246,0.07)" : "transparent",
                  borderTop: i > 0 ? "1px solid var(--border-subtle)" : "none",
                  boxSizing: "border-box",
                }}
              >
                <span style={{ fontSize: i < 3 ? 15 : 11, textAlign: "center", lineHeight: 1 }}>
                  {i < 3 ? MEDALS[i] : `${i + 1}`}
                </span>

                <div style={{ display: "flex", alignItems: "center", gap: 7, minWidth: 0 }}>
                  {p.avatarUrl
                    ? <img src={p.avatarUrl} alt="" style={{ width: 22, height: 22, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} />
                    : <div style={{
                        width: 22, height: 22, borderRadius: "50%", flexShrink: 0,
                        background: isMe ? "#8B5CF6" : "#64748B",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: 9, color: "#fff", fontWeight: 800,
                      }}>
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

                {isMultiRound && (
                  <span style={{
                    fontSize: 13, fontWeight: 700, textAlign: "right", minWidth: 36,
                    color: wins > 0 ? GOLD : "var(--text-muted)",
                    fontVariantNumeric: "tabular-nums",
                  }}>
                    {wins}W
                  </span>
                )}

                <span style={{
                  fontSize: 14, fontWeight: 800, textAlign: "right", minWidth: 52,
                  color: isBumped ? GOLD : "var(--text-primary)",
                  transition: "color 0.5s",
                  fontVariantNumeric: "tabular-nums",
                }}>
                  {score.toLocaleString()}
                </span>

                <span style={{
                  fontSize: 12, fontWeight: 600, textAlign: "right", minWidth: 44,
                  color: "var(--text-muted)", fontVariantNumeric: "tabular-nums",
                }}>
                  {wordCount}w
                </span>
              </div>
            );
          })}
        </div>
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
          from { opacity: 0; transform: scale(0.92); }
          to   { opacity: 1; transform: scale(1); }
        }
        @keyframes wg-bounce {
          from { transform: translateY(0) rotate(-8deg); }
          to   { transform: translateY(-14px) rotate(8deg); }
        }
        @media (prefers-reduced-motion: reduce) {
          * { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
        }
      `}</style>
    </div>
  );
}
