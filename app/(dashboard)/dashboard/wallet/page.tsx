"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Transaction = {
  id: string;
  type: string;
  amount: number;
  cely_amount: number;
  description: string;
  status: string;
  created_at: string;
};

type Profile = {
  id: string;
  full_name: string;
  tier: string;
  wallet_balance: number;
  cely_balance: number;
  date_of_birth: string;
};

const TX_ICONS: Record<string, string> = {
  credit: "↓", debit: "↑", contribution: "🎂",
  gift_sent: "🎁", gift_received: "🎁", cely_earned: "🪙",
};
const TX_COLORS: Record<string, string> = {
  credit: "#22C55E", debit: "#EF4444", contribution: "#D4A820",
  gift_sent: "#8B5CF6", gift_received: "#22C55E", cely_earned: "#F0C93A",
};
const TX_LABELS: Record<string, string> = {
  credit: "Wallet Top-up", debit: "Withdrawal",
  contribution: "Birthday Contribution", gift_sent: "Gift Sent",
  gift_received: "Gift Received", cely_earned: "$CELY Earned",
};

const CURRENCIES = [
  { id: "ngn",  label: "NGN",  icon: "🇳🇬", name: "Nigerian Naira",          color: "#22C55E" },
  { id: "usdt", label: "USDT", icon: "💵", name: "Tether (TRC-20 / BEP-20)", color: "#26A17B" },
  { id: "usdc", label: "USDC", icon: "🔵", name: "USD Coin",                  color: "#2775CA" },
  { id: "cngn", label: "cNGN", icon: "🟡", name: "Nigerian Naira Stablecoin", color: "#F0A500" },
  { id: "cely", label: "$CELY",icon: "🪙", name: "Celeray Token",             color: "#D4A820" },
];

const TIER_MONTHLY: Record<string, number> = {
  starter: 8000, standard: 19000, premium: 43000, elite: 90000,
};

