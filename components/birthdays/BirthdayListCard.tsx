"use client";

import { Calendar, Clock, Zap, Bookmark, Gift } from "lucide-react";

type BdayProgress = { received: number; expected: number; pct: number };

const ROLE_PILL: Record<string, { bg: string; color: string; border: string; label: string }> = {
  newcomer:    { bg: "rgba(136,136,136,0.12)", color: "#888888", border: "1px solid rgba(136,136,136,0.2)",  label: "Newcomer"    },
  contributor: { bg: "rgba(26,143,191,0.12)",  color: "#1A8FBF", border: "1px solid rgba(26,143,191,0.2)",  label: "Contributor" },
  reliable:    { bg: "rgba(34,197,94,0.12)",   color: "#22C55E", border: "1px solid rgba(34,197,94,0.2)",   label: "Reliable"    },
  champion:    { bg: "rgba(212,168,32,0.12)",  color: "#D4A820", border: "1px solid rgba(212,168,32,0.2)",  label: "Champion"    },
  odogwu:      { bg: "rgba(139,92,246,0.12)",  color: "#8B5CF6", border: "1px solid rgba(139,92,246,0.2)",  label: "Odogwu"      },
};

export interface BirthdayMember {
  id: string;
  full_name: string;
  role: string;
  tier: string;
  wallet_balance: number;
  account_health: number;
  engagement_score: number;
  is_verified: boolean;
  date_of_birth?: string;
  avatar_url?: string;
  days?: number;
}

export type BirthdayAssignment = {
  is_mandatory: boolean;
};

interface Props {
  member: BirthdayMember;
  myHealth?: number;
  progress?: BdayProgress;
  isSaved?: boolean;
  assignment?: BirthdayAssignment;
  onGift: (member: BirthdayMember) => void;
  onSave?: (member: BirthdayMember) => void;
}

function calcDays(dob: string): number {
  const today = new Date();
  const b     = new Date(dob);
  const next  = new Date(today.getFullYear(), b.getMonth(), b.getDate());
  if (next <= today) next.setFullYear(today.getFullYear() + 1);
  return Math.ceil((next.getTime() - today.getTime()) / 86400000);
}

function fmtDate(dob: string): string {
  return new Date(dob).toLocaleDateString("en-NG", { day: "numeric", month: "long" });
}

