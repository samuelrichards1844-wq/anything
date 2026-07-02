"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getCachedProfile } from "@/lib/profile-cache";
import Link from "next/link";
import {
  Gift, User, CheckCircle, AlertCircle,
  Search, Cake, Calendar, ShieldCheck, AlertTriangle, CheckCircle2, MapPin, Copy, Check as CheckIcon,
} from "lucide-react";
import { Spinner } from "@/components/loading/Spinner";
import TwoTonePage from "@/components/layout/TwoTonePage";
import BirthdayProgressBar from "@/components/BirthdayProgressBar";
import RoleBadge from "@/components/RoleBadge";
import AIWishButton from "@/components/ai/AIWishButton";

type Recipient = {
  id: string;
  full_name: string;
  username?: string;
  tier: string;
  role: string;
  wallet_address?: string;
  date_of_birth?: string;
  community_id?: string;
  is_verified: boolean;
  account_health?: number;
  avatar_url?: string;
  location?: string;
};

type SearchResult = {
  same_community: boolean;
  verified: boolean;
  profile: Recipient;
} | null;

const CURRENCIES = [
  { id: "ngn",  label: "NGN",   symbol: "₦",    color: "#22C55E" },
  { id: "cely", label: "$CELY", symbol: "CELY", color: "#D4A820" },
  { id: "usdt", label: "USDT",  symbol: "$",    color: "#26A17B" },
];

const ROLE_COLORS: Record<string, string> = {
  newcomer: "#888888", contributor: "#1A8FBF",
  reliable: "#22C55E", champion: "#D4A820", odogwu: "#8B5CF6",
};

function daysUntil(dob?: string): number | null {
  if (!dob) return null;
  const today = new Date();
  const b = new Date(dob);
  const next = new Date(today.getFullYear(), b.getMonth(), b.getDate());
  if (next <= today) next.setFullYear(today.getFullYear() + 1);
  return Math.ceil((next.getTime() - today.getTime()) / 86400000);
}

function birthdayDate(dob: string) {
  return new Date(dob).toLocaleDateString("en-NG", { day: "numeric", month: "long" });
}

function maskWallet(addr?: string) {
  if (!addr || addr.length < 8) return addr || "—";
  return addr.slice(0, 6) + "****" + addr.slice(-4);
}

