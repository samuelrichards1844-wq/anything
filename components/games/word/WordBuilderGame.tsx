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
  onAction:  (type: string, payload?: Record<string, unknown>) => Promise<Record<string, unknown>>;
}

const DIGRAPHS = new Set(["TH","ER","IN","AN","RE","ND","ST","ES","EN","ED","OR","TI","AR","TE"]);
const GOLD = "#D4A820";

export default function WordBuilderGame({ challenge, myId, onAction }: Props) {
  const state        = challenge.game_state as Record<string, unknown>;
  const material     = state.material as { kind: "word_builder"; tiles: string[] } | undefined;
  const tiles        = material?.tiles ?? [];
  const currentRound = (state.currentRound as number | undefined) ?? 0;

  const [staged,     setStaged]     = useState<number[]>([]);
  const [feedback,   setFeedback]   = useState<Feedback>(null);
  const [submitting, setSubmitting] = useState(false);
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Reset between rounds
  useEffect(() => {
    setStaged([]);
    setFeedback(null);
  }, [currentRound]);

  function showFeedback(fb: Feedback) {
    clearTimeout(feedbackTimer.current);
    setFeedback(fb);
    feedbackTimer.current = setTimeout(() => setFeedback(null), 1800);
  }

  function stageTile(idx: number) {
    if (staged.includes(idx)) return;
    setStaged(prev => [...prev, idx]);
  }

  function unstage(pos: number) {
    setStaged(prev => prev.filter((_, i) => i !== pos));
  }

  const submit = useCallback(async () => {
    if (staged.length < 1 || submitting) return;
    const word = staged.map(i => tiles[i]).join("").toUpperCase();
    if (word.replace("QU","QQ").length < 3) { showFeedback({ kind: "invalid", reason: "Word too short" }); return; }

    setSubmitting(true);
    setStaged([]);

    const result = await onAction("submit_word", { word });
    setSubmitting(false);

    if (result._ok) {
      showFeedback({ kind: "valid", points: calcPoints(word), word });
    } else {
      showFeedback({ kind: "invalid", reason: result.error as string ?? "not a word" });
    }
  }, [staged, submitting, tiles, onAction]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Enter")     submit();
      if (e.key === "Backspace") setStaged(prev => prev.slice(0, -1));
      if (e.key === "Escape")    setStaged([]);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [submit]);

  const isDisabled = state.phase === "done" || state.phase === "round_summary";
  const builtWord  = staged.map(i => tiles[i]).join("");

  return (
    <WordGameFrame challenge={challenge} myId={myId} feedback={feedback} onAction={onAction}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "18px 16px", gap: 18 }}>

        {/* ── Staging row ── */}
        <div style={{
          display: "flex", gap: 5, justifyContent: "center", alignItems: "center",
          minHeight: 52, flexWrap: "wrap", padding: "0 4px",
        }}>
          {staged.length === 0
            ? <span style={{ fontSize: 12, color: "var(--text-muted)", fontStyle: "italic" }}>Snap tiles to build a word</span>
            : staged.map((ti, pos) => {
                const tile  = tiles[ti];
                const isDig = DIGRAPHS.has(tile);
                return (
                  <button
                    key={pos}
                    onClick={() => unstage(pos)}
                    disabled={isDisabled}
                    style={{
                      padding: "0 10px", height: 48, borderRadius: 10,
                      background: "rgba(212,168,32,0.12)",
                      border: `2px solid ${isDig ? GOLD : "rgba(212,168,32,0.55)"}`,
                      color: GOLD, fontSize: isDig ? 14 : 20, fontWeight: 900,
                      cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
                      fontFamily: "var(--font-syne), sans-serif",
                      minWidth: isDig ? 52 : 44,
                    }}
                  >
                    {tile}
                  </button>
                );
              })
          }
        </div>

        {/* ── Tile pool ── */}
        <div style={{ display: "flex", gap: 7, justifyContent: "center", flexWrap: "wrap", maxWidth: 340 }}>
          {tiles.map((tile, i) => {
            const used  = staged.includes(i);
            const isDig = DIGRAPHS.has(tile);
            return (
              <button
                key={i}
                onClick={() => stageTile(i)}
                disabled={used || isDisabled}
                style={{
                  padding: "0 12px", height: 52, borderRadius: 12,
                  background: used ? "var(--bg-card)" : "var(--bg-secondary)",
                  border: `2px solid ${isDig ? (used ? "var(--border-subtle)" : GOLD) : "var(--border-subtle)"}`,
                  color: used ? "var(--text-muted)" : "var(--text-primary)",
                  fontSize: isDig ? 14 : 22, fontWeight: 900,
                  cursor: used ? "default" : "pointer",
                  opacity: used ? 0.3 : 1,
                  transition: "opacity 0.15s",
                  fontFamily: "var(--font-syne), sans-serif",
                  minWidth: isDig ? 52 : 46,
                  position: "relative",
                }}
              >
                {tile}
                {isDig && !used && (
                  <span style={{ position: "absolute", top: 2, right: 3, fontSize: 7, fontWeight: 800, color: GOLD, lineHeight: 1 }}>2</span>
                )}
              </button>
            );
          })}
        </div>

        {/* ── Controls ── */}
        <div style={{ display: "flex", gap: 10 }}>
          <button
            onClick={() => setStaged([])}
            disabled={isDisabled}
            style={{
              padding: "10px 18px", borderRadius: 10,
              border: "1px solid var(--border-subtle)",
              background: "var(--bg-secondary)",
              color: "var(--text-muted)", fontSize: 13, fontWeight: 700, cursor: "pointer",
            }}
          >
            Clear
          </button>
          <button
            onClick={() => setStaged(prev => prev.slice(0, -1))}
            disabled={staged.length === 0 || isDisabled}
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
            disabled={staged.length < 1 || submitting || isDisabled}
            style={{
              padding: "10px 22px", borderRadius: 10, border: "none",
              background: staged.length >= 1 ? GOLD : "var(--bg-card)",
              color: staged.length >= 1 ? "#000" : "var(--text-muted)",
              fontSize: 13, fontWeight: 800,
              cursor: staged.length < 1 ? "default" : "pointer",
              transition: "background 0.2s, color 0.2s",
              opacity: submitting ? 0.65 : 1,
            }}
          >
            {submitting ? "…" : `Submit${builtWord ? ` "${builtWord}"` : ""}`}
          </button>
        </div>
      </div>
    </WordGameFrame>
  );
}
