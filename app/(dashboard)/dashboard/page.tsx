"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

const ROLE_COLORS: Record<string, string> = {
  newcomer: "#888888", contributor: "#1A8FBF",
  reliable: "#22C55E", champion: "#D4A820", legend: "#8B5CF6",
};
const ROLE_MULT: Record<string, string> = {
  newcomer: "×1.00", contributor: "×1.05",
  reliable: "×1.10", champion: "×1.20", legend: "×1.40",
};
const NEXT_ROLE: Record<string, string> = {
  newcomer: "Contributor", contributor: "Reliable",
  reliable: "Champion", champion: "Legend", legend: "Legend",
};
const NEXT_ROLE_REQ: Record<string, string> = {
  newcomer: "3 months clean record + complete profile",
  contributor: "6 months + zero missed payments + 5 tasks",
  reliable: "12 months + 10 tasks + top 25% engagement",
  champion: "24 months + 20 tasks + top 10% engagement",
  legend: "You have reached the highest role!",
};
const TIER_COLORS: Record<string, string> = {
  starter: "#1A8FBF", standard: "#D4A820", premium: "#8B5CF6", elite: "#EF4444",
};
const TIER_EMOJIS: Record<string, string> = {
  starter: "🌱", standard: "⭐", premium: "💎", elite: "👑",
};

type Profile = {
  id: string;
  full_name: string;
  tier: string;
  role: string;
  cely_balance: number;
  wallet_balance: number;
  account_health_score: number;
  engagement_score: number;
  date_of_birth: string;
  is_verified: boolean;
  username?: string;
};

type Transaction = {
  id: string;
  type: string;
  amount: number;
  cely_amount: number;
  description: string;
  created_at: string;
};

