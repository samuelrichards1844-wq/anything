"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { getCachedProfile } from "@/lib/profile-cache";
import {
  Cake, Wallet, Coins, TrendingUp, Gift,
  ArrowRight, Bell, CheckCircle, Users,
  ChevronRight, ChevronDown, Zap, BarChart2, Calendar, Lock,
  Heart, Clock,
} from "lucide-react";
import TwoTonePage from "@/components/layout/TwoTonePage";
import PromoCarousel from "@/components/dashboard/PromoCarousel";
import RoleHeroCard from "@/components/roles/RoleHeroCard";
import BirthdaySlideshow from "@/components/birthday/BirthdaySlideshow";
type Profile = {
  id: string;
  full_name: string;
  tier: string;
  role: string;
  cely_balance: number;
  wallet_balance: number;
  balance_locked: number;
  account_health: number;
  engagement_score: number;
  date_of_birth: string;
  is_verified: boolean;
  community_id?: string;
  quarterly_spend?: number;
  quarterly_min_met?: boolean;
  total_contributed?: number;
  total_received?: number;
};

type Transaction = {
  id: string;
  type: string;
  amount: number;
  cely_amount: number;
  description: string;
  created_at: string;
};

type ContributionProgress = {
  expected: number;
  received: number;
  progress_pct: number;
  community_size: number;
  remaining: number;
};

const ROLE_COLORS: Record<string, string> = {
  newcomer: "#888888", contributor: "#1A8FBF",
  reliable: "#22C55E", champion: "#D4A820", odogwu: "#8B5CF6",
};
function isBirthdayToday(dob?: string): boolean {
  if (!dob) return false;
  const today = new Date();
  const birth = new Date(dob);
  return today.getMonth() === birth.getMonth() && today.getDate() === birth.getDate();
}

function daysUntilBirthday(dob?: string): number {
  if (!dob) return 365;
  const today = new Date();
  const birth = new Date(dob);
  const next  = new Date(today.getFullYear(), birth.getMonth(), birth.getDate());
  if (next <= today) next.setFullYear(today.getFullYear() + 1);
  return Math.ceil((next.getTime() - today.getTime()) / 86400000);
}

