"use client";

import { useState, useEffect, useCallback } from "react";
import { Chess } from "chess.js";
import type { ChallengeData } from "@/components/games/GameShell";
import type { ChessState } from "@/lib/games/definitions/chess";
import { PieceComp } from "./pieces";

const FILES = ["a","b","c","d","e","f","g","h"];
const RANKS = [8,7,6,5,4,3,2,1];

interface Props {
  challenge: ChallengeData;
  myId:      string;
  onAction:  (type: string, payload?: Record<string, unknown>) => Promise<Record<string, unknown>>;
}

function parseFen(fen: string): (string | null)[][] {
  const board: (string | null)[][] = Array(8).fill(null).map(() => Array(8).fill(null));
  const rows = fen.split(" ")[0].split("/");
  for (let r = 0; r < 8; r++) {
    let c = 0;
    for (const ch of rows[r]) {
      if (ch >= "1" && ch <= "8") { c += parseInt(ch); }
      else { board[r][c] = ch; c++; }
    }
  }
  return board;
}

function squareToRC(sq: string): [number, number] {
  const f = FILES.indexOf(sq[0]);
  const r = 8 - parseInt(sq[1]);
  return [r, f];
}

function rcToSquare(r: number, c: number): string {
  return FILES[c] + (8 - r);
}