function daysUntilBirthday(dob: string): number {
  if (!dob) return 0;
  const today = new Date();
  const birth = new Date(dob);
  const next  = new Date(today.getFullYear(), birth.getMonth(), birth.getDate());
  if (next < today) next.setFullYear(today.getFullYear() + 1);
  return Math.ceil((next.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function fmt(n: number) {
  return n.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function DashboardPage() {
  const supabase = createClient();
  const [profile, setProfile]   = useState<Profile | null>(null);
  const [txns, setTxns]         = useState<Transaction[]>([]);
  const [loading, setLoading]   = useState(true);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: prof } = await supabase
        .from("profiles").select("*").eq("id", user.id).single();
      if (prof) setProfile(prof as Profile);

      const { data: t } = await supabase
        .from("transactions").select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(5);
      if (t) setTxns(t as Transaction[]);

      setLoading(false);
    }
    load();
  }, []);

  if (loading) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 400, flexDirection: "column", gap: 16 }}>
        <div style={{ fontSize: 32 }}>🎂</div>
        <div style={{ color: "rgba(255,255,255,0.4)", fontSize: 14 }}>Loading your dashboard…</div>
      </div>
    );
  }

  if (!profile) return null;

  const role        = profile.role || "newcomer";
  const tier        = profile.tier || "standard";
  const firstName   = profile.full_name?.split(" ")[0] || "there";
  const daysLeft    = daysUntilBirthday(profile.date_of_birth);
  const ahs         = profile.account_health_score || 0;
  const es          = profile.engagement_score || 0;
  const celyBal     = profile.cely_balance || 0;
  const walletBal   = profile.wallet_balance || 0;

  // Simulated monthly projection
  const tierMonthly: Record<string, number> = {
    starter: 8000, standard: 19000, premium: 43000, elite: 90000,
  };
  const projectedSpend = tierMonthly[tier] || 0;

  const goldText = {
    background: "linear-gradient(135deg,#D4A820,#F0C93A)",
    WebkitBackgroundClip: "text" as const,
    WebkitTextFillColor: "transparent" as const,
    backgroundClip: "text" as const,
  };

  const txTypeIcon: Record<string, string> = {
    credit: "↓", debit: "↑", contribution: "🎂",
    gift_sent: "🎁", gift_received: "🎁", cely_earned: "🪙",
  };
  const txTypeColor: Record<string, string> = {
    credit: "#22C55E", debit: "#EF4444", contribution: "#D4A820",
    gift_sent: "#8B5CF6", gift_received: "#22C55E", cely_earned: "#F0C93A",
  };

  return (
    <div style={{ color: "white" }}>

      {/* HEADER */}
      <div style={{ marginBottom: 32 }}>
        <h1 style={{
          fontFamily: "Syne, sans-serif", fontWeight: 800,
          fontSize: "clamp(24px,4vw,36px)", color: "white", marginBottom: 6,
        }}>
          Welcome back, <span style={goldText}>{firstName}</span> 👋
        </h1>
        <p style={{ color: "rgba(255,255,255,0.45)", fontSize: 14 }}>
          Here's your Celeray overview for today.
        </p>
      </div>

      {/* ALERT: not verified */}
      {!profile.is_verified && (
        <div style={{
          background: "rgba(212,168,32,0.08)", border: "1px solid rgba(212,168,32,0.25)",
          borderRadius: 12, padding: "14px 18px", marginBottom: 24,
          display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontSize: 20 }}>⚡</span>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#F0C93A" }}>
                Verify your identity — earn 800 $CELY
              </div>
              <div style={{ fontSize: 12, color: "rgba(255,255,255,0.45)" }}>
                Upload your BVN or government ID to unlock full platform access and confirm your Early Adopter badge.
              </div>
            </div>
          </div>
          <Link href="/dashboard/profile" style={{
            background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18",
            fontSize: 13, fontWeight: 700, padding: "8px 16px", borderRadius: 8,
            textDecoration: "none", whiteSpace: "nowrap",
          }}>
            Verify now →
          </Link>
        </div>
      )}

      {/* TOP STAT CARDS */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14, marginBottom: 24 }}>

        {/* Birthday countdown */}
        <div style={{
          background: daysLeft <= 30 ? "rgba(212,168,32,0.08)" : "rgba(255,255,255,0.03)",
          border: `1px solid ${daysLeft <= 30 ? "rgba(212,168,32,0.25)" : "rgba(255,255,255,0.07)"}`,
          borderRadius: 16, padding: "20px",
        }}>
          <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8, fontWeight: 700 }}>
            🎂 Your Birthday
          </div>
          <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 32, color: daysLeft <= 30 ? "#F0C93A" : "white", marginBottom: 2 }}>
            {daysLeft === 0 ? "TODAY! 🎉" : `${daysLeft}d`}
          </div>
          <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)" }}>
            {daysLeft === 0 ? "Your payout is processing!" : `${daysLeft} days until your payout`}
          </div>
          {daysLeft <= 30 && daysLeft > 0 && (
            <div style={{ marginTop: 10 }}>
              <div style={{ height: 4, background: "rgba(255,255,255,0.08)", borderRadius: 99, overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${((30 - daysLeft) / 30) * 100}%`, background: "linear-gradient(90deg,#D4A820,#F0C93A)", borderRadius: 99 }} />
              </div>
              <div style={{ fontSize: 11, color: "#D4A820", marginTop: 4 }}>Almost there!</div>
            </div>
          )}
        </div>

        {/* Wallet balance */}
        <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "20px" }}>
          <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8, fontWeight: 700 }}>
            💳 Wallet Balance
          </div>
          <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 28, color: "white", marginBottom: 2 }}>
            ₦{fmt(walletBal)}
          </div>
          <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)" }}>Available NGN balance</div>
          <Link href="/dashboard/wallet" style={{
            display: "inline-block", marginTop: 10, fontSize: 12,
            color: "#D4A820", textDecoration: "none", fontWeight: 600,
          }}>
            Manage wallet →
          </Link>
        </div>

        {/* $CELY balance */}
        <div style={{ background: "rgba(212,168,32,0.06)", border: "1px solid rgba(212,168,32,0.15)", borderRadius: 16, padding: "20px" }}>
          <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8, fontWeight: 700 }}>
            🪙 $CELY Balance
          </div>
          <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 28, color: "#F0C93A", marginBottom: 2 }}>
            {celyBal.toLocaleString()}
          </div>
          <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)" }}>Testnet tokens earned</div>
          {!profile.is_verified && (
            <div style={{ marginTop: 6, fontSize: 11, color: "#D4A820" }}>
              Verify identity → earn +800 $CELY
            </div>
          )}
        </div>

        {/* Monthly spend projection */}
        <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "20px" }}>
          <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8, fontWeight: 700 }}>
            📅 Projected This Month
          </div>
          <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 28, color: "white", marginBottom: 2 }}>
            ₦{projectedSpend.toLocaleString()}
          </div>
          <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)", marginBottom: 8 }}>
            Estimated {tier} tier spend
          </div>
          <div style={{ height: 4, background: "rgba(255,255,255,0.08)", borderRadius: 99, overflow: "hidden" }}>
            <div style={{
              height: "100%", borderRadius: 99,
              width: walletBal >= projectedSpend ? "100%" : `${(walletBal / projectedSpend) * 100}%`,
              background: walletBal >= projectedSpend ? "#22C55E" : walletBal >= projectedSpend * 0.5 ? "#D4A820" : "#EF4444",
            }} />
          </div>
          <div style={{ fontSize: 11, marginTop: 4, color: walletBal >= projectedSpend ? "#22C55E" : "#EF4444" }}>
            {walletBal >= projectedSpend ? "Wallet sufficiently funded" : "Top up wallet to cover contributions"}
          </div>
        </div>
      </div>

      {/* MIDDLE ROW */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 14, marginBottom: 24 }}>

        {/* Role & Reputation */}
        <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "22px" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 16 }}>
            Role & Reputation
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
            <div style={{
              width: 48, height: 48, borderRadius: "50%",
              background: `linear-gradient(135deg, ${ROLE_COLORS[role]}, ${ROLE_COLORS[role]}55)`,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 20, border: `2px solid ${ROLE_COLORS[role]}44`,
            }}>
              {role === "newcomer" ? "🏷️" : role === "contributor" ? "⚡" : role === "reliable" ? "🛡️" : role === "champion" ? "🏆" : "👑"}
            </div>
            <div>
              <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 20, color: ROLE_COLORS[role], textTransform: "capitalize" }}>
                {role}
              </div>
              <div style={{ fontSize: 13, color: "rgba(255,255,255,0.45)" }}>
                Payout multiplier: <span style={{ color: ROLE_COLORS[role], fontWeight: 700 }}>{ROLE_MULT[role]}</span>
              </div>
            </div>
          </div>

          {/* Account Health Score */}
          <div style={{ marginBottom: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 6 }}>
              <span style={{ color: "rgba(255,255,255,0.5)" }}>Account Health Score</span>
              <span style={{ color: "#22C55E", fontWeight: 700 }}>{ahs}/100</span>
            </div>
            <div style={{ height: 6, background: "rgba(255,255,255,0.08)", borderRadius: 99, overflow: "hidden" }}>
              <div style={{ height: "100%", width: `${ahs}%`, background: "linear-gradient(90deg,#22C55E88,#22C55E)", borderRadius: 99, transition: "width 1s" }} />
            </div>
          </div>

          {/* Engagement Score */}
          <div style={{ marginBottom: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 6 }}>
              <span style={{ color: "rgba(255,255,255,0.5)" }}>Engagement Score</span>
              <span style={{ color: "#1A8FBF", fontWeight: 700 }}>{es}/100</span>
            </div>
            <div style={{ height: 6, background: "rgba(255,255,255,0.08)", borderRadius: 99, overflow: "hidden" }}>
              <div style={{ height: "100%", width: `${es}%`, background: "linear-gradient(90deg,#1A8FBF88,#1A8FBF)", borderRadius: 99, transition: "width 1s" }} />
            </div>
          </div>

          {/* Next role */}
          {role !== "legend" && (
            <div style={{ background: "rgba(255,255,255,0.03)", borderRadius: 10, padding: "12px 14px", border: "1px solid rgba(255,255,255,0.06)" }}>
              <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 4 }}>
                Next role
              </div>
              <div style={{ fontWeight: 700, color: "white", fontSize: 14, marginBottom: 3 }}>
                {NEXT_ROLE[role]}
              </div>
              <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", lineHeight: 1.6 }}>
                {NEXT_ROLE_REQ[role]}
              </div>
            </div>
          )}
        </div>

        {/* Tier info */}
        <div style={{
          background: `${TIER_COLORS[tier]}0D`,
          border: `1px solid ${TIER_COLORS[tier]}22`,
          borderRadius: 16, padding: "22px",
        }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 16 }}>
            Your Tier
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
            <div style={{ fontSize: 40 }}>{TIER_EMOJIS[tier]}</div>
            <div>
              <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 24, color: TIER_COLORS[tier], textTransform: "capitalize" }}>
                {tier}
              </div>
              <div style={{ fontSize: 13, color: "rgba(255,255,255,0.45)" }}>Community tier</div>
            </div>
          </div>

          {[
            { label: "Per birthday contribution", val: tier === "starter" ? "₦1,000 – ₦4,999" : tier === "standard" ? "₦5,000 – ₦9,999" : tier === "premium" ? "₦10,000 – ₦24,999" : "₦25,000+" },
            { label: "Minimum quarterly",          val: tier === "starter" ? "₦12,000" : tier === "standard" ? "₦40,000" : tier === "premium" ? "₦80,000" : "₦180,000" },
            { label: "Sub-community size",         val: "25–30 members" },
            { label: "Reserve fund",               val: "4% withheld / contribution" },
          ].map((s) => (
            <div key={s.label} style={{ display: "flex", justifyContent: "space-between", padding: "9px 0", borderBottom: "1px solid rgba(255,255,255,0.05)", fontSize: 13 }}>
              <span style={{ color: "rgba(255,255,255,0.45)" }}>{s.label}</span>
              <span style={{ color: "white", fontWeight: 600 }}>{s.val}</span>
            </div>
          ))}

          <Link href="/dashboard/community" style={{
            display: "block", marginTop: 16, textAlign: "center", padding: "10px",
            background: `${TIER_COLORS[tier]}22`, border: `1px solid ${TIER_COLORS[tier]}33`,
            borderRadius: 10, textDecoration: "none", fontSize: 13,
            fontWeight: 700, color: TIER_COLORS[tier], transition: "all 0.2s",
          }}>
            View my community →
          </Link>
        </div>

        {/* Quick actions */}
        <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "22px" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 16 }}>
            Quick Actions
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {[
              { href: "/dashboard/wallet",    icon: "💳", label: "Top up wallet",         desc: "Add NGN or crypto",             color: "#22C55E" },
              { href: "/dashboard/birthdays", icon: "🎂", label: "View upcoming birthdays",desc: "See who to contribute for",     color: "#D4A820" },
              { href: "/dashboard/tasks",     icon: "✅", label: "Complete a task",        desc: "Earn $CELY & role progress",    color: "#8B5CF6" },
              { href: "/dashboard/chat",      icon: "💬", label: "Join the community chat",desc: "Earn engagement score",         color: "#1A8FBF" },
              { href: "/dashboard/profile",   icon: "🔐", label: "Verify identity",        desc: "Unlock Early Adopter badge",    color: "#F97316" },
            ].map((a) => (
              <Link
                key={a.href}
                href={a.href}
                style={{
                  display: "flex", alignItems: "center", gap: 12, padding: "11px 13px",
                  background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)",
                  borderRadius: 10, textDecoration: "none", transition: "all 0.2s",
                }}
                onMouseOver={(e) => { e.currentTarget.style.borderColor = `${a.color}33`; e.currentTarget.style.background = `${a.color}0A`; }}
                onMouseOut={(e) => { e.currentTarget.style.borderColor = "rgba(255,255,255,0.06)"; e.currentTarget.style.background = "rgba(255,255,255,0.02)"; }}
              >
                <span style={{ fontSize: 20, flexShrink: 0 }}>{a.icon}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "white", marginBottom: 1 }}>{a.label}</div>
                  <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)" }}>{a.desc}</div>
                </div>
                <span style={{ color: "rgba(255,255,255,0.2)", fontSize: 14 }}>→</span>
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* BOTTOM ROW */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 14 }}>

        {/* Recent transactions */}
        <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "22px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Recent Activity
            </div>
            <Link href="/dashboard/wallet" style={{ fontSize: 12, color: "#D4A820", textDecoration: "none", fontWeight: 600 }}>
              View all
            </Link>
          </div>

          {txns.length === 0 ? (
            <div style={{ textAlign: "center", padding: "32px 0" }}>
              <div style={{ fontSize: 32, marginBottom: 10 }}>📭</div>
              <div style={{ fontSize: 13, color: "rgba(255,255,255,0.3)" }}>No transactions yet</div>
              <div style={{ fontSize: 12, color: "rgba(255,255,255,0.2)", marginTop: 4 }}>Top up your wallet to get started</div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              {txns.map((t) => (
                <div key={t.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "11px 0", borderBottom: "1px solid rgba(255,255,255,0.04)" }}>
                  <div style={{
                    width: 34, height: 34, borderRadius: "50%", flexShrink: 0,
                    background: `${txTypeColor[t.type] || "#888"}18`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: 14, color: txTypeColor[t.type] || "#888",
                  }}>
                    {txTypeIcon[t.type] || "•"}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "white", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {t.description || t.type}
                    </div>
                    <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)" }}>
                      {new Date(t.created_at).toLocaleDateString("en-NG", { day: "numeric", month: "short" })}
                    </div>
                  </div>
                  <div style={{ textAlign: "right", flexShrink: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: txTypeColor[t.type] || "white" }}>
                      {["credit","gift_received"].includes(t.type) ? "+" : "-"}₦{fmt(t.amount)}
                    </div>
                    {t.cely_amount > 0 && (
                      <div style={{ fontSize: 11, color: "#F0C93A" }}>+{t.cely_amount} $CELY</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Testnet progress */}
        <div style={{ background: "rgba(212,168,32,0.04)", border: "1px solid rgba(212,168,32,0.12)", borderRadius: 16, padding: "22px" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 16 }}>
            🧪 Testnet Progress
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 20 }}>
            {[
              { label: "Account created",       done: true  },
              { label: "Identity verified",     done: profile.is_verified },
              { label: "First contribution",    done: txns.some(t => t.type === "contribution") },
              { label: "Chat message sent",     done: false },
              { label: "First task completed",  done: false },
              { label: "Friend referred",       done: false },
            ].map((item) => (
              <div
                key={item.label}
                style={{
                  display: "flex", alignItems: "center", gap: 8, padding: "8px 10px",
                  background: item.done ? "rgba(34,197,94,0.08)" : "rgba(255,255,255,0.02)",
                  border: `1px solid ${item.done ? "rgba(34,197,94,0.2)" : "rgba(255,255,255,0.05)"}`,
                  borderRadius: 8,
                }}
              >
                <span style={{ fontSize: 14, flexShrink: 0 }}>{item.done ? "✅" : "⭕"}</span>
                <span style={{ fontSize: 11, color: item.done ? "#86EFAC" : "rgba(255,255,255,0.35)", lineHeight: 1.4 }}>
                  {item.label}
                </span>
              </div>
            ))}
          </div>

          <div style={{ background: "rgba(255,255,255,0.03)", borderRadius: 10, padding: "14px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 8 }}>
              <span style={{ color: "rgba(255,255,255,0.45)" }}>Total $CELY earned</span>
              <span style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, color: "#F0C93A" }}>
                {celyBal.toLocaleString()} $CELY
              </span>
            </div>
            <div style={{ height: 6, background: "rgba(255,255,255,0.08)", borderRadius: 99, overflow: "hidden", marginBottom: 8 }}>
              <div style={{ height: "100%", width: `${Math.min((celyBal / 10000) * 100, 100)}%`, background: "linear-gradient(90deg,#D4A820,#F0C93A)", borderRadius: 99 }} />
            </div>
            <div style={{ fontSize: 11, color: "rgba(255,255,255,0.3)" }}>
              {!profile.is_verified
                ? "Verify your identity to claim Early Adopter badge and unlock 1.5× multiplier"
                : "Early Adopter badge active — all $CELY earnings at 1.5× multiplier"}
            </div>
          </div>
        </div>
      </div>

    </div>
  );
}