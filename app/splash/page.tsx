"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const SLIDES = [
  {
    id: 0,
    accent: "#D4A820",
    emoji: "🎂",
    label: "CELEBRATE",
    title: ["Every Birthday", "Is a Payday"],
    body: "Join a 150-person community where every member contributes monthly — and on your birthday, the whole community gives back to you.",
    particles: ["🎉", "⭐", "✨", "🎊", "🎈", "🌟"],
  },
  {
    id: 1,
    accent: "#22C55E",
    emoji: "💰",
    label: "EARN",
    title: ["Contribute Small,", "Earn Big"],
    body: "Your monthly contribution range is set by your tier. Your birthday unlocks your full community payout — multiplied by your reputation role.",
    particles: ["💵", "🪙", "💸", "📈", "💳", "✨"],
  },
  {
    id: 2,
    accent: "#1A8FBF",
    emoji: "🤝",
    label: "COMMUNITY",
    title: ["150 Members,", "One Bond"],
    body: "Get placed in a trusted sub-community. Build your reputation, climb the role ladder, and unlock bigger birthday multipliers.",
    particles: ["❤️", "👥", "🏆", "⬆️", "🌍", "🤲"],
  },
  {
    id: 3,
    accent: "#8B5CF6",
    emoji: "🚀",
    label: "LET'S GO",
    title: ["Ready to", "Start Earning?"],
    body: "Nigeria's community birthday rewards platform. Sign up free, choose your tier, and start celebrating — and getting celebrated.",
    particles: ["⚡", "🔥", "💎", "🎯", "🌟", "✨"],
  },
];

