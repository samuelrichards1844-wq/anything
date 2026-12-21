"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { getCachedProfile } from "@/lib/profile-cache";
import {
  Users, Settings, Calendar, BarChart2, Bell,
  ChevronDown, CheckCircle, Shield, UserX, AlertTriangle,
  Heart, Zap, TrendingUp, ArrowUpRight, ArrowDownRight, Minus,
  Unlock, RefreshCw,
} from "lucide-react";
import TwoTonePage from "@/components/layout/TwoTonePage";
import RoleBadge from "@/components/RoleBadge";
import { Spinner } from "@/components/loading/Spinner";

const sb = createClient();

function fmt(n: number) {
  return n.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

type Community = {
  id: string; name: string; tier: string; member_count: number; max_members: number;
  reserve_balance: number; community_code: string; min_contribution_amount: number; minimum_label: string;
  min_months_until_birthday: number;
};
type Member = {
  user_id: string; full_name: string; role: string;
  account_health: number; engagement_score: number;
  is_verified: boolean; avatar_url?: string; created_at: string;
  contributions_made: number; contributions_missed: number; joined_at: string;
  total_contributed: number; birthday_eligible: boolean;
};
type BirthdayRow = {
  user_id: string; full_name: string; date_of_birth: string; days: number;
  avatar_url?: string;
  progress?: { collected_amount: number; contributor_count: number; is_active: boolean; payout_processed: boolean; birthday_date?: string };
};
type FlagRecord = {
  id: string; reason: string; health_at_flag: number; created_at: string; flagged_by_name?: string;
};
type ReportData = {
  contribs: any[];
  defaults: any[];
  payouts:  any[];
};
type LedgerRow = {
  id: string; amount: number; description: string; created_at: string;
  user_id: string; profiles?: { full_name: string };
};
type PendingPayout = {
  id: string; full_name: string; role: string; tier: string;
  balance_locked: number; birthday_date: string; days_overdue: number;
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

function HealthRing({ value, size = 34 }: { value: number; size?: number }) {
  const r   = size * 0.38;
  const c   = 2 * Math.PI * r;
  const col = value >= 75 ? "#22C55E" : value >= 50 ? "#F97316" : "#EF4444";
  return (
    <div style={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: "rotate(-90deg)" }}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={`${col}22`} strokeWidth={size*0.1} />
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={col} strokeWidth={size*0.1}
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(value, 100) / 100)} strokeLinecap="round" />
      </svg>
      <div style={{
        position: "absolute", inset: 0,
        display: "flex", alignItems: "center", justifyContent: "center",
        fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 8, color: col,
      }}>
        {value}
      </div>
    </div>
  );
}

type ContribDetail = {
  made:   Array<{ recipient_name: string; amount: number; date: string }>;
  missed: Array<{ recipient_name: string; due_date: string }>;
};

function StatBar({ value, max = 100, color }: { value: number; max?: number; color: string }) {
  const pct = Math.min((value / max) * 100, 100);
  return (
    <div style={{ height: 6, borderRadius: 99, background: "var(--border-strong)", overflow: "hidden" }}>
      <div style={{ height: "100%", width: `${pct}%`, borderRadius: 99, background: color, transition: "width 0.4s" }} />
    </div>
  );
}

function Avatar({ name, url, size = 40, color = "#888" }: { name: string; url?: string; size?: number; color?: string }) {
  if (url) return (
    <img src={url} alt={name} style={{
      width: size, height: size, borderRadius: "50%", objectFit: "cover", flexShrink: 0,
    }} />
  );
  return (
    <div style={{
      width: size, height: size, borderRadius: "50%", flexShrink: 0,
      background: `linear-gradient(135deg,${color},${color}66)`,
      display: "flex", alignItems: "center", justifyContent: "center",
      fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: size * 0.4, color: "white",
    }}>
      {name?.[0]?.toUpperCase() ?? "?"}
    </div>
  );
}

