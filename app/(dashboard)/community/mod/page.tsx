"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  Users, Settings, Calendar, BarChart2, Bell,
  ChevronDown, CheckCircle, Shield, UserX, AlertTriangle,
  Heart, Zap, Clock,
} from "lucide-react";

const sb = createClient();

function fmt(n: number) {
  return n.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

type Community = {
  id: string; name: string; tier: string; member_count: number; max_members: number;
  reserve_balance: number; community_code: string; min_contribution_amount: number; minimum_label: string;
};

type Member = {
  user_id: string;
  full_name: string;
  role: string;
  account_health: number;
  engagement_score: number;
  is_verified: boolean;
  avatar_url?: string;
  created_at: string;
  contributions_made: number;
  contributions_missed: number;
  joined_at: string;
};

type BirthdayRow = {
  user_id: string; full_name: string;
  date_of_birth: string; days: number;
  progress?: { collected_amount: number; contributor_count: number; is_active: boolean; payout_processed: boolean };
};

type LedgerRow = {
  id: string; amount: number; description: string; created_at: string;
  user_id: string; profiles?: { full_name: string };
};

const ROLE_COLOR: Record<string, string> = {
  newcomer: "#888", contributor: "#1A8FBF", reliable: "#22C55E", champion: "#D4A820", odogwu: "#8B5CF6",
};
const ROLE_LABEL: Record<string, string> = {
  newcomer: "Newcomer", contributor: "Contributor", reliable: "Reliable", champion: "Champion", odogwu: "Odogwu",
};

function calcDays(dob: string) {
  const today = new Date();
  const b     = new Date(dob);
  const next  = new Date(today.getFullYear(), b.getMonth(), b.getDate());
  if (next <= today) next.setFullYear(today.getFullYear() + 1);
  return Math.ceil((next.getTime() - today.getTime()) / 86400000);
}

function HealthRing({ value, size = 36 }: { value: number; size?: number }) {
  const r   = size * 0.38;
  const c   = 2 * Math.PI * r;
  const pct = Math.min(Math.max(value, 0), 100);
  const col = pct >= 75 ? "#22C55E" : pct >= 50 ? "#F97316" : "#EF4444";
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: "rotate(-90deg)", flexShrink: 0 }}>
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={`${col}22`} strokeWidth={size * 0.1} />
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={col} strokeWidth={size * 0.1}
        strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} strokeLinecap="round" />
    </svg>
  );
}