function fmt(n: number) {
  return n.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function fmtShort(n: number) {
  return n.toLocaleString("en-NG");
}

export default function WalletPage() {
  const supabase = createClient();

  const [profile, setProfile]   = useState<Profile | null>(null);
  const [txns, setTxns]         = useState<Transaction[]>([]);
  const [loading, setLoading]   = useState(true);
  const [activeTab, setActiveTab] = useState<"overview" | "topup" | "withdraw" | "history">("overview");

  // Top-up form
  const [topupAmount, setTopupAmount]     = useState("");
  const [topupCurrency, setTopupCurrency] = useState("ngn");
  const [topupMethod, setTopupMethod]     = useState("bank");
  const [topupLoading, setTopupLoading]   = useState(false);
  const [topupSuccess, setTopupSuccess]   = useState(false);

  // Withdraw form
  const [withdrawAmount, setWithdrawAmount]   = useState("");
  const [withdrawBank, setWithdrawBank]       = useState("");
  const [withdrawAccount, setWithdrawAccount] = useState("");
  const [withdrawName, setWithdrawName]       = useState("");
  const [withdrawLoading, setWithdrawLoading] = useState(false);
  const [withdrawSuccess, setWithdrawSuccess] = useState(false);

  // Filter
  const [filterType, setFilterType] = useState("all");

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: prof } = await supabase.from("profiles").select("*").eq("id", user.id).single();
      if (prof) setProfile(prof as Profile);
      const { data: t } = await supabase
        .from("transactions").select("*").eq("user_id", user.id)
        .order("created_at", { ascending: false }).limit(50);
      if (t) setTxns(t as Transaction[]);
      setLoading(false);
    }
    load();
  }, []);

  async function handleTopup() {
    if (!profile || !topupAmount || Number(topupAmount) <= 0) return;
    setTopupLoading(true);
    const amount = Number(topupAmount);

    // Simulate a credit transaction
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    await supabase.from("transactions").insert({
      user_id: user.id,
      type: "credit",
      amount,
      cely_amount: 0,
      description: `Wallet top-up via ${topupMethod === "bank" ? "Bank Transfer" : topupMethod === "card" ? "Card" : topupMethod === "ussd" ? "USSD" : "Crypto"}`,
      status: "completed",
    });

    await supabase.from("profiles").update({
      wallet_balance: (profile.wallet_balance || 0) + amount,
    }).eq("id", user.id);

    setProfile((p) => p ? { ...p, wallet_balance: (p.wallet_balance || 0) + amount } : p);

    const { data: t } = await supabase
      .from("transactions").select("*").eq("user_id", user.id)
      .order("created_at", { ascending: false }).limit(50);
    if (t) setTxns(t as Transaction[]);

    setTopupLoading(false);
    setTopupSuccess(true);
    setTopupAmount("");
    setTimeout(() => setTopupSuccess(false), 3000);
  }

  async function handleWithdraw() {
    if (!profile || !withdrawAmount || Number(withdrawAmount) <= 0) return;
    const amount = Number(withdrawAmount);
    if (amount > profile.wallet_balance) return;
    setWithdrawLoading(true);

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    await supabase.from("transactions").insert({
      user_id: user.id,
      type: "debit",
      amount,
      cely_amount: 0,
      description: `Withdrawal to ${withdrawBank || "bank account"} — ${withdrawAccount}`,
      status: "completed",
    });

    await supabase.from("profiles").update({
      wallet_balance: (profile.wallet_balance || 0) - amount,
    }).eq("id", user.id);

    setProfile((p) => p ? { ...p, wallet_balance: (p.wallet_balance || 0) - amount } : p);

    const { data: t } = await supabase
      .from("transactions").select("*").eq("user_id", user.id)
      .order("created_at", { ascending: false }).limit(50);
    if (t) setTxns(t as Transaction[]);

    setWithdrawLoading(false);
    setWithdrawSuccess(true);
    setWithdrawAmount(""); setWithdrawBank(""); setWithdrawAccount(""); setWithdrawName("");
    setTimeout(() => setWithdrawSuccess(false), 3000);
  }

  if (loading) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 400, flexDirection: "column", gap: 16 }}>
        <div style={{ fontSize: 32 }}>💳</div>
        <div style={{ color: "rgba(255,255,255,0.4)", fontSize: 14 }}>Loading wallet…</div>
      </div>
    );
  }

  if (!profile) return null;

  const walletBal     = profile.wallet_balance || 0;
  const celyBal       = profile.cely_balance   || 0;
  const tier          = profile.tier || "standard";
  const projSpend     = TIER_MONTHLY[tier] || 0;
  const balanceHealth = walletBal >= projSpend ? "good" : walletBal >= projSpend * 0.5 ? "warning" : "low";
  const healthColor   = { good: "#22C55E", warning: "#F97316", low: "#EF4444" }[balanceHealth];

  const filteredTxns = filterType === "all"
    ? txns
    : txns.filter((t) => t.type === filterType);

  const totalIn  = txns.filter(t => ["credit","gift_received"].includes(t.type)).reduce((s, t) => s + t.amount, 0);
  const totalOut = txns.filter(t => ["debit","contribution","gift_sent"].includes(t.type)).reduce((s, t) => s + t.amount, 0);

  const goldText = {
    background: "linear-gradient(135deg,#D4A820,#F0C93A)",
    WebkitBackgroundClip: "text" as const,
    WebkitTextFillColor: "transparent" as const,
    backgroundClip: "text" as const,
  };

  const TAB_STYLE = (active: boolean) => ({
    padding: "10px 20px", borderRadius: 10, cursor: "pointer",
    fontFamily: "DM Sans, sans-serif", fontSize: 13, fontWeight: 600,
    background: active ? "rgba(212,168,32,0.12)" : "transparent",
    color: active ? "#F0C93A" : "rgba(255,255,255,0.4)",
    border: active ? "1px solid rgba(212,168,32,0.2)" : "1px solid transparent",
    transition: "all 0.2s",
  });

  const INPUT = {
    width: "100%", padding: "13px 16px",
    background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
    borderRadius: 12, fontSize: 15, color: "white", outline: "none",
    fontFamily: "DM Sans, sans-serif", transition: "border-color 0.2s",
  };

  const LABEL = {
    fontSize: 12, fontWeight: 700, color: "rgba(255,255,255,0.45)",
    display: "block", marginBottom: 8, textTransform: "uppercase" as const, letterSpacing: "0.08em",
  };

  return (
    <div style={{ color: "white" }}>

      {/* HEADER */}
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: "clamp(24px,4vw,34px)", color: "white", marginBottom: 6 }}>
          My <span style={goldText}>Wallet</span>
        </h1>
        <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 14 }}>
          Manage your NGN balance, stablecoins, and $CELY earnings.
        </p>
      </div>

      {/* BALANCE HERO CARD */}
      <div style={{
        background: "linear-gradient(135deg, #0A1628 0%, #0F2040 50%, #0A1628 100%)",
        border: "1px solid rgba(212,168,32,0.15)", borderRadius: 20,
        padding: "28px 28px", marginBottom: 20, position: "relative", overflow: "hidden",
      }}>
        {/* Background glow */}
        <div style={{ position: "absolute", top: -60, right: -60, width: 200, height: 200,
          borderRadius: "50%", background: "rgba(212,168,32,0.06)", filter: "blur(40px)", pointerEvents: "none" }} />

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 28, position: "relative", zIndex: 1 }}>

          {/* NGN Balance */}
          <div>
            <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8, fontWeight: 700 }}>
              🇳🇬 NGN Balance
            </div>
            <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: "clamp(28px,4vw,40px)", color: "white", marginBottom: 6 }}>
              ₦{fmt(walletBal)}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div style={{ width: 8, height: 8, borderRadius: "50%", background: healthColor }} />
              <span style={{ fontSize: 12, color: healthColor, fontWeight: 600 }}>
                {balanceHealth === "good" ? "Fully funded for this month" : balanceHealth === "warning" ? "Partially funded — consider topping up" : "Low balance — top up now"}
              </span>
            </div>
          </div>

          {/* $CELY Balance */}
          <div>
            <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8, fontWeight: 700 }}>
              🪙 $CELY Balance
            </div>
            <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: "clamp(28px,4vw,40px)", color: "#F0C93A", marginBottom: 6 }}>
              {fmtShort(celyBal)}
            </div>
            <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)" }}>
              Testnet tokens · Converts at TGE
            </div>
          </div>

          {/* Monthly projection */}
          <div>
            <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8, fontWeight: 700 }}>
              📅 This Month's Projection
            </div>
            <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: "clamp(22px,3vw,32px)", color: "white", marginBottom: 6 }}>
              ₦{fmtShort(projSpend)}
            </div>
            <div style={{ height: 6, background: "rgba(255,255,255,0.08)", borderRadius: 99, overflow: "hidden", marginBottom: 6 }}>
              <div style={{
                height: "100%", borderRadius: 99, transition: "width 1s",
                width: projSpend > 0 ? `${Math.min((walletBal / projSpend) * 100, 100)}%` : "0%",
                background: `linear-gradient(90deg, ${healthColor}88, ${healthColor})`,
              }} />
            </div>
            <div style={{ fontSize: 12, color: "rgba(255,255,255,0.35)" }}>
              ₦{fmt(walletBal)} of ₦{fmtShort(projSpend)} available
            </div>
          </div>

          {/* Stats */}
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {[
              { label: "Total received", val: `₦${fmt(totalIn)}`,  color: "#22C55E" },
              { label: "Total spent",    val: `₦${fmt(totalOut)}`, color: "#EF4444" },
              { label: "Transactions",   val: txns.length.toString(), color: "white" },
            ].map((s) => (
              <div key={s.label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: 12, color: "rgba(255,255,255,0.4)" }}>{s.label}</span>
                <span style={{ fontFamily: "Syne, sans-serif", fontWeight: 700, fontSize: 14, color: s.color }}>{s.val}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* CURRENCY BALANCES */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10, marginBottom: 24 }}>
        {CURRENCIES.map((c) => (
          <div key={c.id} style={{
            background: "rgba(255,255,255,0.03)", border: `1px solid ${c.color}22`,
            borderRadius: 14, padding: "16px 14px",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
              <span style={{ fontSize: 18 }}>{c.icon}</span>
              <span style={{ fontSize: 12, fontWeight: 700, color: c.color }}>{c.label}</span>
            </div>
            <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 18, color: "white", marginBottom: 2 }}>
              {c.id === "ngn"  ? `₦${fmt(walletBal)}` :
               c.id === "cely" ? fmtShort(celyBal) :
               "0.00"}
            </div>
            <div style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", lineHeight: 1.4 }}>{c.name}</div>
          </div>
        ))}
      </div>

      {/* TABS */}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 24, background: "rgba(255,255,255,0.02)", padding: 6, borderRadius: 14, width: "fit-content" }}>
        {(["overview","topup","withdraw","history"] as const).map((tab) => (
          <button key={tab} onClick={() => setActiveTab(tab)} style={TAB_STYLE(activeTab === tab)}>
            {tab === "overview" ? "⊞ Overview" : tab === "topup" ? "↓ Top Up" : tab === "withdraw" ? "↑ Withdraw" : "📋 History"}
          </button>
        ))}
      </div>

      {/* ── TAB: OVERVIEW ── */}
      {activeTab === "overview" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>

          {/* Wallet health */}
          <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "22px" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 18 }}>
              Wallet Health
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 20 }}>
              <div style={{ width: 56, height: 56, borderRadius: "50%", border: `3px solid ${healthColor}`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <span style={{ fontSize: 22 }}>{balanceHealth === "good" ? "✅" : balanceHealth === "warning" ? "⚠️" : "🔴"}</span>
              </div>
              <div>
                <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 18, color: healthColor, marginBottom: 2, textTransform: "capitalize" }}>
                  {balanceHealth === "good" ? "Good" : balanceHealth === "warning" ? "Needs attention" : "Low — act now"}
                </div>
                <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)" }}>
                  Your balance covers {projSpend > 0 ? Math.round((walletBal / projSpend) * 100) : 0}% of this month's projected spend
                </div>
              </div>
            </div>

            {[
              { label: "Current balance",      val: `₦${fmt(walletBal)}` },
              { label: "Projected monthly spend",val: `₦${fmtShort(projSpend)}` },
              { label: "Shortfall",            val: walletBal >= projSpend ? "None" : `₦${fmt(projSpend - walletBal)}`, color: walletBal >= projSpend ? "#22C55E" : "#EF4444" },
              { label: "Reserve fund (4%)",    val: "Auto-withheld per contribution" },
            ].map((r) => (
              <div key={r.label} style={{ display: "flex", justifyContent: "space-between", padding: "9px 0", borderBottom: "1px solid rgba(255,255,255,0.05)", fontSize: 13 }}>
                <span style={{ color: "rgba(255,255,255,0.45)" }}>{r.label}</span>
                <span style={{ color: r.color || "white", fontWeight: 600 }}>{r.val}</span>
              </div>
            ))}

            <button onClick={() => setActiveTab("topup")} style={{
              marginTop: 16, width: "100%", padding: "11px", borderRadius: 10, border: "none",
              background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18",
              fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 14, cursor: "pointer",
            }}>
              Top up wallet →
            </button>
          </div>

          {/* Alerts & preset withdrawals */}
          <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "22px" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 18 }}>
              Smart Alerts
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {[
                { icon: "🔔", title: "Low balance alert",        desc: "Notify me when balance drops below ₦5,000",  active: true,  color: "#D4A820" },
                { icon: "📅", title: "Monthly spend projection", desc: "Send projection on the 1st of every month",   active: true,  color: "#1A8FBF" },
                { icon: "🎂", title: "Birthday contribution due", desc: "Alert 48h and 24h before contribution deadline", active: true,  color: "#22C55E" },
                { icon: "💳", title: "Auto-debit notification",  desc: "Confirm before processing scheduled debits",  active: false, color: "#8B5CF6" },
              ].map((a) => (
                <div key={a.title} style={{
                  display: "flex", alignItems: "center", gap: 12, padding: "12px 14px",
                  background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.05)", borderRadius: 10,
                }}>
                  <span style={{ fontSize: 18, flexShrink: 0 }}>{a.icon}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "white", marginBottom: 1 }}>{a.title}</div>
                    <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", lineHeight: 1.5 }}>{a.desc}</div>
                  </div>
                  <div style={{
                    width: 36, height: 20, borderRadius: 99, cursor: "pointer", flexShrink: 0,
                    background: a.active ? `linear-gradient(90deg,${a.color}88,${a.color})` : "rgba(255,255,255,0.1)",
                    position: "relative", transition: "all 0.3s",
                  }}>
                    <div style={{
                      position: "absolute", top: 3, width: 14, height: 14, borderRadius: "50%", background: "white",
                      left: a.active ? 19 : 3, transition: "left 0.3s",
                    }} />
                  </div>
                </div>
              ))}
            </div>
            <div style={{ marginTop: 14, padding: "10px 14px", background: "rgba(26,143,191,0.08)", border: "1px solid rgba(26,143,191,0.15)", borderRadius: 10, fontSize: 12, color: "rgba(255,255,255,0.45)", lineHeight: 1.6 }}>
              Full alert customisation and preset withdrawal scheduling coming in the next update.
            </div>
          </div>

          {/* Supported currencies */}
          <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "22px" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 18 }}>
              Supported Currencies
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {CURRENCIES.map((c) => (
                <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", background: "rgba(255,255,255,0.02)", borderRadius: 10 }}>
                  <span style={{ fontSize: 20, flexShrink: 0 }}>{c.icon}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: c.color }}>{c.label}</div>
                    <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)" }}>{c.name}</div>
                  </div>
                  <div style={{ fontSize: 11, color: "#22C55E", fontWeight: 600 }}>Active</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── TAB: TOP UP ── */}
      {activeTab === "topup" && (
        <div style={{ maxWidth: 520 }}>
          <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "28px" }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: "white", marginBottom: 24 }}>Fund Your Wallet</div>

            {topupSuccess && (
              <div style={{ marginBottom: 20, padding: "14px 16px", background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.25)", borderRadius: 10, fontSize: 13, color: "#86EFAC", display: "flex", gap: 10, alignItems: "center" }}>
                <span>✅</span> Wallet topped up successfully!
              </div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>

              {/* Currency */}
              <div>
                <label style={LABEL}>Currency</label>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 8 }}>
                  {CURRENCIES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setTopupCurrency(c.id)}
                      style={{
                        padding: "10px 6px", borderRadius: 10, border: `2px solid ${topupCurrency === c.id ? c.color : "rgba(255,255,255,0.08)"}`,
                        background: topupCurrency === c.id ? `${c.color}18` : "rgba(255,255,255,0.03)",
                        cursor: "pointer", transition: "all 0.2s", textAlign: "center",
                      }}
                    >
                      <div style={{ fontSize: 18, marginBottom: 3 }}>{c.icon}</div>
                      <div style={{ fontSize: 10, color: topupCurrency === c.id ? c.color : "rgba(255,255,255,0.4)", fontWeight: 700 }}>{c.label}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Amount */}
              <div>
                <label style={LABEL}>Amount</label>
                <div style={{ position: "relative" }}>
                  <span style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "rgba(255,255,255,0.4)", fontSize: 15, pointerEvents: "none" }}>
                    {topupCurrency === "ngn" || topupCurrency === "cngn" ? "₦" : topupCurrency === "cely" ? "$CELY" : "$"}
                  </span>
                  <input
                    style={{ ...INPUT, paddingLeft: topupCurrency === "cely" ? 64 : 28 }}
                    type="number"
                    placeholder="0.00"
                    value={topupAmount}
                    onChange={(e) => setTopupAmount(e.target.value)}
                  />
                </div>
                {/* Quick amounts */}
                <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                  {["5000","10000","20000","50000"].map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => setTopupAmount(a)}
                      style={{
                        padding: "5px 12px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.1)",
                        background: topupAmount === a ? "rgba(212,168,32,0.12)" : "rgba(255,255,255,0.03)",
                        color: topupAmount === a ? "#F0C93A" : "rgba(255,255,255,0.45)",
                        cursor: "pointer", fontSize: 12, fontWeight: 600, transition: "all 0.2s",
                      }}
                    >
                      ₦{Number(a).toLocaleString()}
                    </button>
                  ))}
                </div>
              </div>

              {/* Method */}
              <div>
                <label style={LABEL}>Payment method</label>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {[
                    { id: "bank",   icon: "🏦", label: "Bank Transfer",  desc: "Transfer from any Nigerian bank" },
                    { id: "card",   icon: "💳", label: "Debit Card",     desc: "Visa, Mastercard, Verve" },
                    { id: "ussd",   icon: "📱", label: "USSD",           desc: "*737#, *901# and more" },
                    { id: "crypto", icon: "🔗", label: "Crypto Deposit", desc: "USDT, USDC, cNGN" },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setTopupMethod(m.id)}
                      style={{
                        display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", borderRadius: 12,
                        border: `2px solid ${topupMethod === m.id ? "rgba(212,168,32,0.4)" : "rgba(255,255,255,0.06)"}`,
                        background: topupMethod === m.id ? "rgba(212,168,32,0.06)" : "rgba(255,255,255,0.02)",
                        cursor: "pointer", transition: "all 0.2s", textAlign: "left",
                      }}
                    >
                      <span style={{ fontSize: 20, flexShrink: 0 }}>{m.icon}</span>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: "white" }}>{m.label}</div>
                        <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)" }}>{m.desc}</div>
                      </div>
                      {topupMethod === m.id && <span style={{ color: "#D4A820", fontSize: 16, flexShrink: 0 }}>✓</span>}
                    </button>
                  ))}
                </div>
              </div>

              {/* Summary */}
              {topupAmount && Number(topupAmount) > 0 && (
                <div style={{ background: "rgba(212,168,32,0.06)", border: "1px solid rgba(212,168,32,0.15)", borderRadius: 12, padding: "14px 16px" }}>
                  <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10, fontWeight: 700 }}>Summary</div>
                  {[
                    { label: "Amount",      val: `₦${fmt(Number(topupAmount))}` },
                    { label: "Method",      val: topupMethod === "bank" ? "Bank Transfer" : topupMethod === "card" ? "Card" : topupMethod === "ussd" ? "USSD" : "Crypto" },
                    { label: "Fee",         val: "₦0 (testnet)" },
                    { label: "You receive", val: `₦${fmt(Number(topupAmount))}` },
                  ].map((r) => (
                    <div key={r.label} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 6 }}>
                      <span style={{ color: "rgba(255,255,255,0.45)" }}>{r.label}</span>
                      <span style={{ color: "white", fontWeight: 600 }}>{r.val}</span>
                    </div>
                  ))}
                </div>
              )}

              <button
                onClick={handleTopup}
                disabled={topupLoading || !topupAmount || Number(topupAmount) <= 0}
                style={{
                  width: "100%", padding: "14px", borderRadius: 12, border: "none",
                  background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18",
                  fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 15,
                  cursor: topupLoading || !topupAmount ? "not-allowed" : "pointer",
                  opacity: topupLoading || !topupAmount || Number(topupAmount) <= 0 ? 0.6 : 1,
                  transition: "all 0.2s",
                }}
              >
                {topupLoading ? "Processing…" : `Top Up ₦${topupAmount ? fmt(Number(topupAmount)) : "0.00"} →`}
              </button>

              <p style={{ fontSize: 11, color: "rgba(255,255,255,0.25)", textAlign: "center", lineHeight: 1.6 }}>
                Payments are simulated on the testnet. Real payment rails (Paystack / Bitnob) activate on mainnet launch.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB: WITHDRAW ── */}
      {activeTab === "withdraw" && (
        <div style={{ maxWidth: 520 }}>
          <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "28px" }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: "white", marginBottom: 6 }}>Withdraw Funds</div>
            <div style={{ fontSize: 13, color: "rgba(255,255,255,0.4)", marginBottom: 24 }}>
              Available: <span style={{ color: "#22C55E", fontWeight: 700 }}>₦{fmt(walletBal)}</span>
            </div>

            {withdrawSuccess && (
              <div style={{ marginBottom: 20, padding: "14px 16px", background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.25)", borderRadius: 10, fontSize: 13, color: "#86EFAC", display: "flex", gap: 10, alignItems: "center" }}>
                <span>✅</span> Withdrawal request submitted!
              </div>
            )}

            {walletBal <= 0 && (
              <div style={{ marginBottom: 20, padding: "14px 16px", background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.2)", borderRadius: 10, fontSize: 13, color: "#FCA5A5" }}>
                Your wallet balance is ₦0. Top up your wallet first.
              </div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div>
                <label style={LABEL}>Amount to withdraw</label>
                <div style={{ position: "relative" }}>
                  <span style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "rgba(255,255,255,0.4)", fontSize: 15, pointerEvents: "none" }}>₦</span>
                  <input
                    style={{ ...INPUT, paddingLeft: 28 }}
                    type="number"
                    placeholder="0.00"
                    value={withdrawAmount}
                    max={walletBal}
                    onChange={(e) => setWithdrawAmount(e.target.value)}
                  />
                </div>
                <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                  {["All", "75%", "50%", "25%"].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setWithdrawAmount(
                        pct === "All" ? walletBal.toString() :
                        (walletBal * parseInt(pct) / 100).toFixed(2)
                      )}
                      style={{
                        padding: "5px 12px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.1)",
                        background: "rgba(255,255,255,0.03)", color: "rgba(255,255,255,0.45)",
                        cursor: "pointer", fontSize: 12, fontWeight: 600, transition: "all 0.2s",
                      }}
                    >
                      {pct}
                    </button>
                  ))}
                </div>
                {withdrawAmount && Number(withdrawAmount) > walletBal && (
                  <div style={{ fontSize: 12, color: "#EF4444", marginTop: 6 }}>Amount exceeds available balance</div>
                )}
              </div>

              <div>
                <label style={LABEL}>Bank name</label>
                <input
                  style={INPUT}
                  type="text"
                  placeholder="e.g. First Bank, GTBank, Opay"
                  value={withdrawBank}
                  onChange={(e) => setWithdrawBank(e.target.value)}
                />
              </div>

              <div>
                <label style={LABEL}>Account number</label>
                <input
                  style={INPUT}
                  type="text"
                  placeholder="10-digit account number"
                  value={withdrawAccount}
                  maxLength={10}
                  onChange={(e) => setWithdrawAccount(e.target.value.replace(/\D/g, ""))}
                />
              </div>

              <div>
                <label style={LABEL}>Account name</label>
                <input
                  style={INPUT}
                  type="text"
                  placeholder="As it appears on your account"
                  value={withdrawName}
                  onChange={(e) => setWithdrawName(e.target.value)}
                />
              </div>

              {withdrawAmount && Number(withdrawAmount) > 0 && Number(withdrawAmount) <= walletBal && (
                <div style={{ background: "rgba(239,68,68,0.06)", border: "1px solid rgba(239,68,68,0.15)", borderRadius: 12, padding: "14px 16px" }}>
                  <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10, fontWeight: 700 }}>
                    Withdrawal summary
                  </div>
                  {[
                    { label: "Withdraw",           val: `₦${fmt(Number(withdrawAmount))}` },
                    { label: "Processing fee",      val: "₦0 (testnet)" },
                    { label: "Remaining balance",   val: `₦${fmt(walletBal - Number(withdrawAmount))}` },
                    { label: "Destination",         val: withdrawBank ? `${withdrawBank} — ${withdrawAccount}` : "Not set" },
                  ].map((r) => (
                    <div key={r.label} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 6 }}>
                      <span style={{ color: "rgba(255,255,255,0.45)" }}>{r.label}</span>
                      <span style={{ color: "white", fontWeight: 600 }}>{r.val}</span>
                    </div>
                  ))}
                </div>
              )}

              <button
                onClick={handleWithdraw}
                disabled={
                  withdrawLoading || !withdrawAmount || Number(withdrawAmount) <= 0 ||
                  Number(withdrawAmount) > walletBal || !withdrawBank || !withdrawAccount
                }
                style={{
  width: "100%", padding: "14px", borderRadius: 12,
  background: "rgba(239,68,68,0.15)", color: "#FCA5A5",
  outline: "1px solid rgba(239,68,68,0.25)",
  fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 15,
  cursor: withdrawLoading ? "not-allowed" : "pointer",
  opacity: withdrawLoading || !withdrawAmount || Number(withdrawAmount) <= 0 || Number(withdrawAmount) > walletBal || !withdrawBank || !withdrawAccount ? 0.5 : 1,
  transition: "all 0.2s",
}}
              >
                {withdrawLoading ? "Processing…" : "Withdraw Funds →"}
              </button>

              <p style={{ fontSize: 11, color: "rgba(255,255,255,0.25)", textAlign: "center", lineHeight: 1.6 }}>
                Withdrawals are simulated on testnet. Real bank transfers via Paystack activate on mainnet.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB: HISTORY ── */}
      {activeTab === "history" && (
        <div>
          {/* Filter */}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 20 }}>
            {[
              { val: "all",           label: "All" },
              { val: "credit",        label: "Top-ups" },
              { val: "debit",         label: "Withdrawals" },
              { val: "contribution",  label: "Contributions" },
              { val: "gift_sent",     label: "Gifts sent" },
              { val: "gift_received", label: "Gifts received" },
              { val: "cely_earned",   label: "$CELY" },
            ].map((f) => (
              <button
                key={f.val}
                onClick={() => setFilterType(f.val)}
                style={{
                  padding: "7px 14px", borderRadius: 99, cursor: "pointer", fontSize: 12, fontWeight: 600,
                  background: filterType === f.val ? "rgba(212,168,32,0.15)" : "rgba(255,255,255,0.04)",
                  color: filterType === f.val ? "#F0C93A" : "rgba(255,255,255,0.4)",
                  border: filterType === f.val ? "1px solid rgba(212,168,32,0.25)" : "1px solid rgba(255,255,255,0.06)",
                  transition: "all 0.2s",
                }}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, overflow: "hidden" }}>
            {filteredTxns.length === 0 ? (
              <div style={{ textAlign: "center", padding: "60px 24px" }}>
                <div style={{ fontSize: 40, marginBottom: 12 }}>📭</div>
                <div style={{ fontSize: 14, color: "rgba(255,255,255,0.35)" }}>No transactions found</div>
              </div>
            ) : (
              filteredTxns.map((t, i) => {
                const isIn = ["credit","gift_received"].includes(t.type);
                return (
                  <div
                    key={t.id}
                    style={{
                      display: "flex", alignItems: "center", gap: 14,
                      padding: "16px 20px",
                      borderBottom: i < filteredTxns.length - 1 ? "1px solid rgba(255,255,255,0.04)" : "none",
                      transition: "background 0.15s",
                    }}
                    onMouseOver={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.02)"}
                    onMouseOut={(e) => e.currentTarget.style.background = "transparent"}
                  >
                    <div style={{
                      width: 40, height: 40, borderRadius: "50%", flexShrink: 0,
                      background: `${TX_COLORS[t.type] || "#888"}18`,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: 16, color: TX_COLORS[t.type] || "#888",
                    }}>
                      {TX_ICONS[t.type] || "•"}
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 600, color: "white", marginBottom: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {t.description || TX_LABELS[t.type] || t.type}
                      </div>
                      <div style={{ fontSize: 12, color: "rgba(255,255,255,0.35)" }}>
                        {new Date(t.created_at).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}
                        {" · "}
                        <span style={{ color: t.status === "completed" ? "#22C55E" : t.status === "pending" ? "#F97316" : "#EF4444", fontWeight: 600, textTransform: "capitalize" }}>
                          {t.status}
                        </span>
                      </div>
                    </div>

                    <div style={{ textAlign: "right", flexShrink: 0 }}>
                      <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 15, color: isIn ? "#22C55E" : "#EF4444" }}>
                        {isIn ? "+" : "-"}₦{fmt(t.amount)}
                      </div>
                      {t.cely_amount > 0 && (
                        <div style={{ fontSize: 12, color: "#F0C93A", fontWeight: 600 }}>
                          +{t.cely_amount} $CELY
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

    </div>
  );
}