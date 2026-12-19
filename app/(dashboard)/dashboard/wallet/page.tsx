"use client";

import { useEffect, useRef, useState } from "react";
import WalletPots from "@/components/money/WalletPots";
import { createClient } from "@/lib/db/client";
import { getCachedProfile } from "@/lib/profile-cache";
import {
  Bell, Calendar, Cake, CreditCard,
  Coins, Wallet as WalletIcon,
  LayoutGrid, ArrowDownToLine, ArrowUpFromLine, ClipboardList,
  Building2, Trash2, Star, Plus, Check, ShieldCheck,
  Lock, Unlock, ArrowUpCircle, ArrowDownCircle,
  ArrowUpRight, ArrowDownLeft, Heart, RefreshCw, Gift, Copy,
  Smartphone, Bitcoin,
} from "lucide-react";
import { Spinner } from "@/components/loading/Spinner";
import TwoTonePage from "@/components/layout/TwoTonePage";

declare global {
  interface Window { PaystackPop: any; }
}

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

type Profile = {
  id: string;
  full_name: string;
  tier: string;
  wallet_balance: number;
  balance_locked: number;
  cely_balance?: number;
  wallet_address?: string;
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
  {
    id: "ngn", label: "NGN", name: "Nigerian Naira", color: "#22C55E",
    icon: (
      <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="14" cy="14" r="12" fill="#22C55E" fillOpacity="0.12" stroke="#22C55E" strokeOpacity="0.3" strokeWidth="1.2"/>
        <path d="M9 19.5V8.5L19 19.5V8.5" stroke="#22C55E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        <path d="M7 12.2h14M7 15.8h14" stroke="#22C55E" strokeWidth="1.5" strokeLinecap="round"/>
      </svg>
    ),
  },
  {
    id: "usdt", label: "USDT", name: "Tether (TRC-20 / BEP-20)", color: "#26A17B",
    icon: (
      <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="14" cy="14" r="12" fill="#26A17B" fillOpacity="0.12" stroke="#26A17B" strokeOpacity="0.3" strokeWidth="1.2"/>
        <path d="M8.5 9.5h11M14 9.5v10" stroke="#26A17B" strokeWidth="2.5" strokeLinecap="round"/>
        <path d="M11 15h6" stroke="#26A17B" strokeWidth="1.5" strokeLinecap="round"/>
      </svg>
    ),
  },
  {
    id: "cely", label: "$CELY", name: "Celeray Token", color: "#D4A820",
    icon: (
      <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="14" cy="14" r="12" fill="#D4A820" fillOpacity="0.12" stroke="#D4A820" strokeOpacity="0.3" strokeWidth="1.2"/>
        <path d="M14 7L15.8 11.6L20.7 11.8L16.9 14.9L18.1 19.7L14 17L9.9 19.7L11.1 14.9L7.3 11.8L12.2 11.6Z" fill="#D4A820" fillOpacity="0.85"/>
      </svg>
    ),
  },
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
  const [activeTab, setActiveTab] = useState<"overview" | "topup" | "withdraw" | "history" | "bank-accounts" | "cards">("overview");
  const tabContentRef = useRef<HTMLDivElement>(null);

  // Top-up form
  // Support ?tab= URL param for direct tab navigation (e.g. from FAB)
  useEffect(() => {
    try {
      const p = new URLSearchParams(window.location.search).get("tab");
      if (p === "history" || p === "topup" || p === "withdraw" || p === "overview" || p === "bank-accounts" || p === "cards") {
        setActiveTab(p as typeof activeTab);
      }
    } catch {}
  }, []);

  const [topupAmount, setTopupAmount]     = useState("");
  const [topupCurrency, setTopupCurrency] = useState("ngn");
  const [topupMethod, setTopupMethod]     = useState("bank");
  const [topupLoading, setTopupLoading]   = useState(false);
  const [topupSuccess, setTopupSuccess]   = useState(false);
  const [topupError, setTopupError]       = useState("");
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);

  // Withdraw form
  const [withdrawAmount, setWithdrawAmount]   = useState("");
  const [withdrawBank, setWithdrawBank]       = useState("");
  const [withdrawAccount, setWithdrawAccount] = useState("");
  const [withdrawName, setWithdrawName]       = useState("");
  const [withdrawLoading, setWithdrawLoading] = useState(false);
  const [withdrawSuccess, setWithdrawSuccess] = useState(false);

  // Filter
  const [filterType, setFilterType] = useState("all");
  const [userEmail, setUserEmail] = useState("");
  const [copied, setCopied] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState("");

  // Projection
  type UpcomingBday = { id: string; full_name: string; date_of_birth: string; suggestedAmount: number; daysUntil: number; account_health: number | null; birthday_eligible: boolean; };
  type MissedItem   = { id: string; recipient_name: string; amount: number; due_date: string; };
  const [upcomingBdays,  setUpcomingBdays]  = useState<UpcomingBday[]>([]);
  const [missedItems,    setMissedItems]    = useState<MissedItem[]>([]);
  const [communityMin,   setCommunityMin]   = useState(0);
  const [projExpanded,   setProjExpanded]   = useState(false);
  const [openFlagId,     setOpenFlagId]     = useState<string | null>(null);
  const [flagDetails,    setFlagDetails]    = useState<Record<string, { reason: string; health_at_flag: number; created_at: string } | null>>({});

  // Bank accounts
  type BankAccount = { id: string; bank_name: string; bank_code: string; account_number: string; account_name: string; is_default: boolean; created_at: string; };
  const [bankAccounts, setBankAccounts]     = useState<BankAccount[]>([]);
  const [addingBank, setAddingBank]         = useState(false);
  const [bankName, setBankName]             = useState("");
  const [bankCode, setBankCode]             = useState("");
  const [bankNumber, setBankNumber]         = useState("");
  const [bankAcctName, setBankAcctName]     = useState("");
  const [savingBank, setSavingBank]         = useState(false);
  const [bankSaved, setBankSaved]           = useState(false);
  const [paystackReady, setPaystackReady]   = useState(false);
  // Load Paystack via DOM directly — next/script onLoad is unreliable in App Router
  useEffect(() => {
  // Already loaded from a previous render — we're done
  if (window.PaystackPop) {
    setPaystackReady(true);
    return;
  }

  let pollInterval: ReturnType<typeof setInterval>;

  function pollUntilReady() {
    // Check every 150ms until window.PaystackPop actually exists
    pollInterval = setInterval(() => {
      if (window.PaystackPop) {
        setPaystackReady(true);
        clearInterval(pollInterval);
      }
    }, 150);
  }

  const existing = document.querySelector(
    'script[src="https://js.paystack.co/v1/inline.js"]'
  );

  if (existing) {
    // Script tag exists but may still be loading — poll for it
    pollUntilReady();
  } else {
    // Add the script tag, then poll after it loads
    const s = document.createElement("script");
    s.src  = "https://js.paystack.co/v1/inline.js";
    s.async = true;
    s.onload  = () => pollUntilReady(); // ← poll AFTER load, don't set ready immediately
    s.onerror = () => {
      clearInterval(pollInterval);
      setAddCardError(
        "Paystack failed to load. Check your internet connection or disable any ad blockers."
      );
    };
    document.head.appendChild(s);
  }

  return () => clearInterval(pollInterval);
}, []);

  // Cards
  type SavedCard = { id: string; card_type: string; last4: string; exp_month: string; exp_year: string; bank: string; is_default: boolean; created_at: string; };
  const [savedCards, setSavedCards]     = useState<SavedCard[]>([]);
  const [addingCard, setAddingCard]     = useState(false);
  const [cardSaved, setCardSaved]       = useState(false);
  const [addCardError, setAddCardError] = useState("");

  // Birthday fund progress
  type BirthdayProgress = { collected_amount: number; contributor_count: number; birthday_date: string | null; payout_processed: boolean; };
  const [birthdayProgress, setBirthdayProgress] = useState<BirthdayProgress | null>(null);
  const [txnCopied, setTxnCopied] = useState<string | null>(null);
  const [isDark, setIsDark] = useState(false);

  // Smart alert preferences
  type AlertPrefs = { low_balance: boolean; monthly_projection: boolean; birthday_due: boolean; auto_debit: boolean; };
  const [alertPrefs, setAlertPrefs] = useState<AlertPrefs>({ low_balance: true, monthly_projection: true, birthday_due: true, auto_debit: false });
  const [savingPref, setSavingPref] = useState<string | null>(null);

  useEffect(() => {
    setIsDark(document.documentElement.getAttribute("data-theme") !== "light");
    const obs = new MutationObserver(() => {
      setIsDark(document.documentElement.getAttribute("data-theme") !== "light");
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => obs.disconnect();
  }, []);


  useEffect(() => {
    let cancelled = false;
    let profileChannel: ReturnType<typeof supabase.channel> | null = null;
    let txnChannel: ReturnType<typeof supabase.channel> | null = null;

    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      if (user.email) setUserEmail(user.email);

      const prof = await getCachedProfile(supabase, user.id);

      // Remaining user-level queries in one parallel batch
      const [txnRes, banksRes, cardsRes, bpRes] = await Promise.all([
        supabase.from("transactions").select("*").eq("user_id", user.id)
          .order("created_at", { ascending: false }).limit(200),
        supabase.from("saved_bank_accounts").select("*").eq("user_id", user.id)
          .order("is_default", { ascending: false }),
        supabase.from("saved_cards").select("*").eq("user_id", user.id)
          .order("is_default", { ascending: false }),
        supabase.from("birthday_progress")
          .select("collected_amount, contributor_count, birthday_date, payout_processed")
          .eq("user_id", user.id).eq("birthday_year", new Date().getFullYear())
          .maybeSingle(),
      ]);
      if (prof) {
        setProfile(prof as Profile);
        const prefs = (prof as any).notification_preferences;
        if (prefs) setAlertPrefs({
          low_balance:         prefs.low_balance         ?? true,
          monthly_projection:  prefs.monthly_projection  ?? true,
          birthday_due:        prefs.birthday_due         ?? true,
          auto_debit:          prefs.auto_debit           ?? false,
        });
      }
      if (txnRes.data)  setTxns(txnRes.data as Transaction[]);
      if (banksRes.data) setBankAccounts(banksRes.data as BankAccount[]);
      if (cardsRes.data) setSavedCards(cardsRes.data as SavedCard[]);
      if (bpRes.data)   setBirthdayProgress(bpRes.data as BirthdayProgress);

      // Community-dependent queries (need community_id from profile)
      const commId = (prof as any)?.community_id;
      if (commId) {
        const now = new Date();
        const yearStart = `${now.getFullYear()}-01-01`;
        const [commRes, membersRes, missedRes] = await Promise.all([
          supabase.from("sub_communities").select("min_contribution_amount").eq("id", commId).single(),
          supabase.from("profiles").select("id, full_name, date_of_birth, account_health, birthday_eligible").eq("community_id", commId).not("date_of_birth", "is", null).neq("id", user.id),
          supabase.from("scheduled_contributions").select("id, recipient_id, amount, due_date").eq("contributor_id", user.id).eq("status", "defaulted").gte("due_date", yearStart),
        ]);
        const minAmt = Number((commRes.data as any)?.min_contribution_amount || 0);
        setCommunityMin(minAmt);

        const allMembers = (membersRes.data || []) as any[];
        const today      = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const thisMonth  = allMembers.filter(m => {
          const dob  = new Date(m.date_of_birth);
          const bday = new Date(now.getFullYear(), dob.getMonth(), dob.getDate());
          return dob.getMonth() === now.getMonth() && bday >= today;
        });
        setUpcomingBdays(thisMonth.map(m => {
          const dob  = new Date(m.date_of_birth);
          const next = new Date(now.getFullYear(), dob.getMonth(), dob.getDate());
          const days = Math.ceil((next.getTime() - today.getTime()) / 86400000);
          return { id: m.id, full_name: m.full_name, date_of_birth: m.date_of_birth, suggestedAmount: minAmt, daysUntil: days, account_health: m.account_health ?? null, birthday_eligible: m.birthday_eligible ?? true };
        }).sort((a: any, b: any) => a.daysUntil - b.daysUntil));

        const missed = (missedRes.data || []) as any[];
        if (missed.length > 0) {
          const recipIds = missed.map(m => m.recipient_id);
          const { data: recips } = await supabase.from("profiles").select("id, full_name").in("id", recipIds);
          const recipMap = Object.fromEntries((recips || []).map((p: any) => [p.id, p.full_name]));
          setMissedItems(missed.map(m => ({ id: m.id, recipient_name: recipMap[m.recipient_id] || "Unknown", amount: Number(m.amount), due_date: m.due_date })));
        }
      }

      setLoading(false);
      if (cancelled) return;

      // Realtime: profile balance changes (wallet_balance + cely_balance)
      profileChannel = supabase
        .channel(`wallet-profile:${user.id}`)
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "profiles", filter: `id=eq.${user.id}` },
          (payload) => {
            setProfile((prev) => prev ? { ...prev, ...payload.new } as Profile : prev);
          }
        )
        .subscribe();

      // Realtime: new transactions appearing
      txnChannel = supabase
        .channel(`wallet-txns:${user.id}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "transactions", filter: `user_id=eq.${user.id}` },
          async () => {
            const { data: fresh } = await supabase
              .from("transactions").select("*").eq("user_id", user.id)
              .order("created_at", { ascending: false }).limit(50);
            if (fresh) setTxns(fresh as Transaction[]);
          }
        )
        .subscribe();
    }

    load();

    return () => {
      cancelled = true;
      if (profileChannel) supabase.removeChannel(profileChannel);
      if (txnChannel) supabase.removeChannel(txnChannel);
    };
  }, []);

  async function saveBankAccount() {
    if (!bankName.trim() || !bankNumber.trim() || !bankAcctName.trim()) return;
    setSavingBank(true);
    const res  = await fetch("/api/profile/bank-accounts", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({
        bank_name:      bankName.trim(),
        bank_code:      bankCode.trim(),
        account_number: bankNumber.trim(),
        account_name:   bankAcctName.trim(),
      }),
    });
    const json = await res.json();
    if (res.ok && json.data) {
      setBankAccounts(prev => json.is_first ? [json.data as BankAccount] : [...prev, json.data as BankAccount]);
      setBankName(""); setBankCode(""); setBankNumber(""); setBankAcctName("");
      setAddingBank(false);
      setBankSaved(true);
      setTimeout(() => setBankSaved(false), 3000);
    }
    setSavingBank(false);
  }

  async function setDefaultBank(id: string) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await supabase.from("saved_bank_accounts").update({ is_default: false }).eq("user_id", user.id);
    await supabase.from("saved_bank_accounts").update({ is_default: true }).eq("id", id);
    setBankAccounts(prev => prev.map(b => ({ ...b, is_default: b.id === id })));
  }

  async function deleteBank(id: string) {
    await supabase.from("saved_bank_accounts").delete().eq("id", id);
    setBankAccounts(prev => prev.filter(b => b.id !== id));
  }

  async function setDefaultCard(id: string) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await supabase.from("saved_cards").update({ is_default: false }).eq("user_id", user.id);
    await supabase.from("saved_cards").update({ is_default: true }).eq("id", id);
    setSavedCards(prev => prev.map(c => ({ ...c, is_default: c.id === id })));
  }

  async function deleteCard(id: string) {
    await supabase.from("saved_cards").delete().eq("id", id);
    setSavedCards(prev => prev.filter(c => c.id !== id));
  }

  function openAddCard() {
    const paystackKey = process.env.NEXT_PUBLIC_PAYSTACK_KEY || "";
    if (!profile || !paystackReady || !window.PaystackPop || !paystackKey) {
      setAddCardError(!paystackReady || !window.PaystackPop ? "Paystack is still loading — please wait a moment and try again." : "Paystack key not configured.");
      return;
    }
    if (!userEmail) {
      setAddCardError("Could not load your account email. Please refresh and try again.");
      return;
    }
    setAddCardError("");
    setAddingCard(true);
    try {
      const handler = window.PaystackPop.setup({
        key: paystackKey,
        email: userEmail,
        amount: 5000,
        currency: "NGN",
        ref: `card-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        channels: ["card"],
        label: "Add Card",
        metadata: { custom_fields: [{ display_name: "Purpose", variable_name: "purpose", value: "card_authorization" }] },
        callback: function(res: any) {
          (async () => {
            try {
              const r = await fetch("/api/payments/save-card", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ reference: res.reference, user_id: profile.id }),
              });
              const data = await r.json();
              if (data.card) {
                setSavedCards((prev: any[]) => [data.card, ...prev]);
                setCardSaved(true);
                setTimeout(() => setCardSaved(false), 3000);
              } else if (data.error) {
                setAddCardError(data.error);
              }
            } finally {
              setAddingCard(false);
            }
          })();
        },
        onClose: () => setAddingCard(false),
      });
      handler.openIframe();
    } catch (err: any) {
      setAddingCard(false);
      setAddCardError(err?.message || "Paystack failed to open. Check your internet connection and try again.");
    }
  }

  // Called after Paystack confirms payment — UI only, no DB writes.
  // The server-side webhook (/api/payments/webhook) handles the actual credit.
  async function onTopupConfirmed(reference?: string) {
    setTopupLoading(false);
    setTopupSuccess(true);
    setTopupAmount("");

    // Verify + record the transaction server-side (doesn't depend on webhook)
    if (reference) {
      await fetch("/api/payments/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference }),
      });
    }

    // Re-fetch balance and transactions
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const [txRes, profRes] = await Promise.all([
        supabase.from("transactions").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(50),
        supabase.from("profiles").select("wallet_balance").eq("id", user.id).single(),
      ]);
      if (txRes.data)   setTxns(txRes.data as Transaction[]);
      if (profRes.data) setProfile(p => p ? { ...p, wallet_balance: profRes.data!.wallet_balance } : p);
    }

    setTimeout(() => setTopupSuccess(false), 6000);
  }

  async function handleTopup() {
    if (!profile || !topupAmount || Number(topupAmount) <= 0) return;
    const amount = Number(topupAmount);
    setTopupError("");

    // Saved card — charge server-side, no popup
    if (topupCurrency === "ngn" && topupMethod === "card" && selectedCardId) {
      setTopupLoading(true);
      try {
        const res = await fetch("/api/payments/charge-card", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ card_id: selectedCardId, amount }),
        });
        const data = await res.json();
        if (!res.ok) {
          setTopupError(data.error || "Card charge failed. Please try again.");
          setTopupLoading(false);
          return;
        }
        onTopupConfirmed(data.reference);
      } catch {
        setTopupError("Network error. Please check your connection and try again.");
        setTopupLoading(false);
      }
      return;
    }

    if (topupCurrency === "ngn" && topupMethod !== "crypto") {
      if (!paystackReady || !window.PaystackPop) {
        setTopupError("Payment is still loading — please wait a moment and try again.");
        return;
      }
      setTopupLoading(true);
      try {
        // Before your setup call, add a safety timer
const safetyTimer = setTimeout(() => {
  setTopupLoading(false);
  setTopupError("Payment timed out. Please try again.");
}, 120_000); // 2 minutes

const handler = window.PaystackPop.setup({
  key: process.env.NEXT_PUBLIC_PAYSTACK_KEY || "",
  email: userEmail,
  amount: amount * 100,
  currency: "NGN",
  ref: `cel-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  channels: topupMethod === "ussd" ? ["ussd"] : ["bank_transfer", "card", "ussd"],
  metadata: {
    user_id: profile.id,
    custom_fields: [{ display_name: "User ID", variable_name: "user_id", value: profile.id }],
  },
  callback: (res: any) => {
    clearTimeout(safetyTimer); // ← cancel the safety timer on success
    onTopupConfirmed(res?.reference);
  },
  onClose: () => {
    clearTimeout(safetyTimer); // ← cancel it on close too
    setTopupLoading(false);
  },
});
handler.openIframe();
      } catch (err: any) {
        setTopupError(err?.message || "Payment failed to open. Check your internet connection.");
        setTopupLoading(false);
      }
    }
  }

  async function handleWithdraw() {
    if (!profile || !withdrawAmount || Number(withdrawAmount) <= 0) return;
    const amount = Number(withdrawAmount);
    if (amount > (profile.wallet_balance || 0)) return;
    if (!withdrawBank || !withdrawAccount || !withdrawName) return;
    setWithdrawLoading(true);

    try {
      const res = await fetch("/api/payments/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount,
          bank_name:      withdrawBank,
          account_number: withdrawAccount,
          account_name:   withdrawName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        console.error("[Withdraw]", data.error);
        setWithdrawLoading(false);
        return;
      }
      // Optimistically reflect deduction in UI
      setProfile(p => p ? { ...p, wallet_balance: (p.wallet_balance || 0) - amount } : p);
      setWithdrawLoading(false);
      setWithdrawSuccess(true);
      setWithdrawAmount(""); setWithdrawBank(""); setWithdrawAccount(""); setWithdrawName("");
      setTimeout(() => setWithdrawSuccess(false), 5000);
    } catch (err) {
      console.error("[Withdraw] network error", err);
      setWithdrawLoading(false);
    }
  }

  if (loading) {
    return (
      <TwoTonePage hero={
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ width: 160, height: 26, borderRadius: 8 }} className="shimmer" />
          <div style={{ width: 220, height: 40, borderRadius: 10 }} className="shimmer" />
          <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
            {[0,1].map(i => <div key={i} style={{ flex: 1, height: 60, borderRadius: 14 }} className="shimmer" />)}
          </div>
        </div>
      }>
        <div style={{ padding: "0 18px", display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", gap: 4 }}>
            {[...Array(5)].map((_, i) => <div key={i} style={{ width: 80, height: 38, borderRadius: 10 }} className="shimmer" />)}
          </div>
          <div style={{ height: 400, borderRadius: 16 }} className="shimmer" />
        </div>
      </TwoTonePage>
    );
  }

  if (!profile) return null;

  async function togglePref(key: keyof AlertPrefs) {
    const newVal = !alertPrefs[key];
    setAlertPrefs(p => ({ ...p, [key]: newVal }));
    setSavingPref(key);
    await fetch("/api/wallet/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [key]: newVal }),
    });
    setSavingPref(null);
  }

  const walletBal     = profile.wallet_balance || 0;
  const lockedBal     = profile.balance_locked || 0;
  const celyBal       = profile.cely_balance   || 0;
  const tier          = profile.tier || "standard";
  const projSpend     = TIER_MONTHLY[tier] || 0;
  const balanceHealth = walletBal >= projSpend ? "good" : walletBal >= projSpend * 0.5 ? "warning" : "low";
  const healthColor   = { good: "#22C55E", warning: "#F97316", low: "#EF4444" }[balanceHealth];

  const walletTxns = txns.filter((t) => t.type !== "task_reward" && t.type !== "cely_earned");
  const filteredTxns = filterType === "all"
    ? walletTxns
    : filterType === "credit"
      ? walletTxns.filter(t => ["credit", "top_up", "manual_top_up", "deposit"].includes(t.type))
      : walletTxns.filter((t) => t.type === filterType);

  const totalIn  = txns.filter(t => ["credit","top_up","manual_top_up","gift_received"].includes(t.type)).reduce((s, t) => s + t.amount, 0);
  const totalOut = txns.filter(t => ["debit","contribution","gift_sent"].includes(t.type)).reduce((s, t) => s + t.amount, 0);

  const TAB_STYLE = (active: boolean) => ({
    padding: "10px 18px", borderRadius: 10, cursor: "pointer",
    fontFamily: "system-ui, -apple-system, sans-serif", fontSize: 13, fontWeight: 600,
    background: active ? "rgba(212,168,32,0.12)" : "transparent",
    color: active ? "#F0C93A" : "var(--text-muted)",
    border: active ? "1px solid rgba(212,168,32,0.2)" : "1px solid transparent",
    transition: "all 0.2s",
    display: "flex", alignItems: "center", gap: 7, whiteSpace: "nowrap" as const,
  });

  const INPUT = {
    width: "100%", padding: "13px 16px",
    background: "var(--bg-input)",
    border: "1px solid var(--border-input)",
    borderRadius: 12, fontSize: 16, color: "var(--text-primary)", outline: "none",
    fontFamily: "system-ui, -apple-system, sans-serif", transition: "border-color 0.2s",
  };

  const LABEL = {
    fontSize: 12, fontWeight: 700, color: "var(--text-muted)",
    display: "block", marginBottom: 8, textTransform: "uppercase" as const, letterSpacing: "0.08em",
  };

  return (
    <TwoTonePage
      heroPaddingBottom={38}
      pageTitle="Wallet"
      hero={
      <>
        <>
        <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 22, color: "var(--hero-text)", marginBottom: 2 }}>
          My, <span style={{ color: "#F0C93A" }}>Wallet</span> 👋
          </div>
          <div style={{ fontSize: 13, color: "var(--hero-muted)" }}>Here&apos;s your Wallet overview.</div>
        </>
          {/* Available Balance — bank card */}
          <div style={{
            marginTop: 14,
            background: isDark
              ? "linear-gradient(145deg, #040A14 0%, #010204 55%, #030A15 100%)"
              : "linear-gradient(145deg, #0F1E30 0%, #071424 55%, #0C1A2A 100%)",
            border: isDark
              ? "1.5px solid rgba(212,168,32,0.45)"
              : "1.5px solid rgba(212,168,32,0.3)",
            boxShadow: isDark
              ? "0 8px 32px rgba(0,0,0,0.7), inset 0 1px 0 rgba(212,168,32,0.07)"
              : "0 8px 32px rgba(15,30,48,0.25), inset 0 1px 0 rgba(212,168,32,0.05)",
            borderRadius: 20, paddingTop: 20, paddingRight: 22, paddingBottom: 20, paddingLeft: 22, position: "relative", overflow: "hidden",
          }}>
            {/* Card texture */}
            <div style={{
              position: "absolute", inset: 0, opacity: 0.03, pointerEvents: "none",
              background: "repeating-linear-gradient(45deg, rgba(255,255,255,0.08) 0px, rgba(255,255,255,0.08) 1px, transparent 1px, transparent 10px)",
            }} />
            {/* Chip */}
            <div style={{ position: "absolute", top: 16, left: 20, width: 28, height: 20, borderRadius: 4, background: "linear-gradient(135deg, rgba(212,168,32,0.6), rgba(240,201,58,0.4))" }} />
            {/* Wallet address as card number */}
            {profile.wallet_address && (
              <div style={{ position: "absolute", top: 48, left: 20, fontFamily: "Courier New, monospace", fontSize: 12, letterSpacing: "0.2em", color: "rgba(255,255,255,0.45)" }}>
                CELY {profile.wallet_address.slice(0, 4)} {profile.wallet_address.slice(4, 8)} {profile.wallet_address.slice(8, 12)}
              </div>
            )}
            {/* Celeray mark */}
            <div style={{ position: "absolute", top: 14, right: 18, fontSize: 12, fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, color: "rgba(212,168,32,0.4)" }}>C</div>
            <div style={{ position: "relative", zIndex: 1, paddingTop: 60 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
                <ArrowDownCircle size={16} color="rgba(212,168,32,0.7)" strokeWidth={2} />
                <span style={{ fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,0.45)", textTransform: "uppercase", letterSpacing: "0.1em" }}>Available Balance</span>
              </div>
              <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: "clamp(24px,6vw,36px)", color: "#F0C93A", marginBottom: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                ₦{fmt(walletBal)}
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                {([
                  { label: "Top Up",   color: "#D4A820",               tab: "topup" as const },
                  { label: "Withdraw", color: "#F0C93A",               tab: "withdraw" as const },
                  { label: "History",  color: "#F0C93A", tab: "history" as const },
                ] as const).map(a => (
                  <button key={a.label} onClick={() => { setActiveTab(a.tab); setTimeout(() => tabContentRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); }} style={{
                    flex: 1, padding: "8px 4px", borderRadius: 9, border: "none",
                    background: `${a.color}18`, outline: `1px solid ${a.color}44`,
                    color: a.color, fontSize: 11, fontWeight: 700, cursor: "pointer",
                  }}>{a.label}</button>
                ))}
              </div>
            </div>
          </div>

          {/* Birthday Fund — when locked balance exists and birthday was at most 1 day ago */}
          {lockedBal > 0 && (() => {
            const bdayDate = birthdayProgress?.birthday_date ? new Date(birthdayProgress.birthday_date) : null;
            const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);

            // Hide from 2 days after the birthday onward
            if (bdayDate) {
              const bdayStart = new Date(bdayDate); bdayStart.setHours(0, 0, 0, 0);
              const daysPast = Math.floor((todayStart.getTime() - bdayStart.getTime()) / 86400000);
              if (daysPast > 1) return null;
            }

            const nowH = new Date();
            const bdayDays = bdayDate
              ? Math.max(0, Math.ceil((bdayDate.getTime() - nowH.setHours(0,0,0,0)) / 86400000))
              : null;
            const isBdayToday = bdayDays === 0;
            const bdayPct = birthdayProgress
              ? Math.min((birthdayProgress.collected_amount / Math.max(walletBal + lockedBal, 1)) * 100, 100)
              : 0;
            return (
              <div style={{ marginTop: 10, background: "rgba(212,168,32,0.08)", border: "1px solid rgba(212,168,32,0.25)", borderRadius: 18, padding: "18px 22px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
                  <Lock size={14} color="#D4A820" strokeWidth={2} />
                  <span style={{ fontSize: 11, fontWeight: 700, color: "#D4A820", textTransform: "uppercase", letterSpacing: "0.1em" }}>Birthday Fund</span>
                </div>
                <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: "clamp(18px,4vw,26px)", color: "var(--hero-text)", marginBottom: 8, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  ₦{fmt(lockedBal)}
                </div>
                {birthdayProgress && (
                  <div style={{ fontSize: 11, color: "var(--hero-muted)", marginBottom: 8 }}>
                    From {birthdayProgress.contributor_count} community member{birthdayProgress.contributor_count !== 1 ? "s" : ""}
                  </div>
                )}
                <div style={{ height: 6, background: "rgba(255,255,255,0.08)", borderRadius: 99, overflow: "hidden", marginBottom: 8 }}>
                  <div style={{ height: "100%", borderRadius: 99, width: `${bdayPct}%`, background: "linear-gradient(90deg,#D4A820,#F0C93A)" }} />
                </div>
                <div style={{ fontSize: 12, fontWeight: 600, color: isBdayToday ? "#22C55E" : "#D4A820" }}>
                  {isBdayToday
                    ? birthdayProgress?.payout_processed ? "Payout released!" : "Payout processing…"
                    : bdayDays !== null ? `Unlocks in ${bdayDays} day${bdayDays !== 1 ? "s" : ""}` : "Locked until birthday"
                  }
                </div>
              </div>
            );
          })()}
        </>
      }
    >
      <WalletPots />
<style>{`
        .tab-strip::-webkit-scrollbar { display: none; }
        [data-theme="light"] .wallet-card { background: var(--bg-card) !important; border-color: var(--border-default) !important; }
        [data-theme="light"] .wallet-balance-card { background: linear-gradient(135deg, var(--bg-secondary), #C8D8F8) !important; border-color: var(--border-strong) !important; }
        [data-theme="light"] .wallet-cely-card { background: rgba(212,168,32,0.08) !important; }
        [data-theme="light"] .wallet-currency-btn { background: var(--bg-input) !important; border-color: var(--border-default) !important; color: var(--text-primary) !important; }
      `}</style>
      <div style={{ padding: "0 18px", color: "var(--text-primary)" }}>

      {/* BALANCE SECTION */}
      <div style={{ marginBottom: 20 }}>

        {/* Row 1: $CELY full width */}
        <div className="wallet-cely-card" style={{
          background: "rgba(212,168,32,0.06)",
          border: "1px solid rgba(212,168,32,0.18)", borderRadius: 18,
          padding: "20px", marginBottom: 12,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10 }}>
            <Coins size={13} color="#F0C93A" strokeWidth={2} />
            <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em" }}>$CELY Balance</span>
          </div>
          <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: "clamp(18px,4vw,32px)", color: "#F0C93A", marginBottom: 10, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {fmtShort(celyBal)}
          </div>
          <div style={{ fontSize: 11, color: "var(--text-label)", lineHeight: 1.3 }}>Testnet · Converts at TGE</div>
        </div>

        {/* Row 2: Collapsible projection */}
        {(() => {
          const projTotal    = upcomingBdays.reduce((s, b) => s + b.suggestedAmount, 0)
                             + missedItems.reduce((s, m) => s + m.amount, 0);
          const coverPct     = projTotal > 0 ? Math.min((walletBal / projTotal) * 100, 100) : 100;
          const coverColor   = coverPct >= 100 ? "#22C55E" : coverPct >= 50 ? "#F97316" : "#EF4444";
          return (
            <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 18, overflow: "hidden" }}>
              {/* Header — always visible */}
              <button
                onClick={() => setProjExpanded(p => !p)}
                style={{ width: "100%", background: "none", border: "none", cursor: "pointer", padding: "18px 20px", textAlign: "left" }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <Calendar size={13} color="rgba(255,255,255,0.4)" strokeWidth={2} />
                    <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em" }}>This Month&apos;s Projection</span>
                    <span style={{ fontSize: 10, padding: "1px 7px", borderRadius: 99, background: "rgba(212,168,32,0.12)", color: "#D4A820", fontWeight: 700, border: "1px solid rgba(212,168,32,0.2)" }}>Suggested</span>
                  </div>
                  <span style={{ fontSize: 18, color: "var(--text-muted)", lineHeight: 1, transform: projExpanded ? "rotate(180deg)" : "none", display: "inline-block", transition: "transform 0.2s" }}>›</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 10 }}>
                  <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: "clamp(22px,4vw,34px)", color: "var(--text-primary)" }}>
                    ₦{fmt(projTotal)}
                  </div>
                  <div style={{ fontSize: 12, color: coverColor, fontWeight: 700 }}>
                    {coverPct >= 100 ? "Fully covered" : `${Math.round(coverPct)}% covered`}
                  </div>
                </div>
                <div style={{ height: 6, background: "rgba(255,255,255,0.08)", borderRadius: 99, overflow: "hidden" }}>
                  <div style={{ height: "100%", borderRadius: 99, transition: "width 1s", width: `${coverPct}%`, background: `linear-gradient(90deg,${coverColor}88,${coverColor})` }} />
                </div>
              </button>

              {/* Expandable detail */}
              {projExpanded && (
                <div style={{ borderTop: "1px solid var(--border-subtle)", padding: "16px 20px", display: "flex", flexDirection: "column", gap: 8 }}>
                  {upcomingBdays.length === 0 && missedItems.length === 0 && (
                    <div style={{ fontSize: 13, color: "var(--text-muted)", textAlign: "center", padding: "12px 0" }}>No upcoming birthdays or missed contributions this month.</div>
                  )}

                  {upcomingBdays.length > 0 && (
                    <>
                      <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 4 }}>Upcoming this month</div>
                      {upcomingBdays.map(b => {
                        const ah = b.account_health;
                        const ahColor = ah === null ? "#888" : ah >= 75 ? "#22C55E" : ah >= 50 ? "#F97316" : "#EF4444";
                        const isFlagOpen = openFlagId === b.id;
                        const detail = flagDetails[b.id];
                        return (
                          <div key={b.id}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", background: "var(--bg-secondary)", borderRadius: isFlagOpen ? "10px 10px 0 0" : 10 }}>
                              <div>
                                <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", display: "flex", alignItems: "center", gap: 6 }}>
                                  {b.full_name}
                                  {!b.birthday_eligible && (
                                    <button
                                      onClick={async () => {
                                        const next = openFlagId === b.id ? null : b.id;
                                        setOpenFlagId(next);
                                        if (next && !flagDetails[b.id]) {
                                          const { data } = await supabase.from("mod_flags").select("reason, health_at_flag, created_at").eq("user_id", b.id).maybeSingle();
                                          setFlagDetails(prev => ({ ...prev, [b.id]: data ?? null }));
                                        }
                                      }}
                                      style={{ background: "none", border: "none", cursor: "pointer", padding: 0, fontSize: 12, lineHeight: 1 }}
                                      title="Birthday eligibility suspended"
                                    >🚩</button>
                                  )}
                                </div>
                                <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 2 }}>
                                  <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{b.daysUntil === 0 ? "Today" : `In ${b.daysUntil} day${b.daysUntil !== 1 ? "s" : ""}`}</span>
                                  {ah !== null && (
                                    <span style={{ fontSize: 10, fontWeight: 700, color: ahColor, background: `${ahColor}18`, border: `1px solid ${ahColor}33`, borderRadius: 99, padding: "1px 6px" }}>
                                      ♥ {ah}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 14, color: "#1A8FBF" }}>
                                {b.suggestedAmount > 0 ? `₦${fmt(b.suggestedAmount)}` : "No min set"}
                              </div>
                            </div>
                            {isFlagOpen && (
                              <div style={{
                                padding: "10px 12px", borderRadius: "0 0 10px 10px",
                                background: "rgba(239,68,68,0.06)", border: "1px solid rgba(239,68,68,0.18)",
                                borderTop: "none",
                              }}>
                                {detail === undefined ? (
                                  <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Loading…</div>
                                ) : detail === null ? (
                                  <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Birthday eligibility suspended by mod.</div>
                                ) : (
                                  <div style={{ fontSize: 11, color: "var(--text-muted)", lineHeight: 1.6 }}>
                                    <div style={{ fontWeight: 700, color: "#EF4444", marginBottom: 2 }}>Birthday eligibility suspended</div>
                                    <div><strong>Reason:</strong> {detail.reason}</div>
                                    <div><strong>Health at review:</strong> {detail.health_at_flag}/100</div>
                                    <div><strong>Date:</strong> {new Date(detail.created_at).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}</div>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </>
                  )}

                  {missedItems.length > 0 && (
                    <>
                      <div style={{ fontSize: 10, fontWeight: 700, color: "#EF4444", textTransform: "uppercase", letterSpacing: "0.08em", marginTop: 8, marginBottom: 4 }}>Missed — suggested catch-up</div>
                      {missedItems.map(m => (
                        <div key={m.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", background: "rgba(239,68,68,0.06)", border: "1px solid rgba(239,68,68,0.15)", borderRadius: 10 }}>
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>{m.recipient_name}</div>
                            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Due {new Date(m.due_date).toLocaleDateString("en-NG", { day: "numeric", month: "short" })}</div>
                          </div>
                          <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 14, color: "#EF4444" }}>₦{fmt(m.amount)}</div>
                        </div>
                      ))}
                    </>
                  )}

                  <div style={{ fontSize: 11, color: "var(--text-disabled)", textAlign: "center", marginTop: 6, lineHeight: 1.6 }}>
                    Suggestions are based on community minimum (₦{fmt(communityMin)}) and past defaults.
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </div>

      {/* TABS */}
      <div className="tab-strip" style={{ display: "flex", gap: 6, marginBottom: 24, background: "var(--bg-card)", padding: 6, borderRadius: 14, overflowX: "auto", scrollbarWidth: "none" } as React.CSSProperties}>
        {(["overview","topup","withdraw","history","cards","bank-accounts"] as const).map((tab) => (
          <button key={tab} onClick={() => setActiveTab(tab)} style={TAB_STYLE(activeTab === tab)}>
            {tab === "overview"      && <LayoutGrid size={14} />}
            {tab === "topup"         && <ArrowDownToLine size={14} />}
            {tab === "withdraw"      && <ArrowUpFromLine size={14} />}
            {tab === "history"       && <ClipboardList size={14} />}
            {tab === "cards"         && <CreditCard size={14} />}
            {tab === "bank-accounts" && <Building2 size={14} />}
            {tab === "overview" ? "Overview" : tab === "topup" ? "Top Up" : tab === "withdraw" ? "Withdraw" : tab === "history" ? "History" : tab === "cards" ? "Cards" : "Bank Accounts"}
          </button>
        ))}
      </div>

      <div ref={tabContentRef} />

      {/* ── TAB: OVERVIEW ── */}
      {activeTab === "overview" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>

          {/* Wallet health */}
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 16, padding: "22px" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 18 }}>
              Wallet Health
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 20 }}>
              <div style={{ width: 56, height: 56, borderRadius: "50%", border: `3px solid ${healthColor}`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <span style={{ fontSize: 22 }}>{balanceHealth === "good" ? "✅" : balanceHealth === "warning" ? "⚠️" : "🔴"}</span>
              </div>
              <div>
                <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 18, color: healthColor, marginBottom: 2, textTransform: "capitalize" }}>
                  {balanceHealth === "good" ? "Good" : balanceHealth === "warning" ? "Needs attention" : "Low — act now"}
                </div>
                <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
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
              <div key={r.label} style={{ display: "flex", justifyContent: "space-between", padding: "9px 0", borderBottom: "1px solid var(--border-subtle)", fontSize: 13 }}>
                <span style={{ color: "var(--text-muted)" }}>{r.label}</span>
                <span style={{ color: r.color || "var(--text-primary)", fontWeight: 600 }}>{r.val}</span>
              </div>
            ))}

            {profile.wallet_address && (
              <div style={{ paddingTop: 12 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>
                  Wallet Address
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--bg-input)", border: "1px solid var(--border-input)", borderRadius: 10, padding: "9px 12px" }}>
                  <span style={{ flex: 1, fontFamily: "monospace", fontSize: 11, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {profile.wallet_address}
                  </span>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(profile.wallet_address!);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    }}
                    style={{ flexShrink: 0, padding: "4px 10px", borderRadius: 7, border: "none", background: copied ? "rgba(34,197,94,0.15)" : "var(--bg-card-hover)", color: copied ? "#22C55E" : "var(--text-muted)", fontSize: 11, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: 4, transition: "all 0.2s" }}
                  >
                    {copied ? <><Check size={11} /> Copied</> : <>Copy</>}
                  </button>
                </div>
              </div>
            )}

            <button onClick={() => setActiveTab("topup")} style={{
              marginTop: 16, width: "100%", padding: "11px", borderRadius: 10, border: "none",
              background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18",
              fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 14, cursor: "pointer",
            }}>
              Top up wallet →
            </button>
          </div>

          {/* Smart Alerts */}
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 16, padding: "22px" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 18 }}>
              Smart Alerts
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {([
                { key: "low_balance"        as const, icon: <Bell       size={15} strokeWidth={2} />, title: "Low balance alert",         desc: "Notify when wallet drops below ₦5,000",              color: "#D4A820" },
                { key: "monthly_projection" as const, icon: <Calendar   size={15} strokeWidth={2} />, title: "Monthly spend projection",   desc: "Projection sent on the 1st of every month",          color: "#D4A820" },
                { key: "birthday_due"       as const, icon: <Cake       size={15} strokeWidth={2} />, title: "Birthday contribution due",  desc: "Alert 48h and 24h before contribution deadline",     color: "#D4A820" },
                { key: "auto_debit"         as const, icon: <CreditCard size={15} strokeWidth={2} />, title: "Auto-debit notification",    desc: "Notify when a scheduled contribution is processed",  color: "#D4A820" },
              ] as const).map((a) => {
                const active    = alertPrefs[a.key];
                const isSaving  = savingPref === a.key;
                return (
                  <div key={a.key} style={{
                    display: "flex", alignItems: "center", gap: 12, padding: "12px 14px",
                    background: "var(--bg-secondary)", border: "1px solid var(--border-subtle)", borderRadius: 10,
                  }}>
                    <div style={{ flexShrink: 0, color: a.color, display: "flex" }}>{a.icon}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", marginBottom: 1 }}>{a.title}</div>
                      <div style={{ fontSize: 11, color: "var(--text-label)", lineHeight: 1.5 }}>{a.desc}</div>
                    </div>
                    <button
                      onClick={() => togglePref(a.key)}
                      disabled={isSaving}
                      style={{
                        width: 40, height: 22, borderRadius: 99, border: "none",
                        cursor: isSaving ? "default" : "pointer", flexShrink: 0,
                        background: active ? `linear-gradient(90deg,${a.color}99,${a.color})` : "var(--border-strong)",
                        position: "relative", transition: "background 0.25s",
                        opacity: isSaving ? 0.6 : 1,
                      }}
                    >
                      <div style={{
                        position: "absolute", top: 4, width: 14, height: 14, borderRadius: "50%", background: "white",
                        left: active ? 22 : 4, transition: "left 0.25s",
                      }} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

        </div>
      )}

      {/* ── TAB: TOP UP ── */}
      {activeTab === "topup" && (
        <div style={{ maxWidth: 520 }}>
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 16, padding: "28px" }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 24 }}>Fund Your Wallet</div>

            {topupSuccess && (
              <div style={{ marginBottom: 20, padding: "14px 16px", background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.25)", borderRadius: 10, fontSize: 13, color: "#86EFAC", display: "flex", gap: 10, alignItems: "center" }}>
                <span>✅</span> Wallet topped up successfully!
              </div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>

              {/* Currency */}
              <div>
                <label style={LABEL}>Currency</label>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
                  {CURRENCIES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setTopupCurrency(c.id)}
                      style={{
                        padding: "10px 6px", borderRadius: 10, border: `2px solid ${topupCurrency === c.id ? c.color : "var(--border-default)"}`,
                        background: topupCurrency === c.id ? `${c.color}18` : "var(--bg-card)",
                        cursor: "pointer", transition: "all 0.2s", textAlign: "center",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "center", marginBottom: 4 }}>{c.icon}</div>
                      <div style={{ fontSize: 10, color: topupCurrency === c.id ? c.color : "var(--text-muted)", fontWeight: 700 }}>{c.label}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Amount */}
              <div>
                <label style={LABEL}>Amount</label>
                <div style={{ position: "relative" }}>
                  <span style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", fontSize: 15, pointerEvents: "none" }}>
                    {topupCurrency === "ngn" ? "₦" : topupCurrency === "cely" ? "$CELY" : "$"}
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
                        padding: "5px 12px", borderRadius: 8, border: "1px solid var(--border-strong)",
                        background: topupAmount === a ? "rgba(212,168,32,0.12)" : "var(--bg-card)",
                        color: topupAmount === a ? "#F0C93A" : "var(--text-muted)",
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
                  {([
                    { id: "bank",   icon: <Building2 size={20} strokeWidth={1.8} />,  label: "Bank Transfer",  desc: "Transfer from any Nigerian bank" },
                    { id: "card",   icon: <CreditCard size={20} strokeWidth={1.8} />, label: "Debit Card",     desc: "Visa, Mastercard, Verve" },
                    { id: "ussd",   icon: <Smartphone size={20} strokeWidth={1.8} />, label: "USSD",           desc: "*737#, *901# and more" },
                    { id: "crypto", icon: <Bitcoin size={20} strokeWidth={1.8} />,    label: "Crypto Deposit", desc: "USDT" },
                  ] as const).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                      setTopupMethod(m.id);
                      setTopupError("");
                      if (m.id === "card") {
                        const def = savedCards.find(c => c.is_default) || savedCards[0];
                        setSelectedCardId(def?.id ?? null);
                      }
                    }}
                      style={{
                        display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", borderRadius: 12,
                        border: `2px solid ${topupMethod === m.id ? "rgba(212,168,32,0.4)" : "var(--border-subtle)"}`,
                        background: topupMethod === m.id ? "rgba(212,168,32,0.06)" : "var(--bg-card)",
                        cursor: "pointer", transition: "all 0.2s", textAlign: "left",
                      }}
                    >
                      <span style={{ flexShrink: 0, color: topupMethod === m.id ? "#D4A820" : "var(--text-muted)", display: "flex" }}>{m.icon}</span>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>{m.label}</div>
                        <div style={{ fontSize: 11, color: "var(--text-label)" }}>{m.desc}</div>
                      </div>
                      {topupMethod === m.id && <span style={{ color: "#D4A820", fontSize: 16, flexShrink: 0 }}>✓</span>}
                    </button>
                  ))}
                </div>
              </div>

              {/* Saved card picker — shown when Debit Card is selected and cards exist */}
              {topupMethod === "card" && savedCards.length > 0 && (
                <div>
                  <label style={LABEL}>Charge card</label>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {savedCards.map((card) => {
                      const brand = card.card_type?.toLowerCase() || "";
                      const brandColor = brand.includes("visa") ? "#1A56DB" : brand.includes("master") ? "#EB001B" : brand.includes("verve") ? "#057A55" : "#D4A820";
                      const isSelected = selectedCardId === card.id;
                      return (
                        <button
                          key={card.id}
                          type="button"
                          onClick={() => setSelectedCardId(card.id)}
                          style={{
                            display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", borderRadius: 12, textAlign: "left",
                            border: `2px solid ${isSelected ? "rgba(212,168,32,0.5)" : "var(--border-subtle)"}`,
                            background: isSelected ? "rgba(212,168,32,0.07)" : "var(--bg-card)",
                            cursor: "pointer", transition: "all 0.2s",
                          }}
                        >
                          <div style={{ width: 36, height: 36, borderRadius: 8, background: `${brandColor}18`, border: `1px solid ${brandColor}33`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, fontSize: 18 }}>💳</div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", textTransform: "capitalize" }}>
                              {card.card_type || "Card"} •••• {card.last4}
                              {card.is_default && <span style={{ marginLeft: 6, fontSize: 10, padding: "1px 6px", borderRadius: 99, background: "rgba(212,168,32,0.15)", color: "#D4A820", border: "1px solid rgba(212,168,32,0.25)" }}>DEFAULT</span>}
                            </div>
                            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{card.bank} · Expires {card.exp_month}/{card.exp_year}</div>
                          </div>
                          {isSelected && <span style={{ color: "#D4A820", fontSize: 16, flexShrink: 0 }}>✓</span>}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setSelectedCardId(null)}
                      style={{
                        display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", borderRadius: 12, textAlign: "left",
                        border: `2px solid ${selectedCardId === null ? "rgba(212,168,32,0.5)" : "var(--border-subtle)"}`,
                        background: selectedCardId === null ? "rgba(212,168,32,0.07)" : "var(--bg-card)",
                        cursor: "pointer", transition: "all 0.2s",
                      }}
                    >
                      <div style={{ width: 36, height: 36, borderRadius: 8, background: "var(--bg-card-hover)", border: "1px solid var(--border-default)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, fontSize: 18 }}>➕</div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>Use a new card</div>
                        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Opens Paystack checkout</div>
                      </div>
                      {selectedCardId === null && <span style={{ color: "#D4A820", fontSize: 16, flexShrink: 0 }}>✓</span>}
                    </button>
                  </div>
                </div>
              )}

              {/* Summary */}
              {topupAmount && Number(topupAmount) > 0 && (
                <div style={{ background: "rgba(212,168,32,0.06)", border: "1px solid rgba(212,168,32,0.15)", borderRadius: 12, padding: "14px 16px" }}>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10, fontWeight: 700 }}>Summary</div>
                  {[
                    { label: "Amount",      val: `₦${fmt(Number(topupAmount))}` },
                    { label: "Method",      val: topupMethod === "bank" ? "Bank Transfer" : topupMethod === "card" ? "Card" : topupMethod === "ussd" ? "USSD" : "Crypto" },
                    { label: "Fee",         val: "₦0 (testnet)" },
                    { label: "You receive", val: `₦${fmt(Number(topupAmount))}` },
                  ].map((r) => (
                    <div key={r.label} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 6 }}>
                      <span style={{ color: "var(--text-muted)" }}>{r.label}</span>
                      <span style={{ color: "var(--text-primary)", fontWeight: 600 }}>{r.val}</span>
                    </div>
                  ))}
                </div>
              )}

              {topupError && (
                <div style={{ padding: "12px 14px", background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.25)", borderRadius: 10, fontSize: 13, color: "#FCA5A5" }}>
                  {topupError}
                </div>
              )}

              <button
                onClick={handleTopup}
                disabled={topupLoading || !topupAmount || Number(topupAmount) <= 0}
                style={{
                  width: "100%", padding: "14px", borderRadius: 12, border: "none",
                  background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18",
                  fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 15,
                  cursor: topupLoading || !topupAmount ? "not-allowed" : "pointer",
                  opacity: topupLoading || !topupAmount || Number(topupAmount) <= 0 ? 0.6 : 1,
                  transition: "all 0.2s",
                }}
              >
                {topupLoading
                  ? "Processing…"
                  : topupMethod === "card" && selectedCardId
                    ? `Charge Card ₦${topupAmount ? fmt(Number(topupAmount)) : "0.00"} →`
                    : `Top Up ₦${topupAmount ? fmt(Number(topupAmount)) : "0.00"} →`}
              </button>

              <p style={{ fontSize: 11, color: "var(--text-disabled)", textAlign: "center", lineHeight: 1.6 }}>
                Payments are processed via Paystack. Real payment rails activate on mainnet launch.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB: WITHDRAW ── */}
      {activeTab === "withdraw" && (
        <div style={{ maxWidth: 520 }}>
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 16, padding: "28px" }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 6 }}>Withdraw Funds</div>
            <div style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 24 }}>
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
                  <span style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", fontSize: 15, pointerEvents: "none" }}>₦</span>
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
                        padding: "5px 12px", borderRadius: 8, border: "1px solid var(--border-strong)",
                        background: "var(--bg-card)", color: "var(--text-muted)",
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
                  <div style={{ fontSize: 12, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10, fontWeight: 700 }}>
                    Withdrawal summary
                  </div>
                  {[
                    { label: "Withdraw",           val: `₦${fmt(Number(withdrawAmount))}` },
                    { label: "Processing fee",      val: "₦0 (testnet)" },
                    { label: "Remaining balance",   val: `₦${fmt(walletBal - Number(withdrawAmount))}` },
                    { label: "Destination",         val: withdrawBank ? `${withdrawBank} — ${withdrawAccount}` : "Not set" },
                  ].map((r) => (
                    <div key={r.label} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 6 }}>
                      <span style={{ color: "var(--text-muted)" }}>{r.label}</span>
                      <span style={{ color: "var(--text-primary)", fontWeight: 600 }}>{r.val}</span>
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
  fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 15,
  cursor: withdrawLoading ? "not-allowed" : "pointer",
  opacity: withdrawLoading || !withdrawAmount || Number(withdrawAmount) <= 0 || Number(withdrawAmount) > walletBal || !withdrawBank || !withdrawAccount ? 0.5 : 1,
  transition: "all 0.2s",
}}
              >
                {withdrawLoading ? "Processing…" : "Withdraw Funds →"}
              </button>

              <p style={{ fontSize: 11, color: "var(--text-disabled)", textAlign: "center", lineHeight: 1.6 }}>
                Withdrawals are simulated on testnet. Real bank transfers via Paystack activate on mainnet.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB: HISTORY ── */}
      {activeTab === "history" && (
        <div>
          {/* Filter + sync */}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 20, alignItems: "center" }}>
            {[
              { val: "all",           label: "All" },
              { val: "credit",        label: "Top-ups" },
              { val: "debit",         label: "Withdrawals" },
              { val: "contribution",  label: "Contributions" },
              { val: "gift_sent",     label: "Gifts sent" },
              { val: "gift_received", label: "Gifts received" },
            ].map((f) => (
              <button
                key={f.val}
                onClick={() => setFilterType(f.val)}
                style={{
                  padding: "7px 14px", borderRadius: 99, cursor: "pointer", fontSize: 12, fontWeight: 600,
                  background: filterType === f.val ? "rgba(212,168,32,0.15)" : "var(--bg-card)",
                  color: filterType === f.val ? "#F0C93A" : "var(--text-muted)",
                  border: filterType === f.val ? "1px solid rgba(212,168,32,0.25)" : "1px solid var(--border-subtle)",
                  transition: "all 0.2s",
                }}
              >
                {f.label}
              </button>
            ))}
            <button
              onClick={async () => {
                setSyncing(true); setSyncMsg("");
                try {
                  const res = await fetch("/api/payments/sync-history", { method: "POST" });
                  const d = await res.json();
                  setSyncMsg(d.synced > 0 ? `Synced ${d.synced}` : "Up to date");
                  if (d.synced > 0) {
                    const { data: { user } } = await supabase.auth.getUser();
                    if (user) {
                      const [txRes, profRes] = await Promise.all([
                        supabase.from("transactions").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(50),
                        supabase.from("profiles").select("wallet_balance").eq("id", user.id).single(),
                      ]);
                      if (txRes.data) setTxns(txRes.data as Transaction[]);
                      if (profRes.data) setProfile(p => p ? { ...p, wallet_balance: profRes.data!.wallet_balance } : p);
                    }
                  }
                } catch { setSyncMsg("Failed"); }
                setSyncing(false);
                setTimeout(() => setSyncMsg(""), 4000);
              }}
              disabled={syncing}
              style={{ marginLeft: "auto", flexShrink: 0, padding: "7px 14px", borderRadius: 99, fontSize: 12, fontWeight: 600, cursor: syncing ? "default" : "pointer", background: "var(--bg-card)", color: syncing ? "var(--text-muted)" : "#D4A820", border: "1px solid rgba(212,168,32,0.25)", opacity: syncing ? 0.6 : 1, transition: "all 0.2s" }}
            >
              {syncing ? "Syncing…" : syncMsg || "Sync history"}
            </button>
          </div>

          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 16, overflow: "hidden" }}>
            {filteredTxns.length === 0 ? (
              <div style={{ textAlign: "center", padding: "60px 24px" }}>
                <div style={{ fontSize: 40, marginBottom: 12 }}>📭</div>
                <div style={{ fontSize: 14, color: "var(--text-label)" }}>No transactions found</div>
              </div>
            ) : (
              filteredTxns.map((t, i) => {
                const TYPE_META: Record<string, { icon: React.ReactNode; color: string; label: string }> = {
                  credit:                         { icon: <ArrowDownCircle size={18} />,  color: "#22C55E", label: "Wallet Top-up" },
                  top_up:                         { icon: <ArrowDownCircle size={18} />,  color: "#22C55E", label: "Wallet Top-up" },
                  manual_top_up:                  { icon: <ArrowDownCircle size={18} />,  color: "#22C55E", label: "Wallet Top-up" },
                  deposit:                        { icon: <ArrowDownCircle size={18} />,  color: "#22C55E", label: "Wallet Top-up" },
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
                const meta = TYPE_META[t.type] || { icon: <WalletIcon size={18} />, color: "#888", label: t.type };
                const isIn = t.direction === "credit" || (!t.direction && ["credit","top_up","manual_top_up","gift_received","birthday_payout_unlocked","birthday_contribution_received","transfer_received"].includes(t.type));
                const isCelyOnly = t.type === "task_reward";
                const amtColor = t.is_locked ? "#D4A820" : isIn ? "#22C55E" : "#EF4444";
                const txId = t.transaction_id;

                return (
                  <div
                    key={t.id}
                    style={{
                      display: "flex", alignItems: "flex-start", gap: 14,
                      padding: "16px 20px",
                      borderBottom: i < filteredTxns.length - 1 ? "1px solid var(--border-subtle)" : "none",
                      transition: "background 0.15s",
                    }}
                    onMouseOver={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.02)"}
                    onMouseOut={(e) => e.currentTarget.style.background = "transparent"}
                  >
                    {/* Icon */}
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

                    {/* Details */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", marginBottom: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {t.description || meta.label}
                      </div>
                      <div style={{ fontSize: 12, color: "var(--text-label)", marginBottom: t.is_locked || t.balance_after !== undefined ? 4 : 0 }}>
                        {new Date(t.created_at).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}
                        {" · "}
                        <span style={{ color: t.status === "completed" ? "#22C55E" : "#F97316", fontWeight: 600, textTransform: "capitalize" }}>
                          {t.status}
                        </span>
                      </div>
                      {t.is_locked && t.unlocks_at && (
                        <div style={{ fontSize: 11, color: "#D4A820", display: "flex", alignItems: "center", gap: 4, marginBottom: 3 }}>
                          <Lock size={10} /> Locked until {new Date(t.unlocks_at).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}
                        </div>
                      )}
                      {txId && (
                        <div
                          style={{ fontFamily: "monospace", fontSize: 10, color: "var(--text-muted)", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}
                          onClick={() => { navigator.clipboard.writeText(txId); setTxnCopied(txId); setTimeout(() => setTxnCopied(null), 2000); }}
                          title="Click to copy"
                        >
                          {txId}
                          {txnCopied === txId ? <Check size={9} color="#22C55E" /> : <Copy size={9} />}
                        </div>
                      )}
                    </div>

                    {/* Amount */}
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
              })
            )}
          </div>
        </div>
      )}

      {/* ── TAB: CARDS ── */}
      {activeTab === "cards" && (
        <div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
            <div>
              <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 18, color: "var(--text-primary)", marginBottom: 4 }}>Saved Cards</div>
              <div style={{ fontSize: 13, color: "var(--text-muted)" }}>Saved cards can be used for faster top-ups.</div>
            </div>
            <button
              onClick={openAddCard}
              disabled={addingCard || !paystackReady}
              style={{ display: "flex", alignItems: "center", gap: 6, padding: "9px 16px", borderRadius: 10, border: "none", cursor: (addingCard || !paystackReady) ? "not-allowed" : "pointer", background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 13, opacity: (addingCard || !paystackReady) ? 0.6 : 1 }}
            >
              <Plus size={14} /> {addingCard ? "Opening…" : !paystackReady ? "Loading…" : "Add Card"}
            </button>
          </div>

          {cardSaved && (
            <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 16px", background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.25)", borderRadius: 12, marginBottom: 16, fontSize: 13, color: "#22C55E", fontWeight: 600 }}>
              <Check size={14} /> Card saved successfully.
            </div>
          )}
          {addCardError && (
            <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 16px", background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.25)", borderRadius: 12, marginBottom: 16, fontSize: 13, color: "#FCA5A5" }}>
              {addCardError}
            </div>
          )}

          {savedCards.length === 0 ? (
            <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 16, padding: "48px 24px", textAlign: "center" }}>
              <div style={{ fontSize: 40, marginBottom: 12 }}>💳</div>
              <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 16, color: "var(--text-primary)", marginBottom: 6 }}>No saved cards yet</div>
              <div style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 20 }}>Add a card to enable faster top-ups. A ₦50 authorization charge is made and refunded.</div>
              <button onClick={openAddCard} disabled={addingCard} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "10px 20px", borderRadius: 10, border: "none", cursor: "pointer", background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 13 }}>
                <Plus size={14} /> Add Card via Paystack
              </button>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {savedCards.map((card) => {
                const brand = card.card_type?.toLowerCase() || "";
                const brandIcon = brand.includes("visa") ? "💳" : brand.includes("master") ? "💳" : brand.includes("verve") ? "💳" : "💳";
                const brandColor = brand.includes("visa") ? "#1A56DB" : brand.includes("master") ? "#EB001B" : brand.includes("verve") ? "#057A55" : "#D4A820";
                return (
                  <div key={card.id} style={{ background: "var(--bg-card)", border: `1px solid ${card.is_default ? "rgba(212,168,32,0.35)" : "var(--border-default)"}`, borderRadius: 14, padding: "18px 20px", display: "flex", alignItems: "center", gap: 14 }}>
                    <div style={{ width: 48, height: 48, borderRadius: 12, background: `${brandColor}18`, border: `1px solid ${brandColor}33`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, fontSize: 22 }}>
                      {brandIcon}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 3 }}>
                        <span style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 14, color: "var(--text-primary)", textTransform: "capitalize" }}>
                          {card.card_type || "Card"} •••• {card.last4}
                        </span>
                        {card.is_default && (
                          <span style={{ fontSize: 10, fontWeight: 700, padding: "1px 7px", borderRadius: 99, background: "rgba(212,168,32,0.15)", color: "#D4A820", border: "1px solid rgba(212,168,32,0.25)" }}>DEFAULT</span>
                        )}
                      </div>
                      <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                        {card.bank} · Expires {card.exp_month}/{card.exp_year}
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                      {!card.is_default && (
                        <button onClick={() => setDefaultCard(card.id)} title="Set as default" style={{ width: 34, height: 34, borderRadius: 8, background: "rgba(212,168,32,0.08)", border: "1px solid rgba(212,168,32,0.2)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", color: "#D4A820" }}>
                          <Star size={14} strokeWidth={2} />
                        </button>
                      )}
                      <button onClick={() => deleteCard(card.id)} title="Remove" style={{ width: 34, height: 34, borderRadius: 8, background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", color: "#EF4444" }}>
                        <Trash2 size={14} strokeWidth={2} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div style={{ marginTop: 20, display: "flex", alignItems: "center", gap: 8, padding: "12px 16px", background: "var(--bg-card)", border: "1px solid var(--border-subtle)", borderRadius: 12, fontSize: 12, color: "var(--text-muted)" }}>
            <ShieldCheck size={14} color="#22C55E" />
            Card details are tokenized and stored securely by Paystack. Celeray never stores your full card number.
          </div>
        </div>
      )}

      {/* ── TAB: BANK ACCOUNTS ── */}
      {activeTab === "bank-accounts" && (
        <div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
            <div>
              <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 18, color: "var(--text-primary, white)", marginBottom: 4 }}>Saved Bank Accounts</div>
              <div style={{ fontSize: 13, color: "var(--text-muted, rgba(255,255,255,0.45))" }}>Used for withdrawals. Set one as default.</div>
            </div>
            {!addingBank && (
              <button
                onClick={() => setAddingBank(true)}
                style={{ display: "flex", alignItems: "center", gap: 6, padding: "9px 16px", borderRadius: 10, border: "none", cursor: "pointer", background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 13 }}
              >
                <Plus size={14} /> Add Account
              </button>
            )}
          </div>

          {bankSaved && (
            <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 16px", background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.25)", borderRadius: 12, marginBottom: 16, fontSize: 13, color: "#22C55E", fontWeight: 600 }}>
              <Check size={14} /> Bank account saved successfully.
            </div>
          )}

          {/* Add account form */}
          {addingBank && (
            <div style={{ background: "var(--card-solid, #0A1628)", border: "1px solid var(--border-light, rgba(255,255,255,0.1))", borderRadius: 16, padding: "20px 20px 24px", marginBottom: 20 }}>
              <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 15, color: "var(--text-primary, white)", marginBottom: 16 }}>New Bank Account</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>
                <div>
                  <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--text-faint, rgba(255,255,255,0.3))", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 6 }}>Bank Name</label>
                  <input value={bankName} onChange={e => setBankName(e.target.value)} placeholder="e.g. GTBank" style={{ width: "100%", padding: "11px 14px", background: "rgba(255,255,255,0.05)", border: "1px solid var(--border-strong)", borderRadius: 10, color: "var(--text-primary)", fontSize: 14, outline: "none", fontFamily: "system-ui, -apple-system, sans-serif" }} onFocus={e => (e.target.style.borderColor = "#D4A820")} onBlur={e => (e.target.style.borderColor = "rgba(255,255,255,0.1)")} />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--text-faint, rgba(255,255,255,0.3))", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 6 }}>Bank Code</label>
                  <input value={bankCode} onChange={e => setBankCode(e.target.value)} placeholder="e.g. 058" style={{ width: "100%", padding: "11px 14px", background: "rgba(255,255,255,0.05)", border: "1px solid var(--border-strong)", borderRadius: 10, color: "var(--text-primary)", fontSize: 14, outline: "none", fontFamily: "system-ui, -apple-system, sans-serif" }} onFocus={e => (e.target.style.borderColor = "#D4A820")} onBlur={e => (e.target.style.borderColor = "rgba(255,255,255,0.1)")} />
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 20 }}>
                <div>
                  <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--text-faint, rgba(255,255,255,0.3))", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 6 }}>Account Number</label>
                  <input value={bankNumber} onChange={e => setBankNumber(e.target.value.replace(/\D/g,"").slice(0,10))} placeholder="10-digit number" style={{ width: "100%", padding: "11px 14px", background: "rgba(255,255,255,0.05)", border: "1px solid var(--border-strong)", borderRadius: 10, color: "var(--text-primary)", fontSize: 14, outline: "none", fontFamily: "DM Mono, monospace" }} onFocus={e => (e.target.style.borderColor = "#D4A820")} onBlur={e => (e.target.style.borderColor = "rgba(255,255,255,0.1)")} />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--text-faint, rgba(255,255,255,0.3))", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 6 }}>Account Name</label>
                  <input value={bankAcctName} onChange={e => setBankAcctName(e.target.value)} placeholder="Name on account" style={{ width: "100%", padding: "11px 14px", background: "rgba(255,255,255,0.05)", border: "1px solid var(--border-strong)", borderRadius: 10, color: "var(--text-primary)", fontSize: 14, outline: "none", fontFamily: "system-ui, -apple-system, sans-serif" }} onFocus={e => (e.target.style.borderColor = "#D4A820")} onBlur={e => (e.target.style.borderColor = "rgba(255,255,255,0.1)")} />
                </div>
              </div>
              <div style={{ display: "flex", gap: 10 }}>
                <button onClick={() => { setAddingBank(false); setBankName(""); setBankCode(""); setBankNumber(""); setBankAcctName(""); }} style={{ flex: 1, padding: "11px", borderRadius: 10, background: "rgba(255,255,255,0.05)", border: "1px solid var(--border-strong)", color: "var(--text-muted)", cursor: "pointer", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 600, fontSize: 14 }}>Cancel</button>
                <button onClick={saveBankAccount} disabled={savingBank || !bankName || !bankNumber || !bankAcctName} style={{ flex: 2, padding: "11px", borderRadius: 10, border: "none", background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", cursor: savingBank ? "not-allowed" : "pointer", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 14, opacity: (!bankName || !bankNumber || !bankAcctName) ? 0.5 : 1 }}>
                  {savingBank ? "Saving…" : "Save Account →"}
                </button>
              </div>
            </div>
          )}

          {/* Accounts list */}
          {bankAccounts.length === 0 && !addingBank ? (
            <div style={{ background: "var(--card-solid, #0A1628)", border: "1px solid var(--border-light, rgba(255,255,255,0.1))", borderRadius: 16, padding: "48px 24px", textAlign: "center" }}>
              <div style={{ fontSize: 40, marginBottom: 12 }}>🏦</div>
              <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 16, color: "var(--text-primary, white)", marginBottom: 6 }}>No saved accounts yet</div>
              <div style={{ fontSize: 13, color: "var(--text-muted, rgba(255,255,255,0.4))", marginBottom: 20 }}>Add a bank account to speed up withdrawals.</div>
              <button onClick={() => setAddingBank(true)} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "10px 20px", borderRadius: 10, border: "none", cursor: "pointer", background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 13 }}>
                <Plus size={14} /> Add Bank Account
              </button>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {bankAccounts.map((acct) => (
                <div key={acct.id} style={{ background: "var(--card-solid, #0A1628)", border: `1px solid ${acct.is_default ? "rgba(212,168,32,0.35)" : "var(--border-light, rgba(255,255,255,0.1))"}`, borderRadius: 14, padding: "16px 18px", display: "flex", alignItems: "center", gap: 14, transition: "border-color 0.2s" }}>
                  <div style={{ width: 44, height: 44, borderRadius: 12, background: acct.is_default ? "rgba(212,168,32,0.12)" : "var(--bg-card)", border: `1px solid ${acct.is_default ? "rgba(212,168,32,0.25)" : "var(--border-default)"}`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <Building2 size={20} color={acct.is_default ? "#D4A820" : "var(--icon-muted)"} strokeWidth={1.5} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 2 }}>
                      <span style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 14, color: "var(--text-primary, white)" }}>{acct.bank_name}</span>
                      {acct.is_default && <span style={{ fontSize: 10, fontWeight: 700, padding: "1px 7px", borderRadius: 99, background: "rgba(212,168,32,0.15)", color: "#D4A820", border: "1px solid rgba(212,168,32,0.25)" }}>DEFAULT</span>}
                    </div>
                    <div style={{ fontSize: 13, fontFamily: "DM Mono, monospace", color: "var(--text-muted, rgba(255,255,255,0.45))" }}>
                      {acct.account_number} · {acct.account_name}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                    {!acct.is_default && (
                      <button onClick={() => setDefaultBank(acct.id)} title="Set as default" style={{ width: 34, height: 34, borderRadius: 8, background: "rgba(212,168,32,0.08)", border: "1px solid rgba(212,168,32,0.2)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", color: "#D4A820" }}>
                        <Star size={14} strokeWidth={2} />
                      </button>
                    )}
                    <button onClick={() => deleteBank(acct.id)} title="Remove" style={{ width: 34, height: 34, borderRadius: 8, background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", color: "#EF4444" }}>
                      <Trash2 size={14} strokeWidth={2} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      </div>
    </TwoTonePage>
  );
}