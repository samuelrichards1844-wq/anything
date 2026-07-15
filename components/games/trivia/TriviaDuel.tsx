"use client";

import { useState, useEffect, useRef } from "react";
import { Trophy, CheckCircle2, XCircle, Clock, Brain } from "lucide-react";
import type { ChallengeData, ChallengePlayer } from "@/components/games/GameShell";

const SECONDS = 15;

interface TriviaQuestion {
  id:       string;
  question: string;
  options:  string[];
  category: string;
}

interface PlayerAnswer {
  answerIndex: number;
  answeredAt:  number;
  isCorrect:   boolean;
}

interface TriviaState {
  questions:       TriviaQuestion[];
  currentQuestion: number;
  questionStartMs: number;
  playerAnswers:   Record<string, Record<number, PlayerAnswer>>;
  scores:          Record<string, number>;
  phase:           "waiting" | "playing" | "finished";
}

interface Props {
  challenge: ChallengeData;
  myId:      string;
  onAction:  (type: string, payload?: Record<string, unknown>) => Promise<unknown>;
}

const OPTION_LETTERS = ["A", "B", "C", "D"];

function PlayerPill({ player, score, isMe }: { player: ChallengePlayer; score: number; isMe: boolean }) {
  return (
    <div style={{
      display:     "flex", alignItems: "center", gap: 6,
      padding:     "6px 10px", borderRadius: 20,
      background:  isMe ? "rgba(139,92,246,0.12)" : "var(--bg-card)",
      border:      `1px solid ${isMe ? "rgba(139,92,246,0.3)" : "var(--border-subtle)"}`,
    }}>
      {player.avatarUrl
        ? <img src={player.avatarUrl} alt="" style={{ width: 22, height: 22, borderRadius: "50%", objectFit: "cover" }} />
        : <div style={{ width: 22, height: 22, borderRadius: "50%", background: "#8B5CF6", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, color: "#fff", fontWeight: 800 }}>
            {player.name.charAt(0).toUpperCase()}
          </div>
      }
      <div>
        <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-primary)", lineHeight: 1 }}>{isMe ? "You" : player.name.split(" ")[0]}</div>
        <div style={{ fontSize: 10, color: "var(--text-muted)", lineHeight: 1 }}>{score} pts</div>
      </div>
    </div>
  );
}