// ── Confirm-to-remove popover inline ─────────────────────────────
function MemberRow({
  member, isMod, currentUserId, onRemoved,
}: {
  member: Member; isMod: boolean; currentUserId: string; onRemoved: (id: string) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [removing,   setRemoving]   = useState(false);
  const [error,      setError]      = useState("");
  const isSelf = member.user_id === currentUserId;
  const color  = ROLE_COLOR[member.role] || "#888";

  async function doRemove() {
    setRemoving(true);
    setError("");
    const res = await fetch("/api/community/remove-member", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ member_id: member.user_id }),
    });
    if (res.ok) {
      onRemoved(member.user_id);
    } else {
      const d = await res.json();
      setError(d.error || "Failed to remove.");
      setRemoving(false);
      setConfirming(false);
    }
  }

  return (
    <div style={{ borderBottom: "1px solid var(--border-subtle)" }}>
      {/* Main row */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "13px 16px" }}>
        {/* Avatar */}
        <div style={{
          width: 38, height: 38, borderRadius: "50%", flexShrink: 0,
          background: `linear-gradient(135deg,${color},${color}66)`,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 15, color: "white",
        }}>
          {member.full_name?.[0]?.toUpperCase() ?? "?"}
        </div>

        {/* Name + meta */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{
            fontFamily: "Syne, sans-serif", fontWeight: 700, fontSize: 14,
            color: "var(--text-primary)", display: "flex", alignItems: "center", gap: 6,
            overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
          }}>
            {member.full_name}
            {member.is_verified && <span style={{ fontSize: 11, color: "#22C55E", flexShrink: 0 }}>✓</span>}
            {isSelf && <span style={{ fontSize: 10, color: "#D4A820", fontWeight: 700, flexShrink: 0 }}>You</span>}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 3, flexWrap: "wrap" }}>
            <span style={{
              fontSize: 10, fontWeight: 700, padding: "1px 7px", borderRadius: 99,
              background: `${color}18`, color, border: `1px solid ${color}33`,
            }}>
              {ROLE_LABEL[member.role] || member.role}
            </span>
            <span style={{ fontSize: 11, color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 3 }}>
              <CheckCircle size={9} strokeWidth={2.5} color="#22C55E" />
              {member.contributions_made}
              <span style={{ color: "var(--text-disabled)", marginLeft: 2 }}>
                / {member.contributions_missed > 0 && <span style={{ color: "#EF4444" }}>−{member.contributions_missed} missed</span>}
              </span>
            </span>
          </div>
        </div>

        {/* Health ring */}
        <div style={{ position: "relative", flexShrink: 0 }}>
          <HealthRing value={member.account_health} size={34} />
          <div style={{
            position: "absolute", inset: 0,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 9,
            color: member.account_health >= 75 ? "#22C55E" : member.account_health >= 50 ? "#F97316" : "#EF4444",
          }}>
            {member.account_health}
          </div>
        </div>

        {/* Remove button (mod only, not self) */}
        {isMod && !isSelf && (
          <button
            onClick={() => setConfirming(c => !c)}
            style={{
              width: 30, height: 30, borderRadius: "50%", flexShrink: 0,
              background: confirming ? "rgba(239,68,68,0.15)" : "rgba(239,68,68,0.06)",
              border: `1px solid ${confirming ? "rgba(239,68,68,0.4)" : "rgba(239,68,68,0.15)"}`,
              display: "flex", alignItems: "center", justifyContent: "center",
              cursor: "pointer", transition: "all 0.15s",
            }}
          >
            <UserX size={13} color="#EF4444" strokeWidth={2} />
          </button>
        )}
      </div>

      {/* Inline confirmation */}
      {confirming && (
        <div style={{
          margin: "0 16px 12px",
          padding: "12px 14px", borderRadius: 10,
          background: "rgba(239,68,68,0.06)",
          border: "1px solid rgba(239,68,68,0.2)",
          display: "flex", flexDirection: "column", gap: 8,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <AlertTriangle size={14} color="#EF4444" strokeWidth={2} />
            <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>
              Remove <strong>{member.full_name.split(" ")[0]}</strong> from the community?
            </span>
          </div>
          <div style={{ fontSize: 11, color: "var(--text-muted)", lineHeight: 1.5 }}>
            They will lose access immediately and be notified. Their contribution history is preserved.
          </div>
          {error && <div style={{ fontSize: 11, color: "#EF4444" }}>{error}</div>}
          <div style={{ display: "flex", gap: 8 }}>
            <button
              onClick={doRemove}
              disabled={removing}
              style={{
                padding: "7px 16px", borderRadius: 8, border: "none", cursor: removing ? "default" : "pointer",
                background: "linear-gradient(135deg,#EF4444,#DC2626)",
                color: "white", fontWeight: 700, fontSize: 12,
                opacity: removing ? 0.6 : 1,
              }}
            >
              {removing ? "Removing…" : "Yes, remove"}
            </button>
            <button
              onClick={() => { setConfirming(false); setError(""); }}
              style={{
                padding: "7px 16px", borderRadius: 8, cursor: "pointer",
                background: "transparent", border: "1px solid var(--border-default)",
                color: "var(--text-muted)", fontWeight: 600, fontSize: 12,
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Birthday card ─────────────────────────────────────────────────
function BirthdayCard({ row, onRemind }: { row: BirthdayRow; onRemind: (id: string, name: string) => void }) {
  const [expanded,   setExpanded]   = useState(false);
  const [remindSent, setRemindSent] = useState(false);
  const p          = row.progress;
  const collected  = p?.collected_amount ?? 0;
  const cnt        = p?.contributor_count ?? 0;
  const windowOpen = p?.is_active && !p?.payout_processed;
  const done       = p?.payout_processed;
  const statusColor = done ? "#22C55E" : windowOpen ? "#D4A820" : "var(--text-muted)";
  const statusLabel = done ? "Paid out" : windowOpen ? "Window open" : row.days === 0 ? "Today" : `${row.days}d away`;

  async function handleRemind() {
    onRemind(row.user_id, row.full_name);
    setRemindSent(true);
    setTimeout(() => setRemindSent(false), 4000);
  }

  return (
    <div style={{ borderRadius: 14, border: "1px solid var(--border-default)", overflow: "hidden" }}>
      <button
        onClick={() => setExpanded(o => !o)}
        style={{
          width: "100%", textAlign: "left", cursor: "pointer",
          background: "var(--bg-secondary)", border: "none",
          padding: "14px 16px", display: "flex", alignItems: "center", gap: 12,
        }}
      >
        <div style={{
          width: 38, height: 38, borderRadius: "50%", flexShrink: 0,
          background: "rgba(212,168,32,0.15)", display: "flex", alignItems: "center",
          justifyContent: "center", fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 16, color: "#D4A820",
        }}>
          {row.full_name?.[0]?.toUpperCase() ?? "?"}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{
            fontFamily: "Syne, sans-serif", fontWeight: 700, fontSize: 14,
            color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
          }}>
            {row.full_name}
          </div>
          <div style={{ fontSize: 12, color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ color: statusColor, fontWeight: 600 }}>● {statusLabel}</span>
            {cnt > 0 && <span>· {cnt} contributor{cnt !== 1 ? "s" : ""} · ₦{fmt(collected)}</span>}
          </div>
        </div>
        <ChevronDown size={16} color="var(--icon-muted)"
          style={{ transform: expanded ? "rotate(180deg)" : "none", transition: "transform 0.2s", flexShrink: 0 }} />
      </button>
      {expanded && (
        <div style={{ padding: "14px 16px", background: "var(--bg-card)", display: "flex", flexDirection: "column", gap: 10 }}>
          {p && (
            <div>
              <div style={{ height: 6, borderRadius: 99, background: "var(--border-strong)", overflow: "hidden", marginBottom: 4 }}>
                <div style={{
                  height: "100%", borderRadius: 99,
                  background: done ? "#22C55E" : "linear-gradient(90deg,#D4A820,#F0C93A)",
                  width: collected > 0 ? "100%" : "0%", transition: "width 0.4s",
                }} />
              </div>
              <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                ₦{fmt(collected)} collected · {cnt} contributor{cnt !== 1 ? "s" : ""}
                {done && <span style={{ color: "#22C55E", fontWeight: 700 }}> · Paid out ✓</span>}
              </div>
            </div>
          )}
          {windowOpen && (
            <button
              onClick={handleRemind}
              disabled={remindSent}
              style={{
                alignSelf: "flex-start", padding: "8px 16px", borderRadius: 10,
                background: remindSent ? "rgba(34,197,94,0.12)" : "rgba(212,168,32,0.12)",
                border: `1px solid ${remindSent ? "rgba(34,197,94,0.3)" : "rgba(212,168,32,0.3)"}`,
                color: remindSent ? "#22C55E" : "#D4A820",
                fontFamily: "Syne, sans-serif", fontWeight: 700, fontSize: 12,
                cursor: remindSent ? "default" : "pointer",
                display: "flex", alignItems: "center", gap: 6,
              }}
            >
              {remindSent
                ? <><CheckCircle size={12} /> Reminder sent</>
                : <><Bell size={12} /> Send reminder to unpaid members</>}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────
export default function ModDashboardPage() {
  const [loading,      setLoading]      = useState(true);
  const [notMod,       setNotMod]       = useState(false);
  const [community,    setCommunity]    = useState<Community | null>(null);
  const [currentUserId, setCurrentUserId] = useState("");
  const [members,      setMembers]      = useState<Member[]>([]);
  const [birthdays,    setBirthdays]    = useState<BirthdayRow[]>([]);
  const [ledger,       setLedger]       = useState<LedgerRow[]>([]);
  const [minAmt,       setMinAmt]       = useState("");
  const [minLabel,     setMinLabel]     = useState("");
  const [saving,       setSaving]       = useState(false);
  const [saveMsg,      setSaveMsg]      = useState("");
  const [toastMsg,     setToastMsg]     = useState("");
  const [activeTab,    setActiveTab]    = useState<"birthdays" | "members" | "settings">("birthdays");
  const [memberSearch, setMemberSearch] = useState("");
  const [sortBy,       setSortBy]       = useState<"name" | "health" | "role" | "joined">("health");

  useEffect(() => { load(); }, []);

  async function load() {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) { setNotMod(true); setLoading(false); return; }
    setCurrentUserId(user.id);

    const { data: profile } = await sb.from("profiles").select("community_id").eq("id", user.id).single();
    if (!profile?.community_id) { setNotMod(true); setLoading(false); return; }

    const { data: comm } = await sb
      .from("sub_communities")
      .select("id,name,tier,member_count,max_members,reserve_balance,community_code,min_contribution_amount,minimum_label")
      .eq("id", profile.community_id)
      .eq("mod_id", user.id)
      .single();

    if (!comm) { setNotMod(true); setLoading(false); return; }
    setCommunity(comm as Community);
    setMinAmt(String(comm.min_contribution_amount ?? ""));
    setMinLabel(comm.minimum_label ?? "Suggested minimum");

    // Members: join community_members + profiles
    const { data: cm } = await sb
      .from("community_members")
      .select("user_id, contributions_made, contributions_missed, joined_at, profiles(id, full_name, role, account_health, engagement_score, is_verified, avatar_url, created_at)")
      .eq("community_id", profile.community_id);

    if (cm) {
      const memberList: Member[] = cm.map((row: any) => ({
        user_id:              row.user_id,
        full_name:            row.profiles?.full_name ?? "Unknown",
        role:                 row.profiles?.role ?? "newcomer",
        account_health:       row.profiles?.account_health ?? 0,
        engagement_score:     row.profiles?.engagement_score ?? 0,
        is_verified:          row.profiles?.is_verified ?? false,
        avatar_url:           row.profiles?.avatar_url,
        created_at:           row.profiles?.created_at ?? "",
        contributions_made:   row.contributions_made ?? 0,
        contributions_missed: row.contributions_missed ?? 0,
        joined_at:            row.joined_at ?? "",
      }));
      setMembers(memberList);

      // Upcoming birthdays
      const yr   = new Date().getFullYear();
      const rows: BirthdayRow[] = [];
      for (const m of memberList) {
        const prof = (cm.find((r: any) => r.user_id === m.user_id) as any)?.profiles;
        const dob  = prof?.date_of_birth;
        if (!dob) continue;
        const days = calcDays(dob);
        if (days > 90 && days < 275) continue;
        rows.push({ user_id: m.user_id, full_name: m.full_name, date_of_birth: dob, days });
      }
      rows.sort((a, b) => a.days - b.days);

      // Fetch birthday progress
      if (rows.length > 0) {
        const { data: progList } = await sb
          .from("birthday_progress")
          .select("user_id, collected_amount, contributor_count, is_active, payout_processed")
          .in("user_id", rows.map(r => r.user_id))
          .eq("birthday_year", yr);
        const progMap: Record<string, any> = {};
        for (const p of progList || []) progMap[p.user_id] = p;
        for (const r of rows) r.progress = progMap[r.user_id];
      }
      setBirthdays(rows);

      // Recent contribution ledger
      const memberIds = memberList.map(m => m.user_id);
      if (memberIds.length > 0) {
        const { data: txns } = await sb
          .from("transactions")
          .select("id, amount, description, created_at, user_id, profiles(full_name)")
          .eq("type", "birthday_contribution")
          .in("user_id", memberIds)
          .order("created_at", { ascending: false })
          .limit(20);
        setLedger((txns ?? []) as unknown as LedgerRow[]);
      }
    }

    setLoading(false);
  }

  // ── Need to also fetch date_of_birth for birthday calc ──────────
  // We do a second profiles query to get dob (community_members join doesn't include it above)
  useEffect(() => {
    if (members.length === 0 || !community) return;
    async function loadDob() {
      const ids = members.map(m => m.user_id);
      const { data } = await sb.from("profiles").select("id, date_of_birth").in("id", ids);
      if (!data) return;
      const dobMap: Record<string, string> = {};
      for (const p of data) if (p.date_of_birth) dobMap[p.id] = p.date_of_birth;

      const yr   = new Date().getFullYear();
      const rows: BirthdayRow[] = [];
      for (const m of members) {
        const dob = dobMap[m.user_id];
        if (!dob) continue;
        const days = calcDays(dob);
        if (days > 90 && days < 275) continue;
        rows.push({ user_id: m.user_id, full_name: m.full_name, date_of_birth: dob, days });
      }
      rows.sort((a, b) => a.days - b.days);

      if (rows.length > 0) {
        const { data: progList } = await sb
          .from("birthday_progress")
          .select("user_id, collected_amount, contributor_count, is_active, payout_processed")
          .in("user_id", rows.map(r => r.user_id))
          .eq("birthday_year", yr);
        const progMap: Record<string, any> = {};
        for (const p of progList || []) progMap[p.user_id] = p;
        for (const r of rows) r.progress = progMap[r.user_id];
      }
      setBirthdays(rows);
    }
    loadDob();
  }, [members]);

  async function handleRemind(recipientId: string, name: string) {
    try {
      await fetch("/api/community/remind", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipient_id: recipientId }),
      });
      setToastMsg(`Reminder sent for ${name.split(" ")[0]}'s birthday.`);
    } catch {
      setToastMsg("Could not send reminder.");
    }
    setTimeout(() => setToastMsg(""), 4000);
  }

  function handleMemberRemoved(userId: string) {
    setMembers(prev => prev.filter(m => m.user_id !== userId));
    setToastMsg("Member removed successfully.");
    setTimeout(() => setToastMsg(""), 4000);
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveMsg("");
    const res = await fetch("/api/community/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ min_contribution_amount: Number(minAmt), minimum_label: minLabel }),
    });
    setSaving(false);
    setSaveMsg(res.ok ? "Saved." : "Failed to save.");
    setTimeout(() => setSaveMsg(""), 3000);
  }

  // ── Sort + filter members ────────────────────────────────────────
  const filteredMembers = members
    .filter(m => m.full_name.toLowerCase().includes(memberSearch.toLowerCase()))
    .sort((a, b) => {
      if (sortBy === "health")  return b.account_health - a.account_health;
      if (sortBy === "role")    return (b.engagement_score - a.engagement_score);
      if (sortBy === "joined")  return new Date(a.joined_at).getTime() - new Date(b.joined_at).getTime();
      return a.full_name.localeCompare(b.full_name);
    });

  const healthAvg = members.length
    ? Math.round(members.reduce((s, m) => s + m.account_health, 0) / members.length)
    : 0;
  const totalMissed = members.reduce((s, m) => s + m.contributions_missed, 0);

  if (loading) return (
    <div style={{ padding: 24 }}>
      {[...Array(5)].map((_, i) => (
        <div key={i} style={{ height: 56, borderRadius: 12, marginBottom: 10 }} className="shimmer" />
      ))}
    </div>
  );

  if (notMod) return (
    <div style={{ padding: 32, textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
      <Shield size={40} color="var(--icon-faint)" strokeWidth={1.5} />
      <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 20, color: "var(--text-primary)" }}>Mod access only</div>
      <div style={{ fontSize: 13, color: "var(--text-muted)", maxWidth: 280 }}>This page is only available to community moderators.</div>
    </div>
  );

  const upcoming  = birthdays.filter(b => !b.progress?.payout_processed);
  const processed = birthdays.filter(b => b.progress?.payout_processed);

  const TABS = [
    { id: "birthdays", label: "Birthdays", Icon: Calendar },
    { id: "members",   label: `Members (${members.length})`, Icon: Users },
    { id: "settings",  label: "Settings",  Icon: Settings },
  ] as const;

  return (
    <>
      {/* Toast */}
      {toastMsg && (
        <div style={{
          position: "fixed", bottom: 88, left: "50%", transform: "translateX(-50%)",
          background: "rgba(34,197,94,0.15)", border: "1px solid rgba(34,197,94,0.3)",
          color: "#22C55E", borderRadius: 12, padding: "10px 20px",
          fontWeight: 700, fontSize: 13, zIndex: 9999, whiteSpace: "nowrap",
        }}>
          {toastMsg}
        </div>
      )}

      <div style={{ padding: "0 18px 40px", color: "var(--text-primary)" }}>

        {/* ── HEADER ── */}
        <div style={{ marginBottom: 20 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
            <Shield size={20} color="#D4A820" strokeWidth={2} />
            <span style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 20, color: "var(--text-primary)" }}>
              Mod Dashboard
            </span>
          </div>
          <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
            {community!.name} · {community!.community_code}
          </div>
        </div>

        {/* ── STATS ROW ── */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8, marginBottom: 20 }}>
          {[
            { label: "Members",  value: `${community!.member_count}/${community!.max_members}`, Icon: Users,    color: "#1A8FBF" },
            { label: "Avg health", value: `${healthAvg}`,                                        Icon: Heart,    color: healthAvg >= 75 ? "#22C55E" : "#F97316" },
            { label: "Upcoming", value: upcoming.length,                                          Icon: Calendar, color: "#D4A820" },
            { label: "Reserve",  value: `₦${(community!.reserve_balance || 0).toLocaleString("en-NG")}`, Icon: BarChart2, color: "#22C55E" },
          ].map(s => (
            <div key={s.label} style={{
              background: "var(--bg-secondary)", border: "1px solid var(--border-default)",
              borderRadius: 12, padding: "12px 10px",
            }}>
              <s.Icon size={13} color={s.color} strokeWidth={2} style={{ marginBottom: 5 }} />
              <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 16, color: "var(--text-primary)", marginBottom: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {s.value}
              </div>
              <div style={{ fontSize: 9, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                {s.label}
              </div>
            </div>
          ))}
        </div>

        {/* ── TAB STRIP ── */}
        <div style={{ display: "flex", gap: 4, marginBottom: 20, background: "var(--bg-secondary)", borderRadius: 12, padding: 4 }}>
          {TABS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                onClick={() => setActiveTab(id as typeof activeTab)}
                style={{
                  flex: 1, padding: "9px 8px", borderRadius: 9, border: "none", cursor: "pointer",
                  background: active ? "var(--bg-primary)" : "transparent",
                  boxShadow: active ? "0 1px 4px rgba(0,0,0,0.15)" : "none",
                  color: active ? "#D4A820" : "var(--text-muted)",
                  fontFamily: "Syne, sans-serif", fontWeight: active ? 700 : 500, fontSize: 12,
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 5,
                  transition: "all 0.15s",
                }}
              >
                <Icon size={13} strokeWidth={2} />
                {label}
              </button>
            );
          })}
        </div>

        {/* ══ TAB: BIRTHDAYS ══════════════════════════════════════════ */}
        {activeTab === "birthdays" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <section>
              <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 15, color: "var(--text-primary)", marginBottom: 12 }}>
                Upcoming birthdays
              </div>
              {upcoming.length === 0 ? (
                <div style={{ padding: "24px 0", textAlign: "center", fontSize: 13, color: "var(--text-muted)" }}>
                  No birthdays in the next 90 days.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {upcoming.map(b => <BirthdayCard key={b.user_id} row={b} onRemind={handleRemind} />)}
                </div>
              )}
              {processed.length > 0 && (
                <>
                  <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 700, fontSize: 13, color: "var(--text-muted)", marginTop: 20, marginBottom: 10 }}>
                    Paid out this year ({processed.length})
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {processed.map(b => (
                      <div key={b.user_id} style={{ padding: "10px 14px", borderRadius: 10, background: "rgba(34,197,94,0.05)", border: "1px solid rgba(34,197,94,0.12)", display: "flex", alignItems: "center", gap: 10 }}>
                        <CheckCircle size={14} color="#22C55E" strokeWidth={2} />
                        <span style={{ fontSize: 13, color: "var(--text-secondary)", flex: 1 }}>{b.full_name}</span>
                        <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                          ₦{fmt(b.progress?.collected_amount ?? 0)} · {b.progress?.contributor_count ?? 0} contributors
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>

            {/* Contribution ledger */}
            <section>
              <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 15, color: "var(--text-primary)", marginBottom: 12 }}>
                Recent contributions
              </div>
              <div style={{ background: "var(--bg-secondary)", border: "1px solid var(--border-default)", borderRadius: 14, overflow: "hidden" }}>
                {ledger.length === 0 ? (
                  <div style={{ padding: "24px", textAlign: "center", fontSize: 13, color: "var(--text-muted)" }}>No contributions recorded yet.</div>
                ) : ledger.map((t, i) => (
                  <div key={t.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 16px", borderBottom: i < ledger.length - 1 ? "1px solid var(--border-subtle)" : "none" }}>
                    <div style={{ width: 32, height: 32, borderRadius: "50%", flexShrink: 0, background: "rgba(212,168,32,0.12)", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 12, color: "#D4A820" }}>
                      {(t.profiles as any)?.full_name?.[0]?.toUpperCase() ?? "?"}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{(t.profiles as any)?.full_name ?? "Member"}</div>
                      <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{new Date(t.created_at).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}</div>
                    </div>
                    <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 14, color: "#D4A820", flexShrink: 0 }}>₦{fmt(t.amount)}</div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* ══ TAB: MEMBERS ════════════════════════════════════════════ */}
        {activeTab === "members" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>

            {/* Alert if missed contributions are high */}
            {totalMissed > 0 && (
              <div style={{ padding: "10px 14px", borderRadius: 10, background: "rgba(239,68,68,0.06)", border: "1px solid rgba(239,68,68,0.15)", display: "flex", alignItems: "center", gap: 10 }}>
                <AlertTriangle size={14} color="#EF4444" strokeWidth={2} />
                <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                  <strong style={{ color: "#EF4444" }}>{totalMissed}</strong> total missed contributions across the community.
                </span>
              </div>
            )}

            {/* Search + sort controls */}
            <div style={{ display: "flex", gap: 8 }}>
              <input
                placeholder="Search members…"
                value={memberSearch}
                onChange={e => setMemberSearch(e.target.value)}
                style={{
                  flex: 1, padding: "9px 12px", borderRadius: 10,
                  background: "var(--bg-input)", border: "1px solid var(--border-default)",
                  color: "var(--text-primary)", fontSize: 13,
                }}
              />
              <select
                value={sortBy}
                onChange={e => setSortBy(e.target.value as typeof sortBy)}
                style={{
                  padding: "9px 10px", borderRadius: 10,
                  background: "var(--bg-input)", border: "1px solid var(--border-default)",
                  color: "var(--text-muted)", fontSize: 12, cursor: "pointer",
                }}
              >
                <option value="health">By health</option>
                <option value="role">By engagement</option>
                <option value="name">By name</option>
                <option value="joined">By join date</option>
              </select>
            </div>

            {/* Member list */}
            <div style={{ background: "var(--bg-secondary)", border: "1px solid var(--border-default)", borderRadius: 14, overflow: "hidden" }}>
              {filteredMembers.length === 0 ? (
                <div style={{ padding: "32px", textAlign: "center", fontSize: 13, color: "var(--text-muted)" }}>
                  {memberSearch ? "No members match your search." : "No members yet."}
                </div>
              ) : filteredMembers.map(m => (
                <MemberRow
                  key={m.user_id}
                  member={m}
                  isMod={true}
                  currentUserId={currentUserId}
                  onRemoved={handleMemberRemoved}
                />
              ))}
            </div>

            {/* Stats footer */}
            <div style={{ display: "flex", gap: 10 }}>
              {[
                { label: "Avg health", value: `${healthAvg}/100`, color: healthAvg >= 75 ? "#22C55E" : "#F97316", Icon: Heart },
                { label: "Total missed", value: totalMissed, color: totalMissed > 0 ? "#EF4444" : "#22C55E", Icon: AlertTriangle },
                { label: "Avg engagement", value: Math.round(members.reduce((s, m) => s + m.engagement_score, 0) / Math.max(members.length, 1)), color: "#8B5CF6", Icon: Zap },
              ].map(s => (
                <div key={s.label} style={{
                  flex: 1, padding: "12px 10px", borderRadius: 12,
                  background: "var(--bg-secondary)", border: "1px solid var(--border-default)",
                  textAlign: "center",
                }}>
                  <s.Icon size={13} color={s.color} strokeWidth={2} style={{ marginBottom: 4 }} />
                  <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 15, color: s.color }}>{s.value}</div>
                  <div style={{ fontSize: 9, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", marginTop: 2 }}>{s.label}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ══ TAB: SETTINGS ═══════════════════════════════════════════ */}
        {activeTab === "settings" && (
          <form onSubmit={saveSettings} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ background: "var(--bg-secondary)", border: "1px solid var(--border-default)", borderRadius: 14, padding: "20px", display: "flex", flexDirection: "column", gap: 16 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.06em", display: "block", marginBottom: 6 }}>
                  Suggested minimum (₦)
                </label>
                <input
                  type="number" min={0} value={minAmt} onChange={e => setMinAmt(e.target.value)}
                  style={{ width: "100%", padding: "10px 14px", borderRadius: 10, background: "var(--bg-input)", border: "1px solid var(--border-default)", color: "var(--text-primary)", fontSize: 14, fontFamily: "Syne, sans-serif", fontWeight: 700, boxSizing: "border-box" }}
                />
                <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>Advisory only — members can contribute any positive amount.</div>
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.06em", display: "block", marginBottom: 6 }}>
                  Label shown to members
                </label>
                <input
                  type="text" value={minLabel} onChange={e => setMinLabel(e.target.value)}
                  placeholder="Suggested minimum"
                  style={{ width: "100%", padding: "10px 14px", borderRadius: 10, background: "var(--bg-input)", border: "1px solid var(--border-default)", color: "var(--text-primary)", fontSize: 14, boxSizing: "border-box" }}
                />
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <button
                type="submit" disabled={saving}
                style={{ padding: "10px 24px", borderRadius: 10, border: "none", cursor: saving ? "default" : "pointer", background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 14, opacity: saving ? 0.7 : 1 }}
              >
                {saving ? "Saving…" : "Save settings"}
              </button>
              {saveMsg && (
                <span style={{ fontSize: 12, color: saveMsg === "Saved." ? "#22C55E" : "#EF4444", fontWeight: 700 }}>
                  {saveMsg}
                </span>
              )}
            </div>
          </form>
        )}
      </div>
    </>
  );
}
