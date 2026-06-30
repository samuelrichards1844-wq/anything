"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Users, Gift, TrendingUp, Cake, ChevronLeft, ChevronDown,
  Crown, Shield, Star, Zap, BookOpen,
} from "lucide-react";
import TwoTonePage from "@/components/layout/TwoTonePage";

/* ─── Section IDs and labels ─── */
const SECTIONS = [
  { id: "what-is-celeray",   label: "What Is Celeray" },
  { id: "contributions",     label: "Contributions" },
  { id: "progress-bar",      label: "The Progress Bar" },
  { id: "communities",       label: "Communities" },
  { id: "roles",             label: "Roles" },
  { id: "account-health",    label: "Account Health" },
  { id: "wallet",            label: "The Wallet" },
  { id: "birthday-payout",   label: "Birthday Payout" },
  { id: "faqs",              label: "FAQs" },
  { id: "glossary",          label: "Glossary" },
];

const GOLD = "#D4A820";

/* ─── Role data ─── */
const ROLES = [
  {
    name: "Newcomer", color: "#888888", icon: "🏷️",
    eta: "Starting point",
    criteria: ["Assigned automatically on signup — no criteria required."],
  },
  {
    name: "Contributor", color: "#1A8FBF", icon: "⚡",
    eta: "3–4 months",
    criteria: [
      "Member of the community for at least 90 days",
      "Met the monthly contribution minimum for 3 consecutive months",
      "Sent at least 60 messages in community chat across any 3-month window",
      "Account health has reached 70 at least once",
    ],
  },
  {
    name: "Reliable", color: "#22C55E", icon: "🛡️",
    eta: "6–10 months total",
    criteria: [
      "Held Contributor for at least 3 months",
      "Contributed above the community monthly average for 2 consecutive months",
      "Account health above 75 for 3 consecutive months",
      "Recorded activity on at least 15 different days per month for 3 consecutive months",
      "Zero missed contributions in the last 3 months",
    ],
  },
  {
    name: "Champion", color: "#D4A820", icon: "🏆",
    eta: "12–22 months total",
    criteria: [
      "Held Reliable for at least 6 months",
      "Account health above 82 for 6 consecutive months",
      "Sent at least 1 voluntary gift per quarter for 2 consecutive quarters",
      "Contributed above community average in 4 of the last 6 months",
      "Recorded activity on at least 20 different days per month for 4 consecutive months",
      "Zero missed contributions in the last 6 months",
      "Sent at least 30 messages per month for 3 consecutive months",
    ],
  },
  {
    name: "Odogwu", color: "#8B5CF6", icon: "👑",
    eta: "2–3+ years total",
    criteria: [
      "Held Champion for at least 12 months",
      "Account health above 90 for 12 consecutive months",
      "Contributed above community average in 10 of the last 12 months",
      "Sent voluntary gifts every quarter for 4 consecutive quarters",
      "Recorded activity on at least 22 different days per month for 6 consecutive months",
      "Zero missed contributions in the last 12 months",
      "Ranked in top 10% of message senders in the community for 6 consecutive months",
      "Total voluntary gifts exceed ₦10,000 in any 12-month period",
    ],
  },
];

/* ─── Health score actions ─── */
const HEALTH_GAINS = [
  { action: "Contribution made 3+ days before due date", pts: "+5" },
  { action: "Contribution made 1–2 days before due date", pts: "+3" },
  { action: "Contribution made on the due date", pts: "+2" },
  { action: "Contribution made after due date (grace period)", pts: "+0" },
  { action: "Contributed above community average this month", pts: "+5" },
  { action: "Sent a voluntary gift", pts: "+5" },
  { action: "Maintained a 30-day clean record", pts: "+2" },
];
const HEALTH_LOSSES = [
  { action: "Missed a scheduled contribution", pts: "−15" },
  { action: "Wallet was unfunded on contribution due date", pts: "−2" },
  { action: "No activity for 30 days", pts: "−10" },
  { action: "Left and rejoined same community in same year", pts: "−10" },
];

/* ─── FAQ data ─── */
const FAQS = [
  {
    q: "Can I lose my birthday payout if I missed contributions?",
    a: "No. Your payout is whatever your community contributed for you, regardless of your own payment history. The guaranteed base covers what you contributed — missing your own contributions affects your account health and role progress, not what you receive.",
  },
  {
    q: "What happens if I join mid-year?",
    a: "Your contribution history starts from the day you join. Your first birthday payout will reflect only the months you were active. The system is fully proportional — you receive back what you put in from your join date.",
  },
  {
    q: "Can I be in more than one community?",
    a: "No. Each user belongs to one community at a time. You can leave and join another community, but you can only contribute to and receive from one community simultaneously.",
  },
  {
    q: "What if there are no birthdays in my community this month?",
    a: "The monthly minimum automatically adjusts. If fewer than 2 birthdays occur in your community in a given month, your minimum is the number of birthdays that actually happened. You are never penalised for your community's calendar.",
  },
  {
    q: "How do voluntary gifts work?",
    a: "Any community member can send you a gift at any time — not just during your birthday window. Gifts go directly into your wallet and are also displayed on your birthday progress bar when your window is open. Gifts are separate from mandatory contributions and have no fixed amount.",
  },
  {
    q: "How long does it take to reach Odogwu?",
    a: "On average, 2 to 3 years of consistent, generous participation. The Odogwu role represents the pinnacle of community standing and is designed to be genuinely rare. Most active members will reach Champion within 18 months.",
  },
  {
    q: "Can I contribute to someone outside my community?",
    a: "Not as a birthday contribution. Contributions are community-internal. However, you can send a voluntary gift to anyone on Celeray from the Gift page, regardless of community membership.",
  },
  {
    q: "What is the community reserve fund?",
    a: "A 4% surcharge on every contribution goes into the community reserve. This fund is used to cover shortfalls when a community pool falls short of a member's guaranteed base. The reserve is not used for bonuses or rewards — it is a safety net only.",
  },
  {
    q: "Does my role affect my payout?",
    a: "No. Your payout is simply what was contributed for you. Roles affect your standing, visibility, and birthday privileges — not the mathematics of your payout.",
  },
  {
    q: "What is a contribution window?",
    a: "The period when your community can make contributions toward your birthday. For most members it opens 3 days before your birthday and closes at midnight on your birthday. Members with 95–100 health get a 5-day window.",
  },
];