function fmt(n: number) {
  return n.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function getQuarterlyMax(tier: string): number {
  return { starter: 35000, standard: 75000, premium: 180000, elite: 999999 }[tier] || 35000;
}

function CommunityCodeDisplay({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  if (!code) return null;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <div style={{ padding: "6px 14px", borderRadius: 8, background: "var(--bg-input)", fontFamily: "monospace", fontSize: 15, fontWeight: 700, color: "#60C4E8", letterSpacing: "0.08em" }}>
        {code}
      </div>
      <button onClick={() => { navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
        style={{ padding: "6px 12px", borderRadius: 8, border: "none", cursor: "pointer", background: copied ? "rgba(34,197,94,0.12)" : "var(--bg-input)", color: copied ? "#22C55E" : "var(--text-secondary)", fontSize: 12, fontWeight: 600, display: "flex", alignItems: "center", gap: 4 }}>
        {copied ? <><CheckCircle size={12} /> Copied!</> : "Copy"}
      </button>
    </div>
  );
}

const TX_ICONS: Record<string, React.ElementType> = {
  credit: Wallet, debit: ArrowRight, contribution: Cake,
  gift_sent: Gift, gift_received: Gift, cely_earned: Coins, task_reward: Coins,
};
const TX_COLORS: Record<string, string> = {
  credit: "#22C55E", debit: "#EF4444", contribution: "#D4A820",
  gift_sent: "#8B5CF6", gift_received: "#22C55E", cely_earned: "#F0C93A", task_reward: "#F0C93A",
};

const TABS = [
  { id: "overview",   label: "Overview",   Icon: BarChart2  },
  { id: "actions",    label: "Actions",    Icon: Zap        },
  { id: "activity",   label: "Activity",   Icon: Wallet     },
  { id: "community",  label: "Community",  Icon: Users      },
];

export default function DashboardPage() {
  const supabase = createClient();
  const [profile,          setProfile]          = useState<Profile | null>(null);
  const [txns,             setTxns]             = useState<Transaction[]>([]);
  const [progress,         setProgress]         = useState<ContributionProgress | null>(null);
  const [upcomingContribs, setUpcomingContribs] = useState<any[]>([]);
  const [loading,          setLoading]          = useState(true);
  const [activeTab,        setActiveTab]        = useState("overview");
  const [lovedOneBirthday, setLovedOneBirthday] = useState<{ full_name: string; days: number } | null>(null);
  const [monthlyTotal,     setMonthlyTotal]     = useState(0);
  const [quarterlyTotal,   setQuarterlyTotal]   = useState(0);
  const [pendingCount,     setPendingCount]     = useState(0);
  const [projToggle,       setProjToggle]       = useState<"month" | "quarter">("month");
  const [paceMade,         setPaceMade]         = useState(0);
  const [paceCommSize,     setPaceCommSize]     = useState(0);
  const [communityCode,    setCommunityCode]    = useState("");
  const [showSlideshow,    setShowSlideshow]    = useState(false);
  const [currentUserId,    setCurrentUserId]    = useState<string | null>(null);
  const [bdayExpanded,     setBdayExpanded]     = useState(false);
  const [healthOffset,     setHealthOffset]     = useState(2 * Math.PI * 38);
  const [esFillPct,        setEsFillPct]        = useState(0);

  useEffect(() => {
    async function load() {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) { setLoading(false); return; }

        const now = new Date();
        const nextWeek = new Date();
        nextWeek.setDate(nextWeek.getDate() + 7);
        const startOfMonth   = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
        const startOfQuarter = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1).toISOString();

        const prof = await getCachedProfile(supabase, user.id);

        // Remaining user-level queries in one parallel batch
        const [txnRes, upcomingRes, savedBdaysRes, monthRes, qtrRes] = await Promise.all([
          supabase.from("transactions").select("*")
            .eq("user_id", user.id).in("type", ["task_reward", "cely_earned"])
            .order("created_at", { ascending: false }).limit(10),
          supabase.from("scheduled_contributions")
            .select(`*, profiles!recipient_id(full_name, date_of_birth, tier)`)
            .eq("contributor_id", user.id).eq("status", "pending")
            .lte("due_date", nextWeek.toISOString().split("T")[0])
            .order("due_date", { ascending: true }),
          supabase.from("saved_birthdays")
            .select(`profiles!saved_user_id(id, full_name, date_of_birth)`)
            .eq("user_id", user.id),
          supabase.from("transactions").select("amount")
            .eq("user_id", user.id).eq("type", "contribution").gte("created_at", startOfMonth),
          supabase.from("transactions").select("amount")
            .eq("user_id", user.id).eq("type", "contribution").gte("created_at", startOfQuarter),
        ]);

        if (prof) {
          setProfile(prof as Profile);
          const circ     = 2 * Math.PI * 38;
          const healthVal = Math.min((prof as Profile).account_health ?? 60, 100);
          setTimeout(() => setHealthOffset(circ * (1 - healthVal / 100)), 100);
          const esPct = Math.min(Math.round(((prof as Profile).engagement_score ?? 0) / 10000 * 100), 100);
          setTimeout(() => setEsFillPct(esPct), 100);
        }
        if (txnRes.data)       setTxns(txnRes.data as Transaction[]);
        if (upcomingRes.data)  setUpcomingContribs(upcomingRes.data);
        if (monthRes.data)     setMonthlyTotal(monthRes.data.reduce((s: number, t: any) => s + t.amount, 0));
        if (qtrRes.data)       setQuarterlyTotal(qtrRes.data.reduce((s: number, t: any) => s + t.amount, 0));

        if (savedBdaysRes.data) {
          const withDays = (savedBdaysRes.data as any[])
            .map((s: any) => s.profiles).filter((p: any) => p?.date_of_birth)
            .map((p: any) => ({ ...p, days: daysUntilBirthday(p.date_of_birth) }))
            .sort((a: any, b: any) => a.days - b.days);
          if (withDays.length > 0) setLovedOneBirthday({ full_name: withDays[0].full_name, days: withDays[0].days });
        }

        setCurrentUserId(user.id);
        if (prof && isBirthdayToday(prof.date_of_birth)) {
          const yr = now.getFullYear();
          let alreadySeen = false;
          try { alreadySeen = !!localStorage.getItem(`celeray-slideshow-${user.id}-${yr}`); } catch {}
          if (!alreadySeen) setShowSlideshow(true);
        }

        // Community-dependent queries — second parallel batch
        if (prof?.community_id) {
          const cid = prof.community_id;
          const yr  = now.getFullYear();

          const [commMembersRes, paidRes, sizeRes, codeRes] = await Promise.all([
            supabase.from("profiles").select("id, date_of_birth")
              .eq("community_id", cid).not("date_of_birth", "is", null).neq("id", user.id),
            supabase.from("scheduled_contributions").select("id", { count: "exact", head: true })
              .eq("contributor_id", user.id).in("status", ["paid", "covered"]).gte("due_date", `${yr}-01-01`),
            supabase.from("community_members").select("id", { count: "exact", head: true })
              .eq("community_id", cid),
            supabase.from("sub_communities").select("community_code").eq("id", cid).single(),
          ]);

          setPaceMade(paidRes.count ?? 0);
          setPaceCommSize(sizeRes.count ?? 0);
          if (codeRes.data?.community_code) setCommunityCode(codeRes.data.community_code);

          if (commMembersRes.data) {
            const thisMonthBdays = (commMembersRes.data as any[]).filter((m: any) => {
              const dob = new Date(m.date_of_birth);
              return dob.getMonth() === now.getMonth();
            });
            if (thisMonthBdays.length > 0) {
              const recipientIds = thisMonthBdays.map((m: any) => m.id);
              const { data: paidContribs } = await supabase
                .from("scheduled_contributions").select("recipient_id")
                .eq("contributor_id", user.id).eq("status", "paid")
                .in("recipient_id", recipientIds).gte("due_date", `${yr}-01-01`);
              const paidIds = new Set((paidContribs || []).map((c: any) => c.recipient_id));
              setPendingCount(thisMonthBdays.filter((m: any) => !paidIds.has(m.id)).length);
            }
          }
        }

        // Birthday progress — only needed on the user's actual birthday
        if (prof && isBirthdayToday(prof.date_of_birth)) {
          const { data: pg } = await supabase.rpc("get_birthday_contribution_progress", { p_recipient_id: user.id });
          if (pg) setProgress(pg as ContributionProgress);
        }

        setLoading(false);
      } catch (err) {
        console.error("Dashboard load error:", err);
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) return (
    <TwoTonePage hero={
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ width: 200, height: 28, borderRadius: 10 }} className="shimmer" />
        <div style={{ width: 140, height: 16, borderRadius: 8 }} className="shimmer" />
        <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
          <div style={{ flex: 1, height: 64, borderRadius: 14 }} className="shimmer" />
          <div style={{ flex: 1, height: 64, borderRadius: 14 }} className="shimmer" />
        </div>
      </div>
    }>
      <div style={{ padding: "0 18px", display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap" as const }}>
          {[...Array(4)].map(i => <div key={i} style={{ flex: 1, minWidth: "calc(50% - 7px)", height: 100, borderRadius: 16 }} className="shimmer" />)}
        </div>
        <div style={{ height: 280, borderRadius: 16 }} className="shimmer" />
      </div>
    </TwoTonePage>
  );
  if (!profile) {
    return (
      <TwoTonePage hero={<div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 22, color: "var(--hero-text)" }}>Setting up your profile…</div>}>
        <div style={{ padding: "32px 18px", display: "flex", flexDirection: "column", alignItems: "center", gap: 14, color: "var(--text-muted)", fontSize: 14 }}>
          <div>Your profile is being prepared. This only takes a moment.</div>
          <button
            onClick={() => { setLoading(true); window.location.reload(); }}
            style={{ padding: "10px 24px", borderRadius: 10, border: "none", background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 14, cursor: "pointer" }}
          >
            Refresh
          </button>
        </div>
      </TwoTonePage>
    );
  }

  const isBirthday = isBirthdayToday(profile.date_of_birth);

  if (showSlideshow && currentUserId) {
    return (
      <BirthdaySlideshow
        userId={currentUserId}
        year={new Date().getFullYear()}
        firstName={profile.full_name?.split(" ")[0] || "there"}
        onDone={() => setShowSlideshow(false)}
      />
    );
  }
  const daysLeft   = daysUntilBirthday(profile.date_of_birth);
  const role       = profile.role  || "newcomer";
  const tier       = profile.tier  || "standard";
  const firstName  = profile.full_name?.split(" ")[0] || "there";
  const qSpend     = profile.quarterly_spend || 0;

  const goldText: React.CSSProperties = {
    background: "linear-gradient(135deg,#D4A820,#F0C93A)",
    WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text",
  };

  return (
    <TwoTonePage
      hero={
        isBirthday ? (
          <div className="bday-card" style={{ background: "linear-gradient(135deg,#D4A820,#F0C93A)", borderRadius: 20, padding: "24px", position: "relative", overflow: "hidden" }}>
            <div style={{ position: "absolute", top: -30, right: -30, width: 160, height: 160, borderRadius: "50%", background: "rgba(255,255,255,0.1)", pointerEvents: "none" }} />
            <div style={{ position: "relative", zIndex: 1 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: progress ? 14 : 0 }}>
                <Cake size={32} color="#050D18" strokeWidth={2} />
                <div>
                  <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: "clamp(18px,5vw,24px)", color: "#050D18" }}>Happy Birthday, {firstName}! 🎉</div>
                  <div style={{ fontSize: 13, color: "rgba(5,13,24,0.65)" }}>Your community is celebrating you today</div>
                </div>
              </div>
              {progress && (
                <div style={{ background: "rgba(5,13,24,0.12)", borderRadius: 12, padding: "14px 16px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: "#050D18" }}>Birthday payout pool</span>
                    <span style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 16, color: "#050D18" }}>₦{fmt(progress.received)} / ₦{fmt(progress.expected)}</span>
                  </div>
                  <div style={{ height: 8, background: "rgba(5,13,24,0.15)", borderRadius: 99, overflow: "hidden", marginBottom: 6 }}>
                    <div style={{ height: "100%", borderRadius: 99, background: "rgba(5,13,24,0.55)", width: `${Math.min(progress.progress_pct, 100)}%`, transition: "width 1s" }} />
                  </div>
                  <div style={{ fontSize: 11, color: "rgba(5,13,24,0.65)" }}>{progress.progress_pct}% from {progress.community_size} members</div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <>
            <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 22, color: "var(--hero-text)", marginBottom: 2 }}>
              Welcome back, <span style={{ color: "#F0C93A" }}>{firstName}</span> 👋
            </div>
            <div style={{ fontSize: 13, color: "var(--hero-muted)" }}>Here&apos;s your Celeray overview.</div>
          </>
        )
      }
      heroPaddingBottom={isBirthday ? 28 : 36}
    >
      <style>{`
        @media (max-width: 768px) {
          .stat-grid { grid-template-columns: 1fr 1fr !important; gap: 10px !important; }
          .stat-card { padding: 14px !important; }
          .stat-val  { font-size: 20px !important; }
        }
        .tab-strip { scrollbar-width: none; -ms-overflow-style: none; }
        .tab-strip::-webkit-scrollbar { display: none; }
        [data-theme="light"] .dash-card { background: var(--bg-card) !important; border-color: var(--border-default) !important; }
        [data-theme="light"] .dash-muted { color: var(--text-muted) !important; }
        [data-theme="light"] .tab-strip button { background: var(--bg-input) !important; color: var(--text-muted) !important; }
        [data-theme="light"] .tab-strip button[data-active="true"] { background: rgba(212,168,32,0.12) !important; color: var(--gold) !important; }
        @keyframes bday-pulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(240,201,58,0.55), 0 8px 32px rgba(212,168,32,0.25); }
          50%       { box-shadow: 0 0 0 10px rgba(240,201,58,0), 0 8px 48px rgba(212,168,32,0.55); }
        }
        .bday-card { animation: bday-pulse 2.2s ease-in-out infinite; }
        .bday-expandable { overflow: hidden; transition: max-height 0.35s cubic-bezier(0.4,0,0.2,1); }
        @keyframes es-w1 { 0%,100% { transform: translateX(-25%) scaleY(1); } 50% { transform: translateX(25%) scaleY(0.85); } }
        @keyframes es-bubble { 0% { transform: translateY(0) scale(1); opacity: 0.7; } 80% { opacity: 0.6; } 100% { transform: translateY(-60px) scale(4); opacity: 0; } }
      `}</style>
      <div style={{ padding: "0 18px", color: "var(--text-primary)" }}>

      {/* ── EXPANDABLE BIRTHDAY CARD ── */}
      {isBirthday && (
        <div style={{ marginBottom: 20 }}>
          <button
            onClick={() => setBdayExpanded(o => !o)}
            className="bday-expandable"
            style={{
              width: "100%", cursor: "pointer", textAlign: "left",
              background: "linear-gradient(135deg, rgba(212,168,32,0.12), rgba(212,168,32,0.04))",
              border: "1px solid rgba(212,168,32,0.3)",
              borderRadius: bdayExpanded ? "16px 16px 0 0" : 16,
              padding: "0 18px",
              maxHeight: bdayExpanded ? 400 : 72,
              display: "flex", alignItems: "center", justifyContent: "space-between",
            } as React.CSSProperties}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Cake size={20} color="#D4A820" strokeWidth={2} />
              <span style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 16, color: "#D4A820" }}>
                🎂 It&apos;s your birthday!
              </span>
            </div>
            <ChevronDown size={18} color="#D4A820" style={{ transform: bdayExpanded ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.3s", flexShrink: 0 }} />
          </button>
          {bdayExpanded && (
            <div style={{ background: "linear-gradient(135deg, rgba(212,168,32,0.08), rgba(212,168,32,0.03))", border: "1px solid rgba(212,168,32,0.3)", borderTop: "none", borderRadius: "0 0 16px 16px", padding: "16px 18px", display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ height: 1, background: "rgba(212,168,32,0.15)", marginBottom: 4 }} />
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                  {(progress?.progress_pct ?? 0) >= 100
                    ? <span style={{ display: "flex", alignItems: "center", gap: 5 }}><Lock size={14} color="#22C55E" /> Payout unlocked</span>
                    : <span style={{ display: "flex", alignItems: "center", gap: 5 }}><Lock size={14} color="#D4A820" /> Payout locked</span>}
                </span>
                <span style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 16, color: progress && progress.progress_pct >= 100 ? "#22C55E" : "#D4A820" }}>
                  {progress ? `₦${fmt(progress.received)}` : "₦0.00"}
                </span>
              </div>
              {progress && (
                <>
                  <div>
                    <div style={{ height: 4, background: "var(--border-strong)", borderRadius: 99, overflow: "hidden" }}>
                      <div style={{ height: "100%", borderRadius: 99, background: "linear-gradient(90deg,#D4A820,#F0C93A)", width: `${Math.min(progress.progress_pct, 100)}%`, transition: "width 0.4s ease" }} />
                    </div>
                    <div style={{ marginTop: 4, fontSize: 10 }}>
                      <span style={{ color: "#D4A820", fontWeight: 700 }}>₦{fmt(progress.received)}</span>
                      <span style={{ color: "var(--text-muted)" }}> of ₦{fmt(progress.expected)}</span>
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--text-secondary)" }}>
                    <Users size={13} color="var(--icon-muted)" strokeWidth={2} />
                    {progress.community_size} community member{progress.community_size !== 1 ? "s" : ""} contributed
                  </div>
                </>
              )}
              {progress && progress.progress_pct >= 100 && (
                <Link href="/dashboard/wallet" style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "10px 18px", borderRadius: 10, background: "linear-gradient(135deg,#22C55E,#16A34A)", color: "white", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 13, textDecoration: "none", alignSelf: "flex-start" }}>
                  View in Wallet →
                </Link>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── KYC VERIFICATION BANNER ── */}
      {!profile.is_verified && (
        <div style={{ background: "rgba(212,168,32,0.08)", border: "1px solid rgba(212,168,32,0.3)", borderRadius: 14, padding: "14px 18px", marginBottom: 20, display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" as const }}>
          <div style={{ fontSize: 24, flexShrink: 0 }}>🛡️</div>
          <div style={{ flex: 1, minWidth: 200 }}>
            <div style={{ fontWeight: 700, fontSize: 14, color: "#F0C93A", marginBottom: 2 }}>Verify your identity to unlock birthday payouts</div>
            <div style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.5 }}>
              Without verification you cannot receive contributions from your community on your birthday.
            </div>
          </div>
          <Link
            href="/dashboard/profile?tab=Verification"
            style={{ padding: "9px 18px", borderRadius: 10, background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontSize: 13, fontWeight: 700, textDecoration: "none", whiteSpace: "nowrap" as const, flexShrink: 0 }}
          >
            Verify now →
          </Link>
        </div>
      )}

      {/* ── ALERTS ── */}
      {!profile.is_verified && (
        <div style={{ marginBottom: 16, padding: "12px 16px", background: "rgba(212,168,32,0.08)", border: "1px solid rgba(212,168,32,0.25)", borderRadius: 12, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Zap size={16} color="#F0C93A" strokeWidth={2} />
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#F0C93A" }}>Verify identity — earn 800 $CELY</div>
              <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>Required to receive birthday payouts.</div>
            </div>
          </div>
          <Link href="/dashboard/profile" style={{ padding: "7px 14px", borderRadius: 8, background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontSize: 12, fontWeight: 700, textDecoration: "none", whiteSpace: "nowrap" }}>
            Verify now →
          </Link>
        </div>
      )}
      {profile.is_verified && !profile.community_id && (
        <div style={{ marginBottom: 16, padding: "12px 16px", background: "rgba(26,143,191,0.08)", border: "1px solid rgba(26,143,191,0.25)", borderRadius: 12, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Users size={16} color="#60C4E8" strokeWidth={2} />
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#60C4E8" }}>No community yet</div>
              <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>Join one to start contributing and earning.</div>
            </div>
          </div>
          <Link href="/dashboard/search?tab=communities" style={{ padding: "7px 14px", borderRadius: 8, background: "rgba(26,143,191,0.2)", outline: "1px solid rgba(26,143,191,0.4)", color: "#60C4E8", fontSize: 12, fontWeight: 700, textDecoration: "none", whiteSpace: "nowrap" }}>
            Find community →
          </Link>
        </div>
      )}

      {/* ── STAT GRID A — 2×2 ── */}
      <div className="stat-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>

        {/* Row 1: Wallet Balance */}
        <div className="stat-card dash-card" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "18px" }}>
          <Wallet size={18} color="#22C55E" strokeWidth={1.8} style={{ marginBottom: 10 }} />
          <div className="stat-val" style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 22, color: "var(--text-primary)", marginBottom: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            ₦{fmt(profile.wallet_balance || 0)}
          </div>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 2 }}>Wallet</div>
          {(profile.balance_locked || 0) > 0 && (
            <div style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 4 }}>
              <Lock size={10} color="#D4A820" />
              <span style={{ fontSize: 10, color: "#D4A820", fontWeight: 600 }}>₦{profile.balance_locked.toLocaleString("en-NG")} locked</span>
            </div>
          )}
          <Link href="/dashboard/wallet" style={{ fontSize: 11, color: "#D4A820", textDecoration: "none", fontWeight: 600 }}>Manage →</Link>
        </div>

        {/* Row 1: $CELY Balance */}
        <div className="stat-card dash-card" style={{ background: "rgba(212,168,32,0.06)", border: "1px solid rgba(212,168,32,0.15)", borderRadius: 16, padding: "18px" }}>
          <Coins size={18} color="#F0C93A" strokeWidth={1.8} style={{ marginBottom: 10 }} />
          <div className="stat-val" style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 22, color: "#F0C93A", marginBottom: 2 }}>
            {(profile.cely_balance || 0).toLocaleString()}
          </div>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 2 }}>$CELY</div>
          <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>Converts at TGE</div>
        </div>

        {/* Row 2: Your Birthday */}
        <div className="stat-card dash-card" style={{
          background: profile.date_of_birth && daysLeft <= 30 ? "rgba(212,168,32,0.08)" : "rgba(255,255,255,0.03)",
          border: `1px solid ${profile.date_of_birth && daysLeft <= 30 ? "rgba(212,168,32,0.25)" : "rgba(255,255,255,0.07)"}`,
          borderRadius: 16, padding: "18px",
        }}>
          <Cake size={18} color={profile.date_of_birth && daysLeft <= 7 ? "#D4A820" : "var(--icon-muted)"} strokeWidth={1.8} style={{ marginBottom: 10 }} />
          {profile.date_of_birth ? (
            <>
              <div className="stat-val" style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 26, color: daysLeft === 0 ? "#F0C93A" : "var(--text-primary)", marginBottom: 2 }}>
                {daysLeft === 0 ? "🎉" : `${daysLeft}d`}
              </div>
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 2 }}>Your B-day</div>
              <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>{daysLeft === 0 ? "Payout processing!" : `${daysLeft} days away`}</div>
            </>
          ) : (
            <>
              <div className="stat-val" style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 22, color: "var(--text-muted)", marginBottom: 2 }}>—</div>
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>Your B-day</div>
              <Link href="/dashboard/profile?tab=Edit+Profile" style={{ fontSize: 11, color: "#D4A820", textDecoration: "none", fontWeight: 600 }}>Set birthday →</Link>
            </>
          )}
        </div>

        {/* Row 2: Loved One's Birthday */}
        <div className="stat-card dash-card" style={{ background: "rgba(236,72,153,0.06)", border: `1px solid rgba(236,72,153,${lovedOneBirthday ? "0.25" : "0.1"})`, borderRadius: 16, padding: "18px" }}>
          <Heart size={18} color="#EC4899" strokeWidth={1.8} style={{ marginBottom: 10 }} />
          {lovedOneBirthday ? (
            <>
              <div className="stat-val" style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 26, color: "var(--text-primary)", marginBottom: 2 }}>
                {lovedOneBirthday.days === 0 ? "🎉" : `${lovedOneBirthday.days}d`}
              </div>
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {lovedOneBirthday.full_name.split(" ")[0]}&apos;s B-day
              </div>
              <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>
                {lovedOneBirthday.days === 0 ? "Today!" : `${lovedOneBirthday.days} days away`}
              </div>
            </>
          ) : (
            <>
              <div className="stat-val" style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 26, color: "var(--text-muted)", marginBottom: 2 }}>—</div>
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>Loved One</div>
              <Link href="/dashboard/birthdays" style={{ fontSize: 11, color: "#EC4899", textDecoration: "none", fontWeight: 600 }}>Save birthdays →</Link>
            </>
          )}
        </div>

      </div>

      {/* ── PROMO CAROUSEL ── */}
      <PromoCarousel />

      {/* ── STAT GRID B — 2×1 ── */}
      <div className="stat-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 20 }}>

        {/* Row 3: Projection with Month/Qtr toggle */}
        {(() => {
          const now = new Date();
          const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
          const monthPct = Math.min(((now.getDate() - 1) / daysInMonth) * 100, 100);
          const qtr = Math.floor(now.getMonth() / 3);
          const qStart = new Date(now.getFullYear(), qtr * 3, 1);
          const qEnd = new Date(now.getFullYear(), (qtr + 1) * 3, 1);
          const qPct = Math.min(((now.getTime() - qStart.getTime()) / (qEnd.getTime() - qStart.getTime())) * 100, 100);
          const pct = projToggle === "month" ? monthPct : qPct;
          const val = projToggle === "month" ? monthlyTotal : quarterlyTotal;
          return (
            <div className="stat-card dash-card" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "18px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                <TrendingUp size={16} color="#8B5CF6" strokeWidth={1.8} />
                <div style={{ display: "flex", gap: 3, background: "rgba(255,255,255,0.06)", borderRadius: 8, padding: 2 }}>
                  {(["month", "quarter"] as const).map(t => (
                    <button key={t} onClick={() => setProjToggle(t)} style={{
                      padding: "3px 7px", borderRadius: 6, border: "none", cursor: "pointer", fontSize: 10, fontWeight: 700,
                      background: projToggle === t ? "rgba(139,92,246,0.3)" : "transparent",
                      color: projToggle === t ? "#8B5CF6" : "var(--text-muted)",
                      transition: "all 0.18s",
                    }}>
                      {t === "month" ? "Mo" : "Qtr"}
                    </button>
                  ))}
                </div>
              </div>
              <div className="stat-val" style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 20, color: "var(--text-primary)", marginBottom: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                ₦{val.toLocaleString("en-NG")}
              </div>
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8 }}>
                {projToggle === "month" ? "This Month" : "This Quarter"}
              </div>
              <div style={{ height: 4, background: "var(--border-strong)", borderRadius: 99, overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${pct}%`, background: "linear-gradient(90deg,#8B5CF688,#8B5CF6)", borderRadius: 99, transition: "width 0.8s" }} />
              </div>
            </div>
          );
        })()}

        {/* Row 3: Contribution Pace */}
        <div className="stat-card dash-card" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "18px", height: "100%", boxSizing: "border-box" }}>
          <BarChart2 size={16} color="#8B5CF6" strokeWidth={1.8} style={{ marginBottom: 10 }} />
          <div className="stat-val" style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 26, color: "var(--text-primary)", marginBottom: 2 }}>
            {paceMade}
          </div>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>
            This year
          </div>
          {paceCommSize > 0 && (
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 8 }}>
              {paceCommSize} member community
            </div>
          )}
          <Link href="/dashboard/contribute" style={{ fontSize: 10, color: "#8B5CF6", fontWeight: 700, textDecoration: "none" }}>
            Contribute →
          </Link>
        </div>
      </div>

      {/* ── SCROLLABLE TAB STRIP ── */}
      <div className="tab-strip" style={{ display: "flex", gap: 6, overflowX: "auto", marginBottom: 16, paddingBottom: 2 }}>
        {TABS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              data-active={active ? "true" : "false"}
              style={{
                display: "flex", alignItems: "center", gap: 6,
                padding: "9px 16px", borderRadius: 10, border: "none", cursor: "pointer",
                whiteSpace: "nowrap", flexShrink: 0,
                background: active ? "rgba(212,168,32,0.12)" : "var(--bg-card-hover)",
                color: active ? "#F0C93A" : "var(--text-muted)",
                outline: active ? "1px solid rgba(212,168,32,0.25)" : "1px solid transparent",
                fontFamily: "system-ui, -apple-system, sans-serif", fontSize: 13, fontWeight: active ? 700 : 500,
                transition: "all 0.18s",
              }}
            >
              <Icon size={14} strokeWidth={2} />
              {label}
              {id === "community" && upcomingContribs.length > 0 && (
                <span style={{ width: 16, height: 16, borderRadius: "50%", background: "#EF4444", color: "white", fontSize: 9, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  {upcomingContribs.length}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ── TAB: OVERVIEW (Role & Reputation) ── */}
      {activeTab === "overview" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {profile.is_verified ? (
            <>
              {/* Account Health + Engagement Score side by side */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>

                {/* Account Health */}
                <Link href="/dashboard/profile?tab=Reputation" style={{ textDecoration: "none" }}>
                  <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "16px", cursor: "pointer" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 12 }}>
                      <Heart size={13} color="#22C55E" strokeWidth={2} />
                      <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em" }}>Health</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "center", alignItems: "center", position: "relative", marginBottom: 10 }}>
                      <svg width={80} height={80} viewBox="0 0 100 100" style={{ transform: "rotate(-90deg)" }}>
                        <circle cx={50} cy={50} r={38} fill="none" stroke="rgba(34,197,94,0.1)" strokeWidth={10} />
                        <circle cx={50} cy={50} r={38} fill="none" stroke="#22C55E" strokeWidth={10}
                          strokeDasharray={2 * Math.PI * 38}
                          strokeDashoffset={healthOffset}
                          strokeLinecap="round"
                          style={{ transition: "stroke-dashoffset 1.5s cubic-bezier(0.34,1.56,0.64,1)" }} />
                      </svg>
                      <div style={{ position: "absolute", textAlign: "center" }}>
                        <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 18, color: "#22C55E" }}>{profile.account_health ?? 60}</div>
                        <div style={{ fontSize: 9, color: "var(--text-disabled)" }}>/ 100</div>
                      </div>
                    </div>
                    <div style={{ fontSize: 11, color: "var(--text-muted)", textAlign: "center" }}>
                      {(profile.account_health ?? 60) >= 75 ? "Good standing" : (profile.account_health ?? 60) >= 50 ? "Needs attention" : "Critical"}
                    </div>
                  </div>
                </Link>

                {/* Engagement Score */}
                <Link href="/dashboard/profile?tab=Reputation" style={{ textDecoration: "none" }}>
                  <div style={{ background: "linear-gradient(135deg, rgba(80,96,238,0.13) 0%, rgba(120,48,200,0.05) 100%)", border: "1px solid rgba(100,70,220,0.18)", borderRadius: 16, padding: "16px", cursor: "pointer", boxShadow: "0 0 28px rgba(100,70,220,0.13)", position: "relative", overflow: "hidden" }}>
                  <div style={{ position: "absolute", top: -30, right: -30, width: 90, height: 90, borderRadius: "50%", background: "rgba(100,70,220,0.18)", filter: "blur(36px)", pointerEvents: "none" }} />
                  <div style={{ position: "absolute", bottom: -20, left: -15, width: 70, height: 70, borderRadius: "50%", background: "rgba(80,96,238,0.1)", filter: "blur(28px)", pointerEvents: "none" }} />
                    <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 12 }}>
                      <Zap size={13} color="#1A8FBF" strokeWidth={2} />
                      <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em" }}>Engagement</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "center", alignItems: "center", marginBottom: 10 }}>
                      {(() => {
                        const es  = profile.engagement_score ?? 0;
                        const fmt = es < 1000 ? String(es) : ((es / 1000) % 1 === 0 ? (es / 1000).toFixed(0) : (es / 1000).toFixed(1)) + "k";
                        return (
                          <div style={{ position: "relative", width: 80, height: 80 }}>
                            <div style={{ width: 80, height: 80, borderRadius: "50%", border: "2px solid rgba(26,143,191,0.3)", overflow: "hidden", background: "rgba(26,143,191,0.06)", position: "relative" }}>
                              <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: `${esFillPct}%`, background: "linear-gradient(180deg,rgba(26,143,191,0.45) 0%,rgba(26,143,191,0.75) 100%)", transition: "height 1.5s cubic-bezier(0.34,1.56,0.64,1)" }}>
                                <div style={{ position: "absolute", top: -10, left: "-50%", width: "200%", height: 20, background: "rgba(26,143,191,0.55)", borderRadius: "50%", animation: "es-w1 1.5s ease-in-out infinite" }} />
                                {[{ left: "20%", delay: "0s", dur: "2.2s" }, { left: "50%", delay: "0.7s", dur: "1.8s" }, { left: "72%", delay: "1.4s", dur: "2.5s" }].map((b, i) => (
                                  <div key={i} style={{ position: "absolute", bottom: 4, left: b.left, width: 5, height: 5, borderRadius: "50%", background: "rgba(26,143,191,0.6)", animation: `es-bubble ${b.dur} ${b.delay} ease-in infinite` }} />
                                ))}
                              </div>
                              <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
                                <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 16, color: "#1A8FBF" }}>{fmt}</div>
                                <div style={{ fontSize: 8, color: "var(--text-disabled)" }}>/ 10k</div>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                    <div style={{ fontSize: 11, color: "var(--text-muted)", textAlign: "center" }}>
                      {(profile.engagement_score ?? 0) === 0 ? "Start contributing" : (profile.engagement_score ?? 0) >= 5000 ? "Highly active" : "Building momentum"}
                    </div>
                  </div>
                </Link>
              </div>
              <RoleHeroCard role={role} account_health={profile.account_health} engagement_score={profile.engagement_score} />
            </>
          ) : (
            <div style={{ background: "rgba(212,168,32,0.06)", border: "1px solid rgba(212,168,32,0.2)", borderRadius: 16, padding: "28px 20px", textAlign: "center" }}>
              <div style={{ fontSize: 36, marginBottom: 12 }}>🔒</div>
              <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 16, color: "var(--text-primary)", marginBottom: 8 }}>Reputation unlocks after verification</div>
              <div style={{ fontSize: 13, color: "var(--text-muted)", lineHeight: 1.7, marginBottom: 18, maxWidth: 300, margin: "0 auto 18px" }}>
                Your health score, engagement score, and role become active once your identity is verified.
              </div>
              <Link href="/dashboard/profile?tab=Verification" style={{ display: "inline-flex", padding: "10px 22px", borderRadius: 10, background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 13, textDecoration: "none" }}>
                Verify identity →
              </Link>
            </div>
          )}
        </div>
      )}

      {/* ── TAB: ACTIONS ── */}
      {activeTab === "actions" && (
        <div className="dash-card" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "20px" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 14 }}>Quick Actions</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {[
              { href: "/dashboard/contribute",               Icon: Gift,        color: "#D4A820", label: "Contribute for a birthday",  desc: "Pay for a community member"       },
              { href: "/dashboard/birthdays",                Icon: Cake,        color: "#F97316", label: "View upcoming birthdays",     desc: "See who's celebrating soon"       },
              { href: "/dashboard/wallet",                   Icon: Wallet,      color: "#22C55E", label: "Top up wallet",              desc: "Fund your contributions"          },
              { href: "/dashboard/search?tab=communities",   Icon: Users,       color: "#1A8FBF", label: "Find a community",           desc: "Browse and join communities"      },
              { href: "/dashboard/tasks",                    Icon: CheckCircle, color: "#8B5CF6", label: "Complete tasks",             desc: "Earn $CELY and level up"          },
            ].map(a => (
              <Link
                key={a.href} href={a.href}
                style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", background: "var(--bg-card)", border: "1px solid var(--border-subtle)", borderRadius: 10, textDecoration: "none", transition: "all 0.2s" }}
                onMouseOver={e => { e.currentTarget.style.borderColor = `${a.color}33`; e.currentTarget.style.background = `${a.color}0A`; }}
                onMouseOut={e => { e.currentTarget.style.borderColor = "var(--border-subtle)"; e.currentTarget.style.background = "var(--bg-card)"; }}
              >
                <a.Icon size={18} color={a.color} strokeWidth={1.8} style={{ flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>{a.label}</div>
                  <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>{a.desc}</div>
                </div>
                <ChevronRight size={14} color="var(--icon-faint)" strokeWidth={2} />
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* ── TAB: ACTIVITY ── */}
      {activeTab === "activity" && (
        <div className="dash-card" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "20px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.08em" }}>Recent Gains</div>
            <Link href="/dashboard/transactions" style={{ fontSize: 12, color: "#D4A820", textDecoration: "none", fontWeight: 600 }}>View all</Link>
          </div>
          {txns.length === 0 ? (
            <div style={{ textAlign: "center", padding: "36px 0" }}>
              <Coins size={32} color="var(--icon-faint)" strokeWidth={1} style={{ marginBottom: 8 }} />
              <div style={{ fontSize: 13, color: "var(--text-muted)" }}>No gains yet — complete tasks to earn $CELY</div>
            </div>
          ) : txns.map((t, i) => {
            const TxIcon = TX_ICONS[t.type] || Coins;
            const iconColor = TX_COLORS[t.type] || "#F0C93A";
            return (
              <div key={t.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "11px 0", borderBottom: i < txns.length - 1 ? "1px solid var(--border-subtle)" : "none" }}>
                <div style={{ width: 34, height: 34, borderRadius: "50%", background: `${iconColor}18`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <TxIcon size={14} color={iconColor} strokeWidth={2} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.description || t.type}</div>
                  <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>{new Date(t.created_at).toLocaleDateString("en-NG", { day: "numeric", month: "short" })}</div>
                </div>
                <div style={{ textAlign: "right", flexShrink: 0 }}>
                  {t.cely_amount > 0 && (
                    <div style={{ fontSize: 13, fontWeight: 700, color: "#F0C93A" }}>+{t.cely_amount.toLocaleString()} $CELY</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── TAB: COMMUNITY ── */}
      {activeTab === "community" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>

          {/* Community code */}
          {profile.community_id ? (
            <div style={{ background: "rgba(26,143,191,0.06)", border: "1px solid rgba(26,143,191,0.15)", borderRadius: 16, padding: "20px" }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 12 }}>Your Community Code</div>
              <div style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 12, lineHeight: 1.6 }}>
                Share this code with friends to invite them into your community.
              </div>
              <CommunityCodeDisplay code={communityCode} />
            </div>
          ) : (
            <div style={{ background: "var(--bg-secondary)", border: "1px solid var(--border-default)", borderRadius: 16, padding: "24px", textAlign: "center" }}>
              <Users size={36} color="var(--icon-faint)" strokeWidth={1} style={{ marginBottom: 12 }} />
              <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 6 }}>No community yet</div>
              <div style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 16, lineHeight: 1.6 }}>Join a community to start contributing and receiving birthday payouts.</div>
              <Link href="/dashboard/search?tab=communities" style={{ display: "inline-flex", padding: "10px 20px", borderRadius: 10, background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 14, textDecoration: "none" }}>
                Find a community →
              </Link>
            </div>
          )}

          {/* Upcoming contributions */}
          {upcomingContribs.length > 0 && (
            <div style={{ background: "rgba(212,168,32,0.05)", border: "1px solid rgba(212,168,32,0.15)", borderRadius: 16, padding: "20px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <Bell size={14} color="#D4A820" strokeWidth={2} />
                  <span style={{ fontSize: 13, fontWeight: 700, color: "#F0C93A" }}>Due this week ({upcomingContribs.length})</span>
                </div>
                <Link href="/dashboard/birthdays" style={{ fontSize: 12, color: "#D4A820", textDecoration: "none", fontWeight: 600 }}>View all</Link>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {upcomingContribs.slice(0, 5).map((c: any) => {
                  const daysToGo = Math.ceil((new Date(c.due_date).getTime() - Date.now()) / 86400000);
                  const recipient = c.profiles;
                  return (
                    <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", background: "var(--bg-card-hover)", borderRadius: 10 }}>
                      <div style={{ width: 32, height: 32, borderRadius: "50%", background: "rgba(212,168,32,0.15)", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 13, color: "#D4A820", flexShrink: 0 }}>
                        {recipient?.full_name?.[0]?.toUpperCase() || "?"}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{recipient?.full_name || "Community member"}</div>
                        <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>{daysToGo === 0 ? "Due today" : daysToGo === 1 ? "Due tomorrow" : `In ${daysToGo} days`}</div>
                      </div>
                      <div style={{ textAlign: "right", flexShrink: 0, marginRight: 8 }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: "#22C55E" }}>₦{Number(c.amount).toLocaleString("en-NG")}</div>
                        {daysToGo <= 1 && <div style={{ fontSize: 10, color: "#EF4444", fontWeight: 700 }}>URGENT</div>}
                      </div>
                      <Link href={`/dashboard/contribute?recipient=${c.recipient_id}`} style={{ padding: "6px 12px", borderRadius: 8, background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", textDecoration: "none", fontSize: 12, fontWeight: 700, flexShrink: 0 }}>
                        Pay
                      </Link>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {upcomingContribs.length === 0 && profile.community_id && (
            <div style={{ padding: "20px", background: "rgba(34,197,94,0.05)", border: "1px solid rgba(34,197,94,0.12)", borderRadius: 14, display: "flex", alignItems: "center", gap: 12 }}>
              <CheckCircle size={18} color="#22C55E" strokeWidth={2} style={{ flexShrink: 0 }} />
              <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>You're all caught up — no contributions due in the next 7 days.</div>
            </div>
          )}
        </div>
      )}
      </div>
    </TwoTonePage>
  );
}
