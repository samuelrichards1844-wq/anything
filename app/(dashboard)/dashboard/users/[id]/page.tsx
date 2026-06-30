"use client";

import { useEffect, useState, useMemo } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  ArrowDownCircle, ArrowUpCircle, Gift, Cake, Unlock, ArrowUpRight,
  ArrowDownLeft, Heart, RefreshCw, Coins, Wallet as WalletIcon,
  Lock, Copy, Check, Search, X, Filter, ChevronDown,
} from "lucide-react";
import TwoTonePage from "@/components/layout/TwoTonePage";
import { Spinner } from "@/components/loading/Spinner";

type Transaction = {
  id: string;
  type: string;
  amount: number;
  cely_amount: number;
  description: string;
  status: string;
  created_at: string;
  transaction_id?: string;
  direction?: string;
  balance_before?: number;
  balance_after?: number;
  is_locked?: boolean;
  unlocks_at?: string;
  sender_id?: string;
  recipient_id?: string;
  note?: string;
};

const TYPE_META: Record<string, { icon: React.ReactNode; color: string; label: string }> = {
  credit:                         { icon: <ArrowDownCircle size={18} />,  color: "#22C55E", label: "Wallet Top-up" },
  top_up:                         { icon: <ArrowDownCircle size={18} />,  color: "#22C55E", label: "Wallet Top-up" },
  manual_top_up:                  { icon: <ArrowDownCircle size={18} />,  color: "#22C55E", label: "Wallet Top-up" },
  contribution:                   { icon: <Gift size={18} />,             color: "#D4A820", label: "Birthday Contribution" },
  birthday_contribution_received: { icon: <Cake size={18} />,             color: "#D4A820", label: "Birthday Fund Credit" },
  birthday_payout_unlocked:       { icon: <Unlock size={18} />,           color: "#22C55E", label: "Birthday Payout" },
  transfer_sent:                  { icon: <ArrowUpRight size={18} />,     color: "#EF4444", label: "Transfer Sent" },
  transfer_received:              { icon: <ArrowDownLeft size={18} />,    color: "#22C55E", label: "Transfer Received" },
  gift_sent:                      { icon: <Heart size={18} />,            color: "#F97316", label: "Gift Sent" },
  gift_received:                  { icon: <Heart size={18} />,            color: "#22C55E", label: "Gift Received" },
  debit:                          { icon: <ArrowUpCircle size={18} />,    color: "#EF4444", label: "Withdrawal" },
  withdrawal:                     { icon: <ArrowUpCircle size={18} />,    color: "#EF4444", label: "Withdrawal" },
  withdrawal_refund:              { icon: <RefreshCw size={18} />,        color: "#F97316", label: "Withdrawal Refund" },
  task_reward:                    { icon: <Coins size={18} />,            color: "#F0C93A", label: "Task Reward" },
};

const TYPE_OPTIONS = [
  { value: "all",                            label: "All" },
  { value: "contribution",                   label: "Contributions" },
  { value: "credit",                         label: "Top-ups" },
  { value: "gift_sent",                      label: "Gifts Sent" },
  { value: "gift_received",                  label: "Gifts Received" },
  { value: "birthday_payout_unlocked",       label: "Birthday Payouts" },
  { value: "birthday_contribution_received", label: "Birthday Credits" },
  { value: "transfer_sent",                  label: "Transfers Out" },
  { value: "transfer_received",              label: "Transfers In" },
  { value: "withdrawal",                     label: "Withdrawals" },
  { value: "withdrawal_refund",              label: "Refunds" },
  { value: "task_reward",                    label: "Task Rewards" },
];

const INCOMING = new Set(["credit", "top_up", "manual_top_up", "gift_received", "birthday_payout_unlocked", "birthday_contribution_received", "transfer_received"]);

