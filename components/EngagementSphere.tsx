"use client";

import { useEffect, useState } from "react";

interface Props {
  score: number;
  size?: number;
}

export default function EngagementSphere({ score, size = 154 }: Props) {
  const [fillPct, setFillPct] = useState(0);

  useEffect(() => {
    const id = setTimeout(() => {
      setFillPct(Math.min(Math.round((score / 10000) * 100), 100));
    }, 80);
    return () => clearTimeout(id);
  }, [score]);

  const fmt =
    score < 1000
      ? String(score)
      : ((score / 1000) % 1 === 0
          ? (score / 1000).toFixed(0)
          : (score / 1000).toFixed(1)) + "k";

  const s = size;
  const fontSize = Math.round(s * 0.168);
  const subSize  = Math.round(s * 0.065);
  const dotTop   = Math.round(s * 0.143);
  const dotSize  = Math.max(3, Math.round(s * 0.045));
  const w1H      = Math.round(s * 0.312);
  const w2H      = Math.round(s * 0.234);
  const w1Top    = -Math.round(s * 0.156);
  const w2Top    = -Math.round(s * 0.104);
  const bubbles  = [
    { sz: Math.max(2, Math.round(s * 0.033)), l: "28%", b: "18%", dur: 1.6, delay: 0   },
    { sz: Math.max(3, Math.round(s * 0.058)), l: "56%", b: "8%",  dur: 2.0, delay: 0.7 },
    { sz: Math.max(2, Math.round(s * 0.026)), l: "74%", b: "25%", dur: 1.3, delay: 1.4 },
    { sz: Math.max(2, Math.round(s * 0.039)), l: "18%", b: "12%", dur: 1.7, delay: 0.3 },
    { sz: Math.max(2, Math.round(s * 0.020)), l: "44%", b: "20%", dur: 1.2, delay: 2.0 },
    { sz: Math.max(3, Math.round(s * 0.052)), l: "64%", b: "6%",  dur: 2.2, delay: 1.0 },
  ];

  return (
    <>
      <style>{`
        @keyframes es-w1 {
          0%,100% { transform: translateX(0%); }
          50%      { transform: translateX(-28%); }
        }
        @keyframes es-w2 {
          0%,100% { transform: translateX(-10%); }
          50%      { transform: translateX(24%); }
        }
        @keyframes es-dot {
          0%,100% { opacity: 0.5; transform: translate(-50%, 0px); }
          50%      { opacity: 1;   transform: translate(-50%, -8px); }
        }
        @keyframes es-bubble {
          0%   { transform: translateY(0) scale(1); opacity: 0; }
          8%   { opacity: 0.9; }
          72%  { opacity: 0.9; }
          88%  { transform: translateY(-130px) scale(2); opacity: 0.3; }
          100% { transform: translateY(-160px) scale(4); opacity: 0; }
        }
      `}</style>
      <div style={{ position: "relative", width: s, height: s }}>
        {/* Outer glow */}
        <div style={{
          position: "absolute", inset: -3, borderRadius: "50%",
          boxShadow: "0 0 28px rgba(140,60,220,0.4), 0 0 56px rgba(140,60,220,0.18)",
          pointerEvents: "none",
        }} />
        {/* Circle */}
        <div style={{
          width: s, height: s, borderRadius: "50%",
          background: "linear-gradient(145deg, #0C1030 0%, #060818 100%)",
          border: "1.5px solid rgba(120,80,230,0.28)",
          overflow: "hidden", position: "relative",
        }}>
          {/* Liquid fill */}
          <div style={{
            position: "absolute", bottom: 0, left: 0, right: 0,
            height: `${fillPct}%`,
            background: "linear-gradient(180deg, #5060EE 0%, #7830C8 48%, #C840B8 100%)",
            transition: "height 1.8s cubic-bezier(0.34,1.56,0.64,1)",
          }}>
            {/* Wave 1 */}
            <div style={{
              position: "absolute", top: w1Top, left: "-32%",
              width: "164%", height: w1H,
              borderRadius: "50%",
              background: "rgba(110,130,255,0.85)",
              animation: "es-w1 1.5s ease-in-out infinite",
            }} />
            {/* Wave 2 */}
            <div style={{
              position: "absolute", top: w2Top, left: "-22%",
              width: "144%", height: w2H,
              borderRadius: "50%",
              background: "rgba(80,90,230,0.6)",
              animation: "es-w2 1.1s ease-in-out infinite",
            }} />
            {/* Rising bubbles */}
            {bubbles.map(({ sz, l, b, dur, delay }, i) => (
              <div key={i} style={{
                position: "absolute", bottom: b, left: l,
                width: sz, height: sz, borderRadius: "50%",
                background: "rgba(160,130,255,0.75)",
                boxShadow: `0 0 ${sz + 3}px rgba(140,100,255,0.5)`,
                animation: `es-bubble ${dur}s ease-in infinite ${delay}s`,
                pointerEvents: "none",
              }} />
            ))}
          </div>

          {/* Floating dot */}
          <div style={{
            position: "absolute",
            top: dotTop, left: "50%",
            width: dotSize, height: dotSize, borderRadius: "50%",
            background: "#5B9FFF",
            boxShadow: "0 0 8px #5B9FFF, 0 0 18px rgba(91,159,255,0.55)",
            animation: "es-dot 1.4s ease-in-out infinite",
          }} />

          {/* Score overlay */}
          <div style={{
            position: "absolute", inset: 0,
            display: "flex", flexDirection: "column",
            alignItems: "center", justifyContent: "center",
            zIndex: 1, pointerEvents: "none",
          }}>
            <div style={{
              fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800,
              fontSize, color: "#fff", lineHeight: 1,
              textShadow: "0 2px 10px rgba(0,0,0,0.7)",
            }}>
              {fmt}
            </div>
            <div style={{ fontSize: subSize, fontWeight: 600, color: "rgba(255,255,255,0.55)", marginTop: 4 }}>
              / 10k
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