export default function SplashPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [current, setCurrent] = useState(0);
  const [dir, setDir] = useState(1);
  const [animKey, setAnimKey] = useState(0);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    async function init() {
      if (localStorage.getItem("celeray_splash_seen")) {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        router.replace(user ? "/dashboard" : "/login");
        return;
      }
      setReady(true);
    }
    init();
  }, []);

  function goTo(idx: number) {
    if (idx === current || idx < 0 || idx >= SLIDES.length) return;
    setDir(idx > current ? 1 : -1);
    setCurrent(idx);
    setAnimKey(k => k + 1);
  }

  function next() {
    if (current < SLIDES.length - 1) {
      goTo(current + 1);
    } else {
      finish("/signup");
    }
  }

  function finish(path: string) {
    localStorage.setItem("celeray_splash_seen", "1");
    router.push(path);
  }

  function onTouchStart(e: React.TouchEvent) {
    touchStartX.current = e.touches[0].clientX;
  }

  function onTouchEnd(e: React.TouchEvent) {
    if (touchStartX.current === null) return;
    const dx = touchStartX.current - e.changedTouches[0].clientX;
    if (Math.abs(dx) > 55) {
      if (dx > 0) goTo(current + 1);
      else goTo(current - 1);
    }
    touchStartX.current = null;
  }

  // Solid bg while auth/localStorage is being checked
  if (!ready) {
    return <div style={{ minHeight: "100dvh", background: "#050D18" }} />;
  }

  const slide = SLIDES[current];
  const isLast = current === SLIDES.length - 1;
  const enterAnim = dir === 1 ? "splashEnterRight" : "splashEnterLeft";

  return (
    <div
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      style={{
        minHeight: "100dvh",
        background: "#050D18",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        position: "relative",
        fontFamily: "'DM Sans', sans-serif",
        userSelect: "none",
        WebkitTapHighlightColor: "transparent",
      }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:wght@400;500;600;700&display=swap');

        @keyframes floatUp {
          0%   { transform: translateY(10px) scale(1);    opacity: 0.65; }
          80%  { opacity: 0.3; }
          100% { transform: translateY(-115vh) scale(0.5); opacity: 0; }
        }
        @keyframes bounceIn {
          0%   { transform: scale(0.15) rotate(-12deg); opacity: 0; }
          55%  { transform: scale(1.18) rotate(5deg); }
          75%  { transform: scale(0.93) rotate(-2deg); }
          100% { transform: scale(1) rotate(0deg); opacity: 1; }
        }
        @keyframes gentlePulse {
          0%, 100% { transform: scale(1); }
          50%       { transform: scale(1.07); }
        }
        @keyframes rippleOut {
          0%   { transform: scale(0.75); opacity: 0.45; }
          100% { transform: scale(2.8);  opacity: 0; }
        }
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(18px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes splashEnterRight {
          from { opacity: 0; transform: translateX(52px); }
          to   { opacity: 1; transform: translateX(0); }
        }
        @keyframes splashEnterLeft {
          from { opacity: 0; transform: translateX(-52px); }
          to   { opacity: 1; transform: translateX(0); }
        }
        @keyframes dotExpand {
          from { width: 7px; }
          to   { width: 26px; }
        }
      `}</style>

      {/* Radial glow that transitions with slide color */}
      <div style={{
        position: "absolute", inset: 0, pointerEvents: "none", zIndex: 0,
        background: `radial-gradient(ellipse 88% 52% at 50% 38%, ${slide.accent}24 0%, transparent 68%)`,
        transition: "background 0.65s ease",
      }} />

      {/* Floating particles */}
      {slide.particles.map((p, i) => (
        <span
          key={`${slide.id}-${i}`}
          style={{
            position: "absolute",
            left: `${6 + i * 15}%`,
            bottom: "-16px",
            fontSize: 14 + (i % 4) * 6,
            animation: `floatUp ${6.5 + i * 1.4}s ease-in ${i * 1.1}s infinite`,
            pointerEvents: "none",
            zIndex: 0,
          }}
        >{p}</span>
      ))}

      {/* Skip button */}
      {!isLast && (
        <button
          onClick={() => finish("/login")}
          style={{
            position: "absolute", top: 20, right: 20, zIndex: 10,
            background: "rgba(255,255,255,0.07)",
            border: "1px solid rgba(255,255,255,0.1)",
            borderRadius: 99, padding: "7px 16px",
            color: "rgba(255,255,255,0.42)",
            fontSize: 13, fontWeight: 600, cursor: "pointer",
          }}
        >Skip</button>
      )}

      {/* ── SLIDE CONTENT ── animated with key */}
      <div
        key={animKey}
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "100px 32px 16px",
          position: "relative",
          zIndex: 1,
          animation: `${enterAnim} 0.38s cubic-bezier(0.22,1,0.36,1) both`,
        }}
      >
        {/* Ripple rings around icon */}
        <div style={{ position: "relative", marginBottom: 36 }}>
          {[1, 2, 3].map(i => (
            <div key={i} style={{
              position: "absolute",
              inset: -(i * 22),
              borderRadius: "50%",
              border: `1px solid ${slide.accent}`,
              animation: `rippleOut ${2.5 + i * 0.7}s ease-out ${i * 0.55}s infinite`,
              pointerEvents: "none",
            }} />
          ))}

          {/* Main icon circle */}
          <div style={{
            width: 124, height: 124, borderRadius: "50%",
            background: `${slide.accent}18`,
            border: `2px solid ${slide.accent}50`,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 60, lineHeight: 1,
            animation: "bounceIn 0.7s cubic-bezier(0.34,1.56,0.64,1) both, gentlePulse 3.5s ease-in-out 1.2s infinite",
            position: "relative", zIndex: 1,
          }}>
            {slide.emoji}
          </div>
        </div>

        {/* Label chip */}
        <div style={{
          padding: "4px 14px", borderRadius: 99, marginBottom: 18,
          background: `${slide.accent}18`,
          border: `1px solid ${slide.accent}44`,
          color: slide.accent,
          fontSize: 11, fontWeight: 800, letterSpacing: "0.14em",
          animation: "fadeUp 0.4s ease 0.08s both",
        }}>{slide.label}</div>

        {/* Title lines */}
        {slide.title.map((line, i) => (
          <h1 key={i} style={{
            fontFamily: "'Syne', sans-serif",
            fontWeight: 800,
            fontSize: "clamp(30px, 9vw, 44px)",
            color: "white",
            textAlign: "center",
            lineHeight: 1.08,
            letterSpacing: "-0.025em",
            animation: `fadeUp 0.45s ease ${0.12 + i * 0.09}s both`,
            marginBottom: i < slide.title.length - 1 ? 4 : 20,
          }}>{line}</h1>
        ))}

        {/* Body text */}
        <p style={{
          color: "rgba(255,255,255,0.5)",
          fontSize: 15,
          textAlign: "center",
          lineHeight: 1.78,
          maxWidth: 320,
          animation: "fadeUp 0.45s ease 0.3s both",
        }}>{slide.body}</p>
      </div>

      {/* ── BOTTOM CONTROLS ── */}
      <div style={{
        padding: "20px 28px calc(env(safe-area-inset-bottom) + 48px)",
        display: "flex", flexDirection: "column",
        alignItems: "center", gap: 22,
        position: "relative", zIndex: 1,
      }}>
        {/* Dot progress indicators */}
        <div style={{ display: "flex", gap: 7, alignItems: "center" }}>
          {SLIDES.map((_, i) => (
            <button
              key={i}
              onClick={() => goTo(i)}
              style={{
                width: i === current ? 26 : 7,
                height: 7, borderRadius: 99, border: "none", padding: 0,
                background: i === current ? slide.accent : "rgba(255,255,255,0.18)",
                cursor: "pointer",
                transition: "all 0.38s cubic-bezier(0.34,1.56,0.64,1)",
              }}
            />
          ))}
        </div>

        {/* Primary CTA */}
        <button
          onClick={next}
          style={{
            width: "100%", maxWidth: 380,
            padding: "16px 24px", borderRadius: 16, border: "none",
            background: `linear-gradient(135deg, ${slide.accent}, ${slide.accent}CC)`,
            color: "#050D18",
            fontFamily: "'Syne', sans-serif", fontWeight: 800,
            fontSize: 17, cursor: "pointer",
            boxShadow: `0 12px 36px ${slide.accent}40`,
            transition: "transform 0.15s, box-shadow 0.15s",
            display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
            WebkitTapHighlightColor: "transparent",
          }}
          onMouseDown={e => { e.currentTarget.style.transform = "scale(0.97)"; }}
          onMouseUp={e => { e.currentTarget.style.transform = "scale(1)"; }}
          onTouchStart={e => { e.currentTarget.style.transform = "scale(0.97)"; }}
          onTouchEnd={e => { e.currentTarget.style.transform = "scale(1)"; }}
        >
          {isLast ? "Create Account →" : "Next →"}
        </button>

        {/* Secondary: login link on last slide */}
        {isLast && (
          <button
            onClick={() => finish("/login")}
            style={{
              background: "none", border: "none", cursor: "pointer",
              color: "rgba(255,255,255,0.38)", fontSize: 14, fontWeight: 600,
              padding: "4px 0",
            }}
          >
            Already have an account? Log in
          </button>
        )}
      </div>
    </div>
  );
}
