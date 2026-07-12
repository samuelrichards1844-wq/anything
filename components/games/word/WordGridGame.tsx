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

const GOLD = "#D4A820";
const GRID  = 4; // 4×4

function adjacent(a: number, b: number): boolean {
  const ar = Math.floor(a / GRID), ac = a % GRID;
  const br = Math.floor(b / GRID), bc = b % GRID;
  return Math.abs(ar - br) <= 1 && Math.abs(ac - bc) <= 1 && a !== b;
}

export default function WordGridGame({ challenge, myId, onAction }: Props) {
  const state    = challenge.game_state as Record<string, unknown>;
  const material = state.material as { kind: "word_grid"; board: string[] } | undefined;
  const board    = material?.board ?? Array(16).fill("?");

  const [path,       setPath]       = useState<number[]>([]);
  const [tracing,    setTracing]    = useState(false);
  const [feedback,   setFeedback]   = useState<Feedback>(null);
  const [submitting, setSubmitting] = useState(false);
  const cellRefs   = useRef<(HTMLDivElement | null)[]>(Array(16).fill(null));
  const gridRef    = useRef<HTMLDivElement>(null);
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  function showFeedback(fb: Feedback) {
    clearTimeout(feedbackTimer.current);
    setFeedback(fb);
    feedbackTimer.current = setTimeout(() => setFeedback(null), 1800);
  }

  const submitPath = useCallback(async (p: number[]) => {
    if (p.length < 3 || submitting) return;
    const word = p.map(i => board[i]).join("").toUpperCase();

    setSubmitting(true);
    const res = await fetch(`/api/games/${challenge.id}/action`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ type: "submit_word", payload: { word, path: p } }),
    });
    const data = await res.json();
    setSubmitting(false);

    if (res.ok && data.ok !== false) {
      showFeedback({ kind: "valid", points: calcPoints(word), word });
    } else {
      showFeedback({ kind: "invalid", reason: data.error ?? "not a word" });
    }
  }, [board, challenge.id, onAction, submitting]);

  function cellIndexFromPoint(x: number, y: number): number | null {
    for (let i = 0; i < 16; i++) {
      const el = cellRefs.current[i];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return i;
    }
    return null;
  }

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    const idx = cellIndexFromPoint(e.clientX, e.clientY);
    if (idx === null) return;
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    setTracing(true);
    setPath([idx]);
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!tracing) return;
    const idx = cellIndexFromPoint(e.clientX, e.clientY);
    if (idx === null) return;
    setPath(prev => {
      if (prev.includes(idx)) return prev;
      const last = prev[prev.length - 1];
      if (last !== undefined && !adjacent(last, idx)) return prev;
      return [...prev, idx];
    });
  }

  async function onPointerUp() {
    if (!tracing) return;
    setTracing(false);
    const p = path;
    setPath([]);
    await submitPath(p);
  }

  const isDone = state.phase === "done";
  const word   = path.map(i => board[i]).join("");

  // SVG line coordinates
  function cellCenter(idx: number) {
    const el = cellRefs.current[idx];
    if (!el || !gridRef.current) return null;
    const gr = gridRef.current.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    return {
      x: er.left + er.width / 2 - gr.left,
      y: er.top  + er.height / 2 - gr.top,
    };
  }

  const svgLines: { x1: number; y1: number; x2: number; y2: number }[] = [];
  for (let i = 0; i < path.length - 1; i++) {
    const a = cellCenter(path[i]);
    const b = cellCenter(path[i + 1]);
    if (a && b) svgLines.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
  }

  return (
    <WordGameFrame challenge={challenge} myId={myId} feedback={feedback}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "14px 16px", gap: 12 }}>

        {/* ── Traced word display ── */}
        <div style={{ minHeight: 28, fontSize: 18, fontWeight: 800, color: GOLD, letterSpacing: "0.08em", fontFamily: "var(--font-syne), sans-serif" }}>
          {word || (isDone ? "Game over" : "Drag to trace a word")}
        </div>

        {/* ── Grid ── */}
        <div
          ref={gridRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          style={{
            position: "relative",
            display: "grid",
            gridTemplateColumns: "repeat(4, 1fr)",
            gap: 8,
            userSelect: "none",
            touchAction: "none",
            padding: 8,
            borderRadius: 16,
            background: "var(--bg-secondary)",
            border: "1px solid var(--border-subtle)",
            width: "min(360px, 90vw)",
          }}
        >
          {/* SVG overlay */}
          <svg
            style={{
              position: "absolute", inset: 0,
              width: "100%", height: "100%",
              pointerEvents: "none",
              zIndex: 2,
            }}
          >
            {svgLines.map((l, i) => (
              <line
                key={i}
                x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2}
                stroke={GOLD} strokeWidth={6} strokeLinecap="round"
                strokeOpacity={0.75}
              />
            ))}
          </svg>

          {board.map((letter, i) => {
            const inPath = path.includes(i);
            const isHead = path[0] === i;
            return (
              <div
                key={i}
                ref={el => { cellRefs.current[i] = el; }}
                style={{
                  position: "relative", zIndex: 1,
                  aspectRatio: "1",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  borderRadius: 10,
                  background: isHead
                    ? GOLD
                    : inPath
                      ? "rgba(212,168,32,0.18)"
                      : "var(--bg-card)",
                  border: `2px solid ${inPath ? GOLD : "var(--border-subtle)"}`,
                  transition: "background 0.1s, border-color 0.1s",
                  cursor: isDone ? "default" : "pointer",
                }}
              >
                <span style={{
                  fontSize: 20, fontWeight: 900,
                  color: isHead ? "#000" : inPath ? GOLD : "var(--text-primary)",
                  fontFamily: "var(--font-syne), sans-serif",
                  pointerEvents: "none",
                  lineHeight: 1,
                }}>
                  {letter}
                </span>
              </div>
            );
          })}
        </div>

        {word.length > 0 && word.length < 3 && (
          <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Minimum 3 letters — keep dragging</div>
        )}
      </div>
    </WordGameFrame>
  );
}
