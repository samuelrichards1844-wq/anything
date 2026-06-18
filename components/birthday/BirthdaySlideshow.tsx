"use client";

import { useEffect, useRef, useState } from "react";

type Breakdown = {
  total_received:   number;
  contributor_count: number;
  mandatory_count:  number;
  optional_count:   number;
  base_pool:        number;
  gen_bonus:        number;
  health_bonus:     number;
  role_bonus:       number;
  target_pool:      number;
};

interface Props {
  userId:    string;
  year:      number;
  firstName: string;
  breakdown: Breakdown;
  onDone:    () => void;
}

function fmt(n: number) {
  return n.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function useCountUp(target: number, active: boolean, duration = 1800) {
  const [value, setValue] = useState(0);
  const raf = useRef<number | null>(null);

  useEffect(() => {
    if (!active) return;
    const start   = performance.now();
    const animate = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      // ease-out-expo
      const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      setValue(Math.round(eased * target));
      if (progress < 1) raf.current = requestAnimationFrame(animate);
    };
    raf.current = requestAnimationFrame(animate);
    return () => { if (raf.current) cancelAnimationFrame(raf.current); };
  }, [active, target, duration]);

  return value;
}

export default function BirthdaySlideshow({ userId, year, firstName, breakdown, onDone }: Props) {
  const [slide, setSlide]         = useState(0);
  const [fading, setFading]       = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const TOTAL = 5;

  const payoutDisplay = useCountUp(breakdown.total_received, slide === 4);

  function dismiss() {
    try { localStorage.setItem(`celeray-slideshow-${userId}-${year}`, "1"); } catch {}
    onDone();
  }

  function advance() {
    if (slide >= TOTAL - 1) { dismiss(); return; }
    setFading(true);
    setTimeout(() => { setSlide(s => s + 1); setFading(false); }, 300);
  }

  // Auto-advance every 4 s
  useEffect(() => {
    timerRef.current = setTimeout(advance, 4000);
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [slide]);

  const slides = [
    // ── Slide 1: Happy Birthday ──────────────────────────────────
    (
      <div style={{ textAlign: "center" }}>
        <div style={{ fontSize: 72, marginBottom: 16, lineHeight: 1 }}>🎂</div>
        <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 30, color: "#F0C93A", marginBottom: 8 }}>
          Happy Birthday,<br />{firstName}!
        </div>
        <div style={{ fontSize: 15, color: "rgba(255,255,255,0.75)", lineHeight: 1.7 }}>
          Your community came together<br />to celebrate you today.
        </div>
      </div>
    ),

    // ── Slide 2: Contributors ────────────────────────────────────
    (
      <div style={{ textAlign: "center" }}>
        <div style={{ fontSize: 56, marginBottom: 16 }}>🤝</div>
        <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 48, color: "#F0C93A", marginBottom: 4 }}>
          {breakdown.contributor_count}
        </div>
        <div style={{ fontSize: 14, color: "rgba(255,255,255,0.7)", marginBottom: 20 }}>
          community members contributed
        </div>
        <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
          <div style={{ padding: "10px 18px", borderRadius: 12, background: "rgba(239,68,68,0.15)", border: "1px solid rgba(239,68,68,0.3)" }}>
            <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 22, color: "#EF4444" }}>{breakdown.mandatory_count}</div>
            <div style={{ fontSize: 11, color: "rgba(255,255,255,0.55)", marginTop: 2 }}>Assigned</div>
          </div>
          <div style={{ padding: "10px 18px", borderRadius: 12, background: "rgba(212,168,32,0.15)", border: "1px solid rgba(212,168,32,0.3)" }}>
            <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 22, color: "#D4A820" }}>{breakdown.optional_count}</div>
            <div style={{ fontSize: 11, color: "rgba(255,255,255,0.55)", marginTop: 2 }}>Voluntary</div>
          </div>
        </div>
      </div>
    ),

    // ── Slide 3: Pool breakdown ──────────────────────────────────
    (
      <div style={{ width: "100%" }}>
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <div style={{ fontSize: 40, marginBottom: 8 }}>💰</div>
          <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 20, color: "#F0C93A" }}>
            How your pool was built
          </div>
        </div>
        {[
          { label: "Base Pool",        amount: breakdown.base_pool,    color: "#888" },
          { label: "Contribution Bonus", amount: breakdown.gen_bonus,   color: "#1A8FBF" },
          { label: "Health Bonus",     amount: breakdown.health_bonus, color: "#22C55E" },
          { label: "Role Bonus",       amount: breakdown.role_bonus,   color: "#8B5CF6" },
        ].map(row => (
          <div key={row.label} style={{
            display: "flex", justifyContent: "space-between", alignItems: "center",
            padding: "10px 0", borderBottom: "1px solid rgba(255,255,255,0.07)",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ width: 10, height: 10, borderRadius: "50%", background: row.color, flexShrink: 0 }} />
              <span style={{ fontSize: 13, color: "rgba(255,255,255,0.75)" }}>{row.label}</span>
            </div>
            <span style={{ fontFamily: "Syne, sans-serif", fontWeight: 700, fontSize: 14, color: row.amount > 0 ? row.color : "rgba(255,255,255,0.3)" }}>
              {row.amount > 0 ? `+₦${fmt(row.amount)}` : "—"}
            </span>
          </div>
        ))}
      </div>
    ),

    // ── Slide 4: Target vs received ──────────────────────────────
    (
      <div style={{ textAlign: "center" }}>
        <div style={{ fontSize: 48, marginBottom: 16 }}>🎯</div>
        <div style={{ fontSize: 13, color: "rgba(255,255,255,0.55)", marginBottom: 6 }}>Community target</div>
        <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 28, color: "rgba(255,255,255,0.4)", marginBottom: 20 }}>
          ₦{fmt(breakdown.target_pool)}
        </div>
        <div style={{ height: 10, background: "rgba(255,255,255,0.1)", borderRadius: 99, overflow: "hidden", marginBottom: 20 }}>
          <div style={{
            height: "100%",
            width: `${Math.min((breakdown.total_received / Math.max(breakdown.target_pool, 1)) * 100, 100)}%`,
            background: "linear-gradient(90deg,#D4A820,#F0C93A)",
            borderRadius: 99,
          }} />
        </div>
        <div style={{ fontSize: 13, color: "rgba(255,255,255,0.7)" }}>
          Your community delivered{" "}
          <strong style={{ color: "#F0C93A" }}>
            {Math.round((breakdown.total_received / Math.max(breakdown.target_pool, 1)) * 100)}%
          </strong>{" "}
          of the target pool.
        </div>
      </div>
    ),

    // ── Slide 5: Total payout count-up ──────────────────────────
    (
      <div style={{ textAlign: "center" }}>
        <div style={{ fontSize: 56, marginBottom: 16 }}>🎉</div>
        <div style={{ fontSize: 14, color: "rgba(255,255,255,0.6)", marginBottom: 8 }}>Total payout received</div>
        <div style={{
          fontFamily: "Syne, sans-serif", fontWeight: 800,
          fontSize: "clamp(28px, 8vw, 44px)",
          color: "#F0C93A",
          marginBottom: 20,
          letterSpacing: "-0.02em",
        }}>
          ₦{payoutDisplay.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </div>
        <div style={{ fontSize: 13, color: "rgba(255,255,255,0.6)", lineHeight: 1.7 }}>
          Credited to your wallet.<br />Thank you, Celeray community! 🙏
        </div>
      </div>
    ),
  ];

  return (
    <div
      style={{
        position: "fixed", inset: 0, zIndex: 9999,
        background: "linear-gradient(160deg, #050D18 0%, #0A1628 60%, #0D1F3C 100%)",
        display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "center",
        padding: "32px 24px",
      }}
      onClick={advance}
    >
      {/* Progress dots */}
      <div style={{ display: "flex", gap: 6, marginBottom: 40 }}>
        {Array.from({ length: TOTAL }).map((_, i) => (
          <div key={i} style={{
            height: 4, borderRadius: 99,
            width: i === slide ? 24 : 8,
            background: i <= slide ? "#F0C93A" : "rgba(255,255,255,0.2)",
            transition: "all 0.3s",
          }} />
        ))}
      </div>

      {/* Slide content */}
      <div style={{
        width: "100%", maxWidth: 380,
        opacity: fading ? 0 : 1,
        transform: fading ? "translateY(8px)" : "translateY(0)",
        transition: "opacity 0.3s, transform 0.3s",
        display: "flex", flexDirection: "column", alignItems: "center",
      }}>
        {slides[slide]}
      </div>

      {/* Skip */}
      <button
        onClick={e => { e.stopPropagation(); dismiss(); }}
        style={{
          position: "absolute", top: 24, right: 24,
          background: "rgba(255,255,255,0.08)", border: "none",
          borderRadius: 99, padding: "6px 14px",
          fontSize: 12, fontWeight: 700, color: "rgba(255,255,255,0.5)",
          cursor: "pointer",
        }}
      >
        Skip
      </button>

      {/* Tap hint */}
      <div style={{ position: "absolute", bottom: 32, fontSize: 11, color: "rgba(255,255,255,0.25)" }}>
        Tap anywhere to continue
      </div>
    </div>
  );
}
