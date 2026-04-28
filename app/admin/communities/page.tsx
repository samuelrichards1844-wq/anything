"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type UserRow = {
  id: string;
  full_name: string;
  tier: string;
  role: string;
  account_health_score: number;
  wallet_balance: number;
  is_verified: boolean;
  date_of_birth?: string;
};

type SubCommunity = {
  tier: string;
  members: UserRow[];
  avgHealth: number;
  totalWallet: number;
  verifiedCount: number;
};

const TIER_COLORS: Record<string, string> = {
  starter: "#1A8FBF", standard: "#D4A820", premium: "#8B5CF6", elite: "#EF4444",
};
const TIER_EMOJIS: Record<string, string> = {
  starter: "🌱", standard: "⭐", premium: "💎", elite: "👑",
};

function daysUntil(dob?: string): number | null {
  if (!dob) return null;
  const today = new Date();
  const b     = new Date(dob);
  const next  = new Date(today.getFullYear(), b.getMonth(), b.getDate());
  if (next <= today) next.setFullYear(today.getFullYear() + 1);
  return Math.ceil((next.getTime() - today.getTime()) / 86400000);
}

function fmt(n: number) { return n.toLocaleString("en-NG"); }

export default function AdminCommunities() {
  const supabase = createClient();
  const [users,   setUsers]   = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [active,  setActive]  = useState<string>("starter");

  useEffect(() => {
    async function load() {
      const { data } = await supabase.from("profiles").select("id, full_name, tier, role, account_health_score, wallet_balance, is_verified, date_of_birth");
      if (data) setUsers(data as UserRow[]);
      setLoading(false);
    }
    load();
  }, []);

  // Group into sub-communities by tier
  const communities: SubCommunity[] = ["starter","standard","premium","elite"].map(tier => {
    const members = users.filter(u => u.tier === tier);
    const avgHealth = members.length > 0 ? Math.round(members.reduce((s, u) => s + (u.account_health_score || 0), 0) / members.length) : 0;
    const totalWallet = members.reduce((s, u) => s + (u.wallet_balance || 0), 0);
    const verifiedCount = members.filter(u => u.is_verified).length;
    return { tier, members, avgHealth, totalWallet, verifiedCount };
  });

  const activeCommunity = communities.find(c => c.tier === active);

  return (
    <div style={{ color: "white" }}>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 26, color: "white", marginBottom: 4 }}>Sub-Communities</h1>
        <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 14 }}>View and manage contribution communities by tier</p>
      </div>

      {/* Tier overview cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12, marginBottom: 24 }}>
        {communities.map(c => (
          <div
            key={c.tier}
            onClick={() => setActive(c.tier)}
            style={{
              background: active === c.tier ? `${TIER_COLORS[c.tier]}10` : "rgba(255,255,255,0.03)",
              border: `1px solid ${active === c.tier ? TIER_COLORS[c.tier] + "44" : "rgba(255,255,255,0.07)"}`,
              borderRadius: 16, padding: "18px", cursor: "pointer", transition: "all 0.2s",
            }}
          >
            <div style={{ fontSize: 28, marginBottom: 8 }}>{TIER_EMOJIS[c.tier]}</div>
            <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 18, color: active === c.tier ? TIER_COLORS[c.tier] : "white", marginBottom: 4, textTransform: "capitalize" }}>
              {c.tier}
            </div>
            <div style={{ fontSize: 24, fontFamily: "Syne, sans-serif", fontWeight: 800, color: "white", marginBottom: 6 }}>
              {c.members.length}
            </div>
            <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)" }}>
              {Math.ceil(c.members.length / 30)} sub-communities · {c.verifiedCount} verified
            </div>
            <div style={{ marginTop: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, marginBottom: 4 }}>
                <span style={{ color: "rgba(255,255,255,0.35)" }}>Avg health</span>
                <span style={{ color: c.avgHealth >= 70 ? "#22C55E" : "#F97316", fontWeight: 700 }}>{c.avgHealth}</span>
              </div>
              <div style={{ height: 4, background: "rgba(255,255,255,0.06)", borderRadius: 99, overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${c.avgHealth}%`, background: c.avgHealth >= 70 ? "#22C55E" : "#F97316", borderRadius: 99 }} />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Active community detail */}
      {activeCommunity && (
        <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, overflow: "hidden" }}>
          <div style={{ padding: "18px 20px", borderBottom: "1px solid rgba(255,255,255,0.06)", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <div>
              <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 16, color: "white", textTransform: "capitalize" }}>
                {TIER_EMOJIS[activeCommunity.tier]} {activeCommunity.tier} Tier — {activeCommunity.members.length} members
              </div>
              <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)", marginTop: 2 }}>
                Total wallet: ₦{fmt(activeCommunity.totalWallet)} · {activeCommunity.verifiedCount}/{activeCommunity.members.length} verified
              </div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              {[
                { label: "Sub-groups",       val: Math.ceil(activeCommunity.members.length / 30) },
                { label: "Avg AHS",          val: activeCommunity.avgHealth },
                { label: "Upcoming birthdays",val: activeCommunity.members.filter(m => { const d = daysUntil(m.date_of_birth); return d !== null && d <= 30; }).length },
              ].map(s => (
                <div key={s.label} style={{ padding: "8px 14px", background: "rgba(255,255,255,0.04)", borderRadius: 10, textAlign: "center" }}>
                  <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 18, color: "white" }}>{s.val}</div>
                  <div style={{ fontSize: 10, color: "rgba(255,255,255,0.35)", textTransform: "uppercase", letterSpacing: "0.05em" }}>{s.label}</div>
                </div>
              ))}
            </div>
          </div>

          {loading ? (
            <div style={{ padding: "60px", textAlign: "center", color: "rgba(255,255,255,0.3)" }}>Loading…</div>
          ) : activeCommunity.members.length === 0 ? (
            <div style={{ padding: "60px", textAlign: "center", color: "rgba(255,255,255,0.3)" }}>No members in this tier yet</div>
          ) : (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 100px 100px 80px 80px 100px", gap: 8, padding: "11px 16px", borderBottom: "1px solid rgba(255,255,255,0.06)", fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,0.35)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                <div>Member</div>
                <div>Role</div>
                <div>AHS</div>
                <div>Wallet</div>
                <div>Verified</div>
                <div>Birthday</div>
              </div>
              {activeCommunity.members.map((m, i) => {
                const days = daysUntil(m.date_of_birth);
                return (
                  <div
                    key={m.id}
                    style={{
                      display: "grid", gridTemplateColumns: "1fr 100px 100px 80px 80px 100px",
                      gap: 8, padding: "10px 16px", alignItems: "center",
                      borderBottom: i < activeCommunity.members.length - 1 ? "1px solid rgba(255,255,255,0.04)" : "none",
                      transition: "background 0.15s",
                    }}
                    onMouseOver={e => e.currentTarget.style.background = "rgba(255,255,255,0.02)"}
                    onMouseOut={e => e.currentTarget.style.background = "transparent"}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                      <div style={{ width: 28, height: 28, borderRadius: "50%", background: "rgba(255,255,255,0.05)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontFamily: "Syne, sans-serif", fontWeight: 800, color: "white", flexShrink: 0 }}>
                        {m.full_name?.[0]?.toUpperCase()}
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: "white", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.full_name}</div>
                    </div>
                    <div style={{ fontSize: 11, color: "rgba(255,255,255,0.55)", textTransform: "capitalize" }}>{m.role}</div>
                    <div>
                      <span style={{ fontSize: 12, fontWeight: 700, color: m.account_health_score >= 70 ? "#22C55E" : "#F97316" }}>
                        {m.account_health_score || 0}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: "#22C55E", fontWeight: 600 }}>₦{fmt(m.wallet_balance || 0)}</div>
                    <div style={{ fontSize: 13 }}>{m.is_verified ? "✅" : "⭕"}</div>
                    <div style={{ fontSize: 11, color: days !== null && days <= 30 ? "#D4A820" : "rgba(255,255,255,0.35)", fontWeight: days !== null && days <= 30 ? 700 : 400 }}>
                      {days === 0 ? "TODAY 🎂" : days !== null ? `${days}d` : "—"}
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>
      )}
    </div>
  );
}