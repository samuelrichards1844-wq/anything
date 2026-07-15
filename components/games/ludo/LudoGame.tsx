"use client";

import { useState, useEffect, useRef } from "react";
import type { ChallengeData } from "@/components/games/GameShell";
import type { LudoState, Token } from "@/lib/games/definitions/ludo";

// 15×15 grid cell type
type CellType = "blank" | "path" | "safe" | "home_yard" | "home_col" | "center";
type Colour   = "red" | "green" | "yellow" | "blue";

const COLOUR_HEX: Record<Colour, string> = {
  red:    "#EF4444",
  green:  "#22C55E",
  yellow: "#F0C93A",
  blue:   "#1A8FBF",
};

// Simplified board layout for 15×15 grid
// Safe squares on track: positions 0,8,13,21,26,34,39,47 (0-indexed on 52 track)
const SAFE_POSITIONS = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

// Map track index → grid [row, col] (for 15×15 board)
const TRACK_CELLS: [number, number][] = [
  // Bottom row left-to-right (red start at 0)
  [12,6],[11,6],[10,6],[9,6],[8,6],[8,5],[8,4],[8,3],[8,2],
  // Left column up
  [7,2],[6,2],
  // Top-left
  [6,3],[6,4],[6,5],[6,6],
  // Top row
  [5,6],[4,6],[3,6],[2,6],[1,6],
  [1,7],
  // Right of top
  [1,8],[2,8],[3,8],[4,8],[5,8],
  [6,8],[6,9],[6,10],[6,11],[6,12],
  [7,12],
  [8,12],[8,11],[8,10],[8,9],[8,8],
  [9,8],[10,8],[11,8],[12,8],
  [12,7],[13,7],[13,6],
  // Back to start
  [13,6],[12,6],
];

// Home columns for each colour → grid cells
const HOME_COL: Record<Colour, [number, number][]> = {
  red:    [[13,7],[12,7],[11,7],[10,7],[9,7],[8,7]],
  green:  [[7,1],[7,2],[7,3],[7,4],[7,5],[7,6]],
  yellow: [[1,7],[2,7],[3,7],[4,7],[5,7],[6,7]],
  blue:   [[7,13],[7,12],[7,11],[7,10],[7,9],[7,8]],
};

// Home yard corners
const HOME_YARD: Record<Colour, { rows: [number,number]; cols: [number,number] }> = {
  red:    { rows: [9,13],  cols: [9,13]  },
  green:  { rows: [9,13],  cols: [1,5]   },
  yellow: { rows: [1,5],   cols: [1,5]   },
  blue:   { rows: [1,5],   cols: [9,13]  },
};

function buildGrid(): (CellType | Colour)[][] {
  const g: (CellType | Colour)[][] = Array(15).fill(null).map(() => Array(15).fill("blank"));
  // Track cells
  for (let i = 0; i < TRACK_CELLS.length; i++) {
    const [r, c] = TRACK_CELLS[i];
    if (r >= 0 && r < 15 && c >= 0 && c < 15) {
      g[r][c] = SAFE_POSITIONS.has(i) ? "safe" : "path";
    }
  }
  // Home columns
  for (const [colour, cells] of Object.entries(HOME_COL) as [Colour, [number,number][]][]) {
    for (const [r, c] of cells) g[r][c] = colour;
  }
  // Center
  for (let r = 6; r <= 8; r++) for (let c = 6; c <= 8; c++) g[r][c] = "center";
  // Home yards
  for (const [colour, hy] of Object.entries(HOME_YARD) as [Colour, { rows: [number,number]; cols: [number,number] }][]) {
    for (let r = hy.rows[0]; r <= hy.rows[1]; r++)
      for (let c = hy.cols[0]; c <= hy.cols[1]; c++)
        g[r][c] = colour + "_yard" as CellType;
  }
  return g;
}

function trackCellForToken(colour: Colour, token: Token): [number, number] | null {
  if (token.pos === "track") {
    const START_IDX: Record<Colour, number> = { red: 0, green: 13, yellow: 26, blue: 39 };
    const progress = (token.index - START_IDX[colour] + 52) % 52;
    return TRACK_CELLS[token.index] ?? null;
  }
  if (token.pos === "column") {
    const col = HOME_COL[colour];
    return col[token.index - 1] ?? null;
  }
  return null;
}

const DICE_PIPS: Record<number, [number, number][]> = {
  1: [[1,1]],
  2: [[0,0],[2,2]],
  3: [[0,0],[1,1],[2,2]],
  4: [[0,0],[0,2],[2,0],[2,2]],
  5: [[0,0],[0,2],[1,1],[2,0],[2,2]],
  6: [[0,0],[0,2],[1,0],[1,2],[2,0],[2,2]],
};