function fmt(n: number) {
  return n.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function TransactionHistoryPage() {
  const supabase = createClient();
  const [txns, setTxns] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [txnCopied, setTxnCopied] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [search, setSearch]       = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [dateFrom, setDateFrom]   = useState("");
  const [dateTo, setDateTo]       = useState("");

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from("transactions")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(300);
      if (data) setTxns(data as Transaction[]);
      setLoading(false);
    }
    load();
  }, []);

  const filtered = useMemo(() => {
    return txns.filter(t => {
      if (typeFilter !== "all") {
        if (typeFilter === "credit" && !["credit", "top_up", "manual_top_up"].includes(t.type)) return false;
        if (typeFilter === "withdrawal" && !["debit", "withdrawal"].includes(t.type)) return false;
        if (typeFilter !== "credit" && typeFilter !== "withdrawal" && t.type !== typeFilter) return false;
      }
      if (dateFrom) {
        const from = new Date(dateFrom);
        from.setHours(0, 0, 0, 0);
        if (new Date(t.created_at) < from) return false;
      }
      if (dateTo) {
        const to = new Date(dateTo);
        to.setHours(23, 59, 59, 999);
        if (new Date(t.created_at) > to) return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const haystack = [t.description, t.note, t.transaction_id].filter(Boolean).join(" ").toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [txns, typeFilter, dateFrom, dateTo, search]);

  const hasActiveFilters = typeFilter !== "all" || dateFrom || dateTo || search.trim();

  function clearFilters() {
    setTypeFilter("all");
    setDateFrom("");
    setDateTo("");
    setSearch("");
  }

  if (loading) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "calc(100dvh - 60px)" }}>
        <Spinner />
      </div>
    );
  }

  return (
    <TwoTonePage
      heroPaddingBottom={32}
      hero={
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 6 }}>
            Transaction History
          </div>
          <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 26, color: "#fff", marginBottom: 4 }}>
            All Activity
          </div>
          <div style={{ fontSize: 13, color: "rgba(255,255,255,0.45)" }}>
            {txns.length} transactions · {filtered.length} showing
          </div>
        </div>
      }
    >
      {/* Search */}
      <div style={{ padding: "0 16px", marginBottom: 12 }}>
        <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
          <Search size={15} style={{ position: "absolute", left: 12, color: "var(--text-muted)" }} />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search transactions..."
            style={{
              width: "100%", paddingLeft: 36, paddingRight: search ? 36 : 12,
              paddingTop: 10, paddingBottom: 10,
              background: "var(--bg-input)", border: "1px solid var(--border-input)",
              borderRadius: 12, fontSize: 14, color: "var(--text-primary)",
              fontFamily: "system-ui, -apple-system, sans-serif", outline: "none",
            }}
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              style={{ position: "absolute", right: 10, background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", display: "flex", padding: 2 }}
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Filter toggle row */}
      <div style={{ padding: "0 16px", marginBottom: 14, display: "flex", alignItems: "center", gap: 8 }}>
        <button
          onClick={() => setFiltersOpen(f => !f)}
          style={{
            display: "flex", alignItems: "center", gap: 6,
            padding: "7px 12px", borderRadius: 10,
            background: filtersOpen ? "rgba(212,168,32,0.12)" : "var(--bg-input)",
            border: filtersOpen ? "1px solid rgba(212,168,32,0.3)" : "1px solid var(--border-input)",
            cursor: "pointer", fontSize: 13, fontWeight: 600,
            color: filtersOpen ? "#F0C93A" : "var(--text-secondary)",
          }}
        >
          <Filter size={13} />
          Filters
          <ChevronDown size={12} style={{ transform: filtersOpen ? "rotate(180deg)" : "none", transition: "transform 0.2s" }} />
        </button>
        {hasActiveFilters && (
          <button
            onClick={clearFilters}
            style={{
              display: "flex", alignItems: "center", gap: 5,
              padding: "7px 12px", borderRadius: 10,
              background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)",
              cursor: "pointer", fontSize: 12, fontWeight: 600, color: "#EF4444",
            }}
          >
            <X size={11} /> Clear filters
          </button>
        )}
      </div>

      {/* Filter panel */}
      {filtersOpen && (
        <div style={{ padding: "0 16px 16px", display: "flex", flexDirection: "column", gap: 14 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 8 }}>
              Type
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {TYPE_OPTIONS.map(opt => (
                <button
                  key={opt.value}
                  onClick={() => setTypeFilter(opt.value)}
                  style={{
                    padding: "5px 12px", borderRadius: 99, fontSize: 12, fontWeight: 600, cursor: "pointer",
                    background: typeFilter === opt.value ? "#D4A820" : "var(--bg-input)",
                    border: typeFilter === opt.value ? "1px solid #D4A820" : "1px solid var(--border-input)",
                    color: typeFilter === opt.value ? "#050D18" : "var(--text-secondary)",
                    transition: "all 0.15s",
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 8 }}>
              Date Range
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 4 }}>From</div>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={e => setDateFrom(e.target.value)}
                  style={{
                    width: "100%", padding: "8px 10px",
                    background: "var(--bg-input)", border: "1px solid var(--border-input)",
                    borderRadius: 10, fontSize: 13, color: "var(--text-primary)",
                    fontFamily: "system-ui, -apple-system, sans-serif", outline: "none",
                  }}
                />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 4 }}>To</div>
                <input
                  type="date"
                  value={dateTo}
                  onChange={e => setDateTo(e.target.value)}
                  style={{
                    width: "100%", padding: "8px 10px",
                    background: "var(--bg-input)", border: "1px solid var(--border-input)",
                    borderRadius: 10, fontSize: 13, color: "var(--text-primary)",
                    fontFamily: "system-ui, -apple-system, sans-serif", outline: "none",
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* List */}
      <div style={{ padding: "0 16px 24px" }}>
        {filtered.length === 0 ? (
          <div style={{ textAlign: "center", padding: "60px 24px", background: "var(--bg-card)", borderRadius: 16, border: "1px solid var(--border-default)" }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>📭</div>
            <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 4 }}>No transactions found</div>
            {hasActiveFilters && (
              <div style={{ fontSize: 13, color: "var(--text-muted)" }}>Try adjusting your filters</div>
            )}
          </div>
        ) : (
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 16, overflow: "hidden" }}>
            {filtered.map((t, i) => {
              const meta = TYPE_META[t.type] || { icon: <WalletIcon size={18} />, color: "#888", label: t.type };
              const isIn = t.direction === "credit" || (!t.direction && INCOMING.has(t.type));
              const isCelyOnly = t.type === "task_reward";
              const amtColor = t.is_locked ? "#D4A820" : isIn ? "#22C55E" : "#EF4444";
              const txId = t.transaction_id;

              return (
                <div
                  key={t.id}
                  style={{
                    display: "flex", alignItems: "flex-start", gap: 14,
                    padding: "16px 20px",
                    borderBottom: i < filtered.length - 1 ? "1px solid var(--border-subtle)" : "none",
                    transition: "background 0.15s",
                  }}
                  onMouseOver={e => { e.currentTarget.style.background = "rgba(255,255,255,0.02)"; }}
                  onMouseOut={e => { e.currentTarget.style.background = "transparent"; }}
                >
                  <div style={{
                    width: 40, height: 40, borderRadius: "50%", flexShrink: 0, marginTop: 2,
                    background: `${meta.color}18`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    color: meta.color, position: "relative",
                  }}>
                    {meta.icon}
                    {t.is_locked && (
                      <div style={{ position: "absolute", bottom: -2, right: -2, width: 14, height: 14, borderRadius: "50%", background: "#D4A820", display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <Lock size={8} color="#050D18" />
                      </div>
                    )}
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 1 }}>
                      {meta.label}
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", marginBottom: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {t.description || meta.label}
                    </div>
                    <div style={{ fontSize: 12, color: "var(--text-label)" }}>
                      {new Date(t.created_at).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}
                      {" · "}
                      <span style={{ color: t.status === "completed" ? "#22C55E" : "#F97316", fontWeight: 600, textTransform: "capitalize" }}>
                        {t.status}
                      </span>
                    </div>
                    {t.is_locked && t.unlocks_at && (
                      <div style={{ fontSize: 11, color: "#D4A820", display: "flex", alignItems: "center", gap: 4, marginTop: 3 }}>
                        <Lock size={10} /> Locked until {new Date(t.unlocks_at).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}
                      </div>
                    )}
                    {txId && (
                      <div
                        style={{ fontFamily: "monospace", fontSize: 10, color: "var(--text-muted)", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4, marginTop: 2 }}
                        onClick={() => { navigator.clipboard.writeText(txId); setTxnCopied(txId); setTimeout(() => setTxnCopied(null), 2000); }}
                        title="Click to copy"
                      >
                        {txId}
                        {txnCopied === txId ? <Check size={9} color="#22C55E" /> : <Copy size={9} />}
                      </div>
                    )}
                  </div>

                  <div style={{ textAlign: "right", flexShrink: 0 }}>
                    {!isCelyOnly && (
                      <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 15, color: amtColor, display: "flex", alignItems: "center", gap: 4, justifyContent: "flex-end" }}>
                        {t.is_locked && <Lock size={11} color="#D4A820" />}
                        {isIn ? "+" : "-"}₦{fmt(t.amount)}
                      </div>
                    )}
                    {!isCelyOnly && t.balance_after !== undefined && t.balance_after !== null && (
                      <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 2 }}>
                        Balance: ₦{fmt(t.balance_after)}
                      </div>
                    )}
                    {t.cely_amount > 0 && (
                      <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 15, color: "#F0C93A", display: "flex", alignItems: "center", gap: 4, justifyContent: "flex-end" }}>
                        +{t.cely_amount.toLocaleString()} $CELY
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </TwoTonePage>
  );
}