/* ─── Glossary ─── */
const GLOSSARY = [
  { term: "Contribution", def: "Money sent toward another member's birthday payout" },
  { term: "Payout", def: "Money received on your birthday from your community" },
  { term: "Guaranteed base", def: "The minimum amount you receive, equal to your annual contributions" },
  { term: "Progress bar", def: "Live tracker showing how much has been collected for a birthday" },
  { term: "Contribution window", def: "The period when contributions for a birthday are accepted" },
  { term: "Voluntary gift", def: "An optional extra contribution sent on top of the mandatory amount" },
  { term: "Account health", def: "Your score (0–100) measuring consistency and generosity" },
  { term: "Community reserve", def: "Fund built from 4% surcharge, used to cover shortfalls" },
  { term: "Wallet address", def: "Your unique identifier (CELYxxxxxxxxxxxx) for receiving transfers" },
  { term: "Role", def: "Permanent achievement reflecting your community standing" },
  { term: "Odogwu", def: "The highest role on Celeray, representing exemplary community membership" },
  { term: "Surcharge", def: "4% added on top of contributions, goes to community reserve" },
];

/* ─── Shared style helpers ─── */
const S = {
  sectionHeader: {
    fontFamily: "system-ui, -apple-system, sans-serif",
    fontWeight: 800,
    fontSize: "clamp(20px, 5vw, 36px)",
    color: "var(--text-primary)",
    margin: 0,
    lineHeight: 1.2,
  } as React.CSSProperties,
  subheading: {
    fontFamily: "system-ui, -apple-system, sans-serif",
    fontWeight: 700,
    fontSize: "clamp(15px, 4vw, 18px)",
    color: "var(--text-primary)",
    marginBottom: 12,
    marginTop: 32,
  } as React.CSSProperties,
  body: {
    fontFamily: "system-ui, -apple-system, sans-serif",
    fontSize: 15,
    lineHeight: 1.8,
    color: "var(--text-secondary)",
    margin: 0,
  } as React.CSSProperties,
  callout: {
    borderLeft: `4px solid ${GOLD}`,
    background: "rgba(212,168,32,0.06)",
    padding: "16px 20px",
    borderRadius: "0 12px 12px 0",
    fontFamily: "system-ui, -apple-system, sans-serif",
    fontSize: 14,
    lineHeight: 1.7,
    color: "var(--text-secondary)",
  } as React.CSSProperties,
  card: {
    background: "var(--bg-card)",
    border: "1px solid var(--border-default)",
    borderRadius: 16,
    padding: 20,
  } as React.CSSProperties,
};

function RoleBadge({ name, color }: { name: string; color: string }) {
  return (
    <span style={{
      fontSize: 10, fontWeight: 700, padding: "2px 10px",
      borderRadius: 99, textTransform: "uppercase",
      background: `${color}22`, color, border: `1px solid ${color}44`,
      fontFamily: "system-ui, -apple-system, sans-serif", letterSpacing: "0.04em",
    }}>
      {name}
    </span>
  );
}

function SectionAnchor({ id }: { id: string }) {
  return <div id={id} style={{ scrollMarginTop: 80 }} />;
}

/* ─── FAQ Accordion item ─── */
function FaqItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ borderBottom: "1px solid var(--border-subtle)" }}>
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          width: "100%", background: "none", border: "none",
          cursor: "pointer", padding: "16px 0",
          display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12,
          minHeight: 52, textAlign: "left",
        }}
      >
        <span style={{
          fontFamily: "system-ui, -apple-system, sans-serif", fontSize: 14,
          fontWeight: 600, color: "var(--text-primary)", lineHeight: 1.5,
        }}>
          {q}
        </span>
        <ChevronDown
          size={18}
          color="var(--icon-muted)"
          style={{ flexShrink: 0, transition: "transform 0.2s", transform: open ? "rotate(180deg)" : "rotate(0deg)" }}
        />
      </button>
      {open && (
        <p style={{
          fontFamily: "system-ui, -apple-system, sans-serif", fontSize: 13,
          lineHeight: 1.8, color: "var(--text-secondary)",
          margin: "0 0 16px 0", paddingRight: 28,
        }}>
          {a}
        </p>
      )}
    </div>
  );
}

/* ─── Health gauge visual ─── */
function HealthGauge({ score }: { score: number }) {
  const color = score >= 95 ? GOLD : score >= 75 ? "white" : score >= 50 ? "#F97316" : "#EF4444";
  const circumference = 2 * Math.PI * 38;
  const offset = circumference * (1 - score / 100);
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
      <svg width={100} height={100} viewBox="0 0 100 100">
        <circle cx={50} cy={50} r={38} fill="none" style={{ stroke: "var(--border-strong)" }} strokeWidth={8} />
        <circle
          cx={50} cy={50} r={38} fill="none"
          stroke={color} strokeWidth={8}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform="rotate(-90 50 50)"
          style={{ transition: "stroke-dashoffset 1s ease" }}
        />
        <text x={50} y={46} textAnchor="middle" style={{ fill: "var(--text-primary)" }} fontSize={20} fontWeight={800} fontFamily="system-ui, -apple-system, sans-serif">{score}</text>
        <text x={50} y={60} textAnchor="middle" style={{ fill: "var(--text-muted)" }} fontSize={9} fontFamily="system-ui, -apple-system, sans-serif">/100</text>
      </svg>
      <span style={{ fontSize: 12, color, fontWeight: 700, fontFamily: "system-ui, -apple-system, sans-serif" }}>
        {score >= 95 ? "High Standing" : score >= 75 ? "Good Standing" : score >= 50 ? "Fair Standing" : "Poor Standing"}
      </span>
    </div>
  );
}