export default function BirthdayListCard({ member, myHealth = 0, progress, isSaved, assignment, onGift, onSave }: Props) {
  const days       = member.days ?? (member.date_of_birth ? calcDays(member.date_of_birth) : 999);
  const windowOpen = days <= 3 || (days <= 5 && myHealth >= 95);
  const isToday    = days === 0;

  const isMandatory = assignment?.is_mandatory === true;
  const isOptional  = assignment !== undefined && !assignment.is_mandatory;

  const pill    = ROLE_PILL[member.role?.toLowerCase() ?? "newcomer"] ?? ROLE_PILL.newcomer;
  const initial = member.full_name?.[0]?.toUpperCase() ?? "?";

  const dateLabel = isToday
    ? "Today 🎂"
    : member.date_of_birth ? fmtDate(member.date_of_birth) : "—";

  const countdownText = (() => {
    if (isToday) return null;
    if (days > 60) { const m = Math.round(days / 30); return `in ${m} month${m !== 1 ? "s" : ""}`; }
    return `in ${days} day${days !== 1 ? "s" : ""}`;
  })();

  const collected = progress?.received ?? 0;
  const target    = progress?.expected ?? 0;
  const pct       = target > 0 ? Math.min((collected / target) * 100, 100) : 0;

  // Button colours driven by assignment state
  const btnBg = windowOpen
    ? isMandatory
      ? "linear-gradient(135deg,#EF4444,#F97316)"
      : "linear-gradient(135deg,#D4A820,#F0C93A)"
    : "var(--bg-card-hover)";

  const btnIconColor = windowOpen ? "#050D18" : "var(--icon-muted)";

  return (
    <div style={{
      background:   "var(--bg-secondary)",
      borderRadius: 16,
      border:       "1px solid var(--border-default)",
      borderLeft:   isMandatory ? "3px solid #EF4444" : undefined,
      display:      "flex",
      flexDirection: "row",
      overflow:     "hidden",
      minHeight:    100,
      position:     "relative",
    }}>

      {/* ── AVATAR ── */}
      <div style={{ width: 100, flexShrink: 0, alignSelf: "stretch", position: "relative", overflow: "hidden", background: `${pill.color}1a` }}>
        {member.avatar_url ? (
          <>
            <img
              src={member.avatar_url}
              alt={member.full_name}
              onError={e => {
                e.currentTarget.style.display = "none";
                const fb = e.currentTarget.nextElementSibling as HTMLElement | null;
                if (fb) fb.removeAttribute("hidden");
              }}
              style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", display: "block" }}
            />
            <div hidden style={{
              position: "absolute", inset: 0,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 36, color: pill.color,
            }}>
              {initial}
            </div>
          </>
        ) : (
          <div style={{
            width: "100%", height: "100%", minHeight: 100,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 36, color: pill.color,
          }}>
            {initial}
          </div>
        )}

        {/* Verified tick */}
        {member.is_verified && (
          <div style={{
            position: "absolute", bottom: 6, right: 6,
            width: 18, height: 18, borderRadius: "50%",
            background: "#D4A820", border: "1.5px solid var(--bg-secondary)",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 10, color: "#050D18", fontWeight: 800, zIndex: 2,
          }}>✓</div>
        )}

        {/* Bookmark */}
        {onSave && (
          <button
            onClick={e => { e.stopPropagation(); onSave(member); }}
            style={{
              position: "absolute", top: 6, right: 6,
              width: 24, height: 24, borderRadius: "50%",
              background: "rgba(0,0,0,0.4)",
              display: "flex", alignItems: "center", justifyContent: "center",
              cursor: "pointer", border: "none", padding: 0, zIndex: 2,
            }}
          >
            <Bookmark
              size={12}
              color={isSaved ? "#EC4899" : "rgba(255,255,255,0.75)"}
              fill={isSaved ? "#EC4899" : "none"}
              strokeWidth={2}
            />
          </button>
        )}
      </div>

      {/* ── TEXT BLOCK ── */}
      <div style={{
        flex: 1, padding: "12px 10px 12px 14px",
        display: "flex", flexDirection: "column",
        justifyContent: "space-between", gap: 4, minWidth: 0,
      }}>

        {/* Name + role badge */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
          <span style={{
            fontFamily: "Syne, sans-serif", fontWeight: 700, fontSize: 15,
            color: "var(--text-primary)", flex: 1, minWidth: 0,
            overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
          }}>
            {member.full_name}
          </span>
          <span style={{
            padding: "3px 10px", borderRadius: 99, fontSize: 10, fontWeight: 700,
            flexShrink: 0, background: pill.bg, color: pill.color, border: pill.border,
          }}>
            {pill.label}
          </span>
        </div>

        {/* Birthday date */}
        <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 13, color: "var(--text-secondary)" }}>
          <Calendar size={12} color="var(--icon-muted)" strokeWidth={2} />
          {dateLabel}
        </div>

        {/* Progress bar (window open) or countdown */}
        {windowOpen ? (
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ flex: 1, height: 6, borderRadius: 99, background: "var(--border-strong)", overflow: "hidden" }}>
              {progress && target > 0 ? (
                <div style={{
                  height: "100%", width: `${pct}%`,
                  background: pct >= 100 ? "#22C55E" : "linear-gradient(90deg,#D4A820,#F0C93A)",
                  borderRadius: 99, transition: "width 0.4s ease",
                }} />
              ) : (
                <div className="shimmer" style={{ height: "100%", width: "35%", borderRadius: 99 }} />
              )}
            </div>
            {progress && (
              <span style={{ fontSize: 10, fontWeight: 700, color: "#D4A820", flexShrink: 0 }}>
                ₦{collected.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            )}
          </div>
        ) : countdownText ? (
          <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12, color: "var(--text-muted)" }}>
            <Clock size={11} color="var(--icon-muted)" strokeWidth={2} />
            {countdownText}
          </div>
        ) : null}

        {/* Engagement score */}
        <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
          <Zap size={13} color="#8B5CF6" strokeWidth={2} />
          <span style={{ fontFamily: "Syne, sans-serif", fontWeight: 700, fontSize: 15, color: "#8B5CF6" }}>
            {member.engagement_score}
          </span>
          <span style={{ fontSize: 10, color: "var(--text-muted)" }}>/100</span>
        </div>
      </div>

      {/* ── CONTRIBUTE BUTTON ── */}
      <div style={{
        display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "center",
        paddingRight: 14, flexShrink: 0, gap: 4,
      }}>
        {/* Assignment label */}
        {assignment && (
          <span style={{
            fontSize: 9, fontWeight: 800, letterSpacing: "0.06em",
            textTransform: "uppercase",
            color: isMandatory ? "#EF4444" : "#D4A820",
          }}>
            {isMandatory ? "Assigned" : "Advised"}
          </span>
        )}

        <button
          onClick={() => onGift(member)}
          disabled={!windowOpen}
          style={{
            width: 40, height: 40, borderRadius: "50%",
            background: btnBg,
            border: "none",
            cursor: windowOpen ? "pointer" : "not-allowed",
            display: "flex", alignItems: "center", justifyContent: "center",
            flexShrink: 0, opacity: windowOpen ? 1 : 0.35,
            animation: windowOpen ? "birthday-contribute-pulse 2s ease-in-out infinite" : "none",
            transition: "opacity 0.2s",
          }}
        >
          <Gift size={18} color={btnIconColor} strokeWidth={2} />
        </button>
      </div>
    </div>
  );
}
