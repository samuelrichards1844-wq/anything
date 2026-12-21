"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Spinner } from "@/components/loading/Spinner";

type UserRow = {
  id: string;
  full_name: string;
  tier: string;
  role: string;
  cely_balance: number;
  is_verified: boolean;
};

export default function AdminCely() {
  const supabase = createClient();
  const [users,   setUsers]   = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from("profiles")
        .select("id, full_name, tier, role, cely_balance, is_verified")
        .order("cely_balance", { ascending: false });
      if (data) setUsers(data as UserRow[]);
      setLoading(false);
    }
    load();
  }, []);

  const totalCely     = users.reduce((s, u) => s + (u.cely_balance || 0), 0);
  const totalSupply   = 1_000_000_000;
  const communityAlloc = 300_000_000;
  const distributed   = totalCely;
  const remaining     = communityAlloc - distributed;
  const pctUsed       = Math.min((distributed / communityAlloc) * 100, 100);

  const ROLE_COLORS: Record<string, string> = {
    newcomer: "#888888", contributor: "#1A8FBF",
    reliable: "#22C55E", champion: "#D4A820", odogwu: "#8B5CF6",
  };
  const TIER_COLORS: Record<string, string> = {
    starter: "#1A8FBF", standard: "#D4A820", premium: "#8B5CF6", elite: "#EF4444",
  };

  return (
    <div style={{ color: "white" }}>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 26, color: "white", marginBottom: 4 }}>
          $CELY Distribution
        </h1>
        <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 14 }}>Testnet token ledger and community allocation tracker</p>
      </div>

      {/* Token overview */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12, marginBottom: 24 }}>
        {[
          { label: "Total supply",         val: (totalSupply).toLocaleString(),     color: "white"   },
          { label: "Community allocation", val: communityAlloc.toLocaleString(),    color: "#F0C93A" },
          { label: "Distributed so far",  val: distributed.toLocaleString(),       color: "#22C55E" },
          { label: "Remaining",            val: remaining.toLocaleString(),         color: "#1A8FBF" },
          { label: "% allocated",          val: `${pctUsed.toFixed(2)}%`,           color: "#8B5CF6" },
          { label: "Holders",              val: users.filter(u => (u.cely_balance || 0) > 0).length.toString(), color: "#D4A820" },
        ].map(s => (
          <div key={s.label} style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 14, padding: "16px" }}>
            <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 20, color: s.color, marginBottom: 4 }}>{s.val}</div>
            <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.05em" }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Allocation progress */}
      <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "22px", marginBottom: 20 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 14 }}>
          Community Allocation Progress
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 8 }}>
          <span style={{ color: "rgba(255,255,255,0.55)" }}>Distributed: {distributed.toLocaleString()} $CELY</span>
          <span style={{ color: "#F0C93A", fontWeight: 700 }}>{pctUsed.toFixed(3)}% of community pool</span>
        </div>
        <div style={{ height: 10, background: "rgba(255,255,255,0.06)", borderRadius: 99, overflow: "hidden", marginBottom: 8 }}>
          <div style={{ height: "100%", width: `${pctUsed}%`, background: "linear-gradient(90deg,#D4A820,#F0C93A)", borderRadius: 99, transition: "width 1s" }} />
        </div>
        <div style={{ fontSize: 12, color: "rgba(255,255,255,0.35)" }}>
          {remaining.toLocaleString()} $CELY remaining in community allocation · TGE target: Q2 2026
        </div>
      </div>

      {/* Leaderboard */}
      <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, overflow: "hidden" }}>
        <div style={{ padding: "16px 20px", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
            $CELY Leaderboard — All Users
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "40px 1fr 100px 100px 100px 80px", gap: 8, padding: "11px 16px", borderBottom: "1px solid rgba(255,255,255,0.06)", fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,0.35)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
          <div>#</div><div>User</div><div>$CELY</div><div>Tier</div><div>Role</div><div>Verified</div>
        </div>
        {loading ? (
          <div style={{ padding: "60px", display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
            <Spinner size={16} />
            <div style={{ color: "rgba(255,255,255,0.4)", fontSize: 13, fontFamily: "system-ui, -apple-system, sans-serif" }}>Loading…</div>
          </div>
        ) : (
          users.map((u, i) => (
            <div
              key={u.id}
              style={{
                display: "grid", gridTemplateColumns: "40px 1fr 100px 100px 100px 80px",
                gap: 8, padding: "10px 16px", alignItems: "center",
                borderBottom: i < users.length - 1 ? "1px solid rgba(255,255,255,0.04)" : "none",
                transition: "background 0.15s",
              }}
              onMouseOver={e => e.currentTarget.style.background = "rgba(255,255,255,0.02)"}
              onMouseOut={e => e.currentTarget.style.background = "transparent"}
            >
              <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 14, color: i < 3 ? "#F0C93A" : "rgba(255,255,255,0.3)" }}>
                {i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : i + 1}
              </div>
              <div style={{ fontSize: 13, fontWeight: 600, color: "white", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{u.full_name}</div>
              <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 14, color: "#F0C93A" }}>
                {(u.cely_balance || 0).toLocaleString()}
              </div>
              <div style={{ fontSize: 11, fontWeight: 700, color: TIER_COLORS[u.tier], textTransform: "capitalize" }}>{u.tier}</div>
              <div style={{ fontSize: 11, fontWeight: 700, color: ROLE_COLORS[u.role], textTransform: "capitalize" }}>{u.role}</div>
              <div style={{ fontSize: 13 }}>{u.is_verified ? "✅" : "⭕"}</div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}