/* ─── Progress bar mockup ─── */
function ProgressBarMockup({
  name, role, roleColor, health, target, collected, gifts, pct, green,
}: {
  name: string; role: string; roleColor: string; health: number;
  target: number; collected: number; gifts: number; pct: number; green: boolean;
}) {
  const barColor = green ? "#22C55E" : GOLD;
  const fmt = (n: number) => `₦${n.toLocaleString("en-NG")}`;
  return (
    <div style={{ ...S.card, maxWidth: "100%" }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginBottom: 14 }}>
        <div style={{
          width: 40, height: 40, borderRadius: "50%", flexShrink: 0,
          background: `${roleColor}22`, display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: 18, border: `2px solid ${roleColor}55`,
        }}>
          🎂
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 15, color: "var(--text-primary)" }}>{name}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 3, flexWrap: "wrap" }}>
            <RoleBadge name={role} color={roleColor} />
            <span style={{ fontSize: 12, color: "var(--text-muted)", fontFamily: "system-ui, -apple-system, sans-serif" }}>Health {health}/100</span>
          </div>
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8, flexWrap: "wrap", gap: 4 }}>
        <span style={{ fontSize: 13, color: "var(--text-muted)", fontFamily: "system-ui, -apple-system, sans-serif" }}>Target: {fmt(target)}</span>
        <span style={{ fontSize: 13, color: "var(--text-muted)", fontFamily: "system-ui, -apple-system, sans-serif" }}>
          Collected: <span style={{ color: "var(--text-primary)", fontWeight: 700 }}>{fmt(collected)}</span>
        </span>
      </div>
      <div style={{ height: 10, background: "var(--border-strong)", borderRadius: 99, overflow: "hidden", marginBottom: 8 }}>
        <div style={{
          height: "100%", width: `${Math.min(pct, 100)}%`,
          background: `linear-gradient(90deg, ${barColor}88, ${barColor})`,
          borderRadius: 99, transition: "width 1s",
        }} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
        <div>
          <span style={{ fontSize: 12, color: barColor, fontWeight: 700, fontFamily: "system-ui, -apple-system, sans-serif" }}>
            {green ? "✓ Bonus zone — keep giving" : `${pct}% collected`}
          </span>
          {gifts > 0 && (
            <span style={{ fontSize: 12, color: "var(--text-muted)", fontFamily: "system-ui, -apple-system, sans-serif", marginLeft: 10 }}>
              +{fmt(gifts)} voluntary gifts
            </span>
          )}
        </div>
        <button style={{
          background: `linear-gradient(135deg,${GOLD},#F0C93A)`,
          border: "none", borderRadius: 10, padding: "8px 16px",
          fontSize: 13, fontWeight: 700, color: "#050D18",
          fontFamily: "system-ui, -apple-system, sans-serif", cursor: "pointer",
        }}>
          Contribute now
        </button>
      </div>
    </div>
  );
}

/* ─── Table wrapper ─── */
function ScrollTable({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
      <table style={{ minWidth: 480, width: "100%", borderCollapse: "collapse", fontFamily: "system-ui, -apple-system, sans-serif" }}>
        {children}
      </table>
    </div>
  );
}

