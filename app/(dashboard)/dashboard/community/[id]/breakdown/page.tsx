"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import TwoTonePage from "@/components/layout/TwoTonePage";
import { ArrowLeft, Users, Banknote, TrendingUp, Gift, Calendar, Search, ChevronDown, ChevronUp } from "lucide-react";

// ── Types ────────────────────────────────────────────────────────────────────

type ContribRow = {
  id: string;
  contributor_id: string;
  contributor_name: string;
  contributor_role: string;
  contributor_username?: string;
  recipient_id: string;
  recipient_name: string;
  recipient_role: string;
  amount: number;
  surcharge: number;
  contribution_date: string;
  status: string;
  message: string | null;
  days_early: number;
  source: "direct" | "scheduled";
};

type PayoutRow = {
  id: string;
  recipient_id: string;
  recipient_name: string;
  recipient_role: string;
  birthday_date: string;
  total_payout: number;
  contributors_count: number;
  reputation_multiplier: number;
  status: string;
  processed_at: string | null;
};

type CommunityInfo = {
  id: string;
  name: string;
  member_count?: number;
};

type TabType = "contributions" | "payouts" | "summary";

// ── Helpers ──────────────────────────────────────────────────────────────────

const ROLE_COLORS: Record<string, string> = {
  newcomer: "#3B82F6", contributor: "#1A8FBF",
  reliable: "#22C55E", champion: "#D4A820", odogwu: "#8B5CF6",
};

const AVATAR_PALETTE = ["#D4A820","#1A8FBF","#22C55E","#8B5CF6","#EF4444","#F97316","#EC4899","#14B8A6","#6366F1","#F59E0B"];
function avatarColor(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h << 5) - h + name.charCodeAt(i);
  return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length];
}