export default function ChessGame({ challenge, myId, onAction }: Props) {
  const state      = challenge.game_state as unknown as ChessState;
  const myColor    = state?.colorByUser?.[myId] ?? null;
  const fen        = state?.fen ?? "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  const phase      = state?.phase ?? "playing";
  const result     = state?.result;
  const moveHistory = state?.moveHistory ?? [];

  const isSpectator = !myColor;
  const flipped     = myColor === "black";

  const [selected,    setSelected]    = useState<string | null>(null);
  const [legalDots,   setLegalDots]   = useState<string[]>([]);
  const [lastFrom,    setLastFrom]     = useState<string | null>(null);
  const [lastTo,      setLastTo]       = useState<string | null>(null);
  const [promotion,   setPromotion]    = useState<{ from: string; to: string } | null>(null);
  const [submitting,  setSubmitting]   = useState(false);
  const [whiteMs,     setWhiteMs]      = useState(state?.clocks?.white ?? 300000);
  const [blackMs,     setBlackMs]      = useState(state?.clocks?.black ?? 300000);

  const activeColor = fen.split(" ")[1] as "w" | "b";
  const isMyTurn    = !isSpectator && myColor === (activeColor === "w" ? "white" : "black") && phase === "playing";

  // Sync clocks from state
  useEffect(() => {
    setWhiteMs(state?.clocks?.white ?? 300000);
    setBlackMs(state?.clocks?.black ?? 300000);
  }, [state?.clocks?.white, state?.clocks?.black]);

  // Tick active clock client-side
  useEffect(() => {
    if (phase !== "playing") return;
    const active: "white" | "black" = activeColor === "w" ? "white" : "black";
    const lastMoveAt = state?.lastMoveAt ? new Date(state.lastMoveAt).getTime() : Date.now();

    const t = setInterval(() => {
      const elapsed = Date.now() - lastMoveAt;
      if (active === "white") setWhiteMs(Math.max(0, (state?.clocks?.white ?? 0) - elapsed));
      else                    setBlackMs(Math.max(0, (state?.clocks?.black ?? 0) - elapsed));
    }, 200);
    return () => clearInterval(t);
  }, [state?.lastMoveAt, state?.clocks, phase, activeColor]);

  // Track last move highlight
  useEffect(() => {
    if (moveHistory.length > 0) {
      const game = new Chess();
      // Replay last move to get from/to from history
      try {
        const tmp = new Chess(fen);
        // We don't have from/to in history (only SAN), so leave last-move highlight as best-effort from FEN diff
        // Instead track via events — for now just mark the current fen's en passant target if any
        const parts = fen.split(" ");
        if (parts[3] && parts[3] !== "-") {
          // en passant target square indicates last pawn push
          setLastTo(parts[3]);
        }
      } catch {}
    }
  }, [fen, moveHistory.length]);

  const board     = parseFen(fen);
  const chessInst = new Chess(fen);
  const inCheck   = chessInst.inCheck();
  const kingColor: "w" | "b" = inCheck ? activeColor : (null as unknown as "w" | "b");

  function findKing(color: "w" | "b"): string | null {
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (p && p.toLowerCase() === "k" && (color === "w" ? p === "K" : p === "k"))
          return rcToSquare(r, c);
      }
    return null;
  }
  const checkSquare = inCheck ? findKing(kingColor) : null;

  function selectSquare(sq: string) {
    if (!isMyTurn || submitting) return;

    if (selected === sq) {
      setSelected(null); setLegalDots([]); return;
    }

    if (legalDots.includes(sq)) {
      // Move
      const [r, c]  = squareToRC(sq);
      const piece   = board[squareToRC(selected!)[0]][squareToRC(selected!)[1]];
      const isPawn  = piece?.toLowerCase() === "p";
      const promRow = myColor === "white" ? 0 : 7;
      if (isPawn && r === promRow) {
        setPromotion({ from: selected!, to: sq });
        setSelected(null); setLegalDots([]);
        return;
      }
      doMove(selected!, sq, undefined);
      return;
    }

    // Select a piece
    const [r, c]    = squareToRC(sq);
    const piece     = board[r][c];
    const isMyPiece = piece && ((myColor === "white" && piece === piece.toUpperCase()) || (myColor === "black" && piece === piece.toLowerCase()));

    if (!isMyPiece) { setSelected(null); setLegalDots([]); return; }

    const moves     = chessInst.moves({ square: sq as Parameters<typeof chessInst.moves>[0]["square"], verbose: true });
    const dots      = moves.map((m: { to: string }) => m.to);
    setSelected(sq);
    setLegalDots(dots);
  }

  async function doMove(from: string, to: string, promo: string | undefined) {
    setSelected(null); setLegalDots([]); setPromotion(null);
    setSubmitting(true);
    setLastFrom(from); setLastTo(to);
    await onAction("move", { from, to, ...(promo ? { promotion: promo } : {}) });
    setSubmitting(false);
  }

  function fmtClock(ms: number) {
    const s  = Math.ceil(ms / 1000);
    const m  = Math.floor(s / 60);
    const ss = s % 60;
    return `${m}:${String(ss).padStart(2,"0")}`;
  }

  const renderRank = flipped ? RANKS.slice().reverse() : RANKS;
  const renderFile = flipped ? FILES.slice().reverse() : FILES;

  const activePlayers = challenge.players.filter(p => p.status !== "left");
  const whitePlayer   = activePlayers.find(p => state?.colorByUser?.[p.user_id] === "white");
  const blackPlayer   = activePlayers.find(p => state?.colorByUser?.[p.user_id] === "black");
  const topPlayer     = flipped ? whitePlayer : blackPlayer;
  const botPlayer     = flipped ? blackPlayer : whitePlayer;
  const topColor      = flipped ? "white" : "black";
  const botColor      = flipped ? "black" : "white";
  const topMs         = topColor === "white" ? whiteMs : blackMs;
  const botMs         = botColor === "white" ? whiteMs : blackMs;
  const topActive     = activeColor === (topColor === "white" ? "w" : "b") && phase === "playing";
  const botActive     = activeColor === (botColor === "white" ? "w" : "b") && phase === "playing";

  function PlayerBar({ player, ms, active, isTop }: { player: typeof whitePlayer; ms: number; active: boolean; isTop: boolean }) {
    const low    = ms < 30000;
    const isMe   = player?.user_id === myId;
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 4px" }}>
        {player?.avatarUrl
          ? <img src={player.avatarUrl} alt="" style={{ width: 28, height: 28, borderRadius: "50%", objectFit: "cover", border: active ? "2px solid #D4A820" : "2px solid transparent" }} />
          : <div style={{ width: 28, height: 28, borderRadius: "50%", background: "#8B5CF6", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, color: "#fff", fontWeight: 800, border: active ? "2px solid #D4A820" : "2px solid transparent" }}>{(player?.name ?? "?")[0]}</div>
        }
        <span style={{ flex: 1, fontSize: 13, fontWeight: isMe ? 800 : 500, color: "var(--text-primary)" }}>
          {isMe ? "You" : (player?.name ?? "?")}
        </span>
        <span style={{ fontVariantNumeric: "tabular-nums", fontSize: 15, fontWeight: 800, color: active ? (low ? "#EF4444" : "#D4A820") : "var(--text-muted)", minWidth: 48, textAlign: "right" }}>
          {fmtClock(ms)}
        </span>
      </div>
    );
  }

  if (phase === "done" || challenge.status === "completed") {
    const winner    = result?.winner;
    const reason    = result?.reason;
    const iDraw     = winner === "draw";
    const iWon      = !iDraw && state?.colorByUser?.[myId] === winner;
    return (
      <div style={{ padding: "32px 20px", maxWidth: 400, margin: "0 auto", textAlign: "center" }}>
        <div style={{ fontSize: 52, marginBottom: 10 }}>{iDraw ? "🤝" : iWon ? "🏆" : "♟"}</div>
        <div style={{ fontSize: 20, fontWeight: 800, color: "var(--text-primary)", marginBottom: 6 }}>
          {iDraw ? "Draw!" : iWon ? "You win!" : `${(winner === "white" ? whitePlayer : blackPlayer)?.name?.split(" ")[0] ?? "Opponent"} wins!`}
        </div>
        <div style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 24 }}>
          {reason === "checkmate"            ? "by checkmate"
           : reason === "time"              ? "on time"
           : reason === "forfeit"           ? "by forfeit"
           : reason === "stalemate"         ? "stalemate"
           : reason === "repetition"        ? "threefold repetition"
           : reason === "insufficient_material" ? "insufficient material"
           : reason}
          {" · "}{moveHistory.length} moves
        </div>
        <button onClick={() => window.history.back()} style={{ padding: "12px 24px", borderRadius: 12, border: "none", background: "#8B5CF6", color: "#fff", fontSize: 14, fontWeight: 800, cursor: "pointer" }}>
          Back to Games Room
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "12px 8px", gap: 4, maxWidth: 420, margin: "0 auto" }}>
      <PlayerBar player={topPlayer} ms={topMs} active={topActive} isTop={true} />

      {/* Board */}
      <div style={{ position: "relative", userSelect: "none", width: "min(376px, 94vw)" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(8, 1fr)", width: "100%" }}>
          {renderRank.map(rankNum => renderFile.map(file => {
            const r     = 8 - rankNum;
            const c     = FILES.indexOf(file);
            const sq    = file + rankNum;
            const piece = board[r][c];
            const light = (r + c) % 2 === 0;
            const isSel = selected === sq;
            const isDot = legalDots.includes(sq);
            const isLast = sq === lastFrom || sq === lastTo;
            const isCheck = sq === checkSquare;

            const bg = isCheck ? "rgba(239,68,68,0.55)"
              : isSel  ? "rgba(212,168,32,0.55)"
              : isLast ? "rgba(212,168,32,0.25)"
              : light  ? "rgba(240,228,196,0.9)"
              :          "rgba(90,70,50,0.85)";

            const pieceType = piece ? piece.toLowerCase() : null;
            const pieceColor = piece ? (piece === piece.toUpperCase() ? "w" : "b") : null;

            return (
              <div
                key={sq}
                onClick={() => selectSquare(sq)}
                style={{ aspectRatio: "1", background: bg, position: "relative", cursor: (isMyTurn && !submitting) ? "pointer" : "default", display: "flex", alignItems: "center", justifyContent: "center" }}
              >
                {isDot && (
                  <div style={{ position: "absolute", width: piece ? "90%" : "30%", height: piece ? "90%" : "30%", borderRadius: "50%", background: piece ? "rgba(212,168,32,0.45)" : "rgba(0,0,0,0.25)", border: piece ? "3px solid rgba(212,168,32,0.7)" : "none", pointerEvents: "none", zIndex: 1 }} />
                )}
                {pieceType && pieceColor && (
                  <div style={{ position: "relative", zIndex: 2, lineHeight: 0 }}>
                    <PieceComp type={pieceType} color={pieceColor} size={Math.floor(376 / 8 * 0.82)} />
                  </div>
                )}
              </div>
            );
          }))}
        </div>
      </div>

      <PlayerBar player={botPlayer} ms={botMs} active={botActive} isTop={false} />

      {/* Turn indicator */}
      {phase === "playing" && (
        <div style={{ fontSize: 13, color: isMyTurn ? "#22C55E" : "var(--text-muted)", fontWeight: isMyTurn ? 700 : 500, marginTop: 4 }}>
          {isMyTurn ? "Your turn" : `Waiting for ${activeColor === "w" ? (whitePlayer?.name?.split(" ")[0] ?? "White") : (blackPlayer?.name?.split(" ")[0] ?? "Black")}…`}
        </div>
      )}

      {/* Move log */}
      {moveHistory.length > 0 && (
        <div style={{ maxHeight: 80, overflowY: "auto", width: "100%", background: "var(--bg-secondary)", border: "1px solid var(--border-subtle)", borderRadius: 10, padding: "6px 10px", marginTop: 4, scrollbarWidth: "none" }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
            {moveHistory.map((san, i) => (
              <span key={i} style={{ fontSize: 11, fontVariantNumeric: "tabular-nums", color: i % 2 === 0 ? "var(--text-primary)" : "var(--text-muted)", background: "var(--bg-card)", padding: "2px 6px", borderRadius: 4 }}>
                {i % 2 === 0 && <span style={{ color: "var(--text-muted)", marginRight: 2 }}>{Math.floor(i/2)+1}.</span>}{san}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Promotion picker */}
      {promotion && (
        <div style={{ position: "fixed", inset: 0, zIndex: 500, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.7)" }}>
          <div style={{ background: "var(--bg-secondary)", borderRadius: 16, padding: 20, display: "flex", flexDirection: "column", gap: 12, alignItems: "center" }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)" }}>Promote to:</div>
            <div style={{ display: "flex", gap: 10 }}>
              {["q","r","b","n"].map(p => (
                <button key={p} onClick={() => doMove(promotion.from, promotion.to, p)}
                  style={{ width: 56, height: 56, borderRadius: 12, border: "1px solid var(--border-subtle)", background: "var(--bg-card)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <PieceComp type={p} color={myColor === "white" ? "w" : "b"} size={44} />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <style>{`@keyframes chess-spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
