"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

interface Props {
  userId:        string;
  year:          number;
  firstName:     string;
  communityName?: string;
  onDone:        () => void;
}

type Contributor = { id: string; full_name: string; avatar_url?: string };
type Wish        = { sender_name: string; message: string; avatar_url?: string };
type PayoutData  = { gross: number; fee: number; net: number };

function fmt(n: number) {
  return n.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function useCountUp(target: number, active: boolean, duration = 2000) {
  const [value, setValue] = useState(0);
  const raf = useRef<number | null>(null);

  useEffect(() => {
    if (!active || target === 0) return;
    const start   = performance.now();
    const animate = (now: number) => {
      const elapsed  = now - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased    = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      setValue(Math.round(eased * target * 100) / 100);
      if (progress < 1) raf.current = requestAnimationFrame(animate);
    };
    raf.current = requestAnimationFrame(animate);
    return () => { if (raf.current) cancelAnimationFrame(raf.current); };
  }, [active, target, duration]);

  return value;
}

function AvatarBubble({ name, src, size = 36 }: { name: string; src?: string; size?: number }) {
  const [err, setErr] = useState(false);
  const color = ["#D4A820","#1A8FBF","#22C55E","#8B5CF6","#EF4444"][name.charCodeAt(0) % 5];
  return (
    <div style={{
      width: size, height: size, borderRadius: "50%", overflow: "hidden", flexShrink: 0,
      background: `linear-gradient(135deg,${color},${color}99)`,
      display: "flex", alignItems: "center", justifyContent: "center",
      fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: size * 0.38, color: "white",
      border: "2px solid rgba(255,255,255,0.15)",
    }}>
      {src && !err
        ? <img src={src} alt={name} onError={() => setErr(true)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        : name?.[0]?.toUpperCase() || "?"}
    </div>
  );
}

export default function BirthdaySlideshow({ userId, year, firstName, communityName, onDone }: Props) {
  const sb    = createClient();
  const TOTAL = 5;

  const [slide,          setSlide]          = useState(0);
  const [fading,         setFading]         = useState(false);
  const [contributors,   setContributors]   = useState<Contributor[]>([]);
  const [contributorCnt, setContributorCnt] = useState(0);
  const [wishes,         setWishes]         = useState<Wish[]>([]);
  const [payout,         setPayout]         = useState<PayoutData | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const countupValue = useCountUp(payout?.net ?? 0, slide === 3);

  useEffect(() => {
    async function load() {
      const todayStr = new Date().toISOString().split("T")[0];

      // contributor count + collected amount
      const { data: prog } = await sb
        .from("birthday_progress")
        .select("contributor_count, collected_amount")
        .eq("user_id", userId)
        .eq("birthday_year", year)
        .maybeSingle();
      if (prog) setContributorCnt(prog.contributor_count ?? 0);

      // contributor avatars (via transactions)
      const { data: txns } = await sb
        .from("transactions")
        .select("user_id")
        .eq("type", "birthday_contribution_received")
        .eq("metadata->>birthday_date", todayStr)
        .neq("user_id", userId)
        .limit(8);

      if (txns && txns.length > 0) {
        const ids = [...new Set(txns.map((t: any) => t.user_id))];
        const { data: contribProfiles } = await sb
          .from("profiles")
          .select("id, full_name, avatar_url")
          .in("id", ids as string[]);
        if (contribProfiles) setContributors(contribProfiles as Contributor[]);
      }

      // birthday wishes from today
      const { data: rawWishes } = await sb
        .from("birthday_wishes")
        .select("message, sender_id, profiles!sender_id(full_name, avatar_url)")
        .eq("recipient_id", userId)
        .gte("created_at", todayStr + "T00:00:00")
        .order("created_at", { ascending: false })
        .limit(5);

      if (rawWishes) {
        setWishes(rawWishes.map((w: any) => ({
          sender_name: w.profiles?.full_name ?? "Community member",
          message:     w.message,
          avatar_url:  w.profiles?.avatar_url,
        })));
      }

      // payout data (may not exist until midnight)
      const { data: pay } = await sb
        .from("birthday_payouts")
        .select("base_pool_amount, total_payout")
        .eq("recipient_id", userId)
        .eq("birthday_date", todayStr)
        .eq("status", "completed")
        .maybeSingle();

      if (pay) {
        const gross = Number(pay.base_pool_amount ?? 0);
        const net   = Number(pay.total_payout ?? 0);
        const fee   = Math.round((gross - net) * 100) / 100;
        setPayout({ gross, fee, net });
      } else if (prog) {
        // payout not yet processed — show collected amount as gross, fee TBD
        const gross = Number(prog.collected_amount ?? 0);
        const fee   = Math.round(gross * 0.04 * 100) / 100;
        setPayout({ gross, fee, net: gross - fee });
      }
    }
    load();
  }, [userId, year]);

  function dismiss() {
    try { localStorage.setItem(`celeray-slideshow-${userId}-${year}`, "1"); } catch {}
    onDone();
  }

  function advance() {
    if (slide >= TOTAL - 1) { dismiss(); return; }
    setFading(true);
    setTimeout(() => { setSlide(s => s + 1); setFading(false); }, 300);
  }

  useEffect(() => {
    timerRef.current = setTimeout(advance, 5000);
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [slide]);

  const slides = [
    // ── Slide 1: Happy Birthday ──────────────────────────────────
    (
      <div style={{ textAlign: "center" }}>
        <div style={{ fontSize: 72, marginBottom: 20, lineHeight: 1,
          animation: "cake-bounce 1s ease-in-out infinite alternate" }}>🎂</div>
        <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800,
          fontSize: "clamp(28px,8vw,42px)", color: "#F0C93A", marginBottom: 10 }}>
          Happy Birthday,
        </div>
        <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800,
          fontSize: "clamp(32px,10vw,52px)",
          background: "linear-gradient(135deg,#D4A820,#F0C93A)",
          WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
          backgroundClip: "text", marginBottom: 14 }}>
          {firstName}!
        </div>
        {communityName && (
          <div style={{ fontSize: 14, color: "rgba(255,255,255,0.5)" }}>
            from {communityName}
          </div>
        )}
      </div>
    ),

    // ── Slide 2: Community Showed Up ─────────────────────────────
    (
      <div style={{ textAlign: "center", width: "100%" }}>
        <div style={{ fontSize: 48, marginBottom: 16 }}>🤝</div>
        <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800,
          fontSize: "clamp(40px,12vw,64px)", color: "#F0C93A", marginBottom: 4 }}>
          {contributorCnt}
        </div>
        <div style={{ fontSize: 16, color: "rgba(255,255,255,0.75)", marginBottom: 24 }}>
          {contributorCnt === 1 ? "person" : "people"} contributed for your birthday
        </div>
        {contributors.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
            {contributors.slice(0, 8).map(c => (
              <AvatarBubble key={c.id} name={c.full_name} src={c.avatar_url} size={42} />
            ))}
            {contributorCnt > 8 && (
              <div style={{
                width: 42, height: 42, borderRadius: "50%",
                background: "rgba(255,255,255,0.1)",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 12, fontWeight: 700, color: "rgba(255,255,255,0.7)",
              }}>
                +{contributorCnt - 8}
              </div>
            )}
          </div>
        )}
      </div>
    ),

    // ── Slide 3: Birthday Wishes ─────────────────────────────────
    (
      <div style={{ width: "100%", maxHeight: 360, overflowY: "auto" }}>
        <div style={{ textAlign: "center", marginBottom: 20 }}>
          <div style={{ fontSize: 40, marginBottom: 8 }}>💌</div>
          <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 20, color: "#F0C93A" }}>
            Messages from your community
          </div>
        </div>
        {wishes.length === 0 ? (
          <div style={{ textAlign: "center", fontSize: 14, color: "rgba(255,255,255,0.5)", lineHeight: 1.7 }}>
            Check your notifications for messages from your community.
          </div>
        ) : wishes.map((w, i) => (
          <div key={i} style={{
            display: "flex", gap: 12, alignItems: "flex-start",
            padding: "12px 0", borderBottom: i < wishes.length - 1 ? "1px solid rgba(255,255,255,0.07)" : "none",
          }}>
            <AvatarBubble name={w.sender_name} src={w.avatar_url} size={34} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#F0C93A", marginBottom: 4 }}>
                {w.sender_name}
              </div>
              <div style={{ fontSize: 13, color: "rgba(255,255,255,0.8)", lineHeight: 1.6 }}>
                {w.message}
              </div>
            </div>
          </div>
        ))}
      </div>
    ),

    // ── Slide 4: The Reveal ──────────────────────────────────────
    (
      <div style={{ textAlign: "center", width: "100%" }}>
        <div style={{ fontSize: 48, marginBottom: 16 }}>🎉</div>
        <div style={{ fontSize: 14, color: "rgba(255,255,255,0.55)", marginBottom: 8 }}>
          Your birthday payout
        </div>
        <div style={{
          fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800,
          fontSize: "clamp(32px,10vw,52px)",
          background: "linear-gradient(135deg,#D4A820,#F0C93A)",
          WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
          backgroundClip: "text",
          marginBottom: 20, letterSpacing: "-0.02em",
        }}>
          ₦{fmt(countupValue)}
        </div>
        {payout && (
          <div style={{
            padding: "12px 16px", borderRadius: 12,
            background: "rgba(255,255,255,0.06)",
            border: "1px solid rgba(255,255,255,0.08)",
            fontSize: 12, color: "rgba(255,255,255,0.6)", lineHeight: 2,
            marginBottom: 20,
          }}>
            <div>₦{fmt(payout.gross)} contributed</div>
            <div>₦{fmt(payout.fee)} platform fee</div>
            <div style={{ color: "#F0C93A", fontWeight: 700 }}>₦{fmt(payout.net)} to your wallet</div>
          </div>
        )}
        <Link
          href="/dashboard/wallet"
          onClick={dismiss}
          style={{
            display: "inline-flex", alignItems: "center", gap: 6,
            padding: "12px 24px", borderRadius: 12,
            background: "linear-gradient(135deg,#D4A820,#F0C93A)",
            color: "#050D18", fontFamily: "system-ui, -apple-system, sans-serif",
            fontWeight: 800, fontSize: 14, textDecoration: "none",
          }}
        >
          View in Wallet →
        </Link>
      </div>
    ),

    // ── Slide 5: Thank You ───────────────────────────────────────
    (
      <div style={{ textAlign: "center" }}>
        <div style={{ fontSize: 56, marginBottom: 20 }}>✨</div>
        <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 26,
          color: "rgba(255,255,255,0.9)", marginBottom: 8 }}>
          Your community celebrated you.
        </div>
        <div style={{ fontSize: 14, color: "rgba(255,255,255,0.5)", marginBottom: 32, lineHeight: 1.7 }}>
          Every contribution was a gift of care.
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 12, alignItems: "center" }}>
          {typeof navigator !== "undefined" && "share" in navigator && (
            <button
              onClick={() => {
                navigator.share?.({
                  title: "My Birthday on Celeray 🎂",
                  text: `My community came through for my birthday on Celeray! 🎉`,
                });
              }}
              style={{
                padding: "12px 28px", borderRadius: 12,
                background: "rgba(255,255,255,0.1)",
                border: "1px solid rgba(255,255,255,0.2)",
                color: "white", fontFamily: "system-ui, -apple-system, sans-serif",
                fontWeight: 700, fontSize: 14, cursor: "pointer",
              }}
            >
              Share the moment
            </button>
          )}
          <button
            onClick={dismiss}
            style={{
              padding: "12px 28px", borderRadius: 12,
              background: "linear-gradient(135deg,#D4A820,#F0C93A)",
              border: "none",
              color: "#050D18", fontFamily: "system-ui, -apple-system, sans-serif",
              fontWeight: 800, fontSize: 14, cursor: "pointer",
            }}
          >
            Go to wallet
          </button>
        </div>
      </div>
    ),
  ];

  return (
    <>
      <style>{`
        @keyframes cake-bounce {
          from { transform: translateY(0); }
          to   { transform: translateY(-8px); }
        }
      `}</style>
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

        <div style={{ position: "absolute", bottom: 32, fontSize: 11, color: "rgba(255,255,255,0.25)" }}>
          Tap anywhere to continue
        </div>
      </div>
    </>
  );
}