export default function TriviaDuel({ challenge, myId, onAction }: Props) {
  const state = challenge.game_state as unknown as TriviaState;

  const [answered,       setAnswered]       = useState<number | null>(null);
  const [timeLeft,       setTimeLeft]       = useState(SECONDS);
  const [submitting,     setSubmitting]     = useState(false);
  const answeredRef = useRef<number | null>(null);

  const q      = state?.questions?.[state?.currentQuestion ?? 0];
  const qIndex = state?.currentQuestion ?? 0;

  // Reset answered state when question advances
  useEffect(() => {
    setAnswered(null);
    answeredRef.current = null;
    setSubmitting(false);
  }, [qIndex]);

  // Sync answered state from server (so rejoining players see their past answer)
  useEffect(() => {
    const myAnswer = state?.playerAnswers?.[myId]?.[qIndex];
    if (myAnswer !== undefined && answeredRef.current === null) {
      setAnswered(myAnswer.answerIndex);
      answeredRef.current = myAnswer.answerIndex;
    }
  }, [state, myId, qIndex]);

  // Countdown timer
  useEffect(() => {
    if (state?.phase !== "playing" || !state?.questionStartMs) return;
    const update = () => {
      const elapsed = (Date.now() - state.questionStartMs) / 1000;
      setTimeLeft(Math.max(0, Math.ceil(SECONDS - elapsed)));
    };
    update();
    const t = setInterval(update, 200);
    return () => clearInterval(t);
  }, [state?.questionStartMs, state?.phase]);

  async function submitAnswer(index: number) {
    if (answeredRef.current !== null || submitting) return;
    answeredRef.current = index;
    setAnswered(index);
    setSubmitting(true);
    await onAction("answer", { answerIndex: index });
    setSubmitting(false);
  }

  const activePlayers = challenge.players.filter(p => p.status !== "left");
  const scores        = (state?.scores ?? {}) as Record<string, number>;

  // ── WAITING LOBBY ────────────────────────────────────────────────────────────
  if (!state || state.phase === "waiting" || challenge.status === "open" || challenge.status === "locked") {
    return (
      <div style={{ padding: "32px 20px", maxWidth: 480, margin: "0 auto" }}>
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <div style={{ width: 64, height: 64, borderRadius: 18, background: "rgba(139,92,246,0.12)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 14px" }}>
            <Brain size={30} color="#8B5CF6" strokeWidth={1.5} />
          </div>
          <div style={{ fontSize: 20, fontWeight: 800, color: "var(--text-primary)", marginBottom: 6 }}>Trivia Duel</div>
          <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
            {challenge.status === "open"
              ? `Waiting for ${Math.max(0, (challenge.players.filter(p => p.status !== "left").length < 2 ? 2 : 2) - activePlayers.length)} more player${activePlayers.length === 1 ? "" : "s"} to join…`
              : "All players joined — game starting…"
            }
          </div>
        </div>

        <div style={{ marginBottom: 20 }}>
          {activePlayers.map(p => (
            <div key={p.user_id} style={{
              display: "flex", alignItems: "center", gap: 10,
              padding: "11px 14px", borderRadius: 12,
              background: p.user_id === myId ? "rgba(139,92,246,0.08)" : "var(--bg-secondary)",
              border: `1px solid ${p.user_id === myId ? "rgba(139,92,246,0.22)" : "var(--border-subtle)"}`,
              marginBottom: 8,
            }}>
              {p.avatarUrl
                ? <img src={p.avatarUrl} alt="" style={{ width: 34, height: 34, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} />
                : <div style={{ width: 34, height: 34, borderRadius: "50%", background: "#8B5CF6", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, color: "#fff", fontWeight: 800, flexShrink: 0 }}>{p.name.charAt(0)}</div>
              }
              <div style={{ flex: 1, fontSize: 14, fontWeight: 700, color: "var(--text-primary)" }}>
                {p.user_id === myId ? "You" : p.name}
              </div>
              <CheckCircle2 size={16} color="#22C55E" strokeWidth={2} />
            </div>
          ))}
        </div>

        <div style={{ background: "var(--bg-secondary)", border: "1px solid var(--border-subtle)", borderRadius: 12, padding: "12px 14px" }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 8 }}>Rules</div>
          <ul style={{ margin: 0, padding: "0 0 0 16px", fontSize: 12, color: "var(--text-muted)", lineHeight: 2 }}>
            <li>7 questions, 15 seconds each</li>
            <li>Faster correct answers earn more points (up to 150 pts)</li>
            <li>All players answer simultaneously — no turns</li>
          </ul>
        </div>
      </div>
    );
  }

  // ── RESULTS ──────────────────────────────────────────────────────────────────
  if (state.phase === "finished" || challenge.status === "completed") {
    const sorted = [...activePlayers].sort(
      (a, b) => (scores[b.user_id] ?? 0) - (scores[a.user_id] ?? 0)
    );
    const winner = sorted[0];
    const iWon   = winner?.user_id === myId;

    return (
      <div style={{ padding: "32px 20px", maxWidth: 480, margin: "0 auto" }}>
        <div style={{ textAlign: "center", marginBottom: 28 }}>
          <div style={{ fontSize: 48, marginBottom: 10 }}>{iWon ? "🏆" : "🎮"}</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: "var(--text-primary)", marginBottom: 4 }}>
            {iWon ? "You won!" : winner ? `${winner.name.split(" ")[0]} wins!` : "Game over!"}
          </div>
          <div style={{ fontSize: 13, color: "var(--text-muted)" }}>Final scores</div>
        </div>

        <div style={{ marginBottom: 28 }}>
          {sorted.map((p, i) => (
            <div key={p.user_id} style={{
              display: "flex", alignItems: "center", gap: 12,
              padding: "13px 16px", borderRadius: 14,
              background: p.user_id === myId ? "rgba(139,92,246,0.08)" : "var(--bg-secondary)",
              border: `1px solid ${p.user_id === myId ? "rgba(139,92,246,0.25)" : "var(--border-subtle)"}`,
              marginBottom: 8,
            }}>
              <div style={{ width: 28, height: 28, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, background: i === 0 ? "#D4A820" : "var(--bg-card)", color: i === 0 ? "#050D18" : "var(--text-muted)", fontWeight: 800 }}>
                {i + 1}
              </div>
              {p.avatarUrl
                ? <img src={p.avatarUrl} alt="" style={{ width: 32, height: 32, borderRadius: "50%", objectFit: "cover" }} />
                : <div style={{ width: 32, height: 32, borderRadius: "50%", background: "#8B5CF6", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, color: "#fff", fontWeight: 800 }}>{p.name.charAt(0)}</div>
              }
              <div style={{ flex: 1, fontSize: 14, fontWeight: 700, color: "var(--text-primary)" }}>
                {p.user_id === myId ? "You" : p.name}
              </div>
              <div style={{ fontSize: 16, fontWeight: 800, color: i === 0 ? "#D4A820" : "var(--text-primary)" }}>
                {scores[p.user_id] ?? 0} <span style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted)" }}>pts</span>
              </div>
            </div>
          ))}
        </div>

        <button
          onClick={() => window.history.back()}
          style={{ width: "100%", padding: "13px", borderRadius: 12, border: "none", background: "#8B5CF6", color: "#fff", fontSize: 14, fontWeight: 800, cursor: "pointer" }}
        >
          Back to Games Room
        </button>
      </div>
    );
  }

  // ── IN PROGRESS ───────────────────────────────────────────────────────────────
  if (!q) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: 48, color: "var(--text-muted)", fontSize: 14 }}>
        Loading question…
      </div>
    );
  }

  const myAnswerRecord  = state.playerAnswers?.[myId]?.[qIndex];
  const hasAnswered     = myAnswerRecord !== undefined || answered !== null;
  const displayAnswer   = answered ?? myAnswerRecord?.answerIndex ?? null;
  const timerPct        = (timeLeft / SECONDS) * 100;
  const timerColor      = timeLeft > 8 ? "#22C55E" : timeLeft > 4 ? "#D4A820" : "#EF4444";

  const answeredCounts = activePlayers.filter(
    p => state.playerAnswers?.[p.user_id]?.[qIndex] !== undefined
  ).length;

  return (
    <div style={{ padding: "20px 16px", maxWidth: 520, margin: "0 auto" }}>
      {/* Scoreboard */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 18 }}>
        {activePlayers.map(p => (
          <PlayerPill
            key={p.user_id}
            player={p}
            score={scores[p.user_id] ?? 0}
            isMe={p.user_id === myId}
          />
        ))}
      </div>

      {/* Progress + Timer */}
      <div style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
            Question {qIndex + 1} of {state.questions.length}
          </span>
          <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 13, fontWeight: 800, color: timerColor }}>
            <Clock size={13} strokeWidth={2.5} />
            {timeLeft}s
          </span>
        </div>
        {/* Timer bar */}
        <div style={{ height: 4, borderRadius: 2, background: "var(--bg-card)", overflow: "hidden" }}>
          <div style={{
            height: "100%", borderRadius: 2,
            width: `${timerPct}%`,
            background: timerColor,
            transition: "width 0.2s linear, background 0.3s",
          }} />
        </div>
      </div>

      {/* Category tag */}
      <div style={{ fontSize: 10, fontWeight: 700, color: "#8B5CF6", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>
        {q.category}
      </div>

      {/* Question */}
      <div style={{
        fontSize: 17, fontWeight: 700, color: "var(--text-primary)",
        lineHeight: 1.45, marginBottom: 22,
        padding: "16px", background: "var(--bg-secondary)",
        border: "1px solid var(--border-subtle)", borderRadius: 14,
      }}>
        {q.question}
      </div>

      {/* Options */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 16 }}>
        {q.options.map((opt, i) => {
          const isSelected = displayAnswer === i;
          let bg      = "var(--bg-secondary)";
          let border  = "1px solid var(--border-subtle)";
          let color   = "var(--text-primary)";
          let opacity = 1;

          if (hasAnswered) {
            if (isSelected) {
              bg     = "rgba(139,92,246,0.12)";
              border = "1.5px solid #8B5CF6";
              color  = "#8B5CF6";
            } else {
              opacity = 0.4;
            }
          }

          return (
            <button
              key={i}
              onClick={() => !hasAnswered && submitAnswer(i)}
              disabled={hasAnswered || submitting}
              style={{
                padding: "14px 12px", borderRadius: 12, border, background: bg,
                color, cursor: hasAnswered ? "default" : "pointer",
                textAlign: "left", fontSize: 13, fontWeight: 600, lineHeight: 1.35,
                opacity, transition: "all 0.15s",
                display: "flex", alignItems: "flex-start", gap: 8,
              }}
            >
              <span style={{
                display: "flex", alignItems: "center", justifyContent: "center",
                width: 22, height: 22, borderRadius: 6, flexShrink: 0,
                background: isSelected && hasAnswered ? "#8B5CF6" : "var(--bg-card)",
                color: isSelected && hasAnswered ? "#fff" : "var(--text-muted)",
                fontSize: 11, fontWeight: 800,
              }}>
                {OPTION_LETTERS[i]}
              </span>
              {opt}
            </button>
          );
        })}
      </div>

      {/* Waiting indicator */}
      {hasAnswered && (
        <div style={{ textAlign: "center", fontSize: 12, color: "var(--text-muted)", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
          <CheckCircle2 size={14} color="#22C55E" strokeWidth={2} />
          Answer locked in · {answeredCounts}/{activePlayers.length} answered
        </div>
      )}
    </div>
  );
}
