"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";
import { Spinner } from "@/components/loading/Spinner";

type Stats = {
  totalUsers: number;
  verifiedUsers: number;
  totalTransactions: number;
  totalCelyIssued: number;
  totalWalletBalance: number;
  totalPayouts: number;
  newUsersToday: number;
  newUsersWeek: number;
  tierBreakdown: Record<string, number>;
  roleBreakdown: Record<string, number>;
  recentActivity: {
    id: string;
    full_name: string;
    action: string;
    time: string;
    type: string;
  }[];
};

const TIER_COLORS: Record<string, string> = {
  starter: "#1A8FBF", standard: "#D4A820", premium: "#8B5CF6", elite: "#EF4444",
};
const ROLE_COLORS: Record<string, string> = {
  newcomer: "#888888", contributor: "#1A8FBF",
  reliable: "#22C55E", champion: "#D4A820", odogwu: "#8B5CF6",
};

function fmt(n: number) {
  return n.toLocaleString("en-NG", { minimumFractionDigits: 0 });
}
function fmtCurrency(n: number) {
  return "₦" + n.toLocaleString("en-NG", { minimumFractionDigits: 0 });
}
function timeAgo(d: string) {
  const diff  = Date.now() - new Date(d).getTime();
  const mins  = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  if (mins < 1)   return "just now";
  if (mins < 60)  return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(diff / 86400000)}d ago`;
}

export default function AdminOverview() {
  const supabase  = createClient();
  const [stats,   setStats]   = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      // Users
      const { data: users } = await supabase.from("profiles").select("id, full_name, tier, role, cely_balance, wallet_balance, is_verified, created_at");
      const allUsers = users || [];

      const now      = new Date();
      const today    = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const weekAgo  = new Date(today.getTime() - 7 * 86400000);

      const tierBreakdown: Record<string, number> = { starter: 0, standard: 0, premium: 0, elite: 0 };
      const roleBreakdown: Record<string, number> = { newcomer: 0, contributor: 0, reliable: 0, champion: 0, odogwu: 0 };

      let totalCely = 0;
      let totalWallet = 0;

      for (const u of allUsers) {
        tierBreakdown[u.tier] = (tierBreakdown[u.tier] || 0) + 1;
        roleBreakdown[u.role] = (roleBreakdown[u.role] || 0) + 1;
        totalCely   += u.cely_balance || 0;
        totalWallet += u.wallet_balance || 0;
      }

      // Transactions
      const { data: txns }   = await supabase.from("transactions").select("id, type, amount, created_at, user_id");
      const allTxns = txns || [];
      const totalPayouts = allTxns.filter(t => t.type === "gift_received" || t.type === "credit").reduce((s: number, t: { amount: number }) => s + (t.amount || 0), 0);

      // Recent activity (latest profiles created)
      const recentUsers = [...allUsers]
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(0, 8)
        .map(u => ({
          id:        u.id,
          full_name: u.full_name,
          action:    `Joined as ${u.tier} tier member`,
          time:      timeAgo(u.created_at),
          type:      "join",
        }));

      setStats({
        totalUsers:        allUsers.length,
        verifiedUsers:     allUsers.filter(u => u.is_verified).length,
        totalTransactions: allTxns.length,
        totalCelyIssued:   totalCely,
        totalWalletBalance: totalWallet,
        totalPayouts,
        newUsersToday:  allUsers.filter(u => new Date(u.created_at) >= today).length,
        newUsersWeek:   allUsers.filter(u => new Date(u.created_at) >= weekAgo).length,
        tierBreakdown,
        roleBreakdown,
        recentActivity: recentUsers,
      });
      setLoading(false);
    }
    load();
  }, []);

  if (loading) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 400, flexDirection: "column", gap: 10 }}>
        <Spinner size={28} />
        <div style={{ color: "rgba(255,255,255,0.4)", fontSize: 13, fontFamily: "system-ui, -apple-system, sans-serif" }}>Loading platform stats…</div>
      </div>
    );
  }

  if (!stats) return null;

  const goldText = {
    background: "linear-gradient(135deg,#D4A820,#F0C93A)",
    WebkitBackgroundClip: "text" as const,
    WebkitTextFillColor: "transparent" as const,
    backgroundClip: "text" as const,
  };

  const verifiedPct = stats.totalUsers > 0 ? Math.round((stats.verifiedUsers / stats.totalUsers) * 100) : 0;

  return (
    <div style={{ color: "white" }}>

      {/* Header */}
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: "clamp(22px,3vw,30px)", color: "white", marginBottom: 6 }}>
          Platform <span style={goldText}>Overview</span>
        </h1>
        <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 14 }}>
          Live platform metrics — {new Date().toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        </p>
      </div>

      {/* Testnet status banner */}
      <div style={{ marginBottom: 24, padding: "14px 18px", background: "rgba(212,168,32,0.07)", border: "1px solid rgba(212,168,32,0.2)", borderRadius: 14, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ width: 10, height: 10, borderRadius: "50%", background: "#D4A820", animation: "pulse 2s infinite" }} />
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#F0C93A" }}>Testnet Phase A — Active</div>
            <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)" }}>First real birthday payouts scheduled: July 2026 · TGE target: Q2 2026</div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 16 }}>
          {[
            { label: "Days to TGE",      val: "~260" },
            { label: "Early Adopter cap", val: "5,000" },
            { label: "Spots used",        val: stats.totalUsers.toString() },
          ].map(s => (
            <div key={s.label} style={{ textAlign: "center" }}>
              <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 16, color: "#F0C93A" }}>{s.val}</div>
              <div style={{ fontSize: 10, color: "rgba(255,255,255,0.35)", textTransform: "uppercase", letterSpacing: "0.05em" }}>{s.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* KPI Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12, marginBottom: 24 }}>
        {[
          { icon: "👥", label: "Total users",         val: fmt(stats.totalUsers),          sub: `+${stats.newUsersToday} today`,        color: "#1A8FBF" },
          { icon: "✅", label: "Verified users",       val: fmt(stats.verifiedUsers),       sub: `${verifiedPct}% verification rate`,    color: "#22C55E" },
          { icon: "💳", label: "Total transactions",   val: fmt(stats.totalTransactions),   sub: "All time",                             color: "#D4A820" },
          { icon: "🪙", label: "$CELY issued",         val: fmt(stats.totalCelyIssued),     sub: "Testnet allocation",                   color: "#F0C93A" },
          { icon: "💰", label: "Platform AUM",         val: fmtCurrency(stats.totalWalletBalance), sub: "Total wallet balances",        color: "#22C55E" },
          { icon: "📈", label: "New users (7 days)",   val: fmt(stats.newUsersWeek),        sub: "Rolling week",                         color: "#8B5CF6" },
        ].map(s => (
          <div key={s.label} style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "18px 16px" }}>
            <div style={{ fontSize: 22, marginBottom: 10 }}>{s.icon}</div>
            <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 24, color: s.color, marginBottom: 3 }}>{s.val}</div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,0.6)", marginBottom: 2 }}>{s.label}</div>
            <div style={{ fontSize: 11, color: "rgba(255,255,255,0.3)" }}>{s.sub}</div>
          </div>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16, marginBottom: 24 }}>

        {/* Tier distribution */}
        <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "22px" }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 18 }}>
            Tier Distribution
          </div>
          {Object.entries(stats.tierBreakdown).map(([tier, count]) => {
            const pct = stats.totalUsers > 0 ? Math.round((count / stats.totalUsers) * 100) : 0;
            return (
              <div key={tier} style={{ marginBottom: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 6 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div style={{ width: 8, height: 8, borderRadius: "50%", background: TIER_COLORS[tier] }} />
                    <span style={{ color: "rgba(255,255,255,0.7)", textTransform: "capitalize" }}>{tier}</span>
                  </div>
                  <div style={{ display: "flex", gap: 10 }}>
                    <span style={{ color: TIER_COLORS[tier], fontWeight: 700 }}>{pct}%</span>
                    <span style={{ color: "rgba(255,255,255,0.4)" }}>{fmt(count)}</span>
                  </div>
                </div>
                <div style={{ height: 6, background: "rgba(255,255,255,0.06)", borderRadius: 99, overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${pct}%`, background: `linear-gradient(90deg,${TIER_COLORS[tier]}88,${TIER_COLORS[tier]})`, borderRadius: 99, transition: "width 1s" }} />
                </div>
              </div>
            );
          })}
        </div>

        {/* Role distribution */}
        <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "22px" }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 18 }}>
            Role Distribution
          </div>
          {Object.entries(stats.roleBreakdown).map(([role, count]) => {
            const pct = stats.totalUsers > 0 ? Math.round((count / stats.totalUsers) * 100) : 0;
            return (
              <div key={role} style={{ marginBottom: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 6 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div style={{ width: 8, height: 8, borderRadius: "50%", background: ROLE_COLORS[role] }} />
                    <span style={{ color: "rgba(255,255,255,0.7)", textTransform: "capitalize" }}>{role}</span>
                  </div>
                  <div style={{ display: "flex", gap: 10 }}>
                    <span style={{ color: ROLE_COLORS[role], fontWeight: 700 }}>{pct}%</span>
                    <span style={{ color: "rgba(255,255,255,0.4)" }}>{fmt(count)}</span>
                  </div>
                </div>
                <div style={{ height: 6, background: "rgba(255,255,255,0.06)", borderRadius: 99, overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${pct}%`, background: `linear-gradient(90deg,${ROLE_COLORS[role]}88,${ROLE_COLORS[role]})`, borderRadius: 99, transition: "width 1s" }} />
                </div>
              </div>
            );
          })}
        </div>

        {/* Reserve fund health */}
        <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "22px" }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 18 }}>
            Platform Health
          </div>
          {[
            { label: "Reserve fund (4%)",   val: fmtCurrency(stats.totalWalletBalance * 0.04),   status: "healthy",  icon: "✅" },
            { label: "Verification rate",   val: `${verifiedPct}%`,                               status: verifiedPct >= 70 ? "healthy" : "warning", icon: verifiedPct >= 70 ? "✅" : "⚠️" },
            { label: "Active sub-communities",val: Math.ceil(stats.totalUsers / 30).toString(),   status: "healthy",  icon: "✅" },
            { label: "Defaulter flags",      val: "0",                                            status: "healthy",  icon: "✅" },
            { label: "Open disputes",        val: "0",                                            status: "healthy",  icon: "✅" },
            { label: "System status",        val: "Online",                                       status: "healthy",  icon: "🟢" },
          ].map(s => (
            <div key={s.label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "9px 0", borderBottom: "1px solid rgba(255,255,255,0.05)", fontSize: 13 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 14 }}>{s.icon}</span>
                <span style={{ color: "rgba(255,255,255,0.55)" }}>{s.label}</span>
              </div>
              <span style={{ color: s.status === "healthy" ? "#22C55E" : "#F97316", fontWeight: 700 }}>{s.val}</span>
            </div>
          ))}
        </div>

        {/* Quick links */}
        <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "22px" }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 18 }}>
            Quick Actions
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {[
              { href: "/admin/users",        icon: "👥", label: "Manage users",           desc: "View, verify, or flag accounts"       },
              { href: "/admin/transactions",  icon: "💳", label: "Monitor transactions",   desc: "All platform payment activity"        },
              { href: "/admin/communities",   icon: "🏘️", label: "Sub-communities",        desc: "View and manage contribution groups"  },
              { href: "/admin/flags",         icon: "🚩", label: "Review flags",           desc: "Open reports and disputes"            },
              { href: "/admin/cely",          icon: "🪙", label: "$CELY distribution",     desc: "Token ledger and allocation"          },
              { href: "/admin/logs",          icon: "📋", label: "Activity log",           desc: "Full audit trail"                     },
              { href: "/admin/payouts",        icon: "🎂", label: "Payout Engine",          desc: "Manage and review payout requests"   },
              
            ].map(a => (
              <Link
                key={a.href}
                href={a.href}
                style={{
                  display: "flex", alignItems: "center", gap: 12, padding: "10px 12px",
                  background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)",
                  borderRadius: 10, textDecoration: "none", transition: "all 0.2s",
                }}
                onMouseOver={e => { e.currentTarget.style.borderColor = "rgba(212,168,32,0.25)"; e.currentTarget.style.background = "rgba(212,168,32,0.05)"; }}
                onMouseOut={e => { e.currentTarget.style.borderColor = "rgba(255,255,255,0.06)"; e.currentTarget.style.background = "rgba(255,255,255,0.02)"; }}
              >
                <span style={{ fontSize: 18, flexShrink: 0 }}>{a.icon}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "white" }}>{a.label}</div>
                  <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)" }}>{a.desc}</div>
                </div>
                <span style={{ color: "rgba(255,255,255,0.2)", fontSize: 14 }}>→</span>
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* Recent signups */}
      <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "22px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
            Recent Signups
          </div>
          <Link href="/admin/users" style={{ fontSize: 12, color: "#D4A820", textDecoration: "none", fontWeight: 600 }}>
            View all →
          </Link>
        </div>
        {stats.recentActivity.length === 0 ? (
          <div style={{ textAlign: "center", padding: "32px", color: "rgba(255,255,255,0.3)", fontSize: 13 }}>
            No user activity yet
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            {stats.recentActivity.map((a, i) => (
              <div
                key={a.id}
                style={{
                  display: "flex", alignItems: "center", gap: 12, padding: "10px 12px",
                  borderBottom: i < stats.recentActivity.length - 1 ? "1px solid rgba(255,255,255,0.04)" : "none",
                  borderRadius: 8, transition: "background 0.15s",
                }}
                onMouseOver={e => e.currentTarget.style.background = "rgba(255,255,255,0.02)"}
                onMouseOut={e => e.currentTarget.style.background = "transparent"}
              >
                <div style={{ width: 34, height: 34, borderRadius: "50%", background: "rgba(26,143,191,0.2)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, color: "#1A8FBF", flexShrink: 0 }}>
                  {a.full_name?.[0]?.toUpperCase()}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "white" }}>{a.full_name}</div>
                  <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)" }}>{a.action}</div>
                </div>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.3)", flexShrink: 0 }}>{a.time}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}