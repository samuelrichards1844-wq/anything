"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export default function OnboardingPage() {
  const supabase = createClient();
  const [name, setName] = useState("there");
  const [tier, setTier] = useState("standard");
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setVisible(true);
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data } = await supabase.from("profiles").select("full_name, tier").eq("id", user.id).single();
        if (data) {
          setName(data.full_name?.split(" ")[0] || "there");
          setTier(data.tier || "standard");
        }
      }
    }
    load();
  }, []);

  const NEXT_STEPS = [
    { icon: "🔐", title: "Verify your identity",       body: "Upload your BVN or a government ID to unlock full access and earn 800 $CELY.",    cely: "+800 $CELY", color: "#D4A820" },
    { icon: "👥", title: "Explore your community",     body: "You've been placed in a sub-community. See upcoming birthdays and who to contribute for.", cely: "Explore", color: "#1A8FBF" },
    { icon: "💬", title: "Join the community chat",    body: "Introduce yourself in #general. Quality messages earn you Engagement Score and $CELY.",   cely: "+25 $CELY each", color: "#22C55E" },
    { icon: "✅", title: "Complete your first task",   body: "Check your Tasks tab. Complete 'First contribution' to start climbing the role ladder.",   cely: "+500 $CELY", color: "#8B5CF6" },
  ];

  const tierColors: Record<string, string> = {
    starter: "#1A8FBF", standard: "#D4A820", premium: "#8B5CF6", elite: "#EF4444"
  };
  const tierEmojis: Record<string, string> = {
    starter: "🌱", standard: "⭐", premium: "💎", elite: "👑"
  };

  return (
    <div style={{ minHeight: "100vh", background: "#050D18", padding: "60px 24px", fontFamily: "'DM Sans', sans-serif" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:wght@400;500;600;700&display=swap');`}</style>

      <div style={{ maxWidth: 640, margin: "0 auto", opacity: visible ? 1 : 0, transform: visible ? "translateY(0)" : "translateY(20px)", transition: "all 0.6s ease" }}>

        {/* Header */}
        <div style={{ textAlign: "center", marginBottom: 48 }}>
          <div style={{ fontSize: 64, marginBottom: 20 }}>🎉</div>
          <h1 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: "clamp(28px,5vw,40px)", color: "white", marginBottom: 12 }}>
            You're in, {name}!
          </h1>
          <p style={{ color: "rgba(255,255,255,0.5)", fontSize: 16, lineHeight: 1.7, maxWidth: 480, margin: "0 auto" }}>
            Your Celeray account is created. You've earned your first <span style={{ color: "#F0C93A", fontWeight: 700 }}>500 $CELY</span> just for joining. Here's what happens next.
          </p>
        </div>

        {/* Status cards */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 32 }}>
          {[
            { label: "Starting $CELY balance", val: "500 $CELY", icon: "🪙", color: "#D4A820" },
            { label: "Your tier", val: `${tierEmojis[tier] || "⭐"} ${tier.charAt(0).toUpperCase() + tier.slice(1)}`, icon: "", color: tierColors[tier] || "#D4A820" },
            { label: "Current role", val: "Newcomer", icon: "🏷️", color: "#888" },
            { label: "Early Adopter", val: "Pending verification", icon: "⭐", color: "#F0C93A" },
          ].map(s => (
            <div key={s.label} style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)",
              borderRadius: 14, padding: "18px 16px" }}>
              <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6 }}>
                {s.label}
              </div>
              <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 17, color: s.color }}>
                {s.val}
              </div>
            </div>
          ))}
        </div>

        {/* Next steps */}
        <div style={{ marginBottom: 32 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase",
            letterSpacing: "0.1em", marginBottom: 16 }}>
            Complete these to unlock Early Adopter badge
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {NEXT_STEPS.map((s, i) => (
              <div key={i} style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)",
                borderRadius: 14, padding: "18px 20px", display: "flex", alignItems: "center", gap: 16,
                transition: "all 0.2s", cursor: "pointer" }}
                onMouseOver={e => (e.currentTarget.style.borderColor = "rgba(212,168,32,0.2)")}
                onMouseOut={e => (e.currentTarget.style.borderColor = "rgba(255,255,255,0.07)")}>
                <div style={{ fontSize: 28, flexShrink: 0 }}>{s.icon}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, color: "white", fontSize: 14, marginBottom: 3 }}>{s.title}</div>
                  <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)", lineHeight: 1.6 }}>{s.body}</div>
                </div>
                <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 12,
                  color: s.color, flexShrink: 0, textAlign: "right" }}>
                  {s.cely}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <Link href="/dashboard" className="btn-gold" style={{ justifyContent: "center", fontSize: 16, width: "100%", display: "flex" }}>
          Go to Dashboard →
        </Link>

        <p style={{ textAlign: "center", fontSize: 12, color: "rgba(255,255,255,0.2)", marginTop: 16, lineHeight: 1.6 }}>
          Your $CELY balance starts accumulating immediately. The Early Adopter badge is confirmed after identity verification.
        </p>
      </div>
    </div>
  );
}