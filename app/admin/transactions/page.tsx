"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Spinner } from "@/components/loading/Spinner";

type Txn = {
  id: string;
  user_id: string;
  type: string;
  amount: number;
  cely_amount: number;
  description: string;
  status: string;
  created_at: string;
  profiles?: { full_name: string; tier: string };
};

const TX_COLORS: Record<string, string> = {
  credit: "#22C55E", debit: "#EF4444", contribution: "#D4A820",
  gift_sent: "#8B5CF6", gift_received: "#22C55E", cely_earned: "#F0C93A",
};
const TX_ICONS: Record<string, string> = {
  credit: "↓", debit: "↑", contribution: "🎂",
  gift_sent: "🎁", gift_received: "🎁", cely_earned: "🪙",
};

function fmt(n: number) {
  return n.toLocaleString("en-NG", { minimumFractionDigits: 2 });
}

export default function AdminTransactions() {
  const supabase = createClient();
  const [txns,     setTxns]     = useState<Txn[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [filter,   setFilter]   = useState("all");
  const [search,   setSearch]   = useState("");

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from("transactions")
        .select("*, profiles(full_name, tier)")
        .order("created_at", { ascending: false })
        .limit(200);
      if (data) setTxns(data as Txn[]);
      setLoading(false);
    }
    load();
  }, []);

  const filtered = txns.filter(t => {
    if (filter !== "all" && t.type !== filter) return false;
    if (search) {
      const name = t.profiles?.full_name?.toLowerCase() || "";
      if (!name.includes(search.toLowerCase()) && !t.description?.toLowerCase().includes(search.toLowerCase())) return false;
    }
    return true;
  });

  const totalVolume   = txns.filter(t => t.type === "credit").reduce((s, t) => s + t.amount, 0);
  const totalGifted   = txns.filter(t => t.type === "gift_sent").reduce((s, t) => s + t.amount, 0);
  const totalCely     = txns.filter(t => t.type === "cely_earned").reduce((s, t) => s + (t.cely_amount || 0), 0);
  const totalContribs = txns.filter(t => t.type === "contribution").length;

  const INPUT: React.CSSProperties = {
    padding: "8px 12px", background: "rgba(255,255,255,0.05)",
    border: "1px solid rgba(255,255,255,0.1)", borderRadius: 9,
    color: "white", fontSize: 13, outline: "none", fontFamily: "system-ui, -apple-system, sans-serif",
  };

  return (
    <div style={{ color: "white" }}>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 26, color: "white", marginBottom: 4 }}>Transactions</h1>
        <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 14 }}>{txns.length} total transactions recorded</p>
      </div>

      {/* Summary */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12, marginBottom: 24 }}>
        {[
          { label: "Total top-ups",      val: `₦${fmt(totalVolume)}`,        color: "#22C55E" },
          { label: "Total gifted",       val: `₦${fmt(totalGifted)}`,        color: "#8B5CF6" },
          { label: "$CELY distributed",  val: totalCely.toLocaleString(),    color: "#F0C93A" },
          { label: "Contributions made", val: totalContribs.toLocaleString(),color: "#D4A820" },
        ].map(s => (
          <div key={s.label} style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 14, padding: "16px" }}>
            <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 20, color: s.color, marginBottom: 4 }}>{s.val}</div>
            <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.05em" }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div style={{ display: "flex", gap: 10, marginBottom: 20, flexWrap: "wrap" }}>
        <div style={{ position: "relative", flex: 1, minWidth: 200 }}>
          <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "rgba(255,255,255,0.3)", pointerEvents: "none" }}>🔍</span>
          <input style={{ ...INPUT, width: "100%", paddingLeft: 30 }} placeholder="Search by user or description…" value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <select style={INPUT} value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="all">All types</option>
          {["credit","debit","contribution","gift_sent","gift_received","cely_earned"].map(t => (
            <option key={t} value={t}>{t.replace("_"," ")}</option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, overflow: "hidden" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 120px 120px 100px 100px 100px", gap: 8, padding: "12px 16px", borderBottom: "1px solid rgba(255,255,255,0.06)", fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,0.35)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
          <div>Transaction</div>
          <div>Type</div>
          <div>Amount</div>
          <div>$CELY</div>
          <div>Status</div>
          <div>Date</div>
        </div>
        {loading ? (
          <div style={{ padding: "60px", display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
            <Spinner size={16} />
            <div style={{ color: "rgba(255,255,255,0.4)", fontSize: 13, fontFamily: "system-ui, -apple-system, sans-serif" }}>Loading transactions…</div>
          </div>
        ) : filtered.length === 0 ? (
          <div style={{ padding: "60px", textAlign: "center", color: "rgba(255,255,255,0.3)", fontSize: 14 }}>No transactions found</div>
        ) : filtered.map((t, i) => (
          <div
            key={t.id}
            style={{
              display: "grid", gridTemplateColumns: "1fr 120px 120px 100px 100px 100px",
              gap: 8, padding: "11px 16px", alignItems: "center",
              borderBottom: i < filtered.length - 1 ? "1px solid rgba(255,255,255,0.04)" : "none",
              transition: "background 0.15s",
            }}
            onMouseOver={e => e.currentTarget.style.background = "rgba(255,255,255,0.02)"}
            onMouseOut={e => e.currentTarget.style.background = "transparent"}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: "white", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {t.profiles?.full_name || "Unknown"}
              </div>
              <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {t.description || t.type}
              </div>
            </div>
            <div>
              <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 99, background: `${TX_COLORS[t.type] || "#888"}18`, color: TX_COLORS[t.type] || "#888", border: `1px solid ${TX_COLORS[t.type] || "#888"}33` }}>
                {TX_ICONS[t.type] || "•"} {t.type.replace("_"," ")}
              </span>
            </div>
            <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 13, color: ["credit","gift_received"].includes(t.type) ? "#22C55E" : "#EF4444" }}>
              {["credit","gift_received"].includes(t.type) ? "+" : "-"}₦{fmt(t.amount)}
            </div>
            <div style={{ fontSize: 12, color: t.cely_amount > 0 ? "#F0C93A" : "rgba(255,255,255,0.2)", fontWeight: 600 }}>
              {t.cely_amount > 0 ? `+${t.cely_amount}` : "—"}
            </div>
            <div>
              <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 99, background: t.status === "completed" ? "rgba(34,197,94,0.12)" : "rgba(249,115,22,0.12)", color: t.status === "completed" ? "#22C55E" : "#F97316" }}>
                {t.status}
              </span>
            </div>
            <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)" }}>
              {new Date(t.created_at).toLocaleDateString("en-NG", { day: "numeric", month: "short" })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}