function DiceFace({ value, rolling }: { value?: number; rolling?: boolean }) {
  const pips = value ? DICE_PIPS[value] : [];
  return (
    <div style={{
      width: 52, height: 52, borderRadius: 12,
      background: "var(--bg-secondary)", border: "2px solid var(--border-subtle)",
      display: "grid", gridTemplateColumns: "repeat(3, 1fr)",
      padding: 8, gap: 2, position: "relative",
      animation: rolling ? "ludo-shake 0.3s ease" : "none",
    }}>
      {Array(9).fill(null).map((_, i) => {
        const row = Math.floor(i / 3);
        const col = i % 3;
        const hasPip = pips.some(([r, c]) => r === row && c === col);
        return (
          <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
            {hasPip && <div style={{ width: 9, height: 9, borderRadius: "50%", background: "#D4A820" }} />}
          </div>
        );
      })}
      {!value && <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18, color: "var(--text-muted)" }}>?</div>}
    </div>
  );
}

interface Props {
  challenge: ChallengeData;
  myId:      string;
  onAction:  (type: string, payload?: Record<string, unknown>) => Promise<Record<string, unknown>>;
}

export default function LudoGame({ challenge, myId, onAction }: Props) {
  const state        = challenge.game_state as unknown as LudoState;
  const phase        = state?.phase ?? "playing";
  const tokens       = state?.tokens ?? {};
  const colourByUser = state?.colourByUser ?? {};
  const dice         = state?.dice ?? { sixStreak: 0 };
  const awaitingMove = state?.awaitingMove ?? false;
  const turnOrder    = state?.turnOrder ?? [];
  const currentIdx   = state?.currentIdx ?? 0;
  const isMyTurn     = turnOrder[currentIdx] === myId;
  const myColour     = colourByUser[myId] as Colour | undefined;

  const [submitting, setSubmitting] = useState(false);
  const [rolling,    setRolling]    = useState(false);

  const activePlayers = challenge.players.filter(p => p.status !== "left");
  const CELL_PX = Math.min(24, Math.floor((typeof window !== "undefined" ? Math.min(window.innerWidth, 400) : 360) / 16));

  async function handleRoll() {
    if (!isMyTurn || awaitingMove || submitting) return;
    setRolling(true);
    setSubmitting(true);
    await onAction("roll");
    setSubmitting(false);
    setTimeout(() => setRolling(false), 350);
  }

  async function handleMove(tokenIdx: number) {
    if (!isMyTurn || !awaitingMove || submitting) return;
    setSubmitting(true);
    await onAction("move", { tokenIndex: tokenIdx });
    setSubmitting(false);
  }

  if (phase === "done" || challenge.status === "completed") {
    const sorted = [...activePlayers].sort((a, b) => {
      const ta = (tokens[a.user_id] ?? []).filter((t: Token) => t.pos === "finished").length;
      const tb = (tokens[b.user_id] ?? []).filter((t: Token) => t.pos === "finished").length;
      return tb - ta;
    });
    const winner = sorted[0];
    return (
      <div style={{ padding: "32px 20px", maxWidth: 440, margin: "0 auto", textAlign: "center" }}>
        <div style={{ fontSize: 52, marginBottom: 10 }}>🎲</div>
        <div style={{ fontSize: 20, fontWeight: 800, color: "var(--text-primary)", marginBottom: 4 }}>
          {winner?.user_id === myId ? "You win!" : `${winner?.name?.split(" ")[0] ?? "Someone"} wins!`}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 20, marginBottom: 24 }}>
          {sorted.map((p, i) => {
            const fin = (tokens[p.user_id] ?? []).filter((t: Token) => t.pos === "finished").length;
            return (
              <div key={p.user_id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "11px 14px", borderRadius: 12, background: p.user_id === myId ? "rgba(139,92,246,0.08)" : "var(--bg-secondary)", border: `1px solid ${p.user_id === myId ? "rgba(139,92,246,0.25)" : "var(--border-subtle)"}` }}>
                <span style={{ fontSize: 16 }}>{["🥇","🥈","🥉","4️⃣"][i]}</span>
                <span style={{ flex: 1, fontSize: 14, fontWeight: 700, color: "var(--text-primary)" }}>{p.user_id === myId ? "You" : p.name}</span>
                <span style={{ fontSize: 12, color: colourByUser[p.user_id] ? COLOUR_HEX[colourByUser[p.user_id] as Colour] : "var(--text-muted)", fontWeight: 700 }}>{fin}/4 home</span>
              </div>
            );
          })}
        </div>
        <button onClick={() => window.history.back()} style={{ padding: "12px 24px", borderRadius: 12, border: "none", background: "#8B5CF6", color: "#fff", fontSize: 14, fontWeight: 800, cursor: "pointer" }}>
          Back to Games Room
        </button>
      </div>
    );
  }

  // Build a simple visual representation — tokens overlaid on the track
  // We render a flat board description with colour-coded spots

  const currentUserId = turnOrder[currentIdx];
  const currentPlayer = activePlayers.find(p => p.user_id === currentUserId);

  // Find legal token indices for my colour
  let legalTokens: number[] = [];
  if (isMyTurn && awaitingMove && myColour) {
    const myTokens = tokens[myId] ?? [];
    const dv = dice.value ?? 0;
    myTokens.forEach((t, i) => {
      if (t.pos === "home" && dv === 6) legalTokens.push(i);
      else if (t.pos === "track" || t.pos === "column") legalTokens.push(i);
    });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "12px 16px", gap: 12 }}>

      {/* Players row */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
        {activePlayers.map(p => {
          const colour  = colourByUser[p.user_id] as Colour | undefined;
          const isCur   = p.user_id === currentUserId;
          const isMe    = p.user_id === myId;
          const fin     = (tokens[p.user_id] ?? []).filter((t: Token) => t.pos === "finished").length;
          return (
            <div key={p.user_id} style={{
              display: "flex", alignItems: "center", gap: 6,
              padding: "5px 10px", borderRadius: 20,
              background: isCur ? (colour ? COLOUR_HEX[colour] + "22" : "rgba(212,168,32,0.12)") : "var(--bg-secondary)",
              border: `1.5px solid ${isCur ? (colour ? COLOUR_HEX[colour] : "#D4A820") : "var(--border-subtle)"}`,
            }}>
              <div style={{ width: 10, height: 10, borderRadius: "50%", background: colour ? COLOUR_HEX[colour] : "#ccc", flexShrink: 0 }}/>
              <span style={{ fontSize: 12, fontWeight: isMe ? 800 : 500, color: "var(--text-primary)" }}>{isMe ? "You" : p.name.split(" ")[0]}</span>
              <span style={{ fontSize: 10, color: "var(--text-muted)" }}>{fin}/4</span>
            </div>
          );
        })}
      </div>

      {/* Token display per player */}
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap", justifyContent: "center" }}>
        {activePlayers.map(p => {
          const colour   = colourByUser[p.user_id] as Colour | undefined;
          const myTokens = tokens[p.user_id] ?? [];
          const isMe     = p.user_id === myId;
          return (
            <div key={p.user_id} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
              <span style={{ fontSize: 10, color: "var(--text-muted)", fontWeight: 700 }}>{isMe ? "You" : p.name.split(" ")[0]}</span>
              <div style={{ display: "flex", gap: 4 }}>
                {myTokens.map((t, ti) => {
                  const isLegal  = legalTokens.includes(ti);
                  const finished = t.pos === "finished";
                  return (
                    <div
                      key={ti}
                      onClick={() => isLegal ? handleMove(ti) : undefined}
                      style={{
                        width: 32, height: 32, borderRadius: "50%",
                        background: finished ? "#D4A820" : colour ? COLOUR_HEX[colour] : "#ccc",
                        border: isLegal ? "3px solid #D4A820" : "2px solid rgba(255,255,255,0.2)",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        cursor: isLegal ? "pointer" : "default",
                        animation: isLegal ? "ludo-pulse 0.8s ease-in-out infinite alternate" : "none",
                        fontSize: 10, fontWeight: 800, color: "#fff",
                        opacity: finished ? 0.6 : 1,
                      }}
                    >
                      {finished ? "✓" : t.pos === "home" ? "🏠" : ti + 1}
                    </div>
                  );
                })}
              </div>
              <div style={{ display: "flex", gap: 3, marginTop: 2 }}>
                {myTokens.map((t, ti) => (
                  <span key={ti} style={{ fontSize: 9, color: "var(--text-muted)" }}>
                    {t.pos === "home" ? "H" : t.pos === "finished" ? "✓" : t.pos === "column" ? `C${t.index}` : `T${t.index}`}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Turn + dice */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: isMyTurn ? "#22C55E" : "var(--text-muted)" }}>
          {isMyTurn
            ? (awaitingMove ? "Pick a token to move" : "Your turn — roll the dice!")
            : `${currentPlayer?.name?.split(" ")[0] ?? "…"}'s turn`
          }
        </div>

        <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
          <DiceFace value={dice.value} rolling={rolling} />

          {isMyTurn && !awaitingMove && !submitting && (
            <button
              onClick={handleRoll}
              style={{
                padding: "12px 24px", borderRadius: 12, border: "none",
                background: "#D4A820", color: "#000",
                fontSize: 14, fontWeight: 800, cursor: "pointer",
              }}
            >
              ROLL
            </button>
          )}
          {isMyTurn && awaitingMove && (
            <div style={{ fontSize: 13, color: "var(--text-muted)", maxWidth: 120, textAlign: "center" }}>
              Rolled {dice.value} — tap a token above
            </div>
          )}
        </div>

        {dice.sixStreak > 0 && (
          <div style={{ fontSize: 11, color: "#D4A820", fontWeight: 700 }}>
            {dice.sixStreak === 2 ? "⚠️ Two 6s! One more voids turn" : "🎲 Roll again!"}
          </div>
        )}
      </div>

      <style>{`
        @keyframes ludo-pulse {
          from { box-shadow: 0 0 0 0 #D4A82066; }
          to   { box-shadow: 0 0 0 8px #D4A82000; }
        }
        @keyframes ludo-shake {
          0%,100% { transform: rotate(0); }
          25%      { transform: rotate(-15deg); }
          75%      { transform: rotate(15deg); }
        }
      `}</style>
    </div>
  );
}