function fmt(n: number) {
  return n.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtShort(n: number) {
  if (n >= 1_000_000) return `₦${(n / 1_000_000).toFixed(1)}m`;
  if (n >= 1_000)     return `₦${(n / 1_000).toFixed(0)}k`;
  return `₦${n.toLocaleString("en-NG", { minimumFractionDigits: 0 })}`;
}

function MiniAvatar({ name, size = 34 }: { name: string; size?: number }) {
  const ac = avatarColor(name);
  return (
    <div style={{ width: size, height: size, borderRadius: "50%", flexShrink: 0, background: `linear-gradient(135deg,${ac},${ac}bb)`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: size * 0.38, color: "white" }}>
      {name?.[0]?.toUpperCase() ?? "?"}
    </div>
  );
}

const STATUS_COLORS: Record<string, string> = {
  paid: "#22C55E", completed: "#22C55E", covered_by_reserve: "#F97316",
  defaulted: "#EF4444", pending: "#888",
};
const STATUS_LABELS: Record<string, string> = {
  paid: "Paid", completed: "Completed", covered_by_reserve: "Reserve", defaulted: "Missed", pending: "Pending",
};

// ── Main Page ────────────────────────────────────────────────────────────────

export default function CommunityBreakdownPage() {
  const { id: communityId } = useParams<{ id: string }>();
  const router = useRouter();
  const supabase = createClient();

  const [community,     setCommunity]     = useState<CommunityInfo | null>(null);
  const [contributions, setContributions] = useState<ContribRow[]>([]);
  const [payouts,       setPayouts]       = useState<PayoutRow[]>([]);
  const [loading,       setLoading]       = useState(true);
  const [activeTab,     setActiveTab]     = useState<TabType>("contributions");
  const [search,        setSearch]        = useState("");
  const [expandedId,    setExpandedId]    = useState<string | null>(null);
  const [periodFilter,  setPeriodFilter]  = useState<"all" | "month" | "year">("all");

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.replace("/login"); return; }

      // Verify user belongs to this community
      const { data: memberCheck } = await supabase
        .from("community_members")
        .select("user_id")
        .eq("community_id", communityId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (!memberCheck) { router.replace("/dashboard/community"); return; }

      // Load community info + member count
      const { data: comm } = await supabase
        .from("sub_communities")
        .select("id, name")
        .eq("id", communityId)
        .single();

      if (comm) {
        const { count } = await supabase
          .from("community_members")
          .select("*", { count: "exact", head: true })
          .eq("community_id", communityId);
        setCommunity({ ...comm, member_count: count ?? 0 });
      }

      // Load direct birthday contributions for this community
      const { data: directContribs } = await supabase
        .from("birthday_contributions")
        .select("id, contributor_id, recipient_id, amount, surcharge, contribution_date, due_date, status, message, days_early, contributor:contributor_id(full_name, username, role), recipient:recipient_id(full_name, username, role)")
        .eq("community_id", communityId)
        .order("contribution_date", { ascending: false });

      // Load scheduled contributions for this community
      const { data: scheduledContribs } = await supabase
        .from("scheduled_contributions")
        .select("id, contributor_id, recipient_id, amount, due_date, status, paid_at, contributor:contributor_id(full_name, username, role), recipient:recipient_id(full_name, username, role)")
        .eq("community_id", communityId)
        .in("status", ["paid", "covered_by_reserve", "defaulted"])
        .order("due_date", { ascending: false });

      const direct: ContribRow[] = (directContribs ?? []).map((c: any) => ({
        id:                   c.id,
        contributor_id:       c.contributor_id,
        contributor_name:     c.contributor?.full_name ?? "Unknown",
        contributor_role:     c.contributor?.role ?? "newcomer",
        contributor_username: c.contributor?.username,
        recipient_id:         c.recipient_id,
        recipient_name:       c.recipient?.full_name ?? "Unknown",
        recipient_role:       c.recipient?.role ?? "newcomer",
        amount:               Number(c.amount),
        surcharge:            Number(c.surcharge ?? 0),
        contribution_date:    c.contribution_date,
        status:               c.status,
        message:              c.message,
        days_early:           c.days_early ?? 0,
        source:               "direct",
      }));

      const scheduled: ContribRow[] = (scheduledContribs ?? []).map((c: any) => ({
        id:                   c.id,
        contributor_id:       c.contributor_id,
        contributor_name:     c.contributor?.full_name ?? "Unknown",
        contributor_role:     c.contributor?.role ?? "newcomer",
        contributor_username: c.contributor?.username,
        recipient_id:         c.recipient_id,
        recipient_name:       c.recipient?.full_name ?? "Unknown",
        recipient_role:       c.recipient?.role ?? "newcomer",
        amount:               Number(c.amount),
        surcharge:            0,
        contribution_date:    c.paid_at ? c.paid_at.split("T")[0] : c.due_date,
        status:               c.status,
        message:              null,
        days_early:           0,
        source:               "scheduled",
      }));

      setContributions([...direct, ...scheduled].sort((a, b) =>
        new Date(b.contribution_date).getTime() - new Date(a.contribution_date).getTime()
      ));

      // Load payouts for this community
      const { data: payoutData } = await supabase
        .from("birthday_payouts")
        .select("id, recipient_id, birthday_date, total_payout, contributors_count, reputation_multiplier, status, processed_at, recipient:recipient_id(full_name, username, role)")
        .eq("community_id", communityId)
        .order("birthday_date", { ascending: false });

      setPayouts((payoutData ?? []).map((p: any) => ({
        id:                   p.id,
        recipient_id:         p.recipient_id,
        recipient_name:       p.recipient?.full_name ?? "Unknown",
        recipient_role:       p.recipient?.role ?? "newcomer",
        birthday_date:        p.birthday_date,
        total_payout:         Number(p.total_payout),
        contributors_count:   p.contributors_count ?? 0,
        reputation_multiplier: Number(p.reputation_multiplier ?? 1),
        status:               p.status,
        processed_at:         p.processed_at,
      })));

      setLoading(false);
    }
    load();
  }, [communityId]);

  // ── Derived stats ─────────────────────────────────────────────────────────

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split("T")[0];
  const startOfYear  = `${now.getFullYear()}-01-01`;

  function filterByPeriod<T extends { contribution_date?: string; birthday_date?: string }>(rows: T[]): T[] {
    if (periodFilter === "all") return rows;
    const cutoff = periodFilter === "month" ? startOfMonth : startOfYear;
    return rows.filter(r => {
      const date = r.contribution_date ?? r.birthday_date ?? "";
      return date >= cutoff;
    });
  }

  const filteredContribs = filterByPeriod(contributions).filter(c => {
    if (!search) return true;
    const q = search.toLowerCase();
    return c.contributor_name.toLowerCase().includes(q) ||
           c.recipient_name.toLowerCase().includes(q) ||
           (c.contributor_username ?? "").toLowerCase().includes(q);
  });

  const filteredPayouts = filterByPeriod(payouts).filter(p => {
    if (!search) return true;
    return p.recipient_name.toLowerCase().includes(search.toLowerCase());
  });

  const paidContribs   = contributions.filter(c => c.status === "paid" || c.status === "covered_by_reserve");
  const totalContribed = paidContribs.reduce((s, c) => s + c.amount, 0);
  const totalPayedOut  = payouts.filter(p => p.status === "completed" || p.status === "paid").reduce((s, p) => s + p.total_payout, 0);
  const uniqueContributors = new Set(paidContribs.map(c => c.contributor_id)).size;
  const uniqueRecipients   = new Set(payouts.map(p => p.recipient_id)).size;

  // Top contributors
  const contribByPerson: Record<string, { name: string; role: string; total: number; count: number }> = {};
  for (const c of paidContribs) {
    if (!contribByPerson[c.contributor_id]) contribByPerson[c.contributor_id] = { name: c.contributor_name, role: c.contributor_role, total: 0, count: 0 };
    contribByPerson[c.contributor_id].total += c.amount;
    contribByPerson[c.contributor_id].count++;
  }
  const topContributors = Object.values(contribByPerson).sort((a, b) => b.total - a.total).slice(0, 5);

  if (loading) {
    return (
      <TwoTonePage hero={
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ width: 200, height: 26, borderRadius: 8 }} className="shimmer" />
          <div style={{ width: 140, height: 14, borderRadius: 6 }} className="shimmer" />
        </div>
      }>
        <div style={{ padding: "0 18px", display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            {[...Array(4)].map((_, i) => <div key={i} style={{ height: 80, borderRadius: 14 }} className="shimmer" />)}
          </div>
          {[...Array(5)].map((_, i) => <div key={i} style={{ height: 68, borderRadius: 12 }} className="shimmer" />)}
        </div>
      </TwoTonePage>
    );
  }

  const TAB = (id: TabType, label: string, count?: number) => (
    <button
      onClick={() => setActiveTab(id)}
      style={{
        flex: 1, padding: "9px 4px", borderRadius: 10, border: "none", cursor: "pointer",
        fontFamily: "DM Sans, sans-serif", fontSize: 12, fontWeight: 600, transition: "all 0.2s",
        background: activeTab === id ? "rgba(212,168,32,0.12)" : "transparent",
        color: activeTab === id ? "#F0C93A" : "var(--text-muted)",
        outline: activeTab === id ? "1px solid rgba(212,168,32,0.2)" : "1px solid transparent",
      }}
    >
      {label}{count !== undefined ? ` (${count})` : ""}
    </button>
  );

  return (
    <TwoTonePage
      hero={
        <>
          <button
            onClick={() => router.back()}
            style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", cursor: "pointer", color: "var(--hero-muted)", fontSize: 13, fontWeight: 600, padding: 0, marginBottom: 10 }}
          >
            <ArrowLeft size={14} /> Back
          </button>
          <h1 style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 22, color: "var(--hero-text)", margin: "0 0 4px" }}>
            Contribution Breakdown
          </h1>
          <p style={{ fontSize: 13, color: "var(--hero-muted)", margin: 0 }}>
            {community?.name ?? "Community"} · {community?.member_count ?? 0} members
          </p>
        </>
      }
      heroPaddingBottom={36}
    >
      <div style={{ padding: "0 18px", display: "flex", flexDirection: "column", gap: 14, color: "var(--text-primary)" }}>

        {/* ── Summary stat cards ─────────────────────────────────────────── */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          {[
            { Icon: Banknote,   label: "Total contributed", val: fmtShort(totalContribed),      color: "#22C55E" },
            { Icon: Gift,       label: "Total paid out",    val: fmtShort(totalPayedOut),        color: "#D4A820" },
            { Icon: Users,      label: "Contributors",      val: String(uniqueContributors),     color: "#1A8FBF" },
            { Icon: TrendingUp, label: "Beneficiaries",     val: String(uniqueRecipients),       color: "#8B5CF6" },
          ].map(s => (
            <div key={s.label} style={{ background: "var(--bg-secondary)", border: "1px solid var(--border-default)", borderRadius: 14, padding: "14px 16px" }}>
              <s.Icon size={16} color={s.color} strokeWidth={1.8} style={{ marginBottom: 6 }} />
              <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 20, color: s.color, marginBottom: 2 }}>{s.val}</div>
              <div style={{ fontSize: 10, fontWeight: 600, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.05em" }}>{s.label}</div>
            </div>
          ))}
        </div>

        {/* ── Top contributors ───────────────────────────────────────────── */}
        {topContributors.length > 0 && (
          <div style={{ background: "var(--bg-secondary)", border: "1px solid var(--border-default)", borderRadius: 16, padding: "16px 18px" }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 12 }}>Top Contributors</div>
            {topContributors.map((c, i) => (
              <div key={c.name} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderBottom: i < topContributors.length - 1 ? "1px solid var(--border-subtle)" : "none" }}>
                <div style={{ width: 22, fontSize: 14, textAlign: "center", flexShrink: 0 }}>
                  {i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : <span style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 700 }}>#{i + 1}</span>}
                </div>
                <MiniAvatar name={c.name} size={32} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.name}</div>
                  <div style={{ fontSize: 10, color: ROLE_COLORS[c.role] ?? "#888", fontWeight: 600, textTransform: "capitalize" }}>{c.role} · {c.count} contribution{c.count !== 1 ? "s" : ""}</div>
                </div>
                <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 13, color: "#22C55E", flexShrink: 0 }}>₦{fmt(c.total)}</div>
              </div>
            ))}
          </div>
        )}

        {/* ── Period + Search ────────────────────────────────────────────── */}
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <div style={{ display: "flex", gap: 4, background: "var(--bg-card)", padding: 4, borderRadius: 10, flexShrink: 0 }}>
            {(["all", "month", "year"] as const).map(p => (
              <button key={p} onClick={() => setPeriodFilter(p)} style={{ padding: "5px 10px", borderRadius: 7, border: "none", cursor: "pointer", fontSize: 11, fontWeight: 700, background: periodFilter === p ? "rgba(212,168,32,0.18)" : "transparent", color: periodFilter === p ? "#F0C93A" : "var(--text-muted)" }}>
                {p === "all" ? "All" : p === "month" ? "Month" : "Year"}
              </button>
            ))}
          </div>
          <div style={{ flex: 1, position: "relative" }}>
            <Search size={13} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--icon-muted)", pointerEvents: "none" }} />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search by name…"
              style={{ width: "100%", padding: "8px 10px 8px 30px", background: "var(--bg-input)", border: "1px solid var(--border-default)", borderRadius: 10, color: "var(--text-primary)", fontSize: 12, outline: "none", fontFamily: "DM Sans, sans-serif" }}
            />
          </div>
        </div>

        {/* ── Tabs ──────────────────────────────────────────────────────── */}
        <div style={{ display: "flex", gap: 6, background: "var(--bg-card)", padding: 4, borderRadius: 12 }}>
          {TAB("contributions", "Contributions", filteredContribs.length)}
          {TAB("payouts",       "Payouts",       filteredPayouts.length)}
          {TAB("summary",       "By Member")}
        </div>

        {/* ══ TAB: CONTRIBUTIONS ══ */}
        {activeTab === "contributions" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {filteredContribs.length === 0 ? (
              <div style={{ textAlign: "center", padding: "48px 0" }}>
                <div style={{ fontSize: 40, marginBottom: 10 }}>📭</div>
                <div style={{ fontSize: 14, color: "var(--text-muted)" }}>No contributions found.</div>
              </div>
            ) : filteredContribs.map(c => {
              const isExpanded = expandedId === c.id;
              const statusColor = STATUS_COLORS[c.status] ?? "#888";
              return (
                <div
                  key={c.id}
                  style={{ background: "var(--bg-secondary)", border: "1px solid var(--border-default)", borderRadius: 14, overflow: "hidden", transition: "border-color 0.15s", cursor: "pointer" }}
                  onClick={() => setExpandedId(isExpanded ? null : c.id)}
                >
                  {/* Main row */}
                  <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 14px" }}>
                    <MiniAvatar name={c.contributor_name} size={36} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                        <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>{c.contributor_name}</span>
                        <span style={{ fontSize: 10, color: "var(--text-muted)" }}>→</span>
                        <span style={{ fontSize: 12, fontWeight: 600, color: ROLE_COLORS[c.recipient_role] ?? "#888" }}>{c.recipient_name}</span>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 3, flexWrap: "wrap" }}>
                        <span style={{ fontSize: 10, color: "var(--text-muted)" }}>
                          {new Date(c.contribution_date).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}
                        </span>
                        <span style={{ fontSize: 10, color: "var(--text-disabled)" }}>·</span>
                        <span style={{ fontSize: 9, padding: "1px 6px", borderRadius: 99, fontWeight: 700, background: c.source === "direct" ? "rgba(139,92,246,0.12)" : "rgba(26,143,191,0.12)", color: c.source === "direct" ? "#8B5CF6" : "#1A8FBF" }}>
                          {c.source === "direct" ? "Direct" : "Scheduled"}
                        </span>
                        <span style={{ fontSize: 9, padding: "1px 6px", borderRadius: 99, fontWeight: 700, background: `${statusColor}18`, color: statusColor }}>
                          {STATUS_LABELS[c.status] ?? c.status}
                        </span>
                      </div>
                    </div>
                    <div style={{ textAlign: "right", flexShrink: 0 }}>
                      <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 14, color: "#22C55E" }}>₦{fmt(c.amount)}</div>
                      {isExpanded ? <ChevronUp size={12} color="var(--icon-faint)" style={{ marginTop: 3 }} /> : <ChevronDown size={12} color="var(--icon-faint)" style={{ marginTop: 3 }} />}
                    </div>
                  </div>

                  {/* Expanded detail */}
                  {isExpanded && (
                    <div style={{ borderTop: "1px solid var(--border-subtle)", padding: "12px 14px", background: "rgba(255,255,255,0.02)", display: "flex", flexDirection: "column", gap: 6 }}>
                      {[
                        { label: "Contributor",    val: `${c.contributor_name}${c.contributor_username ? ` (@${c.contributor_username})` : ""}` },
                        { label: "Contributor role", val: c.contributor_role, cap: true },
                        { label: "Beneficiary",    val: c.recipient_name },
                        { label: "Beneficiary role", val: c.recipient_role, cap: true },
                        { label: "Amount",         val: `₦${fmt(c.amount)}` },
                        ...(c.surcharge > 0 ? [{ label: "Reserve surcharge (4%)", val: `₦${fmt(c.surcharge)}` }] : []),
                        { label: "Date",           val: new Date(c.contribution_date).toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) },
                        ...(c.days_early > 0 ? [{ label: "Days early", val: `${c.days_early} day${c.days_early !== 1 ? "s" : ""} before birthday` }] : []),
                        { label: "Type",           val: c.source === "direct" ? "Direct / app-submitted" : "Scheduled auto-debit" },
                        { label: "Status",         val: STATUS_LABELS[c.status] ?? c.status },
                        ...(c.message ? [{ label: "Birthday note", val: `"${c.message}"`, italic: true }] : []),
                      ].map(row => (
                        <div key={row.label} style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 12 }}>
                          <span style={{ color: "var(--text-muted)", flexShrink: 0 }}>{row.label}</span>
                          <span style={{ color: "var(--text-primary)", fontWeight: 600, textAlign: "right", textTransform: (row as any).cap ? "capitalize" : undefined, fontStyle: (row as any).italic ? "italic" : undefined }}>{row.val}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ══ TAB: PAYOUTS ══ */}
        {activeTab === "payouts" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {filteredPayouts.length === 0 ? (
              <div style={{ textAlign: "center", padding: "48px 0" }}>
                <div style={{ fontSize: 40, marginBottom: 10 }}>🎂</div>
                <div style={{ fontSize: 14, color: "var(--text-muted)" }}>No payouts yet.</div>
              </div>
            ) : filteredPayouts.map(p => {
              const isPaid = p.status === "completed" || p.status === "paid";
              const isExpanded = expandedId === p.id;
              return (
                <div
                  key={p.id}
                  style={{ background: isPaid ? "rgba(34,197,94,0.04)" : "rgba(212,168,32,0.04)", border: `1px solid ${isPaid ? "rgba(34,197,94,0.15)" : "rgba(212,168,32,0.15)"}`, borderRadius: 14, overflow: "hidden", cursor: "pointer" }}
                  onClick={() => setExpandedId(isExpanded ? null : p.id)}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 14px" }}>
                    <div style={{ fontSize: 28, flexShrink: 0 }}>🎂</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>{p.recipient_name}</div>
                      <div style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 3 }}>
                        <span style={{ fontSize: 10, color: ROLE_COLORS[p.recipient_role] ?? "#888", fontWeight: 600, textTransform: "capitalize" }}>{p.recipient_role}</span>
                        <span style={{ fontSize: 10, color: "var(--text-disabled)" }}>·</span>
                        <span style={{ fontSize: 10, color: "var(--text-muted)" }}>
                          {new Date(p.birthday_date).toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric" })}
                        </span>
                        <span style={{ fontSize: 10, color: "var(--text-disabled)" }}>·</span>
                        <span style={{ fontSize: 10, fontWeight: 700, color: isPaid ? "#22C55E" : "#F0C93A" }}>
                          {isPaid ? "✓ Paid" : "⏳ Pending"}
                        </span>
                      </div>
                    </div>
                    <div style={{ textAlign: "right", flexShrink: 0 }}>
                      <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 15, color: isPaid ? "#22C55E" : "#F0C93A" }}>₦{fmt(p.total_payout)}</div>
                      <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 2 }}>{p.contributors_count} contributors</div>
                    </div>
                  </div>
                  {isExpanded && (
                    <div style={{ borderTop: "1px solid var(--border-subtle)", padding: "12px 14px", background: "rgba(255,255,255,0.02)", display: "flex", flexDirection: "column", gap: 6 }}>
                      {[
                        { label: "Beneficiary",     val: p.recipient_name },
                        { label: "Birthday date",   val: new Date(p.birthday_date).toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) },
                        { label: "Total payout",    val: `₦${fmt(p.total_payout)}` },
                        { label: "Contributors",    val: String(p.contributors_count) },
                        { label: "Multiplier",      val: `×${Number(p.reputation_multiplier).toFixed(2)}` },
                        { label: "Status",          val: isPaid ? "Completed" : "Pending" },
                        ...(p.processed_at ? [{ label: "Paid on", val: new Date(p.processed_at).toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric" }) }] : []),
                      ].map(row => (
                        <div key={row.label} style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 12 }}>
                          <span style={{ color: "var(--text-muted)" }}>{row.label}</span>
                          <span style={{ color: "var(--text-primary)", fontWeight: 600, textAlign: "right" }}>{row.val}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ══ TAB: SUMMARY BY MEMBER ══ */}
        {activeTab === "summary" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {Object.entries(contribByPerson).length === 0 ? (
              <div style={{ textAlign: "center", padding: "48px 0", fontSize: 14, color: "var(--text-muted)" }}>No data yet.</div>
            ) : Object.entries(contribByPerson)
              .filter(([, v]) => !search || v.name.toLowerCase().includes(search.toLowerCase()))
              .sort(([, a], [, b]) => b.total - a.total)
              .map(([uid, v], i) => {
                const isExpanded = expandedId === uid;
                const memberPayouts = payouts.filter(p => p.recipient_id === uid);
                const totalReceived = memberPayouts.filter(p => p.status === "completed" || p.status === "paid").reduce((s, p) => s + p.total_payout, 0);
                return (
                  <div
                    key={uid}
                    style={{ background: "var(--bg-secondary)", border: "1px solid var(--border-default)", borderRadius: 14, overflow: "hidden", cursor: "pointer" }}
                    onClick={() => setExpandedId(isExpanded ? null : uid)}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 14px" }}>
                      <MiniAvatar name={v.name} size={38} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>{v.name}</div>
                        <div style={{ fontSize: 10, color: ROLE_COLORS[v.role] ?? "#888", fontWeight: 600, textTransform: "capitalize", marginTop: 2 }}>{v.role}</div>
                      </div>
                      <div style={{ textAlign: "right", flexShrink: 0 }}>
                        <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 2 }}>Contributed</div>
                        <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 13, color: "#22C55E" }}>₦{fmt(v.total)}</div>
                      </div>
                    </div>
                    {isExpanded && (
                      <div style={{ borderTop: "1px solid var(--border-subtle)", padding: "12px 14px", background: "rgba(255,255,255,0.02)", display: "flex", flexDirection: "column", gap: 8 }}>
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                          {[
                            { label: "Total contributed", val: `₦${fmt(v.total)}`, color: "#22C55E" },
                            { label: "No. of contributions", val: String(v.count), color: "#1A8FBF" },
                            { label: "Total received (payouts)", val: totalReceived > 0 ? `₦${fmt(totalReceived)}` : "—", color: "#D4A820" },
                            { label: "Payout events", val: memberPayouts.length > 0 ? String(memberPayouts.length) : "—", color: "#8B5CF6" },
                          ].map(s => (
                            <div key={s.label} style={{ background: "var(--bg-card)", borderRadius: 10, padding: "10px 12px" }}>
                              <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 15, color: s.color, marginBottom: 2 }}>{s.val}</div>
                              <div style={{ fontSize: 10, color: "var(--text-muted)" }}>{s.label}</div>
                            </div>
                          ))}
                        </div>
                        {memberPayouts.length > 0 && (
                          <div>
                            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 8 }}>Received payouts</div>
                            {memberPayouts.map(mp => (
                              <div key={mp.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 12, padding: "5px 0", borderBottom: "1px solid var(--border-subtle)" }}>
                                <span style={{ color: "var(--text-muted)" }}>{new Date(mp.birthday_date).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}</span>
                                <span style={{ color: "#D4A820", fontWeight: 700 }}>₦{fmt(mp.total_payout)}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            }
          </div>
        )}

        <div style={{ height: 20 }} />
      </div>
    </TwoTonePage>
  );
}
