"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ChallengeData } from "@/components/games/GameShell";
import WordGameFrame from "./WordGameFrame";

type Feedback = { kind: "valid"; points: number; word: string } | { kind: "invalid"; reason: string } | null;

function calcPoints(word: string): number {
  const len = word.replace(/QU/gi, "QQ").length;
  if (len <= 2) return 0;
  if (len === 3) return 100;
  if (len === 4) return 400;
  if (len === 5) return 800;
  if (len === 6) return 1400;
  if (len === 7) return 1800;
  return 1800 + (len - 7) * 400;
}

interface Props {
  challenge: ChallengeData;
  myId:      string;
  onAction:  (type: string, payload?: Record<string, unknown>) => Promise<void>;
}

export default function AnagramsGame({ challenge, myId, onAction }: Props) {
  const state   = challenge.game_state as Record<string, unknown>;
  const material = state.material as { kind: "anagram"; letters: string[] } | undefined;
  const letters  = material?.letters ?? [];

  // staged = indices into letters[]
  const [staged,   setStaged]   = useState<number[]>([]);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [submitting, setSubmitting] = useState(false);
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Clear feedback after 1.8s
  function showFeedback(fb: Feedback) {
    clearTimeout(feedbackTimer.current);
    setFeedback(fb);
    feedbackTimer.current = setTimeout(() => setFeedback(null), 1800);
  }

  function stageLetter(idx: number) {
    if (staged.includes(idx)) return;
    setStaged(prev => [...prev, idx]);
  }

  function unstage(pos: number) {
    setStaged(prev => prev.filter((_, i) => i !== pos));
  }

  function shuffle() {
    setStaged([]);
  }

  function backspace() {
    setStaged(prev => prev.slice(0, -1));
  }

  const submit = useCallback(async () => {
    if (staged.length < 3 || submitting) return;
    const word = staged.map(i => letters[i]).join("").toUpperCase();
    setSubmitting(true);

    const res = await fetch(`/api/games/${challenge.id}/action`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ type: "submit_word", payload: { word } }),
    });
    const data = await res.json();
    setSubmitting(false);
    setStaged([]);

    if (res.ok && data.ok !== false) {
      showFeedback({ kind: "valid", points: calcPoints(word), word });
    } else {
      showFeedback({ kind: "invalid", reason: data.error ?? "not a word" });
    }
  }, [staged, submitting, letters, challenge.id, onAction]);

  // Keyboard
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Enter")     submit();
      if (e.key === "Backspace") backspace();
      if (e.key === "Escape")    setStaged([]);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [submit]);

  const isDone = state.phase === "done";
  const word   = staged.map(i => letters[i]).join("");

  return (
    <WordGameFrame challenge={challenge} myId={myId} feedback={feedback}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "18px 16px", gap: 18 }}>

        {/* ── Staging row ── */}
        <div style={{
          display: "flex", gap: 6, justifyContent: "center", alignItems: "center",
          minHeight: 48, flexWrap: "wrap",
        }}>
          {staged.length === 0
            ? <span style={{ fontSize: 12, color: "var(--text-muted)", fontStyle: "italic" }}>Tap letters to build a word</span>
            : staged.map((li, pos) => (
                <button
                  key={pos}
                  onClick={() => unstage(pos)}
                  disabled={isDone}
                  style={{
                    width: 44, height: 44, borderRadius: 10,
                    background: "rgba(212,168,32,0.12)",
                    border: "2px solid rgba(212,168,32,0.55)",
                    color: "#D4A820", fontSize: 20, fontWeight: 900,
                    cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
                    fontFamily: "var(--font-syne), sans-serif",
                  }}
                >
                  {letters[li]}
                </button>
              ))
          }
        </div>

        {/* ── Letter pool ── */}
        <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
          {letters.map((letter, i) => {
            const used = staged.includes(i);
            return (
              <button
                key={i}
                onClick={() => stageLetter(i)}
                disabled={used || isDone}
                style={{
                  width: 50, height: 50, borderRadius: 12,
                  background: used ? "var(--bg-card)" : "var(--bg-secondary)",
                  border: `2px solid ${used ? "var(--border-subtle)" : "var(--border-default, var(--border-subtle))"}`,
                  color: used ? "var(--text-muted)" : "var(--text-primary)",
                  fontSize: 22, fontWeight: 900,
                  cursor: used ? "default" : "pointer",
                  opacity: used ? 0.35 : 1,
                  transition: "opacity 0.15s",
                  fontFamily: "var(--font-syne), sans-serif",
                }}
              >
                {letter}
              </button>
            );
          })}
        </div>

        {/* ── Controls ── */}
        <div style={{ display: "flex", gap: 10 }}>
          <button
            onClick={shuffle}
            disabled={isDone}
            style={{
              padding: "10px 18px", borderRadius: 10,
              border: "1px solid var(--border-subtle)",
              background: "var(--bg-secondary)",
              color: "var(--text-muted)", fontSize: 13, fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Clear
          </button>
          <button
            onClick={backspace}
            disabled={staged.length === 0 || isDone}
            style={{
              padding: "10px 18px", borderRadius: 10,
              border: "1px solid var(--border-subtle)",
              background: "var(--bg-secondary)",
              color: "var(--text-muted)", fontSize: 13, fontWeight: 700,
              cursor: staged.length === 0 ? "default" : "pointer",
              opacity: staged.length === 0 ? 0.45 : 1,
            }}
          >
            ⌫
          </button>
          <button
            onClick={submit}
            disabled={staged.length < 3 || submitting || isDone}
            style={{
              padding: "10px 22px", borderRadius: 10, border: "none",
              background: staged.length >= 3 ? "#D4A820" : "var(--bg-card)",
              color: staged.length >= 3 ? "#000" : "var(--text-muted)",
              fontSize: 13, fontWeight: 800,
              cursor: staged.length < 3 ? "default" : "pointer",
              transition: "background 0.2s, color 0.2s",
              opacity: submitting ? 0.65 : 1,
            }}
          >
            {submitting ? "…" : `Submit${word.length >= 3 ? ` "${word}"` : ""}`}
          </button>
        </div>
      </div>
    </WordGameFrame>
  );
}
