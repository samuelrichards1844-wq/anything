"use client";
import { useEffect, useState } from "react";

const COLORS = ["#F0C93A", "#22C55E", "#8B5CF6", "#EF4444"];
const COUNT   = 40;

interface Piece {
  id:       number;
  left:     string;
  color:    string;
  duration: string;
  delay:    string;
  width:    number;
  height:   number;
  rotate:   number;
}

function rand(a: number, b: number): number {
  return a + Math.random() * (b - a);
}

export default function Confetti() {
  const [pieces, setPieces] = useState<Piece[]>([]);

  useEffect(() => {
    // Respect prefers-reduced-motion — skip rendering entirely
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const next: Piece[] = Array.from({ length: COUNT }, (_, i) => ({
      id:       i,
      left:     `${rand(0, 100).toFixed(1)}%`,
      color:    COLORS[i % COLORS.length],
      duration: `${rand(1.8, 3.0).toFixed(2)}s`,
      delay:    `${rand(0, 0.6).toFixed(2)}s`,
      width:    Math.round(rand(6, 12)),
      height:   Math.round(rand(8, 16)),
      rotate:   Math.round(rand(-45, 45)),
    }));
    setPieces(next);

    const t = setTimeout(() => setPieces([]), 3600);
    return () => clearTimeout(t);
  }, []);

  if (pieces.length === 0) return null;

  return (
    <div style={{
      position: "absolute", inset: 0,
      pointerEvents: "none", overflow: "hidden", zIndex: 100,
    }}>
      {pieces.map(p => (
        <div
          key={p.id}
          style={{
            position:   "absolute",
            top:        -20,
            left:       p.left,
            width:      p.width,
            height:     p.height,
            background: p.color,
            borderRadius: 2,
            transform:  `rotate(${p.rotate}deg)`,
            animation:  `celebrate-confetti-fall ${p.duration} ${p.delay} ease-in forwards`,
          }}
        />
      ))}
    </div>
  );
}
