"use client";

import { useState, useEffect } from "react";
import { useWallet }           from "@solana/wallet-adapter-react";
import { WalletMultiButton }   from "@solana/wallet-adapter-react-ui";
import { useCelyToken }        from "@/lib/solana/useCelyToken";
import { useCelyTransfer }     from "@/lib/solana/useCelyTransfer";
import { createClient }        from "@/lib/supabase/client";
import {
  Wallet, Coins, TrendingUp, Vote, Gift,
  ExternalLink, RefreshCw, CheckCircle,
  AlertCircle, Loader, Copy, ArrowRight,
  Zap, Shield, Users,
} from "lucide-react";

// ─── STAKING TIERS ───────────────────────────────────────────────
const STAKING_TIERS = [
  { label: "Bronze",   min: 1_000,   mult: "×1.05", color: "#CD7F32", lockDays: 30  },
  { label: "Silver",   min: 5_000,   mult: "×1.10", color: "#C0C0C0", lockDays: 60  },
  { label: "Gold",     min: 10_000,  mult: "×1.20", color: "#D4A820", lockDays: 90  },
  { label: "Platinum", min: 50_000,  mult: "×1.30", color: "#8B5CF6", lockDays: 180 },
  { label: "Diamond",  min: 100_000, mult: "×1.40", color: "#60C4E8", lockDays: 365 },
];

// ─── MOCK GOVERNANCE PROPOSALS ───────────────────────────────────
const PROPOSALS = [
  {
    id: "prop-001",
    title: "Increase Standard tier quarterly minimum to ₦45,000",
    description: "Proposal to raise the Standard tier minimum quarterly contribution from ₦40,000 to ₦45,000 to improve sub-community payout quality.",
    votesFor: 1240, votesAgainst: 387, quorum: 2000,
    endDate: "2025-08-15", status: "active",
  },
  {
    id: "prop-002",
    title: "Add USDC as a supported wallet currency",
    description: "Enable USDC deposits and withdrawals natively in the Celeray wallet alongside the existing NGN and USDT support.",
    votesFor: 1890, votesAgainst: 210, quorum: 2000,
    endDate: "2025-07-30", status: "active",
  },
  {
    id: "prop-003",
    title: "Launch Celeray Ambassador Programme Season 1",
    description: "Formal launch of the ambassador programme with 50 slots, structured $CELY rewards, and official university partnerships.",
    votesFor: 2340, votesAgainst: 180, quorum: 2000,
    endDate: "2025-07-20", status: "passed",
  },
];

// ─── HELPERS ─────────────────────────────────────────────────────
function truncate(addr: string) {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}
function explorerUrl(sig: string, type: "tx" | "address" = "tx") {
  return `https://explorer.solana.com/${type}/${sig}?cluster=devnet`;
}