export default function ContributePage() {
  const searchParams = useSearchParams();
  const sb           = createClient();

  const [me,           setMe]           = useState<any>(null);
  const [username,     setUsername]     = useState("");
  const [searchResult, setSearchResult] = useState<SearchResult>(null);
  const [recipient,    setRecipient]    = useState<Recipient | null>(null);
  const [sameCommunity, setSameCommunity] = useState(false);

  // Cross-community wallet verification
  const [walletInput,  setWalletInput]  = useState("");
  const [verifying,    setVerifying]    = useState(false);
  const [verifyErr,    setVerifyErr]    = useState("");
  const [verified,     setVerified]     = useState(false);
  const [walletCopied, setWalletCopied] = useState(false);

  // Search state
  const [searching,    setSearching]    = useState(false);
  const [searchErr,    setSearchErr]    = useState("");
  const debounceRef    = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Form state
  const [amount,       setAmount]       = useState("");
  const [message,      setMessage]      = useState("");
  const [currency,     setCurrency]     = useState("ngn");
  const [submitting,   setSubmitting]   = useState(false);
  const [success,      setSuccess]      = useState(false);
  const [error,        setError]        = useState("");
  const [txResult,     setTxResult]     = useState<{ transaction_id?: string; total_charged?: number; surcharge?: number } | null>(null);
  const [communityName,      setCommunityName]      = useState<string>("");
  const [minContrib,         setMinContrib]         = useState<number>(1000);
  const [pendingMembers,     setPendingMembers]     = useState<Recipient[]>([]);
  const [pendingLoading,     setPendingLoading]     = useState(false);
  const [contributionCounts, setContributionCounts] = useState<Record<string, number>>({});
  const [repeatConfirmed,    setRepeatConfirmed]    = useState(false);

  const amountRef      = useRef<HTMLInputElement>(null);
  const preId          = searchParams.get("recipient_id");
  const filterParam    = searchParams.get("filter");
  const isPendingFilter = filterParam === "pending";

  useEffect(() => {
    async function load() {
      const { data: { user } } = await sb.auth.getUser();
      if (!user) return;

      // CRITICAL — profile first
      const data = await getCachedProfile(sb, user.id);
      if (data) setMe(data);

      // SECONDARY — sub_communities and contribution history run in parallel
      const startOfYear = `${new Date().getFullYear()}-01-01`;
      const [commRes, contribRes] = await Promise.all([
        data?.community_id
          ? sb.from("sub_communities").select("name, min_contribution_amount").eq("id", data.community_id).single()
          : Promise.resolve({ data: null }),
        sb.from("scheduled_contributions")
          .select("recipient_id")
          .eq("contributor_id", user.id)
          .eq("status", "paid")
          .gte("due_date", startOfYear),
      ]);

      if (commRes.data?.min_contribution_amount) setMinContrib(Number(commRes.data.min_contribution_amount));
      if (commRes.data?.name) setCommunityName(commRes.data.name);
      const myContribs = contribRes.data;
      const counts: Record<string, number> = {};
      (myContribs || []).forEach((c: any) => {
        counts[c.recipient_id] = (counts[c.recipient_id] || 0) + 1;
      });
      setContributionCounts(counts);

      // Pre-fill from birthday page navigation
      if (preId) {
        const { data: rec } = await sb
          .from("profiles")
          .select("id, full_name, username, tier, role, wallet_address, date_of_birth, community_id, is_verified, account_health, avatar_url, location")
          .eq("id", preId)
          .single();
        if (rec && data) {
          const same = rec.community_id === data.community_id && !!data.community_id;
          setRecipient(rec as Recipient);
          setSameCommunity(same);
          setVerified(same); // same-community needs no extra verification
          setUsername(rec.username || "");
          setTimeout(() => amountRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 300);
        }
      }

      // Load pending contributions when ?filter=pending
      if (filterParam === "pending" && data?.community_id) {
        setPendingLoading(true);
        const now = new Date();
        const { data: commMembers } = await sb
          .from("profiles")
          .select("id, full_name, username, tier, role, wallet_address, date_of_birth, community_id, is_verified, account_health, avatar_url, location")
          .eq("community_id", data.community_id)
          .not("date_of_birth", "is", null)
          .neq("id", user.id);
        if (commMembers) {
          const thisMonthBdays = (commMembers as Recipient[]).filter(m => {
            const dob = new Date(m.date_of_birth!);
            return dob.getMonth() === now.getMonth();
          });
          if (thisMonthBdays.length > 0) {
            const recipientIds = thisMonthBdays.map(m => m.id);
            const { data: paidContribs } = await sb
              .from("scheduled_contributions")
              .select("recipient_id")
              .eq("contributor_id", user.id)
              .eq("status", "paid")
              .in("recipient_id", recipientIds)
              .gte("due_date", `${now.getFullYear()}-01-01`);
            const paidIds = new Set((paidContribs || []).map((c: any) => c.recipient_id));
            setPendingMembers(thisMonthBdays.filter(m => !paidIds.has(m.id)));
          }
        }
        setPendingLoading(false);
      }
    }
    load();
  }, []);

  // Debounced auto-search on 3+ chars
  useEffect(() => {
    if (preId) return; // don't auto-search when pre-filled
    if (username.length < 3) {
      setSearchResult(null);
      setSearchErr("");
      return;
    }
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => runSearch(username), 400);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [username]);

  async function runSearch(q: string) {
    setSearching(true);
    setSearchErr("");
    setRecipient(null);
    setSameCommunity(false);
    setVerified(false);
    setVerifyErr("");
    setWalletInput("");

    const res = await fetch(`/api/search/user?username=${encodeURIComponent(q.trim().replace("@", ""))}`);
    const data = await res.json();
    setSearching(false);

    if (!res.ok || data.error) {
      setSearchErr(data.error || "No user found.");
      setSearchResult(null);
      return;
    }

    setSearchResult(data);

    if (data.same_community) {
      setRecipient(data.profile);
      setSameCommunity(true);
      setVerified(true);
      setTimeout(() => amountRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 200);
    } else {
      setRecipient(data.profile);
      setSameCommunity(false);
      setVerified(false);
    }
  }

  async function handleVerifyWallet() {
    if (!searchResult || !walletInput.trim()) return;
    setVerifying(true);
    setVerifyErr("");

    const res = await fetch(
      `/api/search/user?username=${encodeURIComponent(searchResult.profile.username || "")}&wallet_address=${encodeURIComponent(walletInput.trim())}`
    );
    const data = await res.json();
    setVerifying(false);

    if (!res.ok || !data.verified) {
      setVerifyErr("Wallet address does not match this username.");
      return;
    }
    setVerified(true);
    setTimeout(() => amountRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 200);
  }

  async function handleSubmit() {
    if (!me || !recipient || !amount || !verified) return;
    setSubmitting(true);
    setError("");

    const amt = Number(amount);
    if (amt <= 0) { setError("Please enter an amount."); setSubmitting(false); return; }

    if (currency === "ngn") {
      const res = await fetch("/api/contributions/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipient_id: recipient.id, amount: amt, message: message.trim() || null }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Contribution failed. Please try again.");
        setSubmitting(false);
        return;
      }
      setTxResult({ transaction_id: data.transaction_id, total_charged: data.total_charged, surcharge: data.surcharge });
      setMe((prev: any) => prev ? { ...prev, wallet_balance: Math.max((prev.wallet_balance || 0) - data.total_charged, 0) } : prev);
    } else {
      await sb.from("transactions").insert({
        user_id: me.id, type: "contribution", amount: amt, cely_amount: 50,
        description: `Birthday contribution for ${recipient.full_name}`, status: "completed",
      });
    }

    setSubmitting(false);
    setSuccess(true);
  }

  function resetSearch() {
    setUsername(""); setSearchResult(null); setRecipient(null);
    setSameCommunity(false); setVerified(false); setVerifyErr("");
    setWalletInput(""); setSearchErr(""); setAmount(""); setMessage("");
    setRepeatConfirmed(false);
  }

  const days     = daysUntil(recipient?.date_of_birth);
  const isBDay   = days === 0;
  const inWindow = days !== null && days <= 3;
  const isContributorVerified = me?.is_verified === true;
  const priorCount = contributionCounts[recipient?.id || ""] || 0;
  const canSubmit = !!recipient && verified && !!amount && Number(amount) > 0 && isContributorVerified && (priorCount === 0 || repeatConfirmed);

  const goldText: React.CSSProperties = {
    background: "linear-gradient(135deg,#D4A820,#F0C93A)",
    WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text",
  };
  const INPUT: React.CSSProperties = {
    width: "100%", padding: "13px 16px",
    background: "var(--bg-input)", border: "1px solid var(--border-strong)",
    borderRadius: 12, fontSize: 15, color: "var(--text-primary)", outline: "none",
    fontFamily: "system-ui, -apple-system, sans-serif", transition: "border-color 0.2s",
  };
  const LABEL: React.CSSProperties = {
    fontSize: 12, fontWeight: 700, color: "var(--text-muted)",
    display: "block", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.08em",
  };

  if (success) {
    return (
      <TwoTonePage heroPaddingBottom={32} hero={<>
        <div style={{ fontSize: 44, marginBottom: 10 }}>🎉</div>
        <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 24, color: "var(--hero-text)", marginBottom: 4 }}>
          Contribution sent!
        </div>
        <div style={{ fontSize: 14, color: "var(--hero-muted)" }}>+100 $CELY earned</div>
      </>}>
        <div style={{ padding: "0 18px", color: "var(--text-primary)" }}>
          <div style={{ maxWidth: 520, background: "rgba(34,197,94,0.06)", border: "1px solid rgba(34,197,94,0.2)", borderRadius: 16, padding: "28px 24px", textAlign: "center" }}>
            <CheckCircle size={44} color="#22C55E" strokeWidth={1.5} style={{ marginBottom: 12 }} />
            <p style={{ color: "var(--text-muted)", fontSize: 15, lineHeight: 1.7, marginBottom: 8 }}>
              ₦{Number(amount).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} contributed for {recipient?.full_name}&apos;s birthday.
            </p>
            {txResult?.transaction_id && (
              <p style={{ color: "var(--text-disabled)", fontSize: 12, marginBottom: 16, fontFamily: "monospace" }}>Ref: {txResult.transaction_id}</p>
            )}
            <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
              <Link href="/dashboard/birthdays" style={{ padding: "11px 24px", borderRadius: 12, background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 14, textDecoration: "none" }}>
                View birthdays
              </Link>
              <button onClick={() => { setSuccess(false); setTxResult(null); resetSearch(); }} style={{ padding: "11px 24px", borderRadius: 12, background: "var(--bg-card)", outline: "1px solid var(--border-strong)", color: "var(--text-secondary)", fontSize: 14, fontWeight: 600, border: "none", cursor: "pointer" }}>
                Contribute again
              </button>
            </div>
          </div>
        </div>
      </TwoTonePage>
    );
  }

  if (me && !isContributorVerified) {
    return (
      <TwoTonePage heroPaddingBottom={32} hero={<>
        <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: "clamp(20px,4vw,28px)", color: "var(--hero-text)", marginBottom: 6 }}>
          Contribute for a Birthday
        </div>
        <div style={{ fontSize: 14, color: "var(--hero-muted)" }}>Send to community members</div>
      </>}>
        <div style={{ padding: "0 18px", color: "var(--text-primary)" }}>
          <div style={{ background: "rgba(212,168,32,0.08)", border: "1px solid rgba(212,168,32,0.3)", borderRadius: 16, padding: "28px 24px", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 14, maxWidth: 520 }}>
            <div style={{ fontSize: 40 }}>🛡️</div>
            <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 20, color: "var(--text-primary)" }}>Identity verification required</div>
            <div style={{ fontSize: 14, color: "var(--text-muted)", lineHeight: 1.7, maxWidth: 400 }}>
              You need to verify your identity before contributing to birthday pools. This protects community members and ensures payout integrity.
            </div>
            <Link
              href="/dashboard/profile?tab=Verification"
              style={{ padding: "12px 28px", borderRadius: 12, background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 14, textDecoration: "none" }}
            >
              Verify Identity →
            </Link>
          </div>
        </div>
      </TwoTonePage>
    );
  }

  return (
    <TwoTonePage heroPaddingBottom={32} pageTitle="Contribute" hero={<>
      <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: "clamp(20px,4vw,28px)", color: "var(--hero-text)", marginBottom: 6 }}>
        Contribute for a Birthday
      </div>
      <div style={{ fontSize: 14, color: "var(--hero-muted)", marginBottom: me ? 14 : 0 }}>
        Send a birthday contribution to a community member.
      </div>
      {me && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <span style={{ fontSize: 12, fontWeight: 700, padding: "4px 12px", borderRadius: 99, background: "var(--hero-pill-bg)", color: "#22C55E", border: "1px solid var(--hero-border)" }}>
            ₦{(me.wallet_balance || 0).toLocaleString("en-NG")} balance
          </span>
          <span style={{ fontSize: 12, fontWeight: 700, padding: "4px 12px", borderRadius: 99, background: "var(--hero-pill-bg)", color: "#F0C93A", border: "1px solid var(--hero-border)" }}>
            {(me.cely_balance || 0).toLocaleString()} $CELY
          </span>
        </div>
      )}
    </>}>
      <div style={{ padding: "0 18px", color: "var(--text-primary)" }}>
      {/* Pending This Month section */}
      {isPendingFilter && (
        <div style={{ marginBottom: 24 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 14 }}>
            Pending This Month
          </div>
          {pendingLoading ? (
            <div style={{ display: "flex", gap: 12, overflowX: "auto" }}>
              {[...Array(3)].map((_, i) => <div key={i} style={{ width: 140, height: 160, borderRadius: 14, flexShrink: 0 }} className="shimmer" />)}
            </div>
          ) : pendingMembers.length === 0 ? (
            <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "14px 18px", background: "rgba(34,197,94,0.06)", border: "1px solid rgba(34,197,94,0.15)", borderRadius: 12, fontSize: 13, color: "#86EFAC" }}>
              <CheckCircle2 size={16} color="#22C55E" strokeWidth={2} />
              You&apos;re all caught up for this month
            </div>
          ) : (
            <div style={{ display: "flex", gap: 10, overflowX: "auto", paddingBottom: 8, scrollbarWidth: "none" } as React.CSSProperties}>
              {pendingMembers.map(m => {
                const pendingDays = daysUntil(m.date_of_birth);
                return (
                  <div key={m.id} style={{ flexShrink: 0, width: 140, background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 14, padding: "16px 12px", display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
                    <div style={{ width: 48, height: 48, borderRadius: "50%", flexShrink: 0, overflow: "hidden", background: `linear-gradient(135deg,${ROLE_COLORS[m.role] || "#888"},rgba(0,0,0,0.3))`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 18, color: "white" }}>
                      {m.avatar_url
                        ? <img src={m.avatar_url} alt={m.full_name} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                        : m.full_name?.[0]?.toUpperCase()}
                    </div>
                    <div style={{ textAlign: "center" }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 116 }}>
                        {m.full_name.split(" ")[0]}
                      </div>
                      {m.date_of_birth && (
                        <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 2 }}>{birthdayDate(m.date_of_birth)}</div>
                      )}
                      {pendingDays !== null && (
                        <div style={{ fontSize: 10, color: pendingDays === 0 ? "#F0C93A" : "var(--text-secondary)", marginTop: 1, fontWeight: 600 }}>
                          {pendingDays === 0 ? "Today! 🎂" : `${pendingDays}d away`}
                        </div>
                      )}
                    </div>
                    <button
                      onClick={() => {
                        setRecipient(m);
                        setSameCommunity(true);
                        setVerified(true);
                        setUsername(m.username || "");
                        setTimeout(() => amountRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 200);
                      }}
                      style={{ width: "100%", padding: "7px", borderRadius: 8, border: "none", cursor: "pointer", background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontSize: 11, fontWeight: 800 }}
                    >
                      Contribute
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 20 }}>

        {/* ── LEFT: FORM ── */}
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 16, padding: "28px" }}>

          {error && (
            <div style={{ marginBottom: 16, padding: "12px 16px", background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.25)", borderRadius: 10, fontSize: 13, color: "#FCA5A5", display: "flex", gap: 8, alignItems: "flex-start" }}>
              <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} /> {error}
            </div>
          )}

          {/* ── SEARCH ── */}
          {!recipient ? (
            <div style={{ marginBottom: 18 }}>
              <label style={LABEL}>Username <span style={{ color: "#EF4444" }}>*</span></label>
              <div style={{ display: "flex", gap: 8 }}>
                <div style={{ position: "relative", flex: 1 }}>
                  <span style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "var(--text-disabled)", fontSize: 15, pointerEvents: "none" }}>@</span>
                  <input
                    style={{ ...INPUT, paddingLeft: 28 }}
                    type="text"
                    placeholder="community_username"
                    value={username}
                    autoComplete="off"
                    onChange={e => { setUsername(e.target.value.replace("@", "")); setSearchErr(""); }}
                    onKeyDown={e => { if (e.key === "Enter") runSearch(username); }}
                  />
                </div>
                <button
                  onClick={() => runSearch(username)}
                  disabled={searching || username.length < 1}
                  style={{ padding: "0 16px", borderRadius: 12, border: "none", cursor: "pointer", background: "rgba(212,168,32,0.12)", outline: "1px solid rgba(212,168,32,0.25)", color: "#F0C93A", flexShrink: 0 }}
                >
                  {searching ? <Spinner size={16} color="#F0C93A" /> : <Search size={16} />}
                </button>
              </div>
              {searchErr && <div style={{ fontSize: 12, color: "#EF4444", marginTop: 6 }}>{searchErr}</div>}
              {!searchErr && username.length > 0 && username.length < 3 && (
                <div style={{ fontSize: 11, color: "var(--text-disabled)", marginTop: 5 }}>Type at least 3 characters to search.</div>
              )}
            </div>
          ) : (
            // Recipient confirmed — show compact name + change button
            <div style={{ marginBottom: 18, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 14px", background: sameCommunity ? "rgba(34,197,94,0.06)" : "rgba(249,115,22,0.06)", border: `1px solid ${sameCommunity ? "rgba(34,197,94,0.2)" : "rgba(249,115,22,0.2)"}`, borderRadius: 12 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ width: 34, height: 34, borderRadius: "50%", overflow: "hidden", flexShrink: 0, background: `linear-gradient(135deg,${ROLE_COLORS[recipient.role] || "#888"},rgba(0,0,0,0.3))`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 14, color: "white" }}>
                  {recipient.avatar_url
                    ? <img src={recipient.avatar_url} alt={recipient.full_name} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                    : recipient.full_name?.[0]?.toUpperCase()}
                </div>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)" }}>{recipient.full_name}</div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)" }}>@{recipient.username}</div>
                </div>
              </div>
              <button onClick={resetSearch} style={{ fontSize: 12, color: "var(--text-muted)", background: "none", border: "none", cursor: "pointer", padding: "4px 8px" }}>Change</button>
            </div>
          )}

          {/* ── CROSS-COMMUNITY WALLET VERIFICATION ── */}
          {recipient && !sameCommunity && !verified && (
            <div style={{ marginBottom: 18 }}>
              <div style={{ padding: "12px 14px", background: "rgba(249,115,22,0.08)", border: "1px solid rgba(249,115,22,0.25)", borderRadius: 12, marginBottom: 12, display: "flex", gap: 8, alignItems: "flex-start" }}>
                <AlertTriangle size={15} color="#F97316" style={{ flexShrink: 0, marginTop: 1 }} />
                <div style={{ fontSize: 13, color: "#FDBA74" }}>
                  This person is not in your community. Enter their wallet address to verify and proceed.
                </div>
              </div>
              <label style={LABEL}>Wallet address <span style={{ color: "#EF4444" }}>*</span></label>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  style={{ ...INPUT, flex: 1 }}
                  type="text"
                  placeholder="Enter their Celeray wallet address"
                  value={walletInput}
                  onChange={e => { setWalletInput(e.target.value); setVerifyErr(""); }}
                />
                <button
                  onClick={handleVerifyWallet}
                  disabled={verifying || !walletInput.trim()}
                  style={{ padding: "0 16px", borderRadius: 12, border: "none", cursor: "pointer", background: "rgba(212,168,32,0.12)", outline: "1px solid rgba(212,168,32,0.25)", color: "#F0C93A", flexShrink: 0, fontWeight: 700, fontSize: 13 }}
                >
                  {verifying ? <Spinner size={16} color="#F0C93A" /> : "Verify"}
                </button>
              </div>
              {verifyErr && <div style={{ fontSize: 12, color: "#EF4444", marginTop: 6 }}>{verifyErr}</div>}
            </div>
          )}

          {/* ── VERIFIED CROSS-COMMUNITY BANNER ── */}
          {recipient && !sameCommunity && verified && (
            <div style={{ marginBottom: 14, padding: "10px 14px", background: "rgba(249,115,22,0.06)", border: "1px solid rgba(249,115,22,0.2)", borderRadius: 10, fontSize: 13, color: "#FDBA74", display: "flex", gap: 8, alignItems: "center" }}>
              <AlertTriangle size={14} color="#F97316" />
              Outside your community — wallet address verified.
            </div>
          )}

          {/* ── CURRENCY ── */}
          {recipient && verified && (
            <>
              <div style={{ marginBottom: 18 }}>
                <label style={LABEL}>Currency</label>
                <div style={{ display: "flex", gap: 8 }}>
                  {CURRENCIES.map(c => (
                    <button key={c.id} onClick={() => setCurrency(c.id)} style={{ flex: 1, padding: "10px 8px", borderRadius: 10, border: "none", cursor: "pointer", background: currency === c.id ? `${c.color}18` : "var(--bg-card)", outline: `2px solid ${currency === c.id ? c.color : "var(--border-default)"}`, transition: "all 0.2s" }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: currency === c.id ? c.color : "var(--text-primary)" }}>{c.label}</div>
                      {currency === c.id && me && (
                        <div style={{ fontSize: 10, color: `${c.color}99`, marginTop: 2 }}>
                          {c.id === "ngn" ? `₦${(me.wallet_balance || 0).toLocaleString("en-NG")}` :
                           c.id === "cely" ? `${(me.cely_balance || 0).toLocaleString()} $CELY` : "0.00"}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {/* ── AMOUNT ── */}
              <div style={{ marginBottom: 18 }}>
                <label style={LABEL}>Amount</label>
                <div style={{ position: "relative" }}>
                  <span style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", fontSize: 15, pointerEvents: "none" }}>
                    {CURRENCIES.find(c => c.id === currency)?.symbol}
                  </span>
                  <input
                    ref={amountRef}
                    style={{ ...INPUT, paddingLeft: currency === "cely" ? 60 : 28 }}
                    type="number"
                    placeholder="Enter amount to contribute"
                    value={amount}
                    min={1}
                    onChange={e => setAmount(e.target.value)}
                  />
                </div>
                <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                  {[minContrib, minContrib * 2, minContrib * 5].map(n => (
                    <button key={n} onClick={() => setAmount(n.toString())} style={{ padding: "4px 10px", borderRadius: 8, border: "none", cursor: "pointer", fontSize: 11, fontWeight: 700, background: amount === n.toString() ? "rgba(212,168,32,0.12)" : "var(--bg-card)", color: amount === n.toString() ? "#F0C93A" : "var(--text-muted)", outline: amount === n.toString() ? "1px solid rgba(212,168,32,0.25)" : "1px solid var(--border-default)" }}>
                      {currency === "ngn" ? "₦" : ""}{n.toLocaleString("en-NG")}
                    </button>
                  ))}
                </div>
                {minContrib > 0 && (
                  <div style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, color: "var(--text-disabled)", marginTop: 6 }}>
                    <span style={{ fontSize: 12 }}>ℹ</span>
                    Community suggested minimum: ₦{minContrib.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                )}
              </div>

              {/* ── MESSAGE ── */}
              <div style={{ marginBottom: 20 }}>
                <label style={LABEL}>Birthday message (optional)</label>
                <AIWishButton
                  recipientName={recipient.full_name.split(" ")[0]}
                  senderName={me?.full_name?.split(" ")[0]}
                  communityName={communityName || undefined}
                  onWish={text => setMessage(text.slice(0, 200))}
                />
                <textarea
                  style={{ ...INPUT, minHeight: 80, resize: "vertical" } as React.CSSProperties}
                  placeholder={`Write a birthday message for ${recipient.full_name.split(" ")[0]}…`}
                  value={message}
                  onChange={e => setMessage(e.target.value)}
                  maxLength={200}
                />
                <div style={{ fontSize: 11, color: "var(--text-disabled)", textAlign: "right", marginTop: 3 }}>{message.length}/200</div>
              </div>

              {/* Repeat contribution warning */}
              {recipient && priorCount >= 1 && priorCount < 3 && (
                <div style={{ marginBottom: 14, padding: "14px 16px", background: "rgba(249,115,22,0.07)", border: "1px solid rgba(249,115,22,0.3)", borderRadius: 12 }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "flex-start", marginBottom: repeatConfirmed ? 0 : 12 }}>
                    <AlertTriangle size={15} color="#F97316" style={{ flexShrink: 0, marginTop: 1 }} />
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "#FDBA74", marginBottom: 2 }}>
                        You've already contributed {priorCount === 1 ? "once" : "twice"} for this birthday
                      </div>
                      <div style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.5 }}>
                        This will be your <strong style={{ color: "#F97316" }}>{priorCount === 1 ? "2nd" : "3rd"}</strong> contribution
                        {priorCount === 2 ? " — the maximum allowed" : ""}.
                        Please confirm you want to proceed.
                      </div>
                    </div>
                  </div>
                  {!repeatConfirmed ? (
                    <button
                      onClick={() => setRepeatConfirmed(true)}
                      style={{
                        width: "100%", padding: "9px", borderRadius: 10, border: "none", cursor: "pointer",
                        background: "rgba(249,115,22,0.15)", outline: "1px solid rgba(249,115,22,0.35)",
                        color: "#FDBA74", fontSize: 13, fontWeight: 700,
                      }}
                    >
                      Yes, I want to contribute a {priorCount === 1 ? "2nd" : "3rd"} time →
                    </button>
                  ) : (
                    <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#22C55E", marginTop: 4 }}>
                      <CheckCircle2 size={13} color="#22C55E" strokeWidth={2.5} />
                      Confirmed — you can now submit
                    </div>
                  )}
                </div>
              )}
              {/* Hard cap reached */}
              {recipient && priorCount >= 3 && (
                <div style={{ marginBottom: 14, padding: "12px 14px", background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.25)", borderRadius: 10, display: "flex", gap: 8, alignItems: "center" }}>
                  <AlertCircle size={14} color="#EF4444" style={{ flexShrink: 0 }} />
                  <span style={{ fontSize: 12, color: "#FCA5A5" }}>
                    You have made 3 contributions for this birthday — the maximum allowed.
                  </span>
                </div>
              )}

              <button
                onClick={handleSubmit}
                disabled={submitting || !canSubmit}
                style={{ width: "100%", padding: "14px", borderRadius: 12, border: "none", background: canSubmit ? "linear-gradient(135deg,#D4A820,#F0C93A)" : "var(--bg-card)", color: canSubmit ? "#050D18" : "var(--text-disabled)", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 15, cursor: submitting ? "not-allowed" : "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
              >
                {submitting ? <><Spinner size={16} color="#050D18" /> Processing…</> : <><Gift size={16} strokeWidth={2.5} /> Send contribution</>}
              </button>
            </>
          )}
        </div>

        {/* ── RIGHT: RECIPIENT CARD ── */}
        <div>
          {!recipient ? (
            <div style={{ background: "var(--bg-card)", border: "1px dashed var(--border-strong)", borderRadius: 16, padding: "40px 24px", textAlign: "center" }}>
              <User size={40} color="var(--icon-faint)" strokeWidth={1} style={{ marginBottom: 12 }} />
              <div style={{ fontSize: 14, color: "var(--text-disabled)", lineHeight: 1.7 }}>
                Search for a community member above to get started.
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>

              {/* Community pill */}
              <div style={{ display: "inline-flex", alignSelf: "flex-start" }}>
                {sameCommunity ? (
                  <span style={{ display: "flex", alignItems: "center", gap: 5, padding: "5px 12px", borderRadius: 99, background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.25)", fontSize: 12, fontWeight: 700, color: "#22C55E" }}>
                    <ShieldCheck size={13} strokeWidth={2.5} /> In your community
                  </span>
                ) : (
                  <span style={{ display: "flex", alignItems: "center", gap: 5, padding: "5px 12px", borderRadius: 99, background: "rgba(249,115,22,0.1)", border: "1px solid rgba(249,115,22,0.25)", fontSize: 12, fontWeight: 700, color: "#F97316" }}>
                    <AlertTriangle size={13} strokeWidth={2.5} /> Outside your community
                  </span>
                )}
              </div>

              {/* Profile card */}
              <div style={{ background: isBDay ? "rgba(212,168,32,0.08)" : "var(--bg-card)", border: `1px solid ${isBDay ? "rgba(212,168,32,0.3)" : inWindow ? "rgba(249,115,22,0.2)" : "var(--border-default)"}`, borderRadius: 16, padding: "22px" }}>
                {isBDay && (
                  <div style={{ fontSize: 12, fontWeight: 700, color: "#F0C93A", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 12, display: "flex", alignItems: "center", gap: 6 }}>
                    <Cake size={14} strokeWidth={2.5} /> BIRTHDAY TODAY — Contributions active
                  </div>
                )}
                {inWindow && !isBDay && (
                  <div style={{ fontSize: 12, fontWeight: 700, color: "#F97316", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 12, display: "flex", alignItems: "center", gap: 6 }}>
                    <Calendar size={14} strokeWidth={2.5} /> Birthday in {days} days — Contribution window open
                  </div>
                )}

                <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
                  <div style={{ width: 52, height: 52, borderRadius: "50%", overflow: "hidden", flexShrink: 0, background: `linear-gradient(135deg,${ROLE_COLORS[recipient.role] || "#888"},rgba(0,0,0,0.3))`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 20, color: "white" }}>
                    {recipient.avatar_url
                      ? <img src={recipient.avatar_url} alt={recipient.full_name} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                      : recipient.full_name?.[0]?.toUpperCase()}
                  </div>
                  <div>
                    <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 18, color: "var(--text-primary)", marginBottom: 2 }}>
                      {recipient.full_name}
                      {recipient.is_verified && <span style={{ marginLeft: 6, fontSize: 12, color: "#F0C93A" }}>✓</span>}
                    </div>
                    <div style={{ fontSize: 13, color: "var(--text-muted)" }}>@{recipient.username || "no handle"}</div>
                  </div>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid var(--border-subtle)", fontSize: 13 }}>
                  <span style={{ color: "var(--text-muted)" }}>Role</span>
                  <RoleBadge size="md" role={recipient.role} />
                </div>
                {[
                  { label: "Health",   val: recipient.account_health !== undefined ? `${recipient.account_health}/100` : "—" },
                  { label: "Birthday", val: recipient.date_of_birth ? birthdayDate(recipient.date_of_birth) : "Not set" },
                ].map(r => (
                  <div key={r.label} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--border-subtle)", fontSize: 13 }}>
                    <span style={{ color: "var(--text-muted)" }}>{r.label}</span>
                    <span style={{ color: "var(--text-primary)", fontWeight: 600 }}>{r.val}</span>
                  </div>
                ))}
                {/* Wallet address — visible + copyable */}
                <div style={{ padding: "8px 0", borderBottom: "1px solid var(--border-subtle)" }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6 }}>Wallet Address</div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--bg-input)", border: "1px solid var(--border-input)", borderRadius: 10, padding: "8px 12px" }}>
                    <span style={{ flex: 1, fontFamily: "Courier New, monospace", fontSize: 12, color: "var(--text-secondary)", wordBreak: "break-all" }}>
                      {recipient.wallet_address || <span style={{ color: "var(--text-disabled)", fontFamily: "system-ui, -apple-system, sans-serif" }}>No wallet address</span>}
                    </span>
                    {recipient.wallet_address && (
                      <button
                        onClick={() => { navigator.clipboard.writeText(recipient.wallet_address!); setWalletCopied(true); setTimeout(() => setWalletCopied(false), 2000); }}
                        style={{ flexShrink: 0, padding: "4px 8px", borderRadius: 6, border: "none", cursor: "pointer", background: walletCopied ? "rgba(34,197,94,0.15)" : "var(--bg-card)", color: walletCopied ? "#22C55E" : "var(--text-muted)", fontSize: 11, fontWeight: 700, display: "flex", alignItems: "center", gap: 4, transition: "all 0.2s" }}
                      >
                        {walletCopied ? <><CheckIcon size={11} /> Copied</> : <><Copy size={11} /> Copy</>}
                      </button>
                    )}
                  </div>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid var(--border-subtle)", fontSize: 13 }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 5, color: "var(--text-label)", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                    <MapPin size={14} color="var(--icon-muted)" strokeWidth={2} /> Location
                  </span>
                  <span style={{ color: "var(--text-secondary)", fontWeight: 600, fontSize: 13 }}>
                    {recipient.location || <span style={{ color: "var(--text-muted)" }}>Location not set</span>}
                  </span>
                </div>

                {!inWindow && !isBDay && (
                  <div style={{ marginTop: 12, padding: "10px 12px", background: "var(--bg-card)", borderRadius: 10, fontSize: 12, color: "var(--text-muted)", lineHeight: 1.6 }}>
                    The contribution window opens 3 days before this person&apos;s birthday.
                  </div>
                )}
              </div>

              {/* Birthday payout progress — only show on birthday */}
              {isBDay && (
                <BirthdayProgressBar
                  userId={recipient.id}
                  userName={recipient.full_name}
                  userHealth={recipient.account_health ?? 0}
                  compact
                  viewerVerified={me?.is_verified === true}
                />
              )}
            </div>
          )}
        </div>

      </div>
    </div>
  </TwoTonePage>
  );
}
