"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  Users, Settings, Calendar, BarChart2, Bell,
  ChevronDown, CheckCircle, Clock, Shield,
} from "lucide-react";

const sb = createClient();

function fmt(n: number) {
  return n.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

type Community = {
  id: string; name: string; tier: string; member_count: number; max_members: number;
  reserve_balance: number; community_code: string; min_contribution_amount: number; minimum_label: string;
};

type BirthdayRow = {
  user_id: string; full_name: string; avatar_url?: string;
  date_of_birth: string; days: number;
  progress?: { collected_amount: number; contributor_count: number; is_active: boolean; payout_processed: boolean };
};

type LedgerRow = {
  id: string; amount: number; description: string; created_at: string;
  user_id: string; profiles?: { full_name: string };
};

function calcDays(dob: string) {
  const today = new Date();
  const b     = new Date(dob);
  const next  = new Date(today.getFullYear(), b.getMonth(), b.getDate());
  if (next <= today) next.setFullYear(today.getFullYear() + 1);
  return Math.ceil((next.getTime() - today.getTime()) / 86400000);
}

function BirthdayCard({ row, onRemind }: { row: BirthdayRow; onRemind: (id: string, name: string) => void }) {
  const [expanded, setExpanded] = useState(false);
  const [remindSent, setRemindSent] = useState(false);
  const p         = row.progress;
  const collected = p?.collected_amount ?? 0;
  const cnt       = p?.contributor_count ?? 0;
  const windowOpen = p?.is_active && !p?.payout_processed;
  const done       = p?.payout_processed;

  const handleRemind = async () => {
    onRemind(row.user_id, row.full_name);
    setRemindSent(true);
    setTimeout(() => setRemindSent(false), 4000);
  };

  const statusColor  = done ? "#22C55E" : windowOpen ? "#D4A820" : "var(--text-muted)";
  const statusLabel  = done ? "Paid out" : windowOpen ? "Window open" : row.days === 0 ? "Today" : `${row.days}d away`;

  return (
    <div style={{ borderRadius: 14, border: "1px solid var(--border-default)", overflow: "hidden" }}>
      <button
        onClick={() => setExpanded(o => !o)}
        style={{
          width: "100%", textAlign: "left", cursor: "pointer",
          background: "var(--bg-secondary)", border: "none",
          padding: "14px 16px",
          display: "flex", alignItems: "center", gap: 12,
        }}
      >
        {/* Avatar */}
        <div style={{
          width: 38, height: 38, borderRadius: "50%", flexShrink: 0,
          background: "rgba(212,168,32,0.15)", display: "flex", alignItems: "center",
          justifyContent: "center", fontFamily: "Syne, sans-serif",
          fontWeight: 800, fontSize: 16, color: "#D4A820",
        }}>
          {row.full_name?.[0]?.toUpperCase() ?? "?"}
        </div>
        {/* Name + date */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{
            fontFamily: "Syne, sans-serif", fontWeight: 700, fontSize: 14,
            color: "var(--text-primary)", overflow: "hidden",
            textOverflow: "ellipsis", whiteSpace: "nowrap",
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
          {/* Progress bar */}
          {p && (
            <div>
              <div style={{ height: 6, borderRadius: 99, background: "var(--border-strong)", overflow: "hidden", marginBottom: 4 }}>
                <div style={{
                  height: "100%", borderRadius: 99,
                  background: done ? "#22C55E" : "linear-gradient(90deg,#D4A820,#F0C93A)",
                  width: collected > 0 ? "100%" : "0%",
                  transition: "width 0.4s",
                }} />
              </div>
              <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                ₦{fmt(collected)} collected · {cnt} contributor{cnt !== 1 ? "s" : ""}
                {done && <span style={{ color: "#22C55E", fontWeight: 700 }}> · Paid out ✓</span>}
              </div>
            </div>
          )}
          {/* Remind button */}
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

export default function ModDashboardPage() {
  const [loading,      setLoading]      = useState(true);
  const [notMod,       setNotMod]       = useState(false);
  const [community,    setCommunity]    = useState<Community | null>(null);
  const [birthdays,    setBirthdays]    = useState<BirthdayRow[]>([]);
  const [ledger,       setLedger]       = useState<LedgerRow[]>([]);
  const [minAmt,       setMinAmt]       = useState("");
  const [minLabel,     setMinLabel]     = useState("");
  const [saving,       setSaving]       = useState(false);
  const [saveMsg,      setSaveMsg]      = useState("");
  const [toastMsg,     setToastMsg]     = useState("");

  useEffect(() => {
    async function load() {
      const { data: { user } } = await sb.auth.getUser();
      if (!user) { setNotMod(true); setLoading(false); return; }

      // Check if user is mod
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

      // Load community members with upcoming birthdays (next 90 days)
      const { data: members } = await sb
        .from("profiles")
        .select("id, full_name, avatar_url, date_of_birth")
        .eq("community_id", profile.community_id)
        .not("date_of_birth", "is", null);

      const yr = new Date().getFullYear();
      const rows: BirthdayRow[] = [];
      for (const m of members || []) {
        const days = calcDays(m.date_of_birth!);
        if (days > 90 && days < 275) continue;
        rows.push({ user_id: m.id, full_name: m.full_name, avatar_url: m.avatar_url, date_of_birth: m.date_of_birth!, days });
      }
      rows.sort((a, b) => a.days - b.days);

      // Fetch birthday_progress for these members
      if (rows.length > 0) {
        const recipientIds = rows.map(r => r.user_id);
        const { data: progList } = await sb
          .from("birthday_progress")
          .select("user_id, collected_amount, contributor_count, is_active, payout_processed")
          .in("user_id", recipientIds)
          .eq("birthday_year", yr);
        const progMap: Record<string, any> = {};
        for (const p of progList || []) progMap[p.user_id] = p;
        for (const r of rows) r.progress = progMap[r.user_id];
      }
      setBirthdays(rows);

      // Recent community transactions (birthday contributions)
      const { data: txns } = await sb
        .from("transactions")
        .select("id, amount, description, created_at, user_id, profiles(full_name)")
        .eq("type", "birthday_contribution")
        .in("user_id", (members || []).map((m: any) => m.id))
        .order("created_at", { ascending: false })
        .limit(20);
      setLedger((txns ?? []) as unknown as LedgerRow[]);

      setLoading(false);
    }
    load();
  }, []);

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

  if (loading) return (
    <div style={{ padding: 24 }}>
      {[...Array(4)].map((_, i) => (
        <div key={i} style={{ height: 60, borderRadius: 12, marginBottom: 12 }} className="shimmer" />
      ))}
    </div>
  );

  if (notMod) return (
    <div style={{
      padding: 32, textAlign: "center",
      display: "flex", flexDirection: "column", alignItems: "center", gap: 12,
    }}>
      <Shield size={40} color="var(--icon-faint)" strokeWidth={1.5} />
      <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 20, color: "var(--text-primary)" }}>
        Mod access only
      </div>
      <div style={{ fontSize: 13, color: "var(--text-muted)", maxWidth: 280 }}>
        This page is only available to community moderators.
      </div>
    </div>
  );

  const upcoming = birthdays.filter(b => !b.progress?.payout_processed);
  const processed = birthdays.filter(b => b.progress?.payout_processed);

  return (
    <>
      {/* Toast */}
      {toastMsg && (
        <div style={{
          position: "fixed", bottom: 24, left: "50%", transform: "translateX(-50%)",
          background: "rgba(34,197,94,0.15)", border: "1px solid rgba(34,197,94,0.3)",
          color: "#22C55E", borderRadius: 12, padding: "10px 20px",
          fontWeight: 700, fontSize: 13, zIndex: 9999,
        }}>
          {toastMsg}
        </div>
      )}

      <div style={{ padding: "0 18px 32px", color: "var(--text-primary)" }}>

        {/* ── HEADER ── */}
        <div style={{ marginBottom: 24 }}>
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
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, marginBottom: 24 }}>
          {[
            { label: "Members", value: `${community!.member_count} / ${community!.max_members}`, Icon: Users,    color: "#1A8FBF" },
            { label: "Upcoming",  value: upcoming.length,                                          Icon: Calendar, color: "#D4A820" },
            { label: "Reserve",   value: `₦${(community!.reserve_balance || 0).toLocaleString("en-NG")}`, Icon: BarChart2, color: "#22C55E" },
          ].map(s => (
            <div key={s.label} style={{
              background: "var(--bg-secondary)", border: "1px solid var(--border-default)",
              borderRadius: 14, padding: "14px 12px",
            }}>
              <s.Icon size={14} color={s.color} strokeWidth={2} style={{ marginBottom: 6 }} />
              <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 18, color: "var(--text-primary)", marginBottom: 2 }}>
                {s.value}
              </div>
              <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                {s.label}
              </div>
            </div>
          ))}
        </div>

        {/* ── UPCOMING BIRTHDAYS ── */}
        <section style={{ marginBottom: 28 }}>
          <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 15, color: "var(--text-primary)", marginBottom: 12 }}>
            Upcoming birthdays
          </div>
          {upcoming.length === 0 ? (
            <div style={{ padding: "24px 0", textAlign: "center", fontSize: 13, color: "var(--text-muted)" }}>
              No birthdays in the next 90 days.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {upcoming.map(b => (
                <BirthdayCard key={b.user_id} row={b} onRemind={handleRemind} />
              ))}
            </div>
          )}
          {processed.length > 0 && (
            <>
              <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 700, fontSize: 13, color: "var(--text-muted)", marginTop: 20, marginBottom: 10 }}>
                Paid out this year ({processed.length})
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {processed.map(b => (
                  <div key={b.user_id} style={{
                    padding: "10px 14px", borderRadius: 10,
                    background: "rgba(34,197,94,0.05)", border: "1px solid rgba(34,197,94,0.12)",
                    display: "flex", alignItems: "center", gap: 10,
                  }}>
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

        {/* ── CONTRIBUTION LEDGER ── */}
        <section style={{ marginBottom: 28 }}>
          <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 15, color: "var(--text-primary)", marginBottom: 12 }}>
            Recent contributions
          </div>
          <div style={{ background: "var(--bg-secondary)", border: "1px solid var(--border-default)", borderRadius: 14, overflow: "hidden" }}>
            {ledger.length === 0 ? (
              <div style={{ padding: "24px", textAlign: "center", fontSize: 13, color: "var(--text-muted)" }}>
                No contributions recorded yet.
              </div>
            ) : ledger.map((t, i) => (
              <div key={t.id} style={{
                display: "flex", alignItems: "center", gap: 12,
                padding: "12px 16px",
                borderBottom: i < ledger.length - 1 ? "1px solid var(--border-subtle)" : "none",
              }}>
                <div style={{
                  width: 32, height: 32, borderRadius: "50%", flexShrink: 0,
                  background: "rgba(212,168,32,0.12)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 12, color: "#D4A820",
                }}>
                  {(t.profiles as any)?.full_name?.[0]?.toUpperCase() ?? "?"}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {(t.profiles as any)?.full_name ?? "Member"}
                  </div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                    {new Date(t.created_at).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}
                  </div>
                </div>
                <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 14, color: "#D4A820", flexShrink: 0 }}>
                  ₦{fmt(t.amount)}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ── SETTINGS ── */}
        <section>
          <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 15, color: "var(--text-primary)", marginBottom: 12, display: "flex", alignItems: "center", gap: 8 }}>
            <Settings size={16} color="var(--icon-muted)" strokeWidth={2} />
            Community settings
          </div>
          <form onSubmit={saveSettings} style={{
            background: "var(--bg-secondary)", border: "1px solid var(--border-default)",
            borderRadius: 14, padding: "20px",
            display: "flex", flexDirection: "column", gap: 16,
          }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.06em", display: "block", marginBottom: 6 }}>
                Suggested minimum (₦)
              </label>
              <input
                type="number" min={0} value={minAmt} onChange={e => setMinAmt(e.target.value)}
                style={{
                  width: "100%", padding: "10px 14px", borderRadius: 10,
                  background: "var(--bg-input)", border: "1px solid var(--border-default)",
                  color: "var(--text-primary)", fontSize: 14, fontFamily: "Syne, sans-serif", fontWeight: 700,
                  boxSizing: "border-box",
                }}
              />
              <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>
                Advisory only — members can contribute any positive amount.
              </div>
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.06em", display: "block", marginBottom: 6 }}>
                Minimum label
              </label>
              <input
                type="text" value={minLabel} onChange={e => setMinLabel(e.target.value)}
                placeholder="Suggested minimum"
                style={{
                  width: "100%", padding: "10px 14px", borderRadius: 10,
                  background: "var(--bg-input)", border: "1px solid var(--border-default)",
                  color: "var(--text-primary)", fontSize: 14, boxSizing: "border-box",
                }}
              />
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <button
                type="submit" disabled={saving}
                style={{
                  padding: "10px 24px", borderRadius: 10, border: "none", cursor: saving ? "default" : "pointer",
                  background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18",
                  fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 14,
                  opacity: saving ? 0.7 : 1,
                }}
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
        </section>
      </div>
    </>
  );
}
