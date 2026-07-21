"use client";

import { useState, useEffect, use } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ChevronLeft, Users, Coins, TrendingUp } from "lucide-react";

const ROLE_COLORS: Record<string, string> = {
  newcomer:    "#888888",
  contributor: "#1A8FBF",
  reliable:    "#22C55E",
  champion:    "#D4A820",
  odogwu:      "#8B5CF6",
};

const AVATAR_PALETTE = ["#D4A820","#1A8FBF","#22C55E","#8B5CF6","#EF4444","#F97316","#EC4899","#14B8A6"];
function avatarColor(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h << 5) - h + name.charCodeAt(i);
  return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length];
}

function fmt(n: number) {
  if (n >= 1_000_000) return `₦${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000)     return `₦${(n / 1_000).toFixed(1)}K`;
  return `₦${n.toLocaleString()}`;
}

type Entry = {
  user_id: string;
  full_name: string;
  username?: string;
  role: string;
  avatar_url?: string | null;
  total: number;
  count: number;
};

export default function BreakdownPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: communityId } = use(params);
  const router   = useRouter();
  const supabase = createClient();

  const [period,   setPeriod]   = useState<"month" | "year" | "all">("month");
  const [entries,  setEntries]  = useState<Entry[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [commName, setCommName] = useState("Community");
  const [imgErrors, setImgErrors] = useState<Set<string>>(new Set());

  useEffect(() => {
    async function load() {
      setLoading(true);

      const { data: comm } = await supabase
        .from("communities")
        .select("name")
        .eq("id", communityId)
        .single();
      if (comm?.name) setCommName(comm.name);

      const now       = new Date();
      let since: string | null = null;
      if (period === "month") {
        since = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
      } else if (period === "year") {
        since = new Date(now.getFullYear(), 0, 1).toISOString();
      }

      const { data: members } = await supabase
        .from("profiles")
        .select("id, full_name, username, role, avatar_url")
        .eq("community_id", communityId);

      if (!members?.length) { setEntries([]); setLoading(false); return; }

      const memberIds = members.map(m => m.id);
      let q = supabase
        .from("transactions")
        .select("user_id, amount")
        .in("user_id", memberIds)
        .eq("type", "contribution");
      if (since) q = q.gte("created_at", since);

      const { data: txns } = await q;

      const totals: Record<string, { total: number; count: number }> = {};
      for (const t of (txns || [])) {
        if (!totals[t.user_id]) totals[t.user_id] = { total: 0, count: 0 };
        totals[t.user_id].total += Number(t.amount || 0);
        totals[t.user_id].count += 1;
      }

      const result: Entry[] = members
        .filter(m => totals[m.id]?.total > 0)
        .map(m => ({
          user_id:   m.id,
          full_name: m.full_name,
          username:  m.username,
          role:      m.role,
          avatar_url: m.avatar_url,
          total:     totals[m.id]?.total ?? 0,
          count:     totals[m.id]?.count ?? 0,
        }))
        .sort((a, b) => b.total - a.total);

      setEntries(result);
      setLoading(false);
    }
    load();
  }, [period, communityId]);

  const grandTotal = entries.reduce((s, e) => s + e.total, 0);

  return (
    <div style={{ minHeight: "100dvh", background: "var(--bg-primary)", fontFamily: "system-ui, -apple-system, sans-serif", paddingBottom: 80 }}>

      {/* Header */}
      <div style={{ padding: "18px 18px 14px", display: "flex", alignItems: "center", gap: 12, borderBottom: "1px solid var(--border-subtle)" }}>
        <button onClick={() => router.back()} style={{ background: "none", border: "none", cursor: "pointer", padding: 4, color: "var(--text-muted)" }}>
          <ChevronLeft size={20} strokeWidth={2} />
        </button>
        <div style={{ width: 34, height: 34, borderRadius: 10, background: "rgba(212,168,32,0.12)", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Coins size={17} color="#D4A820" strokeWidth={2} />
        </div>
        <div>
          <div style={{ fontWeight: 800, fontSize: 16, color: "var(--text-primary)" }}>Contribution Breakdown</div>
          <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{commName}</div>
        </div>
      </div>

      <div style={{ padding: "20px 18px", maxWidth: 560 }}>

        {/* Period picker */}
        <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
          {(["month", "year", "all"] as const).map(p => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              style={{
                padding: "6px 16px", borderRadius: 99, border: "none", cursor: "pointer",
                fontSize: 12, fontWeight: 600, transition: "all 0.14s",
                background: period === p ? "rgba(212,168,32,0.22)" : "var(--bg-card)",
                color:      period === p ? "#F0C93A"              : "var(--text-muted)",
                outline:    period === p ? "1px solid rgba(212,168,32,0.35)" : "1px solid var(--border-subtle)",
              }}
            >
              {p === "month" ? "This Month" : p === "year" ? "This Year" : "All Time"}
            </button>
          ))}
        </div>

        {/* Summary card */}
        {!loading && grandTotal > 0 && (
          <div style={{
            background: "linear-gradient(135deg,rgba(212,168,32,0.14),rgba(212,168,32,0.06))",
            border: "1px solid rgba(212,168,32,0.28)", borderRadius: 16,
            padding: "18px 20px", marginBottom: 20,
            display: "flex", alignItems: "center", gap: 16,
          }}>
            <div style={{ width: 44, height: 44, borderRadius: 12, background: "rgba(212,168,32,0.16)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <TrendingUp size={20} color="#D4A820" strokeWidth={2} />
            </div>
            <div>
              <div style={{ fontSize: 22, fontWeight: 900, color: "#F0C93A", fontVariantNumeric: "tabular-nums" }}>{fmt(grandTotal)}</div>
              <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                from {entries.length} contributor{entries.length !== 1 ? "s" : ""}
              </div>
            </div>
          </div>
        )}

        {/* Entries */}
        {loading ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} style={{ height: 64, borderRadius: 14, background: "var(--bg-card)", animation: "pulse 1.4s ease-in-out infinite" }} />
            ))}
          </div>
        ) : entries.length === 0 ? (
          <div style={{ textAlign: "center", padding: "48px 0" }}>
            <div style={{ width: 56, height: 56, borderRadius: "50%", background: "var(--bg-card)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 14px" }}>
              <Users size={24} color="var(--text-muted)" strokeWidth={1.5} />
            </div>
            <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 6 }}>No contributions yet</div>
            <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
              {period === "month" ? "No contributions this month." : period === "year" ? "No contributions this year." : "No contributions recorded."}
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {entries.map((e, i) => {
              const pct    = grandTotal > 0 ? (e.total / grandTotal) * 100 : 0;
              const bg     = avatarColor(e.full_name || "?");
              const hasErr = imgErrors.has(e.user_id);
              return (
                <div
                  key={e.user_id}
                  style={{
                    display: "flex", alignItems: "center", gap: 12,
                    padding: "12px 14px", background: "var(--bg-card)",
                    border: i === 0 ? "1px solid rgba(212,168,32,0.35)" : "1px solid var(--border-subtle)",
                    borderRadius: 14, position: "relative", overflow: "hidden",
                  }}
                >
                  {/* Progress bar track */}
                  <div style={{
                    position: "absolute", left: 0, top: 0, bottom: 0,
                    width: `${pct}%`, minWidth: 0,
                    background: i === 0 ? "rgba(212,168,32,0.08)" : "rgba(255,255,255,0.03)",
                    transition: "width 0.5s ease",
                  }} />

                  {/* Rank */}
                  <div style={{ fontSize: 12, fontWeight: 800, color: i === 0 ? "#D4A820" : "var(--text-disabled)", width: 20, textAlign: "center", flexShrink: 0, zIndex: 1 }}>
                    {i + 1}
                  </div>

                  {/* Avatar */}
                  <div style={{
                    width: 36, height: 36, borderRadius: "50%", flexShrink: 0, zIndex: 1,
                    background: `linear-gradient(135deg,${bg},${bg}bb)`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontWeight: 800, fontSize: 14, color: "white", overflow: "hidden",
                  }}>
                    {e.avatar_url && !hasErr ? (
                      <img
                        src={e.avatar_url}
                        alt={e.full_name}
                        onError={() => setImgErrors(prev => new Set([...prev, e.user_id]))}
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      />
                    ) : (
                      (e.full_name || "?")[0].toUpperCase()
                    )}
                  </div>

                  {/* Name */}
                  <div style={{ flex: 1, minWidth: 0, zIndex: 1 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {e.full_name}
                    </div>
                    <div style={{ fontSize: 11, color: ROLE_COLORS[e.role] || "var(--text-muted)", textTransform: "capitalize", marginTop: 1 }}>
                      {e.role} · {e.count} contribution{e.count !== 1 ? "s" : ""}
                    </div>
                  </div>

                  {/* Amount */}
                  <div style={{ textAlign: "right", flexShrink: 0, zIndex: 1 }}>
                    <div style={{ fontSize: 15, fontWeight: 800, color: i === 0 ? "#D4A820" : "var(--text-primary)", fontVariantNumeric: "tabular-nums" }}>
                      {fmt(e.total)}
                    </div>
                    <div style={{ fontSize: 10, color: "var(--text-disabled)", marginTop: 1 }}>
                      {pct.toFixed(1)}%
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <style>{`
        @keyframes pulse {
          0%,100% { opacity:1 } 50% { opacity:0.5 }
        }
      `}</style>
    </div>
  );
}