/* ═══════════════════════════════════════════════
   MAIN PAGE
═══════════════════════════════════════════════ */
export default function GuidePage() {
  const router = useRouter();
  const [activeSection, setActiveSection] = useState("what-is-celeray");

  /* Track active section on scroll */
  useEffect(() => {
    const onScroll = () => {
      for (const s of [...SECTIONS].reverse()) {
        const el = document.getElementById(s.id);
        if (el && el.getBoundingClientRect().top <= 120) {
          setActiveSection(s.id);
          return;
        }
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  function scrollTo(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
    setActiveSection(id);
  }

  const gap = "clamp(48px, 8vw, 80px)";

  return (
    <TwoTonePage
      hero={
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <button
            onClick={() => router.push("/dashboard")}
            style={{ background: "var(--hero-pill-bg)", border: "1px solid var(--hero-border)", borderRadius: 10, width: 38, height: 38, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "var(--hero-text)", flexShrink: 0 }}
          >
            <ChevronLeft size={18} />
          </button>
          <div>
            <h1 style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 22, color: "var(--hero-text)", margin: 0 }}>
              How Celeray Works
            </h1>
            <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--hero-muted)", fontFamily: "system-ui, -apple-system, sans-serif" }}>
              The complete guide
            </p>
          </div>
        </div>
      }
      heroPaddingBottom={32}
    >
      <style>{`
        html { scroll-behavior: smooth; }
        .guide-tab-bar::-webkit-scrollbar { display: none; }
      `}</style>
      <div style={{ padding: "0 18px" }}>

      {/* Mobile tab bar */}
      <div
        className="guide-tab-bar"
        style={{
          display: "flex", overflowX: "scroll", scrollbarWidth: "none",
          WebkitOverflowScrolling: "touch",
          gap: 0, marginBottom: 32, borderBottom: "1px solid var(--border-subtle)",
          height: 44,
        }}
      >
        {SECTIONS.map(s => (
          <button
            key={s.id}
            onClick={() => scrollTo(s.id)}
            style={{
              background: "none", border: "none", cursor: "pointer",
              padding: "0 16px", fontSize: 13, fontWeight: 600,
              whiteSpace: "nowrap", height: 44, flexShrink: 0,
              color: activeSection === s.id ? GOLD : "var(--text-muted)",
              borderBottom: activeSection === s.id ? `2px solid ${GOLD}` : "2px solid transparent",
              fontFamily: "system-ui, -apple-system, sans-serif", transition: "color 0.2s",
            }}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* Two-column layout: sidebar (desktop) + content */}
      <div style={{ display: "flex", gap: 40, maxWidth: 1100, margin: "0 auto", alignItems: "flex-start" }}>

        {/* Sticky sidebar — desktop only */}
        <aside style={{
          width: 220, flexShrink: 0, position: "sticky", top: 80,
          background: "var(--bg-card)",
          borderRight: "1px solid var(--border-subtle)",
          borderRadius: 16, padding: "20px 0",
          display: "none",
        }}
          className="guide-sidebar"
        >
          {SECTIONS.map(s => (
            <button
              key={s.id}
              onClick={() => scrollTo(s.id)}
              style={{
                width: "100%", background: "none", border: "none",
                cursor: "pointer", padding: "10px 20px",
                textAlign: "left", fontFamily: "system-ui, -apple-system, sans-serif",
                fontSize: 13, fontWeight: activeSection === s.id ? 700 : 500,
                color: activeSection === s.id ? GOLD : "var(--text-muted)",
                borderLeft: activeSection === s.id ? `3px solid ${GOLD}` : "3px solid transparent",
                transition: "color 0.2s",
              }}
            >
              {s.label}
            </button>
          ))}
        </aside>

        {/* Main content */}
        <div style={{ flex: 1, minWidth: 0 }}>

          {/* ─── SECTION 1: WHAT IS CELERAY ─── */}
          <section style={{ marginBottom: gap }}>
            <SectionAnchor id="what-is-celeray" />
            <h2 style={{ ...S.sectionHeader, marginBottom: 16 }}>
              Celebrate Everyone.<br />Get Celebrated Back.
            </h2>
            <p style={{ ...S.body, marginBottom: 28 }}>
              Celeray is a community birthday rewards platform. You join a community of people. Every time a community member has a birthday, you contribute toward their payout. When it is your birthday, your community contributes toward yours.
            </p>
            <p style={{ ...S.body, marginBottom: 32, fontStyle: "italic", color: "var(--text-muted)" }}>
              The more consistently you show up for others, the more your community shows up for you.
            </p>

            {/* 4-step flow */}
            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
              gap: 14,
            }}>
              {[
                { step: 1, icon: <Users size={28} />,     label: "Join a community",                     desc: "Find your people" },
                { step: 2, icon: <Gift size={28} />,      label: "Contribute for birthdays",             desc: "Show up for others" },
                { step: 3, icon: <TrendingUp size={28} />,label: "Build your standing",                  desc: "Earn roles & health" },
                { step: 4, icon: <Cake size={28} />,      label: "Receive your payout",                  desc: "On your birthday" },
              ].map(s => (
                <div key={s.step} style={{ ...S.card, textAlign: "center" }}>
                  <div style={{
                    fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 11,
                    color: GOLD, marginBottom: 12, textTransform: "uppercase", letterSpacing: "0.08em",
                  }}>
                    Step {s.step}
                  </div>
                  <div style={{ color: GOLD, display: "flex", justifyContent: "center", marginBottom: 10 }}>
                    {s.icon}
                  </div>
                  <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 14, color: "var(--text-primary)", marginBottom: 4 }}>
                    {s.label}
                  </div>
                  <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontSize: 13, color: "var(--text-muted)" }}>
                    {s.desc}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* ─── SECTION 2: CONTRIBUTIONS ─── */}
          <section style={{ marginBottom: gap }}>
            <SectionAnchor id="contributions" />
            <h2 style={{ ...S.sectionHeader, marginBottom: 8 }}>How Contributions Work</h2>

            <h3 style={{ ...S.subheading, marginTop: 24 }}>The Golden Rule</h3>
            <div style={S.callout}>
              Whatever you contribute to other birthdays across the year is returned to you on your birthday. No exceptions. No conditions. If you contributed ₦80,000 this year, you receive at minimum ₦80,000 on your birthday.
            </div>

            <h3 style={S.subheading}>How Much to Contribute</h3>
            <p style={S.body}>
              There are no fixed amounts. You contribute whatever you can afford when a community member's birthday window is open. Every contribution, no matter the size, counts toward filling their progress bar. Once the bar is full, all further contributions become voluntary gifts that go directly on top of the payout.
            </p>

            <h3 style={S.subheading}>The 4% Surcharge</h3>
            <p style={{ ...S.body, marginBottom: 16 }}>
              Every contribution carries a 4% surcharge that goes into the community reserve fund. The surcharge is added on top — it does not reduce what the birthday person receives.
            </p>
            <div style={{ ...S.card, background: "rgba(0,0,0,0.3)" }}>
              <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 13, color: GOLD, marginBottom: 14, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                Example calculation
              </div>
              {[
                { label: "You contribute",              val: "₦2,000", color: "var(--text-primary)" },
                { label: "You are charged",             val: "₦2,080", color: "#F97316" },
                { label: "Birthday person receives",    val: "₦2,000", color: "#22C55E" },
                { label: "Community reserve receives",  val: "₦80",    color: "var(--text-muted)" },
              ].map(r => (
                <div key={r.label} style={{
                  display: "flex", justifyContent: "space-between",
                  padding: "8px 0", borderBottom: "1px solid var(--border-subtle)",
                  fontFamily: "system-ui, -apple-system, sans-serif",
                }}>
                  <span style={{ fontSize: 14, color: "var(--text-secondary)" }}>{r.label}</span>
                  <span style={{ fontSize: 14, fontWeight: 700, color: r.color }}>{r.val}</span>
                </div>
              ))}
            </div>

            <h3 style={S.subheading}>Contribution Window</h3>
            <p style={S.body}>
              Each birthday opens a contribution window 3 days before the birthday. All community members are notified and can contribute during this window. The window closes at midnight on the birthday itself.
            </p>
            <p style={{ ...S.body, marginTop: 10 }}>
              Members with an account health score of 95–100 get a 5-day window instead of 3 days — giving their community more time to contribute.
            </p>

            <h3 style={S.subheading}>Your Contribution Minimum</h3>
            <p style={{ ...S.body, marginBottom: 16 }}>
              To keep your standing in good health, you are expected to contribute to at least 2 birthdays per month (or however many birthdays occur in your community that month if fewer than 2).
            </p>
            <ScrollTable>
              <thead>
                <tr style={{ background: "var(--bg-card)" }}>
                  <th style={{ padding: "10px 14px", textAlign: "left", fontSize: 12, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Period</th>
                  <th style={{ padding: "10px 14px", textAlign: "right", fontSize: 12, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Minimum contributions</th>
                </tr>
              </thead>
              <tbody>
                {[["Monthly", "2"], ["Quarterly", "6"], ["Annual", "24"]].map(([p, m], i) => (
                  <tr key={p} style={{ background: i % 2 ? "var(--bg-card)" : "transparent" }}>
                    <td style={{ padding: "10px 14px", fontSize: 14, color: "var(--text-secondary)" }}>{p}</td>
                    <td style={{ padding: "10px 14px", fontSize: 14, fontWeight: 700, color: "var(--text-primary)", textAlign: "right" }}>{m}</td>
                  </tr>
                ))}
              </tbody>
            </ScrollTable>
            <p style={{ ...S.body, fontSize: 13, color: "var(--text-muted)", marginTop: 10 }}>
              Missing the minimum affects your account health and role progress — but never your birthday payout.
            </p>
          </section>

          {/* ─── SECTION 3: PROGRESS BAR ─── */}
          <section style={{ marginBottom: gap }}>
            <SectionAnchor id="progress-bar" />
            <h2 style={{ ...S.sectionHeader, marginBottom: 8 }}>Reading the Progress Bar</h2>
            <p style={{ ...S.body, marginBottom: 24 }}>
              Every birthday generates a live progress bar. It appears in three places: the birthday person's profile, the Community Birthday Channel, and in notifications sent to your community.
            </p>

            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-muted)", fontFamily: "system-ui, -apple-system, sans-serif", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                Amber state — base not yet covered
              </div>
              <ProgressBarMockup
                name="Adaeze Okonkwo" role="Reliable" roleColor="#22C55E"
                health={84} target={110000} collected={98500} gifts={8000}
                pct={68} green={false}
              />
            </div>

            <div style={{ marginBottom: 24 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-muted)", fontFamily: "system-ui, -apple-system, sans-serif", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                Green state — bonus zone
              </div>
              <ProgressBarMockup
                name="Adaeze Okonkwo" role="Reliable" roleColor="#22C55E"
                health={84} target={110000} collected={114000} gifts={8000}
                pct={104} green={true}
              />
            </div>

            <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))" }}>
              {[
                { label: "Target amount", desc: "The total Adaeze contributed to other birthdays this year", color: "var(--text-muted)" },
                { label: "Collected", desc: "How much her community has contributed so far", color: "#1A8FBF" },
                { label: "Voluntary gifts", desc: "Contributions sent above the target — go entirely to her", color: "#8B5CF6" },
                { label: "Green bar", desc: "Target met — all further contributions are bonus gifts on top", color: "#22C55E" },
              ].map(item => (
                <div key={item.label} style={{ ...S.card, padding: 16 }}>
                  <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 13, color: item.color, marginBottom: 4 }}>
                    {item.label}
                  </div>
                  <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6 }}>
                    {item.desc}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* ─── SECTION 4: COMMUNITIES ─── */}
          <section style={{ marginBottom: gap }}>
            <SectionAnchor id="communities" />
            <h2 style={{ ...S.sectionHeader, marginBottom: 8 }}>Your Community</h2>
            <p style={S.body}>
              Communities are groups of up to 150 members who celebrate each other's birthdays. All contributions happen within your community — you only contribute for members in your own community, and only your community members contribute for you.
            </p>

            <h3 style={S.subheading}>Joining a Community</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {[
                { n: "1", t: "Search by name", d: "Find a community by name during or after signup" },
                { n: "2", t: "Community code", d: "Enter a code in the format CELY-XXXXXX to join directly" },
                { n: "3", t: "Invite link", d: "Use a link shared by a community member" },
              ].map(item => (
                <div key={item.n} style={{ ...S.card, padding: 16, display: "flex", gap: 14, alignItems: "flex-start" }}>
                  <div style={{
                    width: 28, height: 28, borderRadius: "50%", flexShrink: 0,
                    background: `${GOLD}22`, border: `1px solid ${GOLD}44`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 13, color: GOLD,
                  }}>
                    {item.n}
                  </div>
                  <div>
                    <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 14, color: "var(--text-primary)", marginBottom: 2 }}>{item.t}</div>
                    <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontSize: 13, color: "var(--text-muted)" }}>{item.d}</div>
                  </div>
                </div>
              ))}
            </div>
            <p style={{ ...S.body, marginTop: 14, fontSize: 13, color: "var(--text-muted)" }}>
              After requesting to join, the community moderator reviews and approves or declines your request. You receive a notification either way.
            </p>

            <h3 style={S.subheading}>Leaving a Community</h3>
            <p style={S.body}>
              You can leave a community at any time from the community page. When you leave, your future scheduled contributions are cleared. Your past contribution history stays on record. You can join another community after leaving.
            </p>
            <div style={{ ...S.callout, marginTop: 14 }}>
              Leaving and rejoining the same community within the same calendar year costs <strong style={{ color: "#F97316" }}>10 account health points</strong>.
            </div>

            <h3 style={S.subheading}>Community Moderators</h3>
            <p style={S.body}>
              Every community has at least one moderator. The first member of a community is automatically its moderator. Moderators approve join requests, manage invites, and maintain community standards.
            </p>
          </section>

          {/* ─── SECTION 5: ROLES ─── */}
          <section style={{ marginBottom: gap }}>
            <SectionAnchor id="roles" />
            <h2 style={{ ...S.sectionHeader, marginBottom: 8 }}>Your Role — The Ladder You Climb</h2>
            <p style={{ ...S.body, marginBottom: 28 }}>
              Your role is a permanent achievement. Once you earn it, it is yours forever. Roles are not lost due to missed payments or inactivity — only account health changes. Each role unlocks when every one of its criteria is met at the same moment.
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
              {ROLES.map((r, i) => (
                <div key={r.name}>
                  <div style={{
                    ...S.card,
                    borderColor: `${r.color}33`,
                    background: r.name === "Odogwu" ? `${r.color}08` : "var(--bg-card)",
                    padding: "clamp(16px, 3vw, 22px)",
                    position: "relative",
                  }}>
                    {r.name === "Odogwu" && (
                      <div style={{
                        position: "absolute", top: -10, right: 16,
                        padding: "3px 14px", borderRadius: 99,
                        background: `linear-gradient(135deg,${r.color},${r.color}CC)`,
                        fontSize: 10, fontWeight: 800, color: "var(--text-primary)",
                        fontFamily: "system-ui, -apple-system, sans-serif", textTransform: "uppercase", letterSpacing: "0.08em",
                      }}>
                        Pinnacle
                      </div>
                    )}
                    <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
                      <div style={{
                        width: 44, height: 44, borderRadius: "50%", flexShrink: 0,
                        background: `${r.color}22`, border: `2px solid ${r.color}55`,
                        display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20,
                      }}>
                        {r.icon}
                      </div>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                          <span style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 18, color: r.color }}>{r.name}</span>
                          <RoleBadge name={r.name} color={r.color} />
                        </div>
                        <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                          ⏱ {r.eta}
                        </div>
                      </div>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                      {r.criteria.map(c => (
                        <div key={c} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                          <div style={{
                            width: 16, height: 16, borderRadius: "50%", flexShrink: 0, marginTop: 2,
                            background: `${r.color}22`, border: `1px solid ${r.color}55`,
                            display: "flex", alignItems: "center", justifyContent: "center", fontSize: 8, color: r.color,
                          }}>
                            ✓
                          </div>
                          <span style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontSize: "clamp(13px, 3vw, 14px)", color: "var(--text-secondary)", lineHeight: 1.6 }}>
                            {c}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  {i < ROLES.length - 1 && (
                    <div style={{ display: "flex", justifyContent: "center", padding: "6px 0" }}>
                      <div style={{ width: 2, height: 24, background: "var(--border-default)", borderRadius: 99 }} />
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div style={{ ...S.callout, marginTop: 28 }}>
              <strong style={{ color: GOLD }}>Roles cannot be taken away.</strong> Every role you earn stays with you permanently, no matter what happens to your account health.
            </div>
          </section>

          {/* ─── SECTION 6: ACCOUNT HEALTH ─── */}
          <section style={{ marginBottom: gap }}>
            <SectionAnchor id="account-health" />
            <h2 style={{ ...S.sectionHeader, marginBottom: 8 }}>Account Health — Your Score, Your Standing</h2>
            <p style={{ ...S.body, marginBottom: 24 }}>
              Account health is a number between 0 and 100. Every new user starts at 60. It measures how consistently and generously you show up for your community. It does not affect your birthday payout — your guaranteed base is unconditional. But it determines whether you qualify for the 95–100 birthday privileges and how quickly you climb the role ladder.
            </p>

            {/* Health score gauges */}
            <div style={{ display: "flex", gap: 20, flexWrap: "wrap", justifyContent: "center", marginBottom: 28, ...S.card }}>
              {[
                { score: 84, label: "Adaeze" },
                { score: 62, label: "Emeka" },
              ].map(g => (
                <div key={g.label} style={{ textAlign: "center" }}>
                  <HealthGauge score={g.score} />
                  <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontSize: 13, color: "var(--text-muted)", marginTop: 4 }}>{g.label}</div>
                </div>
              ))}
              <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: 10, minWidth: 140 }}>
                {[
                  { range: "95–100", label: "High standing", color: GOLD },
                  { range: "75–94", label: "Good standing", color: "var(--text-primary)" },
                  { range: "50–74", label: "Fair standing", color: "#F97316" },
                  { range: "0–49", label: "Poor standing", color: "#EF4444" },
                ].map(b => (
                  <div key={b.range} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div style={{ width: 10, height: 10, borderRadius: "50%", background: b.color, flexShrink: 0 }} />
                    <span style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontSize: 12, color: "var(--text-secondary)" }}>
                      <span style={{ fontWeight: 700, color: b.color }}>{b.range}</span> — {b.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <h3 style={S.subheading}>What Raises Your Score</h3>
            <ScrollTable>
              <thead>
                <tr style={{ background: "rgba(34,197,94,0.06)" }}>
                  <th style={{ padding: "10px 14px", textAlign: "left", fontSize: 12, fontWeight: 700, color: "#22C55E", textTransform: "uppercase", letterSpacing: "0.06em" }}>Action</th>
                  <th style={{ padding: "10px 14px", textAlign: "right", fontSize: 12, fontWeight: 700, color: "#22C55E", textTransform: "uppercase", letterSpacing: "0.06em" }}>Points</th>
                </tr>
              </thead>
              <tbody>
                {HEALTH_GAINS.map((r, i) => (
                  <tr key={r.action} style={{ background: i % 2 ? "var(--bg-card)" : "transparent" }}>
                    <td style={{ padding: "10px 14px", fontSize: 13, color: "var(--text-secondary)" }}>{r.action}</td>
                    <td style={{ padding: "10px 14px", fontSize: 14, fontWeight: 800, color: "#22C55E", textAlign: "right" }}>{r.pts}</td>
                  </tr>
                ))}
              </tbody>
            </ScrollTable>

            <h3 style={S.subheading}>What Lowers Your Score</h3>
            <ScrollTable>
              <thead>
                <tr style={{ background: "rgba(239,68,68,0.06)" }}>
                  <th style={{ padding: "10px 14px", textAlign: "left", fontSize: 12, fontWeight: 700, color: "#EF4444", textTransform: "uppercase", letterSpacing: "0.06em" }}>Action</th>
                  <th style={{ padding: "10px 14px", textAlign: "right", fontSize: 12, fontWeight: 700, color: "#EF4444", textTransform: "uppercase", letterSpacing: "0.06em" }}>Points</th>
                </tr>
              </thead>
              <tbody>
                {HEALTH_LOSSES.map((r, i) => (
                  <tr key={r.action} style={{ background: i % 2 ? "var(--bg-card)" : "transparent" }}>
                    <td style={{ padding: "10px 14px", fontSize: 13, color: "var(--text-secondary)" }}>{r.action}</td>
                    <td style={{ padding: "10px 14px", fontSize: 14, fontWeight: 800, color: "#EF4444", textAlign: "right" }}>{r.pts}</td>
                  </tr>
                ))}
              </tbody>
            </ScrollTable>

            <h3 style={S.subheading}>What Counts as Activity</h3>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
              {[
                {
                  label: "Counts", color: "#22C55E",
                  items: [
                    "Making a birthday contribution",
                    "Sending a message in community chat",
                    "Sending a direct message",
                    "Completing a platform task",
                    "Sending a voluntary gift",
                  ],
                },
                {
                  label: "Does Not Count", color: "#EF4444",
                  items: [
                    "Logging in without doing anything",
                    "Reading messages without responding",
                    "Opening notifications without acting",
                  ],
                },
              ].map(col => (
                <div key={col.label} style={{ ...S.card, padding: 16 }}>
                  <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 13, color: col.color, marginBottom: 12, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                    {col.label}
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {col.items.map(item => (
                      <div key={item} style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                        <span style={{ color: col.color, fontSize: 12, marginTop: 2, flexShrink: 0 }}>
                          {col.color === "#22C55E" ? "✓" : "✗"}
                        </span>
                        <span style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.5 }}>{item}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <h3 style={S.subheading}>The 95–100 Health Zone</h3>
            <div style={{
              ...S.card,
              border: `1px solid ${GOLD}44`,
              background: `${GOLD}08`,
              padding: "clamp(16px, 3vw, 24px)",
            }}>
              <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 15, color: GOLD, marginBottom: 16 }}>
                When your health score reaches 95–100 on your birthday, you receive:
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {[
                  { n: "1", t: "Early window", d: "Your contribution window opens 5 days before your birthday instead of 3" },
                  { n: "2", t: "Featured placement", d: "Your card is pinned at the top of the Community Birthday Channel with a gold border" },
                  { n: "3", t: "Community-wide notification", d: "Every community member receives a push notification 5 days before your birthday" },
                  { n: "4", t: "Gold progress bar", d: `Your bar displays with gold treatment and a "High Standing Member" badge` },
                ].map(item => (
                  <div key={item.n} style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                    <div style={{
                      width: 24, height: 24, borderRadius: "50%", flexShrink: 0,
                      background: `${GOLD}22`, border: `1px solid ${GOLD}55`,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 11, color: GOLD,
                    }}>
                      {item.n}
                    </div>
                    <div>
                      <span style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 14, color: GOLD }}>{item.t}</span>
                      <span style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontSize: 13, color: "var(--text-secondary)", marginLeft: 8 }}>— {item.d}</span>
                    </div>
                  </div>
                ))}
              </div>
              <p style={{ ...S.body, fontSize: 13, marginTop: 16, color: "var(--text-muted)", fontStyle: "italic" }}>
                These privileges restore immediately if your health rises back into the 95–100 range.
              </p>
            </div>

            <h3 style={S.subheading}>A Real Example</h3>
            <div style={{ ...S.card, background: "rgba(0,0,0,0.25)", padding: "clamp(16px, 3vw, 24px)" }}>
              <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 15, color: "var(--text-primary)", marginBottom: 16 }}>
                Adaeze's Birthday
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <p style={{ ...S.body, margin: 0 }}>Adaeze contributed ₦5,000 for 22 birthdays this year.</p>
                <p style={{ ...S.body, margin: 0 }}>Her guaranteed base on her birthday: <strong style={{ color: GOLD }}>₦110,000</strong></p>
                <div style={{ height: 1, background: "var(--border-subtle)", margin: "6px 0" }} />
                <p style={{ ...S.body, margin: 0 }}>Her community of 29 members each contributed.</p>
                <p style={{ ...S.body, margin: 0 }}>Total pool collected: <strong style={{ color: "var(--text-primary)" }}>₦145,000</strong></p>
                <div style={{ height: 1, background: "var(--border-subtle)", margin: "6px 0" }} />
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {[
                    { label: "Base (guaranteed)", val: "₦110,000", color: "#22C55E" },
                    { label: "Voluntary gifts from 3 members", val: "₦8,000", color: "#8B5CF6" },
                    { label: "Total payout", val: "₦118,000", color: GOLD, big: true },
                  ].map(row => (
                    <div key={row.label} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0" }}>
                      <span style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontSize: 14, color: "var(--text-secondary)" }}>
                        {row.label}
                      </span>
                      <span style={{
                        fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800,
                        fontSize: row.big ? 18 : 14, color: row.color,
                      }}>
                        {row.val}
                      </span>
                    </div>
                  ))}
                </div>
                <div style={{ ...S.callout, marginTop: 8 }}>
                  Adaeze contributed ₦110,000 and received ₦118,000. Her community's generosity created the extra ₦8,000.
                </div>
              </div>
            </div>
          </section>

          {/* ─── SECTION 7: WALLET ─── */}
          <section style={{ marginBottom: gap }}>
            <SectionAnchor id="wallet" />
            <h2 style={{ ...S.sectionHeader, marginBottom: 8 }}>Your Celeray Wallet</h2>
            <p style={S.body}>
              Every Celeray account comes with a wallet and a unique wallet address (format: <span style={{ fontFamily: "monospace", color: GOLD, fontSize: 13 }}>CELYxxxxxxxxxxxx</span>). All contributions, payouts, gifts, and transfers move through this wallet.
            </p>

            <h3 style={S.subheading}>Funding Your Wallet</h3>
            <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))" }}>
              {[
                {
                  title: "Via Paystack (automatic)",
                  steps: ["Click Top Up on the wallet page", "Choose an amount", "Pay via card or bank transfer through Paystack", "Your wallet is credited automatically once payment is confirmed"],
                },
                {
                  title: "Via Manual Bank Transfer",
                  steps: ["Get Celeray bank account details from the wallet page", "Transfer from your own bank account", "Submit your payment proof in the app", "An admin confirms within a few hours — you are credited once confirmed"],
                },
              ].map(method => (
                <div key={method.title} style={{ ...S.card, padding: 18 }}>
                  <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 14, color: GOLD, marginBottom: 14 }}>{method.title}</div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {method.steps.map((step, i) => (
                      <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                        <div style={{
                          width: 20, height: 20, borderRadius: "50%", flexShrink: 0,
                          background: `${GOLD}22`, border: `1px solid ${GOLD}44`,
                          display: "flex", alignItems: "center", justifyContent: "center",
                          fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 10, color: GOLD,
                        }}>
                          {i + 1}
                        </div>
                        <span style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6 }}>{step}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <h3 style={S.subheading}>Transfers</h3>
            <p style={S.body}>
              To send money to another Celeray user, you need two things: their wallet address AND their username. Both must match the same account. This protects against sending to the wrong person.
            </p>

            <h3 style={S.subheading}>Withdrawals</h3>
            <p style={S.body}>
              You can withdraw from your wallet to any Nigerian bank account at any time. Minimum withdrawal is ₦1,000. Processed through Paystack transfers within 1–3 hours.
            </p>

            <h3 style={S.subheading}>Transaction IDs</h3>
            <p style={S.body}>
              Every wallet transaction generates a unique ID in the format{" "}
              <span style={{ fontFamily: "monospace", color: GOLD, fontSize: 13 }}>TXN-YYYYMMDD-XXXXXXXX</span>.
              {" "}Keep this for your records. All transactions are visible in your wallet history.
            </p>
          </section>

          {/* ─── SECTION 8: BIRTHDAY PAYOUT ─── */}
          <section style={{ marginBottom: gap }}>
            <SectionAnchor id="birthday-payout" />
            <h2 style={{ ...S.sectionHeader, marginBottom: 8 }}>Your Birthday, Your Payout</h2>
            <p style={S.body}>
              On your birthday, all contributions collected during your contribution window are transferred directly to your wallet. The transfer happens automatically at midnight. You receive a notification when your payout lands.
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 24 }}>
              {[
                {
                  title: "How Your Target Is Set",
                  body: "Your payout target is calculated from your total contributions to other birthdays over the past 12 months. This is the amount your community works toward covering. Once the target is met, the bar turns green and all further contributions become bonus gifts on top.",
                },
                {
                  title: "Voluntary Gifts",
                  body: "At any time, community members can send you a voluntary gift on top of their mandatory contribution. Voluntary gifts are unlimited in size and go entirely to you. They are shown separately on your progress bar.",
                },
                {
                  title: "What Happens If the Target Is Not Met",
                  body: "Whatever has been collected is paid to you regardless. The guaranteed base is what others have contributed — your community may not always fully cover your annual contributions, especially in smaller communities or during slow months. The reserve fund exists to help bridge shortfalls over time.",
                },
              ].map(item => (
                <div key={item.title} style={{ ...S.card, padding: 18 }}>
                  <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 15, color: "var(--text-primary)", marginBottom: 8 }}>{item.title}</div>
                  <p style={{ ...S.body, margin: 0 }}>{item.body}</p>
                </div>
              ))}
            </div>
          </section>

          {/* ─── SECTION 9: FAQs ─── */}
          <section style={{ marginBottom: gap }}>
            <SectionAnchor id="faqs" />
            <h2 style={{ ...S.sectionHeader, marginBottom: 24 }}>Common Questions</h2>
            <div style={{ ...S.card, padding: "0 20px" }}>
              {FAQS.map(faq => (
                <FaqItem key={faq.q} q={faq.q} a={faq.a} />
              ))}
            </div>
          </section>

          {/* ─── SECTION 10: GLOSSARY ─── */}
          <section style={{ marginBottom: `calc(${gap} + env(safe-area-inset-bottom, 24px))` }}>
            <SectionAnchor id="glossary" />
            <h2 style={{ ...S.sectionHeader, marginBottom: 24 }}>Terms You'll See in the App</h2>
            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
              gap: 12,
            }}>
              {GLOSSARY.map(g => (
                <div key={g.term} style={{
                  background: "var(--bg-card)",
                  border: "1px solid var(--border-default)",
                  borderRadius: 12, padding: 16,
                }}>
                  <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 13, color: GOLD, marginBottom: 6 }}>
                    {g.term}
                  </div>
                  <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6 }}>
                    {g.def}
                  </div>
                </div>
              ))}
            </div>
          </section>

        </div>{/* end main content */}
      </div>{/* end two-column */}

      <style>{`
        @media (min-width: 768px) {
          .guide-sidebar { display: block !important; }
          .guide-tab-bar { display: none !important; }
        }
      `}</style>
      </div>
    </TwoTonePage>
  );
}