// ─── MAIN PAGE ───────────────────────────────────────────────────
export default function SolanaWalletPage() {
  const { connected, publicKey }            = useWallet();
  const { address, solBalance, celyBalance,
          celyUiBalance, loading, error,
          refreshBalances }                  = useCelyToken();
  const { sending, txSignature, error: txError, sendCely } = useCelyTransfer();
  const supabase                            = createClient();

  const [activeTab,     setActiveTab]     = useState<"overview"|"stake"|"govern"|"gift">("overview");
  const [copied,        setCopied]        = useState(false);
  const [stakeAmount,   setStakeAmount]   = useState("");
  const [stakeTier,     setStakeTier]     = useState(STAKING_TIERS[0]);
  const [stakeLoading,  setStakeLoading]  = useState(false);
  const [stakeSuccess,  setStakeSuccess]  = useState(false);
  const [userVotes,     setUserVotes]     = useState<Record<string, "for"|"against">>({});
  const [voteLoading,   setVoteLoading]   = useState<string | null>(null);
  const [giftRecipient, setGiftRecipient] = useState("");
  const [giftAmount,    setGiftAmount]    = useState("");
  const [giftSuccess,   setGiftSuccess]   = useState(false);
  const [supabaseProfile, setSupabaseProfile] = useState<{ id: string; cely_balance: number; role: string } | null>(null);

  // Save wallet address to Supabase when connected
  useEffect(() => {
    async function saveAddress() {
      if (!address) return;
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: prof } = await supabase
        .from("profiles")
        .select("id, cely_balance, role")
        .eq("id", user.id)
        .single();
      if (prof) setSupabaseProfile(prof);
      // Store solana address on profile
      await supabase.from("profiles").update({ avatar_url: address }).eq("id", user.id);
      // Note: use a dedicated solana_address column in production
    }
    saveAddress();
  }, [address]);

  // ── COPY ADDRESS ──
  function copyAddress() {
    if (!address) return;
    navigator.clipboard.writeText(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  // ── STAKE ──
  async function handleStake() {
    if (!address || !stakeAmount || Number(stakeAmount) <= 0) return;
    setStakeLoading(true);
    // In production: call staking program. For now, record in Supabase.
    await new Promise(r => setTimeout(r, 1500));
    if (supabaseProfile) {
      await supabase.from("transactions").insert({
        user_id:     supabaseProfile.id,
        type:        "cely_earned",
        amount:      0,
        cely_amount: Number(stakeAmount),
        description: `Staked ${stakeAmount} $CELY — ${stakeTier.label} tier (${stakeTier.lockDays} day lock)`,
        status:      "completed",
      });
    }
    setStakeLoading(false);
    setStakeSuccess(true);
    setStakeAmount("");
    setTimeout(() => setStakeSuccess(false), 4000);
  }

  // ── VOTE ──
  async function handleVote(proposalId: string, vote: "for" | "against") {
    if (!address || userVotes[proposalId]) return;
    setVoteLoading(proposalId);
    await new Promise(r => setTimeout(r, 1200));
    // In production: call governance program. For now, record locally.
    setUserVotes(prev => ({ ...prev, [proposalId]: vote }));
    setVoteLoading(null);
  }

  // ── GIFT $CELY ──
  async function handleGift() {
    if (!giftRecipient || !giftAmount || Number(giftAmount) <= 0) return;
    const success = await sendCely(giftRecipient, Number(giftAmount));
    if (success) {
      if (supabaseProfile) {
        await supabase.from("transactions").insert({
          user_id:     supabaseProfile.id,
          type:        "gift_sent",
          amount:      0,
          cely_amount: Number(giftAmount),
          description: `Gifted ${giftAmount} $CELY to ${truncate(giftRecipient)}`,
          status:      "completed",
        });
      }
      setGiftSuccess(true);
      setGiftAmount("");
      setGiftRecipient("");
      setTimeout(() => setGiftSuccess(false), 5000);
    }
  }

  const TAB = (id: typeof activeTab, Icon: React.ElementType, label: string) => (
    <button
      onClick={() => setActiveTab(id)}
      style={{
        display: "flex", alignItems: "center", gap: 8,
        padding: "10px 18px", borderRadius: 10, border: "none", cursor: "pointer",
        fontFamily: "DM Sans, sans-serif", fontSize: 13, fontWeight: 600,
        background: activeTab === id ? "rgba(212,168,32,0.12)" : "transparent",
        color:      activeTab === id ? "#F0C93A" : "rgba(255,255,255,0.45)",
        outline:    activeTab === id ? "1px solid rgba(212,168,32,0.2)" : "1px solid transparent",
        transition: "all 0.2s",
      }}
    >
      <Icon size={15} strokeWidth={2} />
      {label}
    </button>
  );

  const INPUT: React.CSSProperties = {
    width: "100%", padding: "13px 16px",
    background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
    borderRadius: 12, fontSize: 15, color: "white", outline: "none",
    fontFamily: "DM Sans, sans-serif",
  };

  return (
    <div style={{ color: "white", fontFamily: "DM Sans, sans-serif" }}>

      {/* Override wallet adapter button styles */}
      <style>{`
        .wallet-adapter-button {
          background: linear-gradient(135deg, #D4A820, #F0C93A) !important;
          color: #050D18 !important;
          font-family: Syne, sans-serif !important;
          font-weight: 800 !important;
          border-radius: 12px !important;
          font-size: 15px !important;
          padding: 12px 24px !important;
          height: auto !important;
        }
        .wallet-adapter-button:hover {
          background: linear-gradient(135deg, #F0C93A, #D4A820) !important;
          transform: translateY(-2px);
          box-shadow: 0 8px 24px rgba(212,168,32,0.35) !important;
        }
        .wallet-adapter-modal-wrapper {
          background: #0A1628 !important;
          border: 1px solid rgba(255,255,255,0.1) !important;
          border-radius: 20px !important;
        }
        .wallet-adapter-modal-title { color: white !important; }
        .wallet-adapter-modal-list-item:hover { background: rgba(212,168,32,0.08) !important; }
      `}</style>

      {/* HEADER */}
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: "clamp(22px,4vw,32px)", color: "white", marginBottom: 6 }}>
          <span style={{ background: "linear-gradient(135deg,#D4A820,#F0C93A)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>
            Solana
          </span>{" "}
          Wallet & $CELY
        </h1>
        <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 14 }}>
          Connect your Solana wallet to access on-chain $CELY, staking, governance, and gifting.
        </p>
      </div>

      {/* ── NOT CONNECTED ── */}
      {!connected && (
        <div style={{
          background: "linear-gradient(135deg,#0A1628,#0F2040)",
          border: "1px solid rgba(212,168,32,0.15)", borderRadius: 20,
          padding: "60px 40px", textAlign: "center",
        }}>
          <div style={{ width: 72, height: 72, borderRadius: "50%", background: "rgba(212,168,32,0.1)", border: "1px solid rgba(212,168,32,0.2)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 20px" }}>
            <Wallet size={32} color="#D4A820" strokeWidth={1.5} />
          </div>
          <h2 style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 24, color: "white", marginBottom: 10 }}>
            Connect your Solana wallet
          </h2>
          <p style={{ color: "rgba(255,255,255,0.5)", fontSize: 15, maxWidth: 400, margin: "0 auto 32px", lineHeight: 1.7 }}>
            Connect Phantom, Solflare, or Backpack to see your on-chain $CELY balance, stake tokens, participate in governance, and gift $CELY to other members.
          </p>

          <div style={{ display: "flex", justifyContent: "center", marginBottom: 32 }}>
            <WalletMultiButton />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12, maxWidth: 600, margin: "0 auto" }}>
            {[
              { icon: Coins,      color: "#D4A820", label: "View $CELY balance",      desc: "Real on-chain balance from devnet" },
              { icon: TrendingUp, color: "#22C55E", label: "Stake for multiplier",    desc: "Boost your birthday payout" },
              { icon: Vote,       color: "#8B5CF6", label: "Governance voting",       desc: "Vote on platform proposals" },
              { icon: Gift,       color: "#F97316", label: "Gift $CELY on-chain",    desc: "Real SPL token transfers" },
            ].map(f => (
              <div key={f.label} style={{ padding: "16px 14px", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)", borderRadius: 14 }}>
                <f.icon size={22} color={f.color} strokeWidth={1.8} style={{ marginBottom: 8 }} />
                <div style={{ fontSize: 12, fontWeight: 700, color: "white", marginBottom: 3 }}>{f.label}</div>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)" }}>{f.desc}</div>
              </div>
            ))}
          </div>

          <div style={{ marginTop: 28, padding: "12px 20px", background: "rgba(26,143,191,0.08)", border: "1px solid rgba(26,143,191,0.15)", borderRadius: 12, display: "inline-flex", alignItems: "center", gap: 8 }}>
            <Zap size={14} color="#60C4E8" />
            <span style={{ fontSize: 12, color: "#60C4E8" }}>Currently on Solana Devnet — all transactions are free test transactions</span>
          </div>
        </div>
      )}

      {/* ── CONNECTED ── */}
      {connected && address && (
        <>
          {/* Wallet address bar */}
          <div style={{
            background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)",
            borderRadius: 14, padding: "14px 20px", marginBottom: 20,
            display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12,
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div style={{ width: 10, height: 10, borderRadius: "50%", background: "#22C55E", boxShadow: "0 0 8px #22C55E88" }} />
              <div>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 2 }}>Connected Wallet</div>
                <div style={{ fontSize: 14, fontWeight: 600, color: "white", fontFamily: "monospace" }}>{truncate(address)}</div>
              </div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                onClick={copyAddress}
                style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 14px", borderRadius: 9, border: "none", cursor: "pointer", background: "rgba(255,255,255,0.06)", color: copied ? "#22C55E" : "rgba(255,255,255,0.6)", fontSize: 12, fontWeight: 600 }}
              >
                {copied ? <CheckCircle size={13} /> : <Copy size={13} />}
                {copied ? "Copied!" : "Copy"}
              </button>
              <a
                href={explorerUrl(address, "address")}
                target="_blank" rel="noopener noreferrer"
                style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 14px", borderRadius: 9, background: "rgba(255,255,255,0.06)", color: "rgba(255,255,255,0.6)", fontSize: 12, fontWeight: 600, textDecoration: "none" }}
              >
                <ExternalLink size={13} />
                Explorer
              </a>
              <button
                onClick={refreshBalances}
                style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 14px", borderRadius: 9, border: "none", cursor: "pointer", background: "rgba(255,255,255,0.06)", color: "rgba(255,255,255,0.6)", fontSize: 12, fontWeight: 600 }}
              >
                <RefreshCw size={13} style={{ animation: loading ? "spin 1s linear infinite" : "none" }} />
                Refresh
              </button>
              <WalletMultiButton style={{ padding: "7px 14px", fontSize: 12, height: "auto", borderRadius: 9 }} />
            </div>
          </div>

          {/* Balance cards */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14, marginBottom: 24 }}>
            {[
              { Icon: Coins,      color: "#D4A820", label: "$CELY Balance (on-chain)", val: celyUiBalance,                  sub: "Devnet SPL Token" },
              { Icon: Zap,        color: "#9945FF", label: "SOL Balance",              val: `${solBalance.toFixed(4)} SOL`, sub: "Devnet — free from faucet" },
              { Icon: Coins,      color: "#22C55E", label: "$CELY Balance (testnet ledger)", val: (supabaseProfile?.cely_balance || 0).toLocaleString(), sub: "Converts 1:1 at TGE" },
              { Icon: TrendingUp, color: "#8B5CF6", label: "Payout Multiplier",        val: { newcomer:"×1.00",contributor:"×1.05",reliable:"×1.10",champion:"×1.20",legend:"×1.40" }[supabaseProfile?.role || "newcomer"] || "×1.00", sub: "Based on role + staking" },
            ].map(s => (
              <div key={s.label} style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "18px" }}>
                <s.Icon size={20} color={s.color} strokeWidth={1.8} style={{ marginBottom: 10 }} />
                <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 22, color: s.color, marginBottom: 3 }}>
                  {loading ? <Loader size={18} style={{ animation: "spin 1s linear infinite" }} /> : s.val}
                </div>
                <div style={{ fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,0.6)", marginBottom: 2 }}>{s.label}</div>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.3)" }}>{s.sub}</div>
              </div>
            ))}
          </div>

          {error && (
            <div style={{ marginBottom: 16, padding: "12px 16px", background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.2)", borderRadius: 10, fontSize: 13, color: "#FCA5A5", display: "flex", gap: 8, alignItems: "center" }}>
              <AlertCircle size={15} />
              {error}
            </div>
          )}

          {/* Tabs */}
          <div style={{ display: "flex", gap: 4, marginBottom: 24, background: "rgba(255,255,255,0.02)", padding: 4, borderRadius: 14, width: "fit-content", flexWrap: "wrap" }}>
            {TAB("overview", Wallet,     "Overview"  )}
            {TAB("stake",    TrendingUp, "Staking"   )}
            {TAB("govern",   Vote,       "Governance")}
            {TAB("gift",     Gift,       "Gift $CELY")}
          </div>

          {/* ── OVERVIEW TAB ── */}
          {activeTab === "overview" && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>

              {/* Network info */}
              <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "22px" }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 16 }}>
                  Network Information
                </div>
                {[
                  { label: "Network",       val: "Solana Devnet",     color: "#22C55E" },
                  { label: "Token",         val: "$CELY (SPL)",       color: "#D4A820" },
                  { label: "Standard",      val: "SPL Token",         color: "white"   },
                  { label: "Decimals",      val: "6",                 color: "white"   },
                  { label: "TGE Network",   val: "Solana Mainnet",    color: "white"   },
                  { label: "DEX at TGE",    val: "Raydium",           color: "white"   },
                  { label: "CEX at TGE",    val: "Yellow Card / Luno",color: "white"   },
                ].map(r => (
                  <div key={r.label} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid rgba(255,255,255,0.05)", fontSize: 13 }}>
                    <span style={{ color: "rgba(255,255,255,0.45)" }}>{r.label}</span>
                    <span style={{ color: r.color, fontWeight: 600 }}>{r.val}</span>
                  </div>
                ))}
              </div>

              {/* How $CELY works */}
              <div style={{ background: "rgba(212,168,32,0.04)", border: "1px solid rgba(212,168,32,0.12)", borderRadius: 16, padding: "22px" }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#D4A820", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 16 }}>
                  $CELY Utility — All Active on Devnet
                </div>
                {[
                  { Icon: TrendingUp, color: "#22C55E", title: "Reputation Staking",   desc: "Stake $CELY to boost your birthday payout multiplier beyond your role level" },
                  { Icon: Gift,       color: "#F97316", title: "On-Chain Gifting",     desc: "Send $CELY directly to any Solana wallet as a birthday gift — real SPL transfers" },
                  { Icon: Vote,       color: "#8B5CF6", title: "Governance Voting",    desc: "Vote on platform proposals proportional to your $CELY holdings" },
                  { Icon: Shield,     color: "#1A8FBF", title: "Pro Subscription",     desc: "Pay for Celeray Pro at 20% discount when paying in $CELY" },
                  { Icon: Users,      color: "#D4A820", title: "Community Creation",   desc: "Stake $CELY to create a user-generated sub-community" },
                ].map(u => (
                  <div key={u.title} style={{ display: "flex", gap: 12, padding: "10px 0", borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                    <u.Icon size={16} color={u.color} strokeWidth={2} style={{ flexShrink: 0, marginTop: 2 }} />
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: "white", marginBottom: 2 }}>{u.title}</div>
                      <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", lineHeight: 1.5 }}>{u.desc}</div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Get devnet $CELY */}
              <div style={{ background: "rgba(153,69,255,0.04)", border: "1px solid rgba(153,69,255,0.15)", borderRadius: 16, padding: "22px" }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#9945FF", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 16 }}>
                  Get Devnet $CELY & SOL
                </div>
                <p style={{ fontSize: 13, color: "rgba(255,255,255,0.55)", lineHeight: 1.7, marginBottom: 16 }}>
                  You need devnet SOL to pay for transaction fees, and devnet $CELY to test staking and gifting features. Both are free.
                </p>
                {[
                  {
                    step: "01",
                    title: "Get free devnet SOL",
                    body: "Go to faucet.solana.com, paste your wallet address, and request 2 SOL. This covers thousands of transactions.",
                    link: "https://faucet.solana.com",
                    linkLabel: "Open faucet →",
                  },
                  {
                    step: "02",
                    title: "Request devnet $CELY",
                    body: "Message the Celeray team in Discord with your wallet address. We'll airdrop test $CELY directly to your wallet.",
                    link: "#",
                    linkLabel: "Open Discord →",
                  },
                ].map(s => (
                  <div key={s.step} style={{ padding: "14px", background: "rgba(255,255,255,0.03)", borderRadius: 12, marginBottom: 10 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                      <span style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 14, color: "#9945FF" }}>{s.step}</span>
                      <span style={{ fontSize: 13, fontWeight: 700, color: "white" }}>{s.title}</span>
                    </div>
                    <p style={{ fontSize: 12, color: "rgba(255,255,255,0.45)", lineHeight: 1.6, marginBottom: 8 }}>{s.body}</p>
                    <a href={s.link} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12, color: "#9945FF", fontWeight: 700, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 4 }}>
                      {s.linkLabel} <ExternalLink size={11} />
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── STAKING TAB ── */}
          {activeTab === "stake" && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>

              <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "24px" }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: "white", marginBottom: 6 }}>Stake $CELY</div>
                <p style={{ fontSize: 13, color: "rgba(255,255,255,0.45)", lineHeight: 1.7, marginBottom: 20 }}>
                  Staking $CELY increases your birthday payout multiplier beyond what your role alone provides. Higher stakes, longer locks, bigger multipliers.
                </p>

                {stakeSuccess && (
                  <div style={{ marginBottom: 16, padding: "12px 16px", background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.25)", borderRadius: 10, fontSize: 13, color: "#86EFAC", display: "flex", gap: 8, alignItems: "center" }}>
                    <CheckCircle size={15} />
                    Stake recorded! Multiplier boost active.
                  </div>
                )}

                {/* Tier selector */}
                <div style={{ marginBottom: 16 }}>
                  <label style={{ fontSize: 12, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", display: "block", marginBottom: 10 }}>
                    Select staking tier
                  </label>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {STAKING_TIERS.map(t => (
                      <button
                        key={t.label}
                        onClick={() => setStakeTier(t)}
                        style={{
                          display: "flex", justifyContent: "space-between", alignItems: "center",
                          padding: "12px 14px", borderRadius: 12, border: "none", cursor: "pointer",
                          textAlign: "left", transition: "all 0.2s",
                          background: stakeTier.label === t.label ? `${t.color}18` : "rgba(255,255,255,0.03)",
                          outline: `2px solid ${stakeTier.label === t.label ? t.color : "rgba(255,255,255,0.06)"}`,
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <div style={{ width: 10, height: 10, borderRadius: "50%", background: t.color }} />
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 700, color: stakeTier.label === t.label ? t.color : "white" }}>{t.label}</div>
                            <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)" }}>Min {t.min.toLocaleString()} $CELY · {t.lockDays} day lock</div>
                          </div>
                        </div>
                        <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 16, color: t.color }}>{t.mult}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Amount input */}
                <div style={{ marginBottom: 16 }}>
                  <label style={{ fontSize: 12, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", display: "block", marginBottom: 8 }}>
                    Amount to stake
                  </label>
                  <div style={{ position: "relative" }}>
                    <input
                      style={{ ...INPUT, paddingRight: 80 }}
                      type="number"
                      placeholder={stakeTier.min.toLocaleString()}
                      value={stakeAmount}
                      onChange={e => setStakeAmount(e.target.value)}
                    />
                    <span style={{ position: "absolute", right: 14, top: "50%", transform: "translateY(-50%)", fontSize: 12, color: "#D4A820", fontWeight: 700 }}>
                      $CELY
                    </span>
                  </div>
                  {stakeAmount && Number(stakeAmount) < stakeTier.min && (
                    <div style={{ fontSize: 12, color: "#EF4444", marginTop: 4 }}>
                      Minimum for {stakeTier.label} is {stakeTier.min.toLocaleString()} $CELY
                    </div>
                  )}
                </div>

                {/* Summary */}
                {stakeAmount && Number(stakeAmount) >= stakeTier.min && (
                  <div style={{ background: "rgba(212,168,32,0.06)", border: "1px solid rgba(212,168,32,0.15)", borderRadius: 12, padding: "14px 16px", marginBottom: 16 }}>
                    {[
                      { label: "Staking",       val: `${Number(stakeAmount).toLocaleString()} $CELY` },
                      { label: "Tier",           val: stakeTier.label },
                      { label: "Lock period",    val: `${stakeTier.lockDays} days` },
                      { label: "Multiplier",     val: stakeTier.mult },
                    ].map(r => (
                      <div key={r.label} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 5 }}>
                        <span style={{ color: "rgba(255,255,255,0.45)" }}>{r.label}</span>
                        <span style={{ color: "white", fontWeight: 600 }}>{r.val}</span>
                      </div>
                    ))}
                  </div>
                )}

                <button
                  onClick={handleStake}
                  disabled={stakeLoading || !stakeAmount || Number(stakeAmount) < stakeTier.min}
                  style={{
                    width: "100%", padding: "13px", borderRadius: 12, border: "none",
                    background: stakeAmount && Number(stakeAmount) >= stakeTier.min
                      ? "linear-gradient(135deg,#D4A820,#F0C93A)" : "rgba(255,255,255,0.06)",
                    color: stakeAmount && Number(stakeAmount) >= stakeTier.min ? "#050D18" : "rgba(255,255,255,0.3)",
                    fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 15,
                    cursor: stakeLoading ? "not-allowed" : "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                  }}
                >
                  {stakeLoading
                    ? <><Loader size={16} style={{ animation: "spin 1s linear infinite" }} /> Staking…</>
                    : `Stake ${stakeTier.mult} → Lock for ${stakeTier.lockDays} days`}
                </button>

                <p style={{ textAlign: "center", fontSize: 11, color: "rgba(255,255,255,0.25)", marginTop: 12, lineHeight: 1.6 }}>
                  On-chain staking program activates at mainnet launch. Devnet stakes are recorded in your profile and applied immediately.
                </p>
              </div>

              {/* Active stakes */}
              <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "24px" }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: "white", marginBottom: 16 }}>Your Active Stakes</div>
                <div style={{ textAlign: "center", padding: "40px 20px" }}>
                  <TrendingUp size={40} color="rgba(255,255,255,0.1)" strokeWidth={1} style={{ marginBottom: 12 }} />
                  <div style={{ fontSize: 14, color: "rgba(255,255,255,0.3)", marginBottom: 6 }}>No active stakes yet</div>
                  <div style={{ fontSize: 12, color: "rgba(255,255,255,0.2)", lineHeight: 1.6 }}>
                    Stake $CELY to boost your birthday payout multiplier and earn enhanced rewards.
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── GOVERNANCE TAB ── */}
          {activeTab === "govern" && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: "white", marginBottom: 2 }}>Active Proposals</div>
                  <div style={{ fontSize: 13, color: "rgba(255,255,255,0.4)" }}>
                    Your vote weight = your $CELY balance · Legend role = ×2 weight
                  </div>
                </div>
                <div style={{ padding: "8px 14px", background: "rgba(139,92,246,0.1)", border: "1px solid rgba(139,92,246,0.2)", borderRadius: 10, fontSize: 12, color: "#A78BFA", fontWeight: 600 }}>
                  Your voting power: {celyUiBalance} $CELY
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                {PROPOSALS.map(p => {
                  const totalVotes  = p.votesFor + p.votesAgainst;
                  const forPct      = totalVotes > 0 ? Math.round((p.votesFor  / totalVotes) * 100) : 0;
                  const againstPct  = totalVotes > 0 ? Math.round((p.votesAgainst / totalVotes) * 100) : 0;
                  const quorumPct   = Math.min(Math.round((totalVotes / p.quorum) * 100), 100);
                  const userVote    = userVotes[p.id];
                  const isLoading   = voteLoading === p.id;
                  const isPassed    = p.status === "passed";

                  return (
                    <div key={p.id} style={{
                      background: "rgba(255,255,255,0.03)", border: `1px solid ${isPassed ? "rgba(34,197,94,0.2)" : "rgba(255,255,255,0.07)"}`,
                      borderRadius: 16, padding: "22px",
                    }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, marginBottom: 12 }}>
                        <div style={{ flex: 1 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                            <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 10px", borderRadius: 99,
                              background: isPassed ? "rgba(34,197,94,0.12)" : "rgba(139,92,246,0.12)",
                              color: isPassed ? "#22C55E" : "#A78BFA",
                              border: `1px solid ${isPassed ? "rgba(34,197,94,0.25)" : "rgba(139,92,246,0.25)"}` }}>
                              {isPassed ? "✓ Passed" : "● Active"}
                            </span>
                            <span style={{ fontSize: 11, color: "rgba(255,255,255,0.3)" }}>Ends {p.endDate}</span>
                          </div>
                          <div style={{ fontSize: 15, fontWeight: 700, color: "white", marginBottom: 6 }}>{p.title}</div>
                          <div style={{ fontSize: 13, color: "rgba(255,255,255,0.5)", lineHeight: 1.6 }}>{p.description}</div>
                        </div>
                      </div>

                      {/* Vote bars */}
                      <div style={{ marginBottom: 16 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 6 }}>
                          <span style={{ color: "#22C55E", fontWeight: 700 }}>For {forPct}% ({p.votesFor.toLocaleString()})</span>
                          <span style={{ color: "#EF4444", fontWeight: 700 }}>Against {againstPct}% ({p.votesAgainst.toLocaleString()})</span>
                        </div>
                        <div style={{ height: 8, background: "rgba(255,255,255,0.06)", borderRadius: 99, overflow: "hidden" }}>
                          <div style={{ height: "100%", width: `${forPct}%`, background: "linear-gradient(90deg,#22C55E88,#22C55E)", borderRadius: 99 }} />
                        </div>
                        <div style={{ marginTop: 8 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, marginBottom: 4 }}>
                            <span style={{ color: "rgba(255,255,255,0.4)" }}>Quorum progress</span>
                            <span style={{ color: quorumPct >= 100 ? "#22C55E" : "rgba(255,255,255,0.4)", fontWeight: 600 }}>
                              {totalVotes.toLocaleString()} / {p.quorum.toLocaleString()} votes
                            </span>
                          </div>
                          <div style={{ height: 4, background: "rgba(255,255,255,0.06)", borderRadius: 99, overflow: "hidden" }}>
                            <div style={{ height: "100%", width: `${quorumPct}%`, background: "linear-gradient(90deg,#8B5CF688,#8B5CF6)", borderRadius: 99 }} />
                          </div>
                        </div>
                      </div>

                      {/* Vote buttons */}
                      {!isPassed && (
                        <div style={{ display: "flex", gap: 10 }}>
                          <button
                            onClick={() => handleVote(p.id, "for")}
                            disabled={!!userVote || isLoading}
                            style={{
                              flex: 1, padding: "10px", borderRadius: 10, border: "none", cursor: userVote ? "default" : "pointer",
                              display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
                              background: userVote === "for" ? "rgba(34,197,94,0.15)" : "rgba(34,197,94,0.08)",
                              outline: `1px solid ${userVote === "for" ? "rgba(34,197,94,0.4)" : "rgba(34,197,94,0.15)"}`,
                              color: "#22C55E", fontSize: 13, fontWeight: 700, transition: "all 0.2s",
                              opacity: userVote && userVote !== "for" ? 0.4 : 1,
                            }}
                          >
                            {isLoading ? <Loader size={14} style={{ animation: "spin 1s linear infinite" }} /> : <CheckCircle size={14} />}
                            {userVote === "for" ? "Voted For" : "Vote For"}
                          </button>
                          <button
                            onClick={() => handleVote(p.id, "against")}
                            disabled={!!userVote || isLoading}
                            style={{
                              flex: 1, padding: "10px", borderRadius: 10, border: "none", cursor: userVote ? "default" : "pointer",
                              display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
                              background: userVote === "against" ? "rgba(239,68,68,0.15)" : "rgba(239,68,68,0.06)",
                              outline: `1px solid ${userVote === "against" ? "rgba(239,68,68,0.4)" : "rgba(239,68,68,0.12)"}`,
                              color: "#EF4444", fontSize: 13, fontWeight: 700, transition: "all 0.2s",
                              opacity: userVote && userVote !== "against" ? 0.4 : 1,
                            }}
                          >
                            <AlertCircle size={14} />
                            {userVote === "against" ? "Voted Against" : "Vote Against"}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── GIFT $CELY TAB ── */}
          {activeTab === "gift" && (
            <div style={{ maxWidth: 540 }}>
              <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "28px" }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: "white", marginBottom: 6 }}>Gift $CELY On-Chain</div>
                <p style={{ fontSize: 13, color: "rgba(255,255,255,0.45)", lineHeight: 1.7, marginBottom: 24 }}>
                  Send real devnet $CELY directly to any Solana wallet address. This is a genuine SPL token transfer — the recipient receives tokens in their wallet immediately.
                </p>

                {giftSuccess && (
                  <div style={{ marginBottom: 20, padding: "14px 16px", background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.25)", borderRadius: 10, fontSize: 13, color: "#86EFAC", display: "flex", gap: 10, alignItems: "flex-start" }}>
                    <CheckCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                    <div>
                      <div style={{ fontWeight: 700, marginBottom: 3 }}>$CELY sent successfully!</div>
                      {txSignature && (
                        <a
                          href={explorerUrl(txSignature)}
                          target="_blank" rel="noopener noreferrer"
                          style={{ color: "#86EFAC", fontSize: 12, display: "inline-flex", alignItems: "center", gap: 4 }}
                        >
                          View on Solana Explorer <ExternalLink size={11} />
                        </a>
                      )}
                    </div>
                  </div>
                )}

                {txError && (
                  <div style={{ marginBottom: 16, padding: "12px 16px", background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.2)", borderRadius: 10, fontSize: 13, color: "#FCA5A5", display: "flex", gap: 8, alignItems: "center" }}>
                    <AlertCircle size={15} />
                    {txError}
                  </div>
                )}

                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", display: "block", marginBottom: 8 }}>
                      Recipient Solana address
                    </label>
                    <input
                      style={INPUT}
                      type="text"
                      placeholder="Enter Solana wallet address (44 characters)"
                      value={giftRecipient}
                      onChange={e => setGiftRecipient(e.target.value)}
                    />
                    {giftRecipient && giftRecipient.length > 0 && giftRecipient.length < 32 && (
                      <div style={{ fontSize: 12, color: "#EF4444", marginTop: 4 }}>Not a valid Solana address</div>
                    )}
                  </div>

                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", display: "block", marginBottom: 8 }}>
                      Amount ($CELY)
                    </label>
                    <div style={{ position: "relative" }}>
                      <input
                        style={{ ...INPUT, paddingRight: 80 }}
                        type="number"
                        placeholder="0.00"
                        value={giftAmount}
                        onChange={e => setGiftAmount(e.target.value)}
                      />
                      <span style={{ position: "absolute", right: 14, top: "50%", transform: "translateY(-50%)", fontSize: 12, color: "#D4A820", fontWeight: 700 }}>$CELY</span>
                    </div>
                    {/* Quick amounts */}
                    <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                      {[100, 500, 1000, 5000].map(n => (
                        <button
                          key={n}
                          onClick={() => setGiftAmount(n.toString())}
                          style={{
                            padding: "4px 12px", borderRadius: 8, border: "none", cursor: "pointer", fontSize: 12, fontWeight: 600,
                            background: giftAmount === n.toString() ? "rgba(212,168,32,0.15)" : "rgba(255,255,255,0.04)",
                            color:      giftAmount === n.toString() ? "#F0C93A" : "rgba(255,255,255,0.4)",
                            outline:    giftAmount === n.toString() ? "1px solid rgba(212,168,32,0.3)" : "1px solid rgba(255,255,255,0.07)",
                          }}
                        >
                          {n.toLocaleString()}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Summary */}
                  {giftAmount && giftRecipient && Number(giftAmount) > 0 && giftRecipient.length >= 32 && (
                    <div style={{ background: "rgba(212,168,32,0.06)", border: "1px solid rgba(212,168,32,0.15)", borderRadius: 12, padding: "14px 16px" }}>
                      {[
                        { label: "Sending",     val: `${Number(giftAmount).toLocaleString()} $CELY` },
                        { label: "To",          val: truncate(giftRecipient) },
                        { label: "Network",     val: "Solana Devnet" },
                        { label: "Network fee", val: "~0.000005 SOL (free on devnet)" },
                        { label: "Type",        val: "Real SPL Token Transfer" },
                      ].map(r => (
                        <div key={r.label} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 5 }}>
                          <span style={{ color: "rgba(255,255,255,0.45)" }}>{r.label}</span>
                          <span style={{ color: "white", fontWeight: 600 }}>{r.val}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    onClick={handleGift}
                    disabled={sending || !giftAmount || !giftRecipient || Number(giftAmount) <= 0 || giftRecipient.length < 32}
                    style={{
                      width: "100%", padding: "14px", borderRadius: 12, border: "none",
                      background: giftAmount && giftRecipient && Number(giftAmount) > 0 && giftRecipient.length >= 32
                        ? "linear-gradient(135deg,#D4A820,#F0C93A)" : "rgba(255,255,255,0.06)",
                      color: giftAmount && giftRecipient && Number(giftAmount) > 0 && giftRecipient.length >= 32 ? "#050D18" : "rgba(255,255,255,0.3)",
                      fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 15,
                      cursor: sending ? "not-allowed" : "pointer",
                      display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                    }}
                  >
                    {sending
                      ? <><Loader size={16} style={{ animation: "spin 1s linear infinite" }} /> Confirm in Phantom…</>
                      : <><Gift size={16} /> Send {giftAmount ? `${Number(giftAmount).toLocaleString()} $CELY` : "$CELY"} On-Chain</>}
                  </button>

                  <p style={{ textAlign: "center", fontSize: 12, color: "rgba(255,255,255,0.25)", lineHeight: 1.6 }}>
                    Phantom will ask you to approve this transaction. Once approved, tokens transfer immediately on-chain. This action cannot be reversed.
                  </p>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Spin animation */}
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}