// ── Member row — click to expand full profile ──────────────────────
function MemberRow({ member, currentUserId, onRemoved, flagInfo, onFlagged, onUnflagged }: {
  member: Member; currentUserId: string; onRemoved: (id: string) => void;
  flagInfo?: FlagRecord | null;
  onFlagged: (userId: string, flag: FlagRecord) => void;
  onUnflagged: (userId: string) => void;
}) {
  const [expanded,       setExpanded]       = useState(false);
  const [detail,         setDetail]         = useState<ContribDetail | null>(null);
  const [loadingDetail,  setLoadingDetail]  = useState(false);
  const [confirming,     setConfirming]     = useState(false);
  const [removing,       setRemoving]       = useState(false);
  const [err,            setErr]            = useState("");
  const [flagging,       setFlagging]       = useState(false);
  const [flagReason,     setFlagReason]     = useState("");
  const [submittingFlag, setSubmittingFlag] = useState(false);
  const [flagErr,        setFlagErr]        = useState("");
  const isSelf = member.user_id === currentUserId;
  const color  = ROLE_COLOR[member.role] || "#888";
  const healthColor = member.account_health >= 75 ? "#22C55E" : member.account_health >= 50 ? "#F97316" : "#EF4444";

  async function loadDetail() {
    if (detail || loadingDetail) return;
    setLoadingDetail(true);
    const { data: rows } = await sb
      .from("scheduled_contributions")
      .select("amount, paid_at, due_date, status, recipient_id")
      .eq("contributor_id", member.user_id)
      .in("status", ["paid", "defaulted"])
      .order("paid_at", { ascending: false, nullsFirst: false });

    const recipientIds = [...new Set((rows ?? []).map((r: any) => r.recipient_id))];
    let nameMap: Record<string, string> = {};
    if (recipientIds.length) {
      const { data: profiles } = await sb
        .from("profiles").select("id, full_name").in("id", recipientIds);
      for (const p of profiles ?? []) nameMap[(p as any).id] = (p as any).full_name;
    }

    const made:   ContribDetail["made"]   = [];
    const missed: ContribDetail["missed"] = [];
    for (const r of rows ?? [] as any[]) {
      const name = nameMap[(r as any).recipient_id] ?? "Unknown";
      if ((r as any).status === "paid") {
        made.push({ recipient_name: name, amount: Number((r as any).amount), date: (r as any).paid_at });
      } else {
        missed.push({ recipient_name: name, due_date: (r as any).due_date });
      }
    }
    setDetail({ made, missed });
    setLoadingDetail(false);
  }

  function toggle() {
    const next = !expanded;
    setExpanded(next);
    if (next) loadDetail();
    if (!next) { setConfirming(false); setErr(""); }
  }

  async function doRemove() {
    setRemoving(true); setErr("");
    const res = await fetch("/api/community/remove-member", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ member_id: member.user_id }),
    });
    if (res.ok) {
      onRemoved(member.user_id);
    } else {
      const d = await res.json();
      setErr(d.error || "Failed to remove.");
      setRemoving(false); setConfirming(false);
    }
  }

  async function doFlag() {
    if (!flagReason.trim()) return;
    setSubmittingFlag(true); setFlagErr("");
    const res = await fetch("/api/mod/flag", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ member_id: member.user_id, reason: flagReason }),
    });
    const d = await res.json();
    if (res.ok) {
      onFlagged(member.user_id, { id: d.flag.id, reason: flagReason, health_at_flag: member.account_health, created_at: d.flag.created_at });
      setFlagging(false); setFlagReason("");
    } else {
      setFlagErr(d.error || "Failed to flag.");
    }
    setSubmittingFlag(false);
  }

  async function doUnflag() {
    setSubmittingFlag(true); setFlagErr("");
    const res = await fetch("/api/mod/flag", {
      method: "DELETE", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ member_id: member.user_id }),
    });
    if (res.ok) {
      onUnflagged(member.user_id);
    } else {
      const d = await res.json();
      setFlagErr(d.error || "Failed to unflag.");
    }
    setSubmittingFlag(false);
  }

  const joinedDate = member.joined_at
    ? new Date(member.joined_at).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })
    : "—";

  return (
    <div style={{ borderBottom: "1px solid var(--border-subtle)" }}>
      {/* ── Clickable row header ── */}
      <button
        onClick={toggle}
        style={{
          width: "100%", textAlign: "left", background: "none", border: "none",
          display: "flex", alignItems: "center", gap: 12, padding: "13px 20px",
          cursor: "pointer",
        }}
      >
        {/* Avatar */}
        <Avatar name={member.full_name} url={member.avatar_url} size={40} color={color} />

        {/* Name + meta */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{
            fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 14,
            color: "var(--text-primary)", display: "flex", alignItems: "center", gap: 5,
          }}>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {member.full_name}
            </span>
            {member.is_verified && <span style={{ fontSize: 11, color: "#22C55E", flexShrink: 0 }}>✓</span>}
            {isSelf && <span style={{ fontSize: 10, color: "#D4A820", fontWeight: 700, flexShrink: 0 }}>You</span>}
            {flagInfo && <span style={{ fontSize: 13, flexShrink: 0 }} title="Birthday eligibility suspended">🚩</span>}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 3 }}>
            <RoleBadge size="sm" role={member.role} />
            <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
              {member.contributions_made} made
              {member.contributions_missed > 0 && (
                <span style={{ color: "#EF4444" }}> · {member.contributions_missed} missed</span>
              )}
              {member.total_contributed > 0 && (
                <span style={{ color: "#22C55E" }}> · ₦{fmt(member.total_contributed)}</span>
              )}
            </span>
          </div>
        </div>

        <ChevronDown size={15} color="var(--icon-muted)"
          style={{ transform: expanded ? "rotate(180deg)" : "none", transition: "transform 0.2s", flexShrink: 0 }} />
      </button>

      {/* ── Expanded detail panel ── */}
      {expanded && (
        <div style={{ padding: "0 20px 18px", display: "flex", flexDirection: "column", gap: 16 }}>

          {/* Meta row */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <div style={{
              padding: "5px 12px", borderRadius: 99, fontSize: 11, fontWeight: 600,
              background: "var(--bg-card-hover)", color: "var(--text-muted)",
              border: "1px solid var(--border-subtle)",
            }}>
              Joined {joinedDate}
            </div>
            <RoleBadge size="sm" role={member.role} />
            {member.is_verified && (
              <div style={{
                padding: "5px 12px", borderRadius: 99, fontSize: 11, fontWeight: 700,
                background: "rgba(34,197,94,0.1)", color: "#22C55E",
                border: "1px solid rgba(34,197,94,0.25)",
                display: "flex", alignItems: "center", gap: 4,
              }}>
                <CheckCircle size={11} strokeWidth={2} /> Verified
              </div>
            )}
          </div>

          {/* Health + Engagement bars */}
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5 }}>
                <span style={{ fontSize: 11, fontWeight: 600, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.05em" }}>Account Health</span>
                <span style={{ fontSize: 11, fontWeight: 800, color: healthColor }}>{member.account_health}/100</span>
              </div>
              <StatBar value={member.account_health} color={healthColor} />
            </div>
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5 }}>
                <span style={{ fontSize: 11, fontWeight: 600, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.05em" }}>Engagement Score</span>
                <span style={{ fontSize: 11, fontWeight: 800, color: "#8B5CF6" }}>{member.engagement_score}</span>
              </div>
              <StatBar value={member.engagement_score} max={10000} color="#8B5CF6" />
            </div>
          </div>

          {/* Contribution history */}
          {loadingDetail ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {[...Array(3)].map((_, i) => (
                <div key={i} style={{ height: 36, borderRadius: 8 }} className="shimmer" />
              ))}
            </div>
          ) : detail && (
            <>
              {/* Made */}
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8 }}>
                  Contributions Made ({detail.made.length})
                </div>
                {detail.made.length === 0 ? (
                  <div style={{ fontSize: 12, color: "var(--text-muted)", fontStyle: "italic" }}>None yet</div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {detail.made.map((c, i) => (
                      <div key={i} style={{
                        display: "flex", alignItems: "center", justifyContent: "space-between",
                        padding: "8px 12px", borderRadius: 10,
                        background: "rgba(34,197,94,0.05)", border: "1px solid rgba(34,197,94,0.12)",
                      }}>
                        <div>
                          <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>
                            → {c.recipient_name}
                          </div>
                          <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 2 }}>
                            {new Date(c.date).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}
                          </div>
                        </div>
                        <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 13, color: "#22C55E" }}>
                          ₦{fmt(c.amount)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Missed */}
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8 }}>
                  Contributions Missed ({detail.missed.length})
                </div>
                {detail.missed.length === 0 ? (
                  <div style={{ fontSize: 12, color: "#22C55E", fontWeight: 600 }}>None — clean record ✓</div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {detail.missed.map((c, i) => (
                      <div key={i} style={{
                        display: "flex", alignItems: "center", justifyContent: "space-between",
                        padding: "8px 12px", borderRadius: 10,
                        background: "rgba(239,68,68,0.05)", border: "1px solid rgba(239,68,68,0.12)",
                      }}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>
                          {c.recipient_name}'s birthday
                        </div>
                        <div style={{ fontSize: 10, color: "#EF4444", fontWeight: 600 }}>
                          {new Date(c.due_date).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {/* Flag section */}
          {!isSelf && (
            <div>
              {flagInfo ? (
                <div style={{
                  padding: "12px 14px", borderRadius: 12,
                  background: "rgba(239,68,68,0.05)", border: "1px solid rgba(239,68,68,0.18)",
                }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                    <span style={{ fontSize: 14 }}>🚩</span>
                    <span style={{ fontSize: 13, fontWeight: 700, color: "#EF4444" }}>Birthday eligibility suspended</span>
                  </div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)", lineHeight: 1.6, marginBottom: 8 }}>
                    <div><strong>Reason:</strong> {flagInfo.reason}</div>
                    <div><strong>Health at flag:</strong> {flagInfo.health_at_flag}/100</div>
                    <div><strong>Flagged:</strong> {new Date(flagInfo.created_at).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}</div>
                  </div>
                  {flagErr && <div style={{ fontSize: 11, color: "#EF4444", marginBottom: 6 }}>{flagErr}</div>}
                  <button onClick={doUnflag} disabled={submittingFlag} style={{
                    padding: "7px 16px", borderRadius: 8, border: "none",
                    background: "rgba(34,197,94,0.1)", color: "#22C55E",
                    fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 12,
                    cursor: submittingFlag ? "default" : "pointer", opacity: submittingFlag ? 0.6 : 1,
                  }}>
                    {submittingFlag ? "Restoring…" : "Restore eligibility"}
                  </button>
                </div>
              ) : flagging ? (
                <div style={{
                  padding: "12px 14px", borderRadius: 12,
                  background: "rgba(239,68,68,0.04)", border: "1px solid rgba(239,68,68,0.18)",
                }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "#EF4444", marginBottom: 8 }}>
                    Suspend birthday eligibility
                  </div>
                  <textarea
                    placeholder="Reason (required — visible to member)"
                    value={flagReason}
                    onChange={e => setFlagReason(e.target.value)}
                    rows={2}
                    style={{
                      width: "100%", padding: "10px 12px", borderRadius: 10, resize: "none",
                      background: "var(--bg-input)", border: "1px solid var(--border-default)",
                      color: "var(--text-primary)", fontSize: 12, boxSizing: "border-box", outline: "none",
                    }}
                  />
                  {flagErr && <div style={{ fontSize: 11, color: "#EF4444", margin: "4px 0" }}>{flagErr}</div>}
                  <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                    <button onClick={doFlag} disabled={submittingFlag || !flagReason.trim()} style={{
                      padding: "7px 16px", borderRadius: 8, border: "none",
                      background: "linear-gradient(135deg,#EF4444,#DC2626)", color: "white",
                      fontWeight: 700, fontSize: 12,
                      cursor: (submittingFlag || !flagReason.trim()) ? "default" : "pointer",
                      opacity: (submittingFlag || !flagReason.trim()) ? 0.6 : 1,
                    }}>
                      {submittingFlag ? "Flagging…" : "Confirm flag"}
                    </button>
                    <button onClick={() => { setFlagging(false); setFlagReason(""); setFlagErr(""); }} style={{
                      padding: "7px 14px", borderRadius: 8, cursor: "pointer",
                      background: "transparent", border: "1px solid var(--border-default)",
                      color: "var(--text-muted)", fontWeight: 600, fontSize: 12,
                    }}>Cancel</button>
                  </div>
                </div>
              ) : (
                <button onClick={() => setFlagging(true)} style={{
                  display: "flex", alignItems: "center", gap: 7,
                  padding: "9px 16px", borderRadius: 10, border: "1px solid rgba(239,68,68,0.2)",
                  background: "rgba(239,68,68,0.05)", color: "#EF4444",
                  fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 12,
                  cursor: "pointer",
                }}>
                  🚩 Suspend birthday eligibility
                </button>
              )}
            </div>
          )}

          {/* Remove section */}
          {!isSelf && (
            <div>
              {!confirming ? (
                <button
                  onClick={() => setConfirming(true)}
                  style={{
                    display: "flex", alignItems: "center", gap: 7,
                    padding: "9px 16px", borderRadius: 10, border: "1px solid rgba(239,68,68,0.25)",
                    background: "rgba(239,68,68,0.06)", color: "#EF4444",
                    fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 12,
                    cursor: "pointer",
                  }}
                >
                  <UserX size={13} strokeWidth={2} /> Remove from community
                </button>
              ) : (
                <div style={{
                  padding: "12px 14px", borderRadius: 12,
                  background: "rgba(239,68,68,0.05)", border: "1px solid rgba(239,68,68,0.2)",
                }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                    <AlertTriangle size={13} color="#EF4444" strokeWidth={2} />
                    <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>
                      Remove <strong>{member.full_name.split(" ")[0]}</strong>?
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)", lineHeight: 1.5, marginBottom: 10 }}>
                    They lose access immediately and are notified. Contribution history is preserved.
                  </div>
                  {err && <div style={{ fontSize: 11, color: "#EF4444", marginBottom: 8 }}>{err}</div>}
                  <div style={{ display: "flex", gap: 8 }}>
                    <button onClick={doRemove} disabled={removing} style={{
                      padding: "7px 16px", borderRadius: 8, border: "none",
              background: "linear-gradient(135deg,#EF4444,#DC2626)",
              color: "white", fontWeight: 700, fontSize: 12,
              cursor: removing ? "default" : "pointer", opacity: removing ? 0.6 : 1,
            }}>
              {removing ? "Removing…" : "Yes, remove"}
            </button>
            <button onClick={() => { setConfirming(false); setErr(""); }} style={{
              padding: "7px 16px", borderRadius: 8, cursor: "pointer",
              background: "transparent", border: "1px solid var(--border-default)",
              color: "var(--text-muted)", fontWeight: 600, fontSize: 12,
            }}>
              Cancel
            </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Birthday card ──────────────────────────────────────────────────
function BirthdayCard({ row, onRemind, flagInfo }: {
  row: BirthdayRow; onRemind: (id: string, name: string) => void; flagInfo?: FlagRecord | null;
}) {
  const [flagOpen, setFlagOpen] = useState(false);
  const [expanded,   setExpanded]   = useState(false);
  const [remindSent, setRemindSent] = useState(false);
  const p           = row.progress;
  const collected   = p?.collected_amount ?? 0;
  const cnt         = p?.contributor_count ?? 0;
  const done        = p?.payout_processed ?? false;

  // Determine if the birthday date has already passed this year
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const bdStr = p?.birthday_date ?? (() => {
    const dob = new Date(row.date_of_birth);
    return new Date(today.getFullYear(), dob.getMonth(), dob.getDate()).toISOString().slice(0, 10);
  })();
  const bdDate = new Date(bdStr);
  bdDate.setHours(0, 0, 0, 0);
  const birthdayPassed = bdDate < today;

  const windowOpen    = (p?.is_active ?? false) && !done && !birthdayPassed;
  const pendingPayout = (p?.is_active ?? false) && !done && birthdayPassed;

  const statusColor = done ? "#22C55E" : pendingPayout ? "#F97316" : windowOpen ? "#D4A820" : "var(--text-muted)";
  const statusLabel = done ? "Paid out" : pendingPayout ? "Pending payout" : windowOpen ? "Window open" : row.days === 0 ? "Today" : `in ${row.days}d`;

  return (
    <div style={{ borderBottom: "1px solid var(--border-subtle)" }}>
      <button
        onClick={() => setExpanded(o => !o)}
        style={{
          width: "100%", textAlign: "left", background: "none", border: "none",
          padding: "13px 20px", display: "flex", alignItems: "center", gap: 12, cursor: "pointer",
        }}
      >
        <Avatar name={row.full_name} url={row.avatar_url} size={40} color="#D4A820" />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{
            fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 14,
            color: "var(--text-primary)", display: "flex", alignItems: "center", gap: 6,
          }}>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{row.full_name}</span>
            {flagInfo && (
              <button
                onClick={e => { e.stopPropagation(); setFlagOpen(o => !o); }}
                style={{ background: "none", border: "none", cursor: "pointer", padding: 0, fontSize: 13, flexShrink: 0 }}
                title="Birthday eligibility suspended"
              >🚩</button>
            )}
          </div>
          <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2, display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ color: statusColor, fontWeight: 600 }}>● {statusLabel}</span>
            {cnt > 0 && <span>· {cnt} contributor{cnt !== 1 ? "s" : ""} · ₦{fmt(collected)}</span>}
          </div>
        </div>
        <ChevronDown size={15} color="var(--icon-muted)"
          style={{ transform: expanded ? "rotate(180deg)" : "none", transition: "transform 0.2s", flexShrink: 0 }} />
      </button>

      {flagOpen && flagInfo && (
        <div style={{
          margin: "0 20px 10px", padding: "12px 14px", borderRadius: 12,
          background: "rgba(239,68,68,0.05)", border: "1px solid rgba(239,68,68,0.18)",
        }}>
          <div style={{ fontWeight: 700, fontSize: 12, color: "#EF4444", marginBottom: 6 }}>🚩 Birthday eligibility suspended</div>
          <div style={{ fontSize: 11, color: "var(--text-muted)", lineHeight: 1.6 }}>
            <div><strong>Reason:</strong> {flagInfo.reason}</div>
            <div><strong>Health at flag:</strong> {flagInfo.health_at_flag}/100</div>
            {flagInfo.flagged_by_name && <div><strong>Flagged by:</strong> {flagInfo.flagged_by_name}</div>}
            <div><strong>Date:</strong> {new Date(flagInfo.created_at).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}</div>
          </div>
        </div>
      )}

      {expanded && (
        <div style={{ padding: "0 20px 14px", display: "flex", flexDirection: "column", gap: 10 }}>
          {p && (
            <div>
              <div style={{ height: 5, borderRadius: 99, background: "var(--border-strong)", overflow: "hidden", marginBottom: 5 }}>
                <div style={{
                  height: "100%", borderRadius: 99, transition: "width 0.4s",
                  background: done ? "#22C55E" : "linear-gradient(90deg,#D4A820,#F0C93A)",
                  width: collected > 0 ? "100%" : "0%",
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
              onClick={() => { onRemind(row.user_id, row.full_name); setRemindSent(true); setTimeout(() => setRemindSent(false), 4000); }}
              disabled={remindSent}
              style={{
                alignSelf: "flex-start", padding: "8px 16px", borderRadius: 10, border: "none",
                background: remindSent ? "rgba(34,197,94,0.1)" : "rgba(212,168,32,0.1)",
                color: remindSent ? "#22C55E" : "#D4A820",
                fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 12,
                cursor: remindSent ? "default" : "pointer",
                display: "flex", alignItems: "center", gap: 6,
              }}
            >
              {remindSent
                ? <><CheckCircle size={12} /> Reminder sent</>
                : <><Bell size={12} /> Remind unpaid members</>}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────
export default function ModDashboardPage() {
  const [loading,       setLoading]       = useState(true);
  const [notMod,        setNotMod]        = useState(false);
  const [community,     setCommunity]     = useState<Community | null>(null);
  const [currentUserId, setCurrentUserId] = useState("");
  const [members,       setMembers]       = useState<Member[]>([]);
  const [birthdays,     setBirthdays]     = useState<BirthdayRow[]>([]);
  const [ledger,        setLedger]        = useState<LedgerRow[]>([]);
  const [minAmt,        setMinAmt]        = useState("");
  const [minLabel,       setMinLabel]       = useState("");
  const [minMonths,      setMinMonths]      = useState(3);
  const [saving,         setSaving]         = useState(false);
  const [saveMsg,        setSaveMsg]        = useState("");
  const [toast,          setToast]          = useState("");
  const [activeTab,      setActiveTab]      = useState<"birthdays" | "members" | "settings" | "reports">("birthdays");
  const [memberSearch,   setMemberSearch]   = useState("");
  const [sortBy,         setSortBy]         = useState<"health" | "engagement" | "name" | "joined">("health");
  const [reportData,     setReportData]     = useState<ReportData | null>(null);
  const [reportLoading,  setReportLoading]  = useState(false);
  const [reportFilter,   setReportFilter]   = useState<"all" | "contributions" | "defaults" | "payouts">("all");
  const [flags,          setFlags]          = useState<Record<string, FlagRecord>>({});
  const [pendingPayouts, setPendingPayouts] = useState<PendingPayout[]>([]);
  const [pendingLoading, setPendingLoading] = useState(false);
  const [payoutRunning,  setPayoutRunning]  = useState<string | null>(null);

  useEffect(() => { load(); }, []);

  async function load() {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) { setNotMod(true); setLoading(false); return; }
    setCurrentUserId(user.id);

    const prof = await getCachedProfile(sb, user.id);
    if (!prof?.community_id) { setNotMod(true); setLoading(false); return; }

    const { data: comm } = await sb
      .from("sub_communities")
      .select("id,name,tier,member_count,max_members,reserve_balance,community_code,min_contribution_amount,minimum_label,min_months_until_birthday")
      .eq("id", prof.community_id).eq("mod_id", user.id).single();
    if (!comm) { setNotMod(true); setLoading(false); return; }

    setCommunity(comm as Community);
    setMinAmt(String(comm.min_contribution_amount ?? ""));
    setMinLabel(comm.minimum_label ?? "Suggested minimum");
    setMinMonths(comm.min_months_until_birthday ?? 3);

    // Members + their community_members stats
    const [{ data: cm }, { data: flagsData }] = await Promise.all([
      sb.from("community_members")
        .select("user_id, contributions_made, contributions_missed, joined_at, profiles(id, full_name, role, account_health, engagement_score, is_verified, avatar_url, created_at, date_of_birth, total_contributed, birthday_eligible)")
        .eq("community_id", prof.community_id),
      sb.from("mod_flags")
        .select("id, user_id, reason, health_at_flag, created_at, flagged_by_profile:flagged_by(full_name)")
        .eq("community_id", prof.community_id),
    ]);

    const flagMap: Record<string, FlagRecord> = {};
    for (const f of flagsData ?? []) {
      flagMap[(f as any).user_id] = {
        id:            (f as any).id,
        reason:        (f as any).reason,
        health_at_flag: (f as any).health_at_flag,
        created_at:    (f as any).created_at,
        flagged_by_name: (f as any).flagged_by_profile?.full_name,
      };
    }
    setFlags(flagMap);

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
        total_contributed:    Number(row.profiles?.total_contributed ?? 0),
        birthday_eligible:    row.profiles?.birthday_eligible ?? true,
      }));
      setMembers(memberList);

      // Upcoming birthdays from member DOBs
      const yr   = new Date().getFullYear();
      const rows: BirthdayRow[] = [];
      for (const row of cm as any[]) {
        const dob = row.profiles?.date_of_birth;
        if (!dob) continue;
        const days = calcDays(dob);
        if (days > 90 && days < 275) continue;
        rows.push({ user_id: row.user_id, full_name: row.profiles?.full_name ?? "", date_of_birth: dob, days, avatar_url: row.profiles?.avatar_url });
      }
      rows.sort((a, b) => a.days - b.days);

      if (rows.length > 0) {
        const { data: progList } = await sb
          .from("birthday_progress")
          .select("user_id, collected_amount, contributor_count, is_active, payout_processed, birthday_date")
          .in("user_id", rows.map(r => r.user_id)).eq("birthday_year", yr);
        const progMap: Record<string, any> = {};
        for (const p of progList || []) progMap[p.user_id] = p;
        for (const r of rows) r.progress = progMap[r.user_id];
      }
      setBirthdays(rows);
      loadPendingPayouts(memberList.map(m => m.user_id));

      // Recent contribution ledger
      const ids = memberList.map(m => m.user_id);
      if (ids.length) {
        const { data: txns } = await sb
          .from("transactions")
          .select("id, amount, description, created_at, user_id, profiles(full_name)")
          .eq("type", "birthday_contribution")
          .in("user_id", ids)
          .order("created_at", { ascending: false })
          .limit(20);
        setLedger((txns ?? []) as unknown as LedgerRow[]);
      }
    }
    setLoading(false);
  }

  function toast_(msg: string) { setToast(msg); setTimeout(() => setToast(""), 4000); }

  async function handleRemind(recipientId: string, name: string) {
    try {
      await fetch("/api/community/remind", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipient_id: recipientId }),
      });
      toast_(`Reminder sent for ${name.split(" ")[0]}'s birthday.`);
    } catch { toast_("Could not send reminder."); }
  }

  function handleRemoved(userId: string) {
    setMembers(prev => prev.filter(m => m.user_id !== userId));
    toast_("Member removed.");
  }

  function handleFlagged(userId: string, flag: FlagRecord) {
    setFlags(prev => ({ ...prev, [userId]: flag }));
    setMembers(prev => prev.map(m => m.user_id === userId ? { ...m, birthday_eligible: false } : m));
    toast_("Birthday eligibility suspended.");
  }

  function handleUnflagged(userId: string) {
    setFlags(prev => { const n = { ...prev }; delete n[userId]; return n; });
    setMembers(prev => prev.map(m => m.user_id === userId ? { ...m, birthday_eligible: true } : m));
    toast_("Birthday eligibility restored.");
  }

  async function loadPendingPayouts(memberIds: string[]) {
    if (!memberIds.length) return;
    setPendingLoading(true);
    const today = new Date().toISOString().split("T")[0];
    const { data: progress } = await sb
      .from("birthday_progress")
      .select("user_id, birthday_date")
      .eq("payout_processed", false)
      .lte("birthday_date", today)
      .in("user_id", memberIds);

    if (!progress || progress.length === 0) {
      setPendingPayouts([]);
      setPendingLoading(false);
      return;
    }

    const userIds = progress.map(p => p.user_id);
    const bdayMap: Record<string, string> = Object.fromEntries(progress.map(p => [p.user_id, p.birthday_date]));

    const { data: profs } = await sb
      .from("profiles")
      .select("id, full_name, role, tier, balance_locked")
      .in("id", userIds)
      .gt("balance_locked", 0);

    if (!profs) { setPendingLoading(false); return; }

    const now = new Date();
    setPendingPayouts(profs.map(p => ({
      id:            p.id,
      full_name:     p.full_name,
      role:          p.role,
      tier:          p.tier,
      balance_locked: Number(p.balance_locked),
      birthday_date: bdayMap[p.id],
      days_overdue:  Math.max(0, Math.floor((now.getTime() - new Date(bdayMap[p.id]).getTime()) / 86400000)),
    })));
    setPendingLoading(false);
  }

  async function runPayoutAction(action: string, extraBody?: Record<string, string>) {
    const key = extraBody?.user_id ? `release_one_${extraBody.user_id}` : action;
    setPayoutRunning(key);
    try {
      const res = await fetch("/api/payout/trigger", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...extraBody }),
      });
      await res.json();
      await loadPendingPayouts(members.map(m => m.user_id));
      toast_("Payout released.");
    } catch {
      toast_("Payout failed — try again.");
    } finally {
      setPayoutRunning(null);
    }
  }

  async function loadReports() {
    if (reportLoading || reportData) return;
    setReportLoading(true);
    const communityId = community!.id;
    const year        = new Date().getFullYear();
    const yearStart   = `${year}-01-01`;

    const [{ data: contribs }, { data: defaults }, { data: payouts }] = await Promise.all([
      sb.from("scheduled_contributions")
        .select("id, contributor_id, recipient_id, amount, paid_at, contributor:contributor_id(full_name), recipient:recipient_id(full_name)")
        .eq("community_id", communityId).eq("status", "paid")
        .gte("paid_at", yearStart).order("paid_at", { ascending: false }),
      sb.from("scheduled_contributions")
        .select("id, contributor_id, recipient_id, due_date, contributor:contributor_id(full_name), recipient:recipient_id(full_name)")
        .eq("community_id", communityId).eq("status", "defaulted")
        .gte("due_date", yearStart).order("due_date", { ascending: false }),
      sb.from("birthday_progress")
        .select("user_id, collected_amount, contributor_count, birthday_date, payout_processed, profiles:user_id(full_name)")
        .in("user_id", members.map(m => m.user_id))
        .eq("birthday_year", year).eq("payout_processed", true),
    ]);

    setReportData({ contribs: contribs ?? [], defaults: defaults ?? [], payouts: payouts ?? [] });
    setReportLoading(false);
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault(); setSaving(true); setSaveMsg("");
    const res = await fetch("/api/community/settings", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ min_contribution_amount: Number(minAmt), minimum_label: minLabel, min_months_until_birthday: minMonths }),
    });
    setSaving(false);
    setSaveMsg(res.ok ? "Saved." : "Failed to save.");
    setTimeout(() => setSaveMsg(""), 3000);
  }

  const healthAvg    = members.length ? Math.round(members.reduce((s, m) => s + m.account_health, 0) / members.length) : 0;
  const totalMissed  = members.reduce((s, m) => s + m.contributions_missed, 0);
  const upcoming     = birthdays.filter(b => !b.progress?.payout_processed);
  const processed    = birthdays.filter(b => b.progress?.payout_processed);

  const filteredMembers = members
    .filter(m => m.full_name.toLowerCase().includes(memberSearch.toLowerCase()))
    .sort((a, b) => {
      if (sortBy === "health")      return b.account_health - a.account_health;
      if (sortBy === "engagement")  return b.engagement_score - a.engagement_score;
      if (sortBy === "joined")      return new Date(a.joined_at).getTime() - new Date(b.joined_at).getTime();
      return a.full_name.localeCompare(b.full_name);
    });

  const TABS = [
    { id: "birthdays", label: "Birthdays", Icon: Calendar    },
    { id: "members",   label: "Members",   Icon: Users       },
    { id: "reports",   label: "Reports",   Icon: TrendingUp  },
    { id: "settings",  label: "Settings",  Icon: Settings    },
  ] as const;

  // ── Loading skeleton ───────────────────────────────────────────
  if (loading) return (
    <TwoTonePage hero={
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ width: 160, height: 24, borderRadius: 8 }} className="shimmer" />
        <div style={{ width: 100, height: 14, borderRadius: 6 }} className="shimmer" />
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
          {[...Array(4)].map((_, i) => <div key={i} style={{ flex: 1, height: 52, borderRadius: 12 }} className="shimmer" />)}
        </div>
      </div>
    }>
      <div style={{ padding: "0 20px", display: "flex", flexDirection: "column", gap: 12 }}>
        {[...Array(5)].map((_, i) => <div key={i} style={{ height: 56, borderRadius: 12 }} className="shimmer" />)}
      </div>
    </TwoTonePage>
  );

  // ── Not mod ───────────────────────────────────────────────────
  if (notMod) return (
    <TwoTonePage hero={
      <div style={{ textAlign: "center", padding: "20px 0" }}>
        <Shield size={36} color="var(--hero-muted)" strokeWidth={1.5} style={{ marginBottom: 10 }} />
        <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 20, color: "var(--hero-text)" }}>
          Mod access only
        </div>
        <div style={{ fontSize: 13, color: "var(--hero-muted)", marginTop: 6 }}>
          Only community moderators can view this page.
        </div>
      </div>
    }>
      <div />
    </TwoTonePage>
  );

  return (
    <>
      {/* Toast */}
      {toast && (
        <div style={{
          position: "fixed", bottom: 88, left: "50%", transform: "translateX(-50%)",
          background: "rgba(34,197,94,0.15)", border: "1px solid rgba(34,197,94,0.3)",
          color: "#22C55E", borderRadius: 12, padding: "10px 20px",
          fontWeight: 700, fontSize: 13, zIndex: 9999, whiteSpace: "nowrap",
        }}>
          {toast}
        </div>
      )}

      <TwoTonePage
        heroPaddingBottom={32}
        pageTitle="Mod Dashboard"
        hero={<>
          {/* Title */}
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
            <Shield size={18} color="#D4A820" strokeWidth={2} />
            <span style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 20, color: "var(--hero-text)" }}>
              Mod Dashboard
            </span>
          </div>
          <div style={{ fontSize: 13, color: "var(--hero-muted)", marginBottom: 20 }}>
            {community!.name} · <span style={{ fontFamily: "monospace", letterSpacing: "0.05em" }}>{community!.community_code}</span>
          </div>

          {/* Stat pills */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 8 }}>
            {[
              { label: "Members",    value: `${community!.member_count} / ${community!.max_members}`, Icon: Users,    color: "#60C4E8" },
              { label: "Avg health", value: `${healthAvg}/100`,                                        Icon: Heart,    color: healthAvg >= 75 ? "#22C55E" : "#F97316" },
              { label: "Upcoming",   value: `${upcoming.length} birthday${upcoming.length !== 1 ? "s" : ""}`, Icon: Calendar, color: "#F0C93A" },
              { label: "Reserve",    value: `₦${(community!.reserve_balance || 0).toLocaleString("en-NG")}`, Icon: BarChart2, color: "#22C55E" },
            ].map(s => (
              <div key={s.label} style={{
                background: "var(--hero-pill-bg)", border: "1px solid var(--hero-border)",
                borderRadius: 12, padding: "12px 14px",
                display: "flex", alignItems: "center", gap: 10,
              }}>
                <s.Icon size={15} color={s.color} strokeWidth={1.8} style={{ flexShrink: 0 }} />
                <div>
                  <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 13, color: "var(--hero-text)", lineHeight: 1 }}>
                    {s.value}
                  </div>
                  <div style={{ fontSize: 9, color: "var(--hero-muted)", marginTop: 3, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                    {s.label}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>}
      >
        <div style={{ padding: "0 20px" }}>

          {/* ── Tab strip ── */}
          <div style={{ display: "flex", gap: 4, marginBottom: 20, background: "var(--bg-card-hover)", borderRadius: 12, padding: 4 }}>
            {TABS.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  onClick={() => { setActiveTab(id as typeof activeTab); if (id === "reports") loadReports(); }}
                  style={{
                    flex: 1, padding: "9px 6px", borderRadius: 9, border: "none", cursor: "pointer",
                    background: active ? "var(--bg-secondary)" : "transparent",
                    boxShadow: active ? "0 1px 4px rgba(0,0,0,0.12)" : "none",
                    color: active ? "#D4A820" : "var(--text-muted)",
                    fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: active ? 700 : 500, fontSize: 12,
                    display: "flex", alignItems: "center", justifyContent: "center", gap: 5,
                    transition: "all 0.15s",
                  }}
                >
                  <Icon size={13} strokeWidth={2} />
                  {label}
                  {id === "members" && (
                    <span style={{
                      minWidth: 18, height: 16, padding: "0 4px", borderRadius: 99,
                      background: active ? "rgba(212,168,32,0.15)" : "rgba(255,255,255,0.08)",
                      fontSize: 9, fontWeight: 800,
                      color: active ? "#D4A820" : "var(--text-muted)",
                      display: "flex", alignItems: "center", justifyContent: "center",
                    }}>
                      {members.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* ══ BIRTHDAYS tab ══════════════════════════════════════ */}
          {activeTab === "birthdays" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>

              {/* Pending Payouts */}
              {(pendingLoading || pendingPayouts.length > 0) && (
                <div style={{ background: "rgba(212,168,32,0.06)", border: "1px solid rgba(212,168,32,0.2)", borderRadius: 14, overflow: "hidden" }}>
                  <div style={{ padding: "12px 16px", borderBottom: "1px solid rgba(212,168,32,0.12)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: "#D4A820", textTransform: "uppercase", letterSpacing: "0.07em" }}>
                        Pending Payouts
                        {pendingPayouts.length > 0 && (
                          <span style={{ background: "rgba(212,168,32,0.2)", borderRadius: 99, padding: "1px 7px", marginLeft: 6, fontSize: 11 }}>
                            {pendingPayouts.length}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                        Birthday passed — funds locked, awaiting release
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        onClick={() => loadPendingPayouts(members.map(m => m.user_id))}
                        style={{ display: "flex", alignItems: "center", gap: 5, padding: "5px 11px", borderRadius: 8, border: "1px solid var(--border-default)", background: "var(--bg-card-hover)", color: "var(--text-muted)", fontSize: 11, fontWeight: 600, cursor: "pointer" }}
                      >
                        {pendingLoading ? <Spinner size={11} color="var(--text-muted)" /> : <RefreshCw size={11} />}
                        Refresh
                      </button>
                      {pendingPayouts.length > 0 && (
                        <button
                          onClick={() => runPayoutAction("unlock_payouts")}
                          disabled={!!payoutRunning}
                          style={{ display: "flex", alignItems: "center", gap: 5, padding: "5px 12px", borderRadius: 8, border: "1px solid rgba(212,168,32,0.35)", background: "rgba(212,168,32,0.1)", color: "#D4A820", fontSize: 11, fontWeight: 700, cursor: payoutRunning ? "not-allowed" : "pointer" }}
                        >
                          {payoutRunning === "unlock_payouts" ? <Spinner size={11} color="#D4A820" /> : <Unlock size={11} />}
                          Release All ({pendingPayouts.length})
                        </button>
                      )}
                    </div>
                  </div>

                  {pendingLoading ? (
                    <div style={{ padding: "24px", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, color: "var(--text-muted)", fontSize: 13 }}>
                      <Spinner size={13} color="var(--text-muted)" /> Loading…
                    </div>
                  ) : (
                    <div>
                      {pendingPayouts.map((p, i) => (
                        <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 16px", borderBottom: i < pendingPayouts.length - 1 ? "1px solid rgba(212,168,32,0.08)" : "none" }}>
                          <div style={{ width: 30, height: 30, borderRadius: "50%", background: "rgba(212,168,32,0.12)", border: "1px solid rgba(212,168,32,0.25)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 800, color: "#D4A820", flexShrink: 0 }}>
                            {p.full_name[0]?.toUpperCase()}
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.full_name}</div>
                            <div style={{ fontSize: 11, color: "var(--text-muted)", textTransform: "capitalize" }}>
                              {p.tier} · {p.role} · {new Date(p.birthday_date).toLocaleDateString("en-NG", { day: "numeric", month: "short" })}
                            </div>
                          </div>
                          <div style={{ fontWeight: 800, fontSize: 14, color: "#D4A820", flexShrink: 0 }}>
                            ₦{p.balance_locked.toLocaleString("en-NG")}
                          </div>
                          <div style={{ fontSize: 11, fontWeight: 600, color: p.days_overdue > 2 ? "#EF4444" : "#F97316", flexShrink: 0, minWidth: 60, textAlign: "right" }}>
                            {p.days_overdue === 0 ? "Today" : `${p.days_overdue}d overdue`}
                          </div>
                          <button
                            onClick={() => runPayoutAction("release_one", { user_id: p.id })}
                            disabled={!!payoutRunning}
                            style={{ display: "flex", alignItems: "center", gap: 5, padding: "6px 12px", borderRadius: 8, border: "1px solid rgba(34,197,94,0.3)", background: "rgba(34,197,94,0.08)", color: "#22C55E", fontSize: 11, fontWeight: 700, cursor: payoutRunning ? "not-allowed" : "pointer", flexShrink: 0 }}
                          >
                            {payoutRunning === `release_one_${p.id}` ? <Spinner size={11} color="#22C55E" /> : <Unlock size={11} />}
                            Pay Now
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Upcoming */}
              <div>
                <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 15, color: "var(--text-primary)", marginBottom: 12 }}>
                  Upcoming birthdays
                </div>
                {upcoming.length === 0 ? (
                  <div style={{ textAlign: "center", padding: "32px 0", fontSize: 13, color: "var(--text-muted)" }}>
                    No birthdays in the next 90 days.
                  </div>
                ) : (
                  <div style={{ background: "var(--bg-card)", borderRadius: 14, overflow: "hidden" }}>
                    {upcoming.map(b => <BirthdayCard key={b.user_id} row={b} onRemind={handleRemind} flagInfo={flags[b.user_id] ?? null} />)}
                  </div>
                )}
              </div>

              {/* Paid out */}
              {processed.length > 0 && (
                <div>
                  <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 13, color: "var(--text-muted)", marginBottom: 10 }}>
                    Paid out this year ({processed.length})
                  </div>
                  <div style={{ background: "var(--bg-card)", borderRadius: 14, overflow: "hidden" }}>
                    {processed.map((b, i) => (
                      <div key={b.user_id} style={{
                        display: "flex", alignItems: "center", gap: 12, padding: "12px 20px",
                        borderBottom: i < processed.length - 1 ? "1px solid var(--border-subtle)" : "none",
                      }}>
                        <CheckCircle size={14} color="#22C55E" strokeWidth={2} style={{ flexShrink: 0 }} />
                        <span style={{ fontSize: 13, color: "var(--text-secondary)", flex: 1 }}>{b.full_name}</span>
                        <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                          ₦{fmt(b.progress?.collected_amount ?? 0)} · {b.progress?.contributor_count ?? 0} contributors
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Ledger */}
              <div>
                <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 15, color: "var(--text-primary)", marginBottom: 12 }}>
                  Recent contributions
                </div>
                <div style={{ background: "var(--bg-card)", borderRadius: 14, overflow: "hidden" }}>
                  {ledger.length === 0 ? (
                    <div style={{ padding: "28px", textAlign: "center", fontSize: 13, color: "var(--text-muted)" }}>
                      No contributions recorded yet.
                    </div>
                  ) : ledger.map((t, i) => (
                    <div key={t.id} style={{
                      display: "flex", alignItems: "center", gap: 12, padding: "12px 20px",
                      borderBottom: i < ledger.length - 1 ? "1px solid var(--border-subtle)" : "none",
                    }}>
                      <div style={{
                        width: 34, height: 34, borderRadius: "50%", flexShrink: 0,
                        background: "rgba(212,168,32,0.1)", border: "1px solid rgba(212,168,32,0.15)",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 13, color: "#D4A820",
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
                      <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 14, color: "#D4A820", flexShrink: 0 }}>
                        ₦{fmt(t.amount)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ══ MEMBERS tab ════════════════════════════════════════ */}
          {activeTab === "members" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>

              {totalMissed > 0 && (
                <div style={{
                  padding: "10px 14px", borderRadius: 12,
                  background: "rgba(239,68,68,0.06)", border: "1px solid rgba(239,68,68,0.15)",
                  display: "flex", alignItems: "center", gap: 10,
                }}>
                  <AlertTriangle size={14} color="#EF4444" strokeWidth={2} />
                  <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                    <strong style={{ color: "#EF4444" }}>{totalMissed}</strong> missed contributions across the community
                  </span>
                </div>
              )}

              {/* Search + sort */}
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  placeholder="Search members…"
                  value={memberSearch}
                  onChange={e => setMemberSearch(e.target.value)}
                  style={{
                    flex: 1, padding: "10px 14px", borderRadius: 12,
                    background: "var(--bg-input)", border: "1px solid var(--border-default)",
                    color: "var(--text-primary)", fontSize: 13, outline: "none",
                  }}
                />
                <select
                  value={sortBy}
                  onChange={e => setSortBy(e.target.value as typeof sortBy)}
                  style={{
                    padding: "10px 12px", borderRadius: 12,
                    background: "var(--bg-input)", border: "1px solid var(--border-default)",
                    color: "var(--text-muted)", fontSize: 12, cursor: "pointer", outline: "none",
                  }}
                >
                  <option value="health">Health ↓</option>
                  <option value="engagement">Engagement ↓</option>
                  <option value="name">Name A–Z</option>
                  <option value="joined">Joined ↑</option>
                </select>
              </div>

              {/* List */}
              <div style={{ background: "var(--bg-card)", borderRadius: 14, overflow: "hidden" }}>
                {filteredMembers.length === 0 ? (
                  <div style={{ padding: "32px", textAlign: "center", fontSize: 13, color: "var(--text-muted)" }}>
                    {memberSearch ? "No members match your search." : "No members yet."}
                  </div>
                ) : filteredMembers.map(m => (
                  <MemberRow
                    key={m.user_id} member={m} currentUserId={currentUserId} onRemoved={handleRemoved}
                    flagInfo={flags[m.user_id] ?? null}
                    onFlagged={handleFlagged}
                    onUnflagged={handleUnflagged}
                  />
                ))}
              </div>

              {/* Community health summary */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
                {[
                  { label: "Avg health",  value: `${healthAvg}/100`, color: healthAvg >= 75 ? "#22C55E" : "#F97316", Icon: Heart },
                  { label: "Missed",      value: totalMissed,         color: totalMissed > 0 ? "#EF4444" : "#22C55E", Icon: AlertTriangle },
                  { label: "Avg score",   value: Math.round(members.reduce((s, m) => s + m.engagement_score, 0) / Math.max(members.length, 1)), color: "#8B5CF6", Icon: Zap },
                ].map(s => (
                  <div key={s.label} style={{
                    padding: "14px 10px", borderRadius: 12, textAlign: "center",
                    background: "var(--bg-card)",
                  }}>
                    <s.Icon size={14} color={s.color} strokeWidth={2} style={{ marginBottom: 5 }} />
                    <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 18, color: s.color }}>{s.value}</div>
                    <div style={{ fontSize: 9, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", marginTop: 3 }}>{s.label}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ══ SETTINGS tab ═══════════════════════════════════════ */}
          {activeTab === "settings" && (
            <form onSubmit={saveSettings} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{
                background: "var(--bg-card)",
                borderRadius: 14, padding: "20px", display: "flex", flexDirection: "column", gap: 16,
              }}>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.07em", display: "block", marginBottom: 8 }}>
                    Suggested minimum (₦)
                  </label>
                  <input
                    type="number" min={0} value={minAmt} onChange={e => setMinAmt(e.target.value)}
                    style={{
                      width: "100%", padding: "12px 14px", borderRadius: 12,
                      background: "var(--bg-input)", border: "1px solid var(--border-default)",
                      color: "var(--text-primary)", fontSize: 15, fontFamily: "system-ui, -apple-system, sans-serif",
                      fontWeight: 700, boxSizing: "border-box", outline: "none",
                    }}
                  />
                  <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 5 }}>
                    Required minimum — contributions below this amount will be rejected.
                  </div>
                </div>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.07em", display: "block", marginBottom: 8 }}>
                    Label shown to members
                  </label>
                  <input
                    type="text" value={minLabel} onChange={e => setMinLabel(e.target.value)}
                    placeholder="Suggested minimum"
                    style={{
                      width: "100%", padding: "12px 14px", borderRadius: 12,
                      background: "var(--bg-input)", border: "1px solid var(--border-default)",
                      color: "var(--text-primary)", fontSize: 14, boxSizing: "border-box", outline: "none",
                    }}
                  />
                </div>
              </div>

              <div style={{
                background: "var(--bg-card)",
                borderRadius: 14, padding: "20px", display: "flex", flexDirection: "column", gap: 12,
              }}>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.07em", display: "block", marginBottom: 8 }}>
                    Birthday proximity gate
                  </label>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {[2, 3, 4, 5, 6].map(n => (
                      <button
                        key={n} type="button"
                        onClick={() => setMinMonths(n)}
                        style={{
                          padding: "7px 18px", borderRadius: 99, cursor: "pointer",
                          fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 13,
                          border: minMonths === n ? "1.5px solid rgba(212,168,32,0.45)" : "1.5px solid var(--border-subtle)",
                          background: minMonths === n ? "rgba(212,168,32,0.10)" : "var(--bg-secondary)",
                          color: minMonths === n ? "#C49A18" : "var(--text-muted)",
                          transition: "all 0.15s",
                        }}
                      >
                        {n} months
                      </button>
                    ))}
                  </div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 6 }}>
                    Members can only join if their birthday is at least {minMonths} month{minMonths !== 1 ? "s" : ""} away. Prevents joining just before a payout.
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <button
                  type="submit" disabled={saving}
                  style={{
                    padding: "12px 28px", borderRadius: 12, border: "none",
                    background: "linear-gradient(135deg,#D4A820,#F0C93A)",
                    color: "#050D18", fontFamily: "system-ui, -apple-system, sans-serif",
                    fontWeight: 800, fontSize: 14, cursor: saving ? "default" : "pointer",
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
          )}

          {/* ══ REPORTS tab ════════════════════════════════════════ */}
          {activeTab === "reports" && (() => {
            const year = new Date().getFullYear();
            const rd   = reportData;

            const totalContributed = rd ? rd.contribs.reduce((s: number, c: any) => s + Number(c.amount), 0) : 0;
            const totalPaidOut     = rd ? rd.payouts.reduce((s: number, p: any)  => s + Number(p.collected_amount), 0) : 0;
            const totalDefaults    = rd ? rd.defaults.length : 0;
            const reserveBalance   = community!.reserve_balance || 0;

            // Build unified timeline
            type Event = { key: string; type: "contribution" | "default" | "payout"; date: string; label: string; sublabel: string; amount: number; };
            const events: Event[] = rd ? [
              ...rd.contribs.map((c: any) => ({
                key:      `c-${c.id}`,
                type:     "contribution" as const,
                date:     c.paid_at,
                label:    (c.contributor as any)?.full_name ?? "Member",
                sublabel: `→ ${(c.recipient as any)?.full_name ?? "Member"}`,
                amount:   Number(c.amount),
              })),
              ...rd.defaults.map((c: any) => ({
                key:      `d-${c.id}`,
                type:     "default" as const,
                date:     c.due_date,
                label:    (c.contributor as any)?.full_name ?? "Member",
                sublabel: `missed → ${(c.recipient as any)?.full_name ?? "Member"}`,
                amount:   0,
              })),
              ...rd.payouts.map((p: any) => ({
                key:      `p-${p.user_id}`,
                type:     "payout" as const,
                date:     p.birthday_date,
                label:    (p.profiles as any)?.full_name ?? "Member",
                sublabel: `${p.contributor_count} contributors`,
                amount:   Number(p.collected_amount),
              })),
            ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()) : [];

            const filtered = reportFilter === "all" ? events
              : events.filter(e => {
                if (reportFilter === "contributions") return e.type === "contribution";
                if (reportFilter === "defaults")      return e.type === "default";
                if (reportFilter === "payouts")       return e.type === "payout";
                return true;
              });

            const typeStyle: Record<string, { color: string; bg: string; label: string }> = {
              contribution: { color: "#22C55E", bg: "rgba(34,197,94,0.08)",   label: "Contribution" },
              default:      { color: "#EF4444", bg: "rgba(239,68,68,0.08)",   label: "Missed"       },
              payout:       { color: "#D4A820", bg: "rgba(212,168,32,0.08)",  label: "Payout"       },
            };

            return (
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>

                {/* Summary tiles */}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 10 }}>
                  {[
                    { label: "Contributed",   value: `₦${fmt(totalContributed)}`, color: "#22C55E", Icon: ArrowUpRight   },
                    { label: "Paid out",      value: `₦${fmt(totalPaidOut)}`,     color: "#D4A820", Icon: ArrowUpRight   },
                    { label: "Defaults",      value: String(totalDefaults),        color: totalDefaults > 0 ? "#EF4444" : "#22C55E", Icon: ArrowDownRight },
                    { label: "Reserve fund",  value: `₦${fmt(reserveBalance)}`,   color: "#60C4E8", Icon: Minus          },
                  ].map(s => (
                    <div key={s.label} style={{
                      background: "var(--bg-card)", borderRadius: 14, padding: "14px 16px",
                      display: "flex", alignItems: "center", gap: 10,
                    }}>
                      <s.Icon size={16} color={s.color} strokeWidth={2} style={{ flexShrink: 0 }} />
                      <div>
                        <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 13, color: s.color, lineHeight: 1 }}>
                          {s.value}
                        </div>
                        <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 3, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                          {s.label} · {year}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Filter strip */}
                <div style={{ display: "flex", gap: 6 }}>
                  {(["all", "contributions", "defaults", "payouts"] as const).map(f => (
                    <button key={f} onClick={() => setReportFilter(f)} style={{
                      padding: "6px 14px", borderRadius: 99, border: "none", cursor: "pointer",
                      fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 11,
                      background: reportFilter === f ? "#D4A820" : "var(--bg-input)",
                      color: reportFilter === f ? "#050D18" : "var(--text-muted)",
                      textTransform: "capitalize",
                    }}>
                      {f}
                    </button>
                  ))}
                </div>

                {/* Event feed */}
                {reportLoading ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {[...Array(5)].map((_, i) => <div key={i} style={{ height: 56, borderRadius: 12 }} className="shimmer" />)}
                  </div>
                ) : filtered.length === 0 ? (
                  <div style={{ padding: "40px 0", textAlign: "center", fontSize: 13, color: "var(--text-muted)" }}>
                    No events for {year}.
                  </div>
                ) : (
                  <div style={{ background: "var(--bg-card)", borderRadius: 14, overflow: "hidden" }}>
                    {filtered.map((e, i) => {
                      const ts = typeStyle[e.type];
                      return (
                        <div key={e.key} style={{
                          display: "flex", alignItems: "center", gap: 12, padding: "12px 16px",
                          borderBottom: i < filtered.length - 1 ? "1px solid var(--border-subtle)" : "none",
                        }}>
                          {/* Left accent */}
                          <div style={{ width: 3, height: 36, borderRadius: 99, background: ts.color, flexShrink: 0 }} />

                          {/* Body */}
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                              <span style={{
                                fontSize: 9, fontWeight: 800, padding: "2px 7px", borderRadius: 99,
                                background: ts.bg, color: ts.color, textTransform: "uppercase", letterSpacing: "0.06em", flexShrink: 0,
                              }}>
                                {ts.label}
                              </span>
                              <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {e.label}
                              </span>
                            </div>
                            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2, display: "flex", gap: 8 }}>
                              <span>{e.sublabel}</span>
                              <span>·</span>
                              <span>{new Date(e.date).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}</span>
                            </div>
                          </div>

                          {/* Amount */}
                          {e.amount > 0 && (
                            <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 14, color: ts.color, flexShrink: 0 }}>
                              ₦{fmt(e.amount)}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

        </div>
      </TwoTonePage>
    </>
  );
}
