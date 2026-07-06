"use client";

import { useEffect, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getCachedProfile } from "@/lib/profile-cache";
import Link from "next/link";
import { Users, Cake, Bookmark, Banknote, Heart, Send, X, XCircle, Clock, Gift } from "lucide-react";
import { useScrollLock } from "@/lib/scroll/useScrollLock";
import { useCollapsingHeader } from "@/lib/scroll/useCollapsingHeader";
import TwoTonePage from "@/components/layout/TwoTonePage";
import RoleBadge from "@/components/RoleBadge";
import BirthdayListCard, { type BirthdayMember } from "@/components/birthdays/BirthdayListCard";
import BirthdayDetailModal, { type DetailMember } from "@/components/birthdays/BirthdayDetailModal";


// ─── TYPES ───────────────────────────────────────────────────────
type Profile = {
  id: string;
  full_name: string;
  username?: string;
  role: string;
  tier: string;
  cely_balance?: number;
  wallet_balance: number;
  account_health: number;
  engagement_score: number;
  is_verified: boolean;
  date_of_birth?: string;
  avatar_url?: string;
  birthday_eligible?: boolean;
};

type GiftRecord = {
  user_id: string;
  recipient_id: string;
  amount: number;
  label: string;
  created_at: string;
};

type BdayProgress = { received: number; expected: number; pct: number };

// ─── CONSTANTS ───────────────────────────────────────────────────
const ROLE_COLORS: Record<string, string> = {
  newcomer: "#888888", contributor: "#1A8FBF",
  reliable: "#22C55E", champion: "#D4A820", odogwu: "#8B5CF6",
};
const AVATAR_PALETTE = ["#D4A820","#1A8FBF","#22C55E","#8B5CF6","#EF4444","#F97316","#EC4899","#14B8A6","#6366F1","#F59E0B"];
function avatarColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h << 5) - h + name.charCodeAt(i);
  return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length];
}
const ROLE_ICONS: Record<string, string> = {
  newcomer: "🏷️", contributor: "⚡",
  reliable: "🛡️",  champion: "🏆", odogwu: "👑",
};
const GIFT_LABELS = [
  { label: "Low",        min: 500,   max: 999,   color: "#888888" },
  { label: "Fair",       min: 1000,  max: 2499,  color: "#1A8FBF" },
  { label: "Good",       min: 2500,  max: 4999,  color: "#22C55E" },
  { label: "Impressive", min: 5000,  max: 9999,  color: "#D4A820" },
  { label: "High",       min: 10000, max: 24999, color: "#F97316" },
  { label: "Expensive",  min: 25000, max: Infinity, color: "#8B5CF6" },
];

// Demo community members with birthdays
const DEMO_MEMBERS: Profile[] = [
  { id: "d1", full_name: "Kingsley Eze",    username: "kingsley_e", role: "champion",    tier: "elite",    cely_balance: 42800, wallet_balance: 95000, account_health: 94, engagement_score: 87, is_verified: true,  date_of_birth: "1993-05-15" },
  { id: "d2", full_name: "Emeka Nwosu",     username: "emeka_n",    role: "reliable",    tier: "premium",  cely_balance: 28400, wallet_balance: 62000, account_health: 88, engagement_score: 72, is_verified: true,  date_of_birth: "1990-06-22" },
  { id: "d3", full_name: "Adaeze Okonkwo",  username: "adaeze_o",   role: "contributor", tier: "standard", cely_balance: 15600, wallet_balance: 28000, account_health: 81, engagement_score: 55, is_verified: true,  date_of_birth: "1996-07-08" },
  { id: "d4", full_name: "Fatima Bello",    username: "fatima_b",   role: "newcomer",    tier: "starter",  cely_balance: 5200,  wallet_balance: 8000,  account_health: 72, engagement_score: 22, is_verified: false, date_of_birth: "2001-08-30" },
  { id: "d5", full_name: "Tolu Adeyemi",    username: "tolu_a",     role: "newcomer",    tier: "standard", cely_balance: 7100,  wallet_balance: 19000, account_health: 78, engagement_score: 35, is_verified: true,  date_of_birth: "1995-09-14" },
  { id: "d6", full_name: "Chioma Obi",      username: "chioma_o",   role: "contributor", tier: "standard", cely_balance: 12300, wallet_balance: 22000, account_health: 85, engagement_score: 48, is_verified: true,  date_of_birth: "1994-10-03" },
  { id: "d7", full_name: "Babatunde Lawal", username: "baba_l",     role: "reliable",    tier: "premium",  cely_balance: 31200, wallet_balance: 55000, account_health: 91, engagement_score: 68, is_verified: true,  date_of_birth: "1988-11-20" },
  { id: "d8", full_name: "Ngozi Eze",       username: "ngozi_e",    role: "newcomer",    tier: "starter",  cely_balance: 3800,  wallet_balance: 6000,  account_health: 70, engagement_score: 15, is_verified: false, date_of_birth: "1999-12-05" },
];

// ─── HELPERS ─────────────────────────────────────────────────────
function daysUntil(dob: string): number {
  const today = new Date();
  const b     = new Date(dob);
  const next  = new Date(today.getFullYear(), b.getMonth(), b.getDate());
  if (next <= today) next.setFullYear(today.getFullYear() + 1);
  return Math.ceil((next.getTime() - today.getTime()) / 86400000);
}

function birthdayDate(dob: string): string {
  const b = new Date(dob);
  return b.toLocaleDateString("en-NG", { day: "numeric", month: "long" });
}

function nextBirthdayDateStr(dob: string): string {
  const [, mm, dd] = dob.split("-");
  const now = new Date();
  const y = now.getFullYear();
  const todayStr = `${y}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const thisYearBday = `${y}-${mm}-${dd}`;
  return thisYearBday >= todayStr ? thisYearBday : `${y + 1}-${mm}-${dd}`;
}

function urgencyColor(days: number): string {
  if (days === 0)  return "#EF4444";
  if (days <= 3)   return "#F97316";
  if (days <= 7)   return "#D4A820";
  if (days <= 30)  return "#1A8FBF";
  return "#888888";
}

function urgencyLabel(days: number): string {
  if (days === 0)  return "TODAY";
  if (days === 1)  return "TOMORROW";
  if (days <= 3)   return "IN 3 DAYS";
  if (days <= 7)   return "THIS WEEK";
  if (days <= 30)  return "THIS MONTH";
  return `${days} DAYS`;
}

function fmt(n: number) {
  return n.toLocaleString("en-NG", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

// ─── AVATAR ──────────────────────────────────────────────────────
function Avatar({ profile, size = 40 }: { profile: Profile; size?: number }) {
  const ac = avatarColor(profile.full_name || "");
  return (
    <div style={{
      width: size, height: size, borderRadius: "50%", flexShrink: 0,
      background: `linear-gradient(135deg,${ac},${ac}bb)`,
      display: "flex", alignItems: "center", justifyContent: "center",
      fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: size * 0.38, color: "white",
      border: `2px solid ${ac}55`, position: "relative",
    }}>
      {profile.full_name?.[0]?.toUpperCase()}
      {profile.is_verified && (
        <div style={{
          position: "absolute", bottom: -1, right: -1, width: size * 0.3, height: size * 0.3,
          borderRadius: "50%", background: "#D4A820", border: `1.5px solid var(--bg-primary)`,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: size * 0.13, color: "#050D18", fontWeight: 800,
        }}>✓</div>
      )}
    </div>
  );
}

// ─── CONTRIBUTE MODAL ────────────────────────────────────────────
function ContributeModal({
  recipient, myWallet, onClose, onGift,
}: {
  recipient: Profile; myWallet: number;
  onClose: () => void; onGift: (recipientId: string, amount: number, label: string) => void;
}) {
  const [selectedLabel, setSelectedLabel] = useState<typeof GIFT_LABELS[0] | null>(null);
  const [customAmount,  setCustomAmount]  = useState("");
  const [note,          setNote]          = useState("");
  const [sending,       setSending]       = useState(false);
  const [done,          setDone]          = useState(false);

  const amount = customAmount ? Number(customAmount) :
    selectedLabel ? Math.round((selectedLabel.min + Math.min(selectedLabel.max, selectedLabel.min * 1.5)) / 2) : 0;

  const canSend = selectedLabel && amount > 0 && amount <= myWallet;

  async function handleGift() {
    if (!canSend || !selectedLabel) return;
    setSending(true);
    await new Promise(r => setTimeout(r, 1200));
    onGift(recipient.id, amount, selectedLabel.label);
    setDone(true);
    setSending(false);
    setTimeout(onClose, 1800);
  }

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }} onClick={onClose}>
      <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.75)", backdropFilter: "blur(8px)" }} />
      <div
        style={{
          position: "relative", zIndex: 1, width: "100%", maxWidth: 460,
          background: "var(--bg-secondary)",
          border: "1px solid var(--border-default)",
          borderRadius: 20, padding: "28px", boxShadow: "0 32px 80px rgba(0,0,0,0.6)",
          maxHeight: "90vh", overflowY: "auto",
        }}
        onClick={e => e.stopPropagation()}
      >
        {done ? (
          <div style={{ textAlign: "center", padding: "20px 0" }}>
            <div style={{ fontSize: 56, marginBottom: 12 }}>🎉</div>
            <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 22, color: "#22C55E", marginBottom: 6 }}>Contribution Sent!</div>
            <div style={{ fontSize: 14, color: "var(--text-muted)" }}>
              Your {selectedLabel?.label} contribution for {recipient.full_name.split(" ")[0]} is saved in escrow and will be released on their birthday.
            </div>
          </div>
        ) : (
          <>
            {/* Header */}
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
              <Avatar profile={recipient} size={48} />
              <div style={{ flex: 1 }}>
                <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 18, color: "var(--text-primary)" }}>
                  Contribute for {recipient.full_name.split(" ")[0]}
                </div>
                <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                  🎂 Birthday {recipient.date_of_birth ? `on ${birthdayDate(recipient.date_of_birth)}` : "soon"}
                  {recipient.date_of_birth && ` · ${daysUntil(recipient.date_of_birth)} days`}
                </div>
              </div>
              <button onClick={onClose} style={{ background: "none", border: "none", color: "var(--text-muted)", fontSize: 20, cursor: "pointer", padding: 4 }}>✕</button>
            </div>

            {/* Gift label selector */}
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-faint)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>
              Select contribution level
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 18 }}>
              {GIFT_LABELS.map(g => (
                <button
                  key={g.label}
                  onClick={() => { setSelectedLabel(g); setCustomAmount(""); }}
                  style={{
                    padding: "10px 12px", borderRadius: 12, border: "none", cursor: "pointer",
                    textAlign: "left", transition: "all 0.2s",
                    background: selectedLabel?.label === g.label ? `${g.color}18` : "var(--bg-card)",
                    outline: `2px solid ${selectedLabel?.label === g.label ? g.color : "var(--border-default)"}`,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 3 }}>
                    <div style={{ width: 8, height: 8, borderRadius: "50%", background: g.color, flexShrink: 0 }} />
                    <span style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 13, color: selectedLabel?.label === g.label ? g.color : "var(--text-primary, white)" }}>
                      {g.label}
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                    ₦{fmt(g.min)}{g.max === Infinity ? "+" : `–₦${fmt(g.max)}`}
                  </div>
                </button>
              ))}
            </div>

            {/* Custom amount */}
            {selectedLabel && (
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-faint)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>
                  Exact amount (within {selectedLabel.label} range)
                </div>
                <div style={{ position: "relative" }}>
                  <span style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", fontSize: 15, pointerEvents: "none" }}>₦</span>
                  <input
                    style={{
                      width: "100%", padding: "11px 14px 11px 28px",
                      background: "var(--bg-input)",
                      border: "1px solid var(--border-input)",
                      borderRadius: 12, color: "var(--text-primary)", fontSize: 15, outline: "none", fontFamily: "system-ui, -apple-system, sans-serif",
                    }}
                    type="number"
                    placeholder={`${fmt(selectedLabel.min)} – ${selectedLabel.max === Infinity ? "any" : fmt(selectedLabel.max)}`}
                    value={customAmount}
                    min={selectedLabel.min}
                    max={selectedLabel.max === Infinity ? undefined : selectedLabel.max}
                    onChange={e => setCustomAmount(e.target.value)}
                  />
                </div>
              </div>
            )}

            {/* Note */}
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-faint)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>
                Birthday note (optional)
              </div>
              <textarea
                style={{
                  width: "100%", padding: "11px 14px",
                  background: "var(--bg-input)",
                  border: "1px solid var(--border-input)",
                  borderRadius: 12,
                  color: "var(--text-primary)", fontSize: 13, outline: "none",
                  fontFamily: "system-ui, -apple-system, sans-serif", resize: "none", lineHeight: 1.6,
                }}
                rows={2}
                placeholder={`Write a birthday message for ${recipient.full_name.split(" ")[0]}…`}
                value={note}
                onChange={e => setNote(e.target.value)}
                maxLength={120}
              />
            </div>

            {/* Summary */}
            {selectedLabel && amount > 0 && (
              <div style={{ background: "rgba(212,168,32,0.06)", border: "1px solid rgba(212,168,32,0.15)", borderRadius: 12, padding: "12px 14px", marginBottom: 16 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 4 }}>
                  <span style={{ color: "var(--text-muted)" }}>Amount</span>
                  <span style={{ color: "var(--text-primary)", fontWeight: 700 }}>₦{fmt(amount)}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 4 }}>
                  <span style={{ color: "var(--text-muted)" }}>Level</span>
                  <span style={{ color: selectedLabel.color, fontWeight: 700 }}>{selectedLabel.label}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                  <span style={{ color: "var(--text-muted)" }}>Your wallet after</span>
                  <span style={{ color: amount > myWallet ? "#EF4444" : "var(--text-primary, white)", fontWeight: 700 }}>
                    ₦{fmt(Math.max(myWallet - amount, 0))}
                  </span>
                </div>
              </div>
            )}

            {amount > myWallet && (
              <div style={{ marginBottom: 12, padding: "10px 14px", background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.2)", borderRadius: 10, fontSize: 13, color: "#FCA5A5" }}>
                ⚠️ Insufficient wallet balance. <Link href="/dashboard/wallet" style={{ color: "#FCA5A5", fontWeight: 700 }}>Top up →</Link>
              </div>
            )}

            <button
              onClick={handleGift}
              disabled={!canSend || sending}
              style={{
                width: "100%", padding: "14px", borderRadius: 12, border: "none",
                background: canSend ? "linear-gradient(135deg,#D4A820,#F0C93A)" : "var(--bg-card-hover)",
                color: canSend ? "#050D18" : "var(--text-muted)",
                fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 15,
                cursor: canSend ? "pointer" : "not-allowed", transition: "all 0.2s",
              }}
            >
              {sending ? "Saving to escrow…" : canSend ? `Contribute ₦${fmt(amount)} →` : "Select a level"}
            </button>

            <p style={{ textAlign: "center", fontSize: 11, color: "var(--text-faint)", marginTop: 12, lineHeight: 1.6 }}>
              Contribution is held in escrow and released on their birthday.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

// ─── BIRTHDAY CARD ───────────────────────────────────────────────
function BirthdayCard({
  member, myWallet, onGift, onSave, isSaved = false, compact = false, hasWishlist = false, progress,
}: {
  member: Profile; myWallet: number;
  onGift: (member: Profile) => void;
  onSave?: (member: Profile) => void;
  isSaved?: boolean;
  compact?: boolean;
  hasWishlist?: boolean;
  progress?: BdayProgress;
}) {
  const days    = member.date_of_birth ? daysUntil(member.date_of_birth) : 999;
  const urgency = urgencyColor(days);
  const label   = urgencyLabel(days);
  const isToday = days === 0;
  const isFlagged = member.birthday_eligible === false;
  const [flagOpen, setFlagOpen] = useState(false);
  const [flagDetail, setFlagDetail] = useState<{ reason: string; health_at_flag: number; created_at: string } | null | undefined>(undefined);
  const sb = createClient();

  async function loadFlagDetail() {
    if (flagDetail !== undefined) return;
    const { data } = await sb.from("mod_flags").select("reason, health_at_flag, created_at").eq("user_id", member.id).maybeSingle();
    setFlagDetail(data ?? null);
  }

  return (
    <div style={{
      background: isToday ? "rgba(212,168,32,0.06)" : "var(--bg-secondary)",
      border: `1px solid ${isToday ? "rgba(212,168,32,0.25)" : days <= 7 ? urgency + "22" : "var(--border-default)"}`,
      borderRadius: 16, padding: compact ? "14px 16px" : "20px",
      transition: "all 0.2s", position: "relative", overflow: "hidden",
    }}>
      {/* Urgency stripe */}
      <div style={{ position: "absolute", top: 0, left: 0, width: 4, height: "100%", background: urgency, borderRadius: "16px 0 0 16px" }} />

      <div style={{ paddingLeft: 8 }}>
        {/* Header row: avatar + name + urgency pill */}
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: compact ? 8 : 14 }}>
          <Avatar profile={member} size={compact ? 36 : 44} />

          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <span style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: compact ? 14 : 16, color: "var(--text-primary)" }}>
                {member.full_name}
              </span>
              {member.is_verified && <span style={{ fontSize: 10, color: "#F0C93A" }}>✓</span>}
              {isFlagged && (
                <button
                  onClick={async e => { e.stopPropagation(); setFlagOpen(o => !o); if (!flagOpen) await loadFlagDetail(); }}
                  style={{ background: "none", border: "none", cursor: "pointer", padding: 0, fontSize: 13, lineHeight: 1 }}
                  title="Birthday eligibility suspended"
                >🚩</button>
              )}
            </div>
            {/* Role badge */}
            <div style={{ marginTop: 4 }}>
              <RoleBadge size="sm" role={member.role} />
            </div>
          </div>

          {/* Urgency pill */}
          <div style={{
            padding: "4px 12px", borderRadius: 99, flexShrink: 0,
            background: `${urgency}18`, border: `1px solid ${urgency}44`,
          }}>
            <div style={{ fontSize: 10, fontWeight: 800, color: urgency, textTransform: "uppercase", letterSpacing: "0.08em" }}>
              {label}
            </div>
          </div>
        </div>

        {/* Flag popover */}
        {flagOpen && isFlagged && (
          <div style={{
            marginBottom: 10, padding: "10px 12px", borderRadius: 10,
            background: "rgba(239,68,68,0.06)", border: "1px solid rgba(239,68,68,0.18)",
          }}>
            {flagDetail === undefined ? (
              <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Loading…</div>
            ) : flagDetail === null ? (
              <div style={{ fontSize: 11, color: "#EF4444" }}>Birthday eligibility suspended by mod.</div>
            ) : (
              <div style={{ fontSize: 11, color: "var(--text-muted)", lineHeight: 1.6 }}>
                <div style={{ fontWeight: 700, color: "#EF4444", marginBottom: 2 }}>Birthday eligibility suspended</div>
                <div><strong>Reason:</strong> {flagDetail.reason}</div>
                <div><strong>Health at review:</strong> {flagDetail.health_at_flag}/100</div>
                <div><strong>Date:</strong> {new Date(flagDetail.created_at).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}</div>
              </div>
            )}
          </div>
        )}

        {/* Stats row — non-compact only */}
        {!compact && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 14 }}>
            {[
              { label: "Birthday", val: member.date_of_birth ? birthdayDate(member.date_of_birth) : "—", color: urgency },
              { label: "$CELY",    val: (member.cely_balance || 0).toLocaleString(), color: "#F0C93A" },
            ].map(s => (
              <div key={s.label} style={{ padding: "8px 10px", background: "var(--bg-secondary)", border: "1px solid var(--border-default)", borderRadius: 10, textAlign: "center" }}>
                <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 13, color: s.color, marginBottom: 2 }}>{s.val}</div>
                <div style={{ fontSize: 10, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.05em" }}>{s.label}</div>
              </div>
            ))}
          </div>
        )}

        {/* Contribution progress bar — shown for birthdays within 3 days */}
        {progress && days <= 3 && (
          <div style={{ marginBottom: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
              <span style={{ fontSize: 10, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                Contributions collected
              </span>
              <span style={{ fontSize: 11, fontWeight: 800, color: "#F0C93A" }}>
                {Math.round(progress.pct)}%
              </span>
            </div>
            <div style={{ height: 6, background: "var(--border-strong)", borderRadius: 99, overflow: "hidden" }}>
              <div style={{
                height: "100%",
                width: `${Math.min(progress.pct, 100)}%`,
                background: progress.pct >= 100 ? "#22C55E" : "linear-gradient(90deg,#D4A820,#F0C93A)",
                borderRadius: 99,
                transition: "width 0.5s ease",
              }} />
            </div>
            <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 3 }}>
              ₦{progress.received.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} of ₦{progress.expected.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} expected
            </div>
          </div>
        )}

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            onClick={() => onGift(member)}
            style={{
              flex: 1, padding: compact ? "8px" : "10px 14px", borderRadius: 10, border: "none",
              background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18",
              fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 13, cursor: "pointer",
              transition: "all 0.2s",
            }}
          >
            {isToday ? "Contribute Today!" : "Contribute"}
          </button>
          {hasWishlist && (
            <Link
              href={`/dashboard/wishlist/${member.id}`}
              style={{
                padding: compact ? "8px 12px" : "10px 14px", borderRadius: 10,
                background: "rgba(236,72,153,0.08)", border: "1px solid rgba(236,72,153,0.25)",
                color: "#EC4899", fontSize: 12, fontWeight: 700, cursor: "pointer",
                display: "flex", alignItems: "center", gap: 5, textDecoration: "none",
                transition: "all 0.2s",
              }}
            >
              <Heart size={14} fill="#EC4899" color="#EC4899" strokeWidth={0} />
              Wishlist
            </Link>
          )}
          {!compact && onSave && (
            <button
              onClick={() => onSave(member)}
              style={{
                padding: "10px 14px", borderRadius: 10,
                background: isSaved ? "rgba(212,168,32,0.12)" : "var(--bg-card-hover)",
                outline: `1px solid ${isSaved ? "rgba(212,168,32,0.3)" : "var(--border-strong)"}`,
                border: "none", color: isSaved ? "#F0C93A" : "var(--text-secondary)", fontSize: 12, fontWeight: 600, cursor: "pointer",
                display: "flex", alignItems: "center", gap: 5, transition: "all 0.2s",
              }}
            >
              <Bookmark size={12} strokeWidth={2} />{isSaved ? "Saved" : "Save"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── MAIN PAGE ───────────────────────────────────────────────────
type TabType = "upcoming" | "community" | "saved" | "payouts" | "wishes";

type BirthdayWish = {
  id: string;
  sender_id: string;
  recipient_id: string;
  message: string;
  is_public: boolean;
  created_at: string;
  sender?: { full_name: string; username?: string; role: string };
  recipient?: { full_name: string; username?: string; role: string };
};

export default function BirthdaysPage() {
  const supabase = createClient();
  const router = useRouter();
  const [mySchedule,     setMySchedule]     = useState<any[]>([]);
  const [myPayouts,      setMyPayouts]      = useState<any[]>([]);
  const [communityInfo,  setCommunityInfo]  = useState<any | null>(null);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // CRITICAL — fetch profile first, then show page immediately
      const prof = await getCachedProfile(supabase, user.id);

      if (prof) setMe(prof as Profile);

      const communityId: string | null = prof?.community_id ?? null;

      if (!communityId) {
        setNoCommunity(true);
        setLoading(false);
        return;
      }

      setLoading(false); // page renders now; secondary data loads below

      // SECONDARY — all independent queries run in parallel
      const now2 = new Date();
      const weekAgo  = new Date(now2); weekAgo.setDate(now2.getDate() - 7);
      const monthAgo = new Date(now2); monthAgo.setDate(now2.getDate() - 30);

      const [
        commRes,
        scheduleRes,
        payoutsRes,
        commMembersRes,
        savedRes,
        totalCountRes,
        monthCountRes,
        weekCountRes,
      ] = await Promise.all([
        supabase.from("sub_communities").select("*").eq("id", communityId).single(),
        supabase.from("scheduled_contributions")
          .select(`*, profiles!recipient_id(id, full_name, username, role, tier, date_of_birth, is_verified, wallet_balance, account_health, engagement_score)`)
          .eq("contributor_id", user.id)
          .gte("due_date", new Date().toISOString().split("T")[0])
          .order("due_date", { ascending: true })
          .limit(50),
        supabase.from("birthday_payouts").select("*").eq("recipient_id", user.id).order("birthday_date", { ascending: false }),
        supabase.from("profiles")
          .select("id, full_name, username, role, tier, date_of_birth, is_verified, wallet_balance, account_health, engagement_score, avatar_url, birthday_eligible")
          .eq("community_id", communityId)
          .not("date_of_birth", "is", null)
          .neq("id", user.id)
          .order("full_name")
          .limit(200),
        supabase.from("saved_birthdays")
          .select(`saved_user_id, profiles!saved_user_id(id, full_name, username, role, tier, date_of_birth, is_verified, wallet_balance, account_health, engagement_score, avatar_url, birthday_eligible)`)
          .eq("user_id", user.id)
          .order("created_at", { ascending: false }),
        supabase.from("scheduled_contributions").select("*", { count: "exact", head: true }).eq("contributor_id", user.id).eq("status", "paid"),
        supabase.from("scheduled_contributions").select("*", { count: "exact", head: true }).eq("contributor_id", user.id).eq("status", "paid").gte("paid_at", monthAgo.toISOString()),
        supabase.from("scheduled_contributions").select("*", { count: "exact", head: true }).eq("contributor_id", user.id).eq("status", "paid").gte("paid_at", weekAgo.toISOString()),
      ]);

      if (commRes.data) setCommunityInfo(commRes.data);
      if (scheduleRes.data) setMySchedule(scheduleRes.data);
      if (payoutsRes.data) setMyPayouts(payoutsRes.data);
      setContribStats({ total: totalCountRes.count ?? 0, thisMonth: monthCountRes.count ?? 0, thisWeek: weekCountRes.count ?? 0 });

      const commMembers = commMembersRes.data;
      if (commMembers && commMembers.length > 0) {
        setMembers(commMembers as Profile[]);
      } else {
        setMembers(DEMO_MEMBERS);
      }

      if (savedRes.data) {
        const ids = new Set(savedRes.data.map((s: any) => s.saved_user_id as string));
        setSavedIds(ids);
        const profs = savedRes.data.map((s: any) => s.profiles).filter(Boolean) as Profile[];
        setSavedMembers(profs);
      }

      // Wishlist check — depends on commMembers (genuine sequential dependency)
      if (commMembers && commMembers.length > 0) {
        const todayBirthdayIds = (commMembers as Profile[])
          .filter(m => m.date_of_birth && daysUntil(m.date_of_birth) === 0)
          .map(m => m.id);
        if (todayBirthdayIds.length > 0) {
          const { data: wlRows } = await supabase
            .from("wishlist_items")
            .select("user_id")
            .in("user_id", todayBirthdayIds);
          if (wlRows) {
            setWishlistUserIds(new Set(wlRows.map((r: any) => r.user_id as string)));
          }
        }
      }

      // Progress RPCs and own birthday progress — run in parallel
      const windowMems = commMembers
        ? (commMembers as Profile[]).filter(m => { const d = m.date_of_birth ? daysUntil(m.date_of_birth) : null; return d !== null && d <= 5; })
        : [];
      const needsOwnProgress = prof?.date_of_birth && (daysUntil(prof.date_of_birth) ?? 366) <= 30;

      const [progResults, myProgRes] = await Promise.all([
        windowMems.length > 0
          ? Promise.all(windowMems.map(m => supabase.rpc("get_birthday_contribution_progress", {
              p_recipient_id: m.id,
              p_birthday_date: nextBirthdayDateStr(m.date_of_birth!),
            })))
          : Promise.resolve([]),
        needsOwnProgress
          ? supabase.rpc("get_birthday_contribution_progress", {
              p_recipient_id: user.id,
              p_birthday_date: nextBirthdayDateStr(prof!.date_of_birth),
            })
          : Promise.resolve({ data: null }),
      ]);

      if (windowMems.length > 0) {
        const progMap: Record<string, BdayProgress> = {};
        windowMems.forEach((m, i) => {
          const d = (progResults as any[])[i]?.data as any;
          if (d) progMap[m.id] = { received: d.received, expected: d.expected, pct: d.progress_pct };
        });
        setBdayProgress(progMap);
      }

      if (myProgRes.data) {
        const d = myProgRes.data as any;
        setMyBdayProgress({ received: d.received, expected: d.expected, pct: d.progress_pct });
      }
    }
    load();
  }, []);

  const [me,           setMe]           = useState<Profile | null>(null);
  const [members,      setMembers]      = useState<Profile[]>([]);
  const [noCommunity,  setNoCommunity]  = useState(false);
  const [activeTab,    setActiveTab]    = useState<TabType>("upcoming");
  const [giftTarget,   setGiftTarget]   = useState<Profile | null>(null);
  const [detailMember, setDetailMember] = useState<DetailMember | null>(null);

  useScrollLock(!!giftTarget || !!detailMember);
  const { collapsibleStyle } = useCollapsingHeader(52);
  const [search,      setSearch]      = useState("");

  const withDays = members
    .filter(m => !!m.date_of_birth)
    .map(m => ({ ...m, days: daysUntil(m.date_of_birth!) }))
    .sort((a, b) => a.days - b.days);

  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear  = now.getFullYear();

  function nextBirthdayDate(dob: string): Date {
    const b = new Date(dob);
    const next = new Date(currentYear, b.getMonth(), b.getDate());
    if (next <= now) next.setFullYear(currentYear + 1);
    return next;
  }

  const today     = withDays.filter(m => m.days === 0);
  const thisWeek  = withDays.filter(m => m.days > 0 && m.days <= 7);
  const thisMonth = withDays.filter(m => {
    if (m.days <= 7) return false;
    const next = nextBirthdayDate(m.date_of_birth!);
    return next.getMonth() === currentMonth && next.getFullYear() === currentYear;
  });
  const upcoming  = withDays.filter(m => {
    if (m.days <= 7) return false;
    const next = nextBirthdayDate(m.date_of_birth!);
    return !(next.getMonth() === currentMonth && next.getFullYear() === currentYear);
  });

  const filtered = withDays.filter(m =>
    !search || m.full_name.toLowerCase().includes(search.toLowerCase()) || (m.username || "").includes(search.toLowerCase())
  );

  const membersScrollRef = useRef<HTMLDivElement>(null);
  const membersVirtualizer = useVirtualizer({
    count: filtered.length,
    getScrollElement: () => membersScrollRef.current,
    estimateSize: () => 112,
    overscan: 5,
  });

  const [bdayProgress,    setBdayProgress]    = useState<Record<string, BdayProgress>>({});
  const [myBdayProgress,  setMyBdayProgress]  = useState<BdayProgress | null>(null);
  const [giftedIds,       setGiftedIds]       = useState<Set<string>>(new Set());
  const [savedIds,        setSavedIds]        = useState<Set<string>>(new Set());
  const [savedMembers,    setSavedMembers]    = useState<Profile[]>([]);
  const [loading,         setLoading]         = useState(true);
  const [successMsg,      setSuccessMsg]      = useState("");
  const [wishlistUserIds, setWishlistUserIds] = useState<Set<string>>(new Set());
  const [contribStats,    setContribStats]    = useState({ total: 0, thisMonth: 0, thisWeek: 0 });
  const [contribPeriod,   setContribPeriod]   = useState<"total" | "month" | "week">("total");

  // Birthday wishes state
  const [wishesReceived,  setWishesReceived]  = useState<BirthdayWish[]>([]);
  const [wishesSent,      setWishesSent]      = useState<BirthdayWish[]>([]);
  const [wishTarget,      setWishTarget]      = useState<Profile | null>(null);
  const [wishMessage,     setWishMessage]     = useState("");
  const [wishPublic,      setWishPublic]      = useState(true);
  const [sendingWish,     setSendingWish]     = useState(false);
  const [wishSent,        setWishSent]        = useState(false);
  const [wishSearch,      setWishSearch]      = useState("");
  const [wishesLoaded,    setWishesLoaded]    = useState(false);

  async function handleSaveBirthday(member: Profile) {
    if (!me) return;
    if (savedIds.has(member.id)) {
      // Unsave
      await supabase.from("saved_birthdays").delete().eq("user_id", me.id).eq("saved_user_id", member.id);
      setSavedIds(prev => { const n = new Set(prev); n.delete(member.id); return n; });
      setSavedMembers(prev => prev.filter(m => m.id !== member.id));
    } else {
      // Save
      const { error } = await supabase.from("saved_birthdays").insert({ user_id: me.id, saved_user_id: member.id });
      if (!error) {
        setSavedIds(prev => new Set([...prev, member.id]));
        setSavedMembers(prev => [member, ...prev]);
      }
    }
  }

  async function handleGift(recipientId: string, amount: number, label: string) {
    if (!me) return;
    await supabase.from("transactions").insert({
      user_id: me.id, type: "gift_sent",
      amount, cely_amount: 50,
      description: `${label} birthday contribution saved to escrow`,
      status: "pending",
    });
    await supabase.from("profiles").update({
      wallet_balance: Math.max((me.wallet_balance || 0) - amount, 0),
    }).eq("id", me.id);
    setMe(p => p ? { ...p, wallet_balance: Math.max((p.wallet_balance || 0) - amount, 0) } : p);
    setGiftedIds(prev => new Set([...prev, recipientId]));
    setSuccessMsg(`${label} contribution sent! +50 $CELY earned.`);
    setTimeout(() => setSuccessMsg(""), 5000);
  }

  async function loadWishes() {
    if (wishesLoaded || !me) return;
    const [recv, sent] = await Promise.all([
      supabase.from("birthday_wishes")
        .select("*, sender:sender_id(full_name,username,role)")
        .eq("recipient_id", me.id)
        .order("created_at", { ascending: false }),
      supabase.from("birthday_wishes")
        .select("*, recipient:recipient_id(full_name,username,role)")
        .eq("sender_id", me.id)
        .order("created_at", { ascending: false }),
    ]);
    if (recv.data) setWishesReceived(recv.data as BirthdayWish[]);
    if (sent.data) setWishesSent(sent.data as BirthdayWish[]);
    setWishesLoaded(true);
  }

  async function sendWish() {
    if (!me || !wishTarget || !wishMessage.trim()) return;
    setSendingWish(true);
    const res  = await fetch("/api/birthday/wish", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({
        recipient_id: wishTarget.id,
        message:      wishMessage.trim(),
        is_public:    wishPublic,
      }),
    });
    const json = await res.json();
    if (res.ok && json.data) {
      setWishesSent(prev => [json.data as BirthdayWish, ...prev]);
      setWishTarget(null);
      setWishMessage("");
      setWishSent(true);
      setTimeout(() => setWishSent(false), 4000);
    }
    setSendingWish(false);
  }

  if (loading) {
    return (
      <TwoTonePage hero={
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ width: 160, height: 28, borderRadius: 8 }} className="shimmer" />
          <div style={{ width: 260, height: 14, borderRadius: 6 }} className="shimmer" />
        </div>
      }>
        <div style={{ padding: "0 18px", display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", gap: 8 }}>
            {[...Array(4)].map((_, i) => <div key={i} style={{ width: 90, height: 36, borderRadius: 99 }} className="shimmer" />)}
          </div>
          {[...Array(4)].map((_, i) => (
            <div key={i} style={{ display: "flex", gap: 14, padding: 16, borderRadius: 16, background: "var(--bg-card)" }}>
              <div style={{ width: 52, height: 52, borderRadius: 99, flexShrink: 0 }} className="shimmer" />
              <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ width: "55%", height: 16, borderRadius: 8 }} className="shimmer" />
                <div style={{ width: "35%", height: 12, borderRadius: 6 }} className="shimmer" />
              </div>
              <div style={{ width: 80, height: 36, borderRadius: 10, flexShrink: 0 }} className="shimmer" />
            </div>
          ))}
        </div>
      </TwoTonePage>
    );
  }

  if (noCommunity) {
    return (
      <div style={{ color: "var(--text-primary)" }}>
        <div style={{ marginBottom: 28 }}>
          <h1 style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: "clamp(24px,4vw,34px)", color: "var(--text-primary)", marginBottom: 6 }}>
            <span style={{ background: "linear-gradient(135deg,#D4A820,#F0C93A)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>Birthdays</span>
          </h1>
        </div>
        <div style={{ textAlign: "center", padding: "80px 20px" }}>
          <div style={{ fontSize: 52, marginBottom: 16 }}>🎂</div>
          <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 22, color: "var(--text-primary)", marginBottom: 10 }}>
            Join a community first
          </div>
          <div style={{ fontSize: 14, color: "var(--text-muted)", lineHeight: 1.8, maxWidth: 400, margin: "0 auto 24px" }}>
            You need to be in a community to see member birthdays, track upcoming events, and contribute to birthday pools.
          </div>
          <Link href="/dashboard/search?tab=communities" style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "12px 24px", borderRadius: 12, background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 14, textDecoration: "none" }}>
            Find a community →
          </Link>
        </div>
      </div>
    );
  }

  const goldText = {
    background: "linear-gradient(135deg,#D4A820,#F0C93A)",
    WebkitBackgroundClip: "text" as const,
    WebkitTextFillColor: "transparent" as const,
    backgroundClip: "text" as const,
  };

  const TAB = (id: TabType, icon: React.ReactNode, text: string) => (
    <button
      onClick={() => setActiveTab(id)}
      style={{
        padding: "10px 18px", borderRadius: 10, cursor: "pointer",
        fontFamily: "system-ui, -apple-system, sans-serif", fontSize: 13, fontWeight: 600, transition: "all 0.2s",
        background: activeTab === id ? "rgba(212,168,32,0.12)" : "transparent",
        color: activeTab === id ? "#F0C93A" : "var(--text-muted)",
        border: activeTab === id ? "1px solid rgba(212,168,32,0.2)" : "1px solid transparent",
        display: "flex", alignItems: "center", gap: 7, whiteSpace: "nowrap" as const,
        flexShrink: 0,
      }}
    >
      {icon}{text}
    </button>
  );

  const myWallet = me?.wallet_balance || 0;

  return (
    <TwoTonePage
      pageTitle="Birthdays"
      hero={
        <>
          <h1 style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 24, color: "var(--hero-text)", margin: "0 0 4px" }}>
            <span className="cake-anim">🎂</span>{" "}<span style={{ color: "#F0C93A" }}>Birthdays</span>
          </h1>
          <p style={{ fontSize: 13, color: "var(--hero-muted)", margin: 0 }}>
            Track, contribute, and celebrate your community.
          </p>
        </>
      }
      heroPaddingBottom={36}
    >
      <style>{`
        .tab-strip::-webkit-scrollbar { display: none; }
        @keyframes birthday-contribute-pulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(212,168,32,0.45); }
          50%       { box-shadow: 0 0 0 7px rgba(212,168,32,0);  }
        }
        @keyframes cake-shake {
          0%, 35%, 100% { transform: rotate(0deg); }
          5%  { transform: rotate(-14deg); }
          10% { transform: rotate(14deg);  }
          15% { transform: rotate(-10deg); }
          20% { transform: rotate(10deg);  }
          25% { transform: rotate(-6deg);  }
          30% { transform: rotate(6deg);   }
        }
        .cake-anim { display: inline-block; animation: cake-shake 3s ease-in-out infinite; transform-origin: bottom center; }
      `}</style>
      <div style={{ padding: "0 18px", color: "var(--text-primary)" }}>

      {/* SUCCESS TOAST */}
      {successMsg && (
        <div style={{
          marginBottom: 20, padding: "14px 18px",
          background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.25)",
          borderRadius: 12, fontSize: 13, color: "#86EFAC",
          display: "flex", alignItems: "center", gap: 10,
        }}>
          <span style={{ fontSize: 18 }}>✅</span>
          <span>{successMsg}</span>
        </div>
      )}

      {/* MY BIRTHDAY CARD */}
      {me?.date_of_birth && (
        <div style={{
          background: "linear-gradient(135deg,var(--bg-secondary),var(--bg-card-hover))",
          border: "1px solid rgba(212,168,32,0.2)", borderRadius: 20,
          padding: "24px 28px", marginBottom: 24, position: "relative", overflow: "hidden",
        }}>
          <div style={{ position: "absolute", top: -60, right: -60, width: 200, height: 200, borderRadius: "50%", background: "rgba(212,168,32,0.06)", filter: "blur(40px)", pointerEvents: "none" }} />
          <div style={{ position: "relative", zIndex: 1, display: "flex", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
            <span className="cake-anim" style={{ fontSize: 52 }}>🎂</span>
            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ fontSize: 12, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 4, fontWeight: 700 }}>
                Your Birthday Countdown
              </div>
              <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: "clamp(22px,4vw,32px)", color: "var(--text-primary)", marginBottom: 6 }}>
                {(() => {
                  const d = daysUntil(me.date_of_birth!);
                  if (d === 0) return <span style={goldText}>Your birthday is TODAY! 🎉</span>;
                  return <><span style={goldText}>{d} days</span> until your payout</>;
                })()}
              </div>
              <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                {birthdayDate(me.date_of_birth!)} · Your community will contribute for you
              </div>
              {myBdayProgress && (
                <div style={{ marginTop: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 5 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.07em" }}>
                      Contributions collected
                    </span>
                    <span style={{ fontSize: 12, fontWeight: 800, color: "#F0C93A" }}>
                      {Math.round(myBdayProgress.pct)}%
                    </span>
                  </div>
                  <div style={{ height: 8, background: "rgba(255,255,255,0.08)", borderRadius: 99, overflow: "hidden" }}>
                    <div style={{
                      height: "100%",
                      width: `${Math.min(myBdayProgress.pct, 100)}%`,
                      background: myBdayProgress.pct >= 100 ? "#22C55E" : "linear-gradient(90deg,#D4A820,#F0C93A)",
                      borderRadius: 99,
                      transition: "width 0.5s ease",
                    }} />
                  </div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>
                    ₦{myBdayProgress.received.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} of ₦{myBdayProgress.expected.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} expected
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* QUICK STATS */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12, marginBottom: 24 }}>
        {/* Merged birthday counts */}
        <div style={{ background: "var(--bg-secondary)", border: "1px solid var(--border-default)", borderRadius: 14, padding: "16px", boxShadow: "var(--shadow-card)" }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 12 }}>Birthdays</div>
          <div style={{ display: "flex", gap: 16 }}>
            {[
              { label: "Today", val: today.length,    color: "#EF4444" },
              { label: "Week",  val: thisWeek.length, color: "#F97316" },
              { label: "Month", val: thisMonth.length,color: "#D4A820" },
            ].map(s => (
              <div key={s.label} style={{ textAlign: "center", flex: 1 }}>
                <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 26, color: s.color, lineHeight: 1 }}>{s.val}</div>
                <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.05em", marginTop: 4 }}>{s.label}</div>
              </div>
            ))}
          </div>
        </div>
        {/* Contributions card with period selector */}
        <div style={{ background: "var(--bg-secondary)", border: "1px solid var(--border-default)", borderRadius: 14, padding: "16px", boxShadow: "var(--shadow-card)" }}>
          <Gift size={22} color="#22C55E" strokeWidth={1.8} style={{ marginBottom: 8 }} />
          <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 22, color: "#22C55E", marginBottom: 2 }}>
            {contribPeriod === "total" ? contribStats.total : contribPeriod === "month" ? contribStats.thisMonth : contribStats.thisWeek}
          </div>
          <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8 }}>Contributions</div>
          <div style={{ display: "flex", gap: 4 }}>
            {(["week", "month", "total"] as const).map(p => (
              <button key={p} onClick={() => setContribPeriod(p)} style={{ flex: 1, padding: "3px 0", borderRadius: 6, border: "none", cursor: "pointer", fontSize: 9, fontWeight: 700, textTransform: "uppercase", background: contribPeriod === p ? "rgba(34,197,94,0.18)" : "var(--bg-card)", color: contribPeriod === p ? "#22C55E" : "var(--text-muted)", outline: contribPeriod === p ? "1px solid rgba(34,197,94,0.3)" : "none" }}>
                {p === "week" ? "7d" : p === "month" ? "30d" : "All"}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Sticky TABS */}
      <div style={{ position: "sticky", top: 0, zIndex: 10, background: "var(--bg-primary)", paddingTop: 4, paddingBottom: 4, marginBottom: 20 }}>
      <div className="tab-strip" style={{ display: "flex", gap: 6, background: "var(--bg-card)", padding: 6, borderRadius: 14, overflowX: "auto", scrollbarWidth: "none" } as React.CSSProperties}>
        {TAB("upcoming",  <Cake size={14} />, "Upcoming")}
        {TAB("community", <Users size={14} />, "All Members")}
        {TAB("saved",     <Bookmark size={14} />, "Saved")}
        {TAB("payouts",   <Banknote size={14} />, "Payout History")}
        {TAB("wishes",    <Heart size={14} />, "Wishes")}
      </div>
      </div>

      {/* ══ TAB: UPCOMING ══ */}
      {activeTab === "upcoming" && (
        <div>
          {today.length > 0 && (
            <div style={{ marginBottom: 28 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
                <div style={{ width: 10, height: 10, borderRadius: "50%", background: "#EF4444" }} />
                <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 18, color: "var(--text-primary)" }}>🎉 Today's Birthdays</div>
                <div style={{ padding: "2px 10px", borderRadius: 99, background: "rgba(239,68,68,0.15)", color: "#EF4444", fontSize: 11, fontWeight: 700 }}>{today.length}</div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {today.map(m => <BirthdayListCard key={m.id} member={m} myHealth={me?.account_health ?? 0} onGift={(m) => router.push(`/dashboard/contribute?recipient_id=${m.id}`)} onSave={handleSaveBirthday} isSaved={savedIds.has(m.id)} progress={bdayProgress[m.id]} onDetail={m => setDetailMember(m as DetailMember)} />)}
              </div>
            </div>
          )}

          {thisWeek.length > 0 && (
            <div style={{ marginBottom: 28 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
                <div style={{ width: 10, height: 10, borderRadius: "50%", background: "#F97316" }} />
                <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 18, color: "var(--text-primary)" }}>This Week</div>
                <div style={{ padding: "2px 10px", borderRadius: 99, background: "rgba(249,115,22,0.15)", color: "#F97316", fontSize: 11, fontWeight: 700 }}>{thisWeek.length}</div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {thisWeek.map(m => <BirthdayListCard key={m.id} member={m} myHealth={me?.account_health ?? 0} onGift={(m) => router.push(`/dashboard/contribute?recipient_id=${m.id}`)} onSave={handleSaveBirthday} isSaved={savedIds.has(m.id)} progress={bdayProgress[m.id]} onDetail={m => setDetailMember(m as DetailMember)} />)}
              </div>
            </div>
          )}

          {thisMonth.length > 0 && (
            <div style={{ marginBottom: 28 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
                <div style={{ width: 10, height: 10, borderRadius: "50%", background: "#D4A820" }} />
                <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 18, color: "var(--text-primary)" }}>This Month</div>
                <div style={{ padding: "2px 10px", borderRadius: 99, background: "rgba(212,168,32,0.15)", color: "#D4A820", fontSize: 11, fontWeight: 700 }}>{thisMonth.length}</div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {thisMonth.map(m => <BirthdayListCard key={m.id} member={m} myHealth={me?.account_health ?? 0} onGift={(m) => router.push(`/dashboard/contribute?recipient_id=${m.id}`)} onSave={handleSaveBirthday} isSaved={savedIds.has(m.id)} onDetail={m => setDetailMember(m as DetailMember)} />)}
              </div>
            </div>
          )}

          {upcoming.length > 0 && (
            <div style={{ marginBottom: 28 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
                <div style={{ width: 10, height: 10, borderRadius: "50%", background: "#888" }} />
                <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 18, color: "var(--text-primary)" }}>Later this year</div>
                <div style={{ padding: "2px 10px", borderRadius: 99, background: "var(--bg-card-hover)", color: "var(--text-muted)", fontSize: 11, fontWeight: 700 }}>{upcoming.length}</div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {upcoming.map(m => <BirthdayListCard key={m.id} member={m} myHealth={me?.account_health ?? 0} onGift={(m) => router.push(`/dashboard/contribute?recipient_id=${m.id}`)} onDetail={m => setDetailMember(m as DetailMember)} />)}
              </div>
            </div>
          )}

          {withDays.length === 0 && (
            <div style={{ textAlign: "center", padding: "60px 20px" }}>
              <div style={{ fontSize: 48, marginBottom: 12 }}>🎂</div>
              <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 20, color: "var(--text-primary)", marginBottom: 8 }}>No birthdays yet</div>
              <div style={{ fontSize: 14, color: "var(--text-muted)", lineHeight: 1.7 }}>Community members will appear here as they join and verify their date of birth.</div>
            </div>
          )}
        </div>
      )}

      {/* ══ TAB: ALL MEMBERS ══ */}
      {activeTab === "community" && (
        <div>
          <div style={{ marginBottom: 20 }}>
            <div style={{ position: "relative" }}>
              <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--icon-muted)", pointerEvents: "none" }}>🔍</span>
              <input
                style={{ width: "100%", padding: "9px 12px 9px 34px", background: "var(--bg-input)", border: "1px solid var(--border-default)", borderRadius: 10, color: "var(--text-primary)", fontSize: 13, outline: "none", fontFamily: "system-ui, -apple-system, sans-serif" }}
                placeholder="Search members…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
          </div>
          {filtered.length === 0 ? (
            <div style={{ textAlign: "center", padding: "40px 0", color: "var(--text-muted)", fontSize: 14 }}>No members match your search.</div>
          ) : (
            <div ref={membersScrollRef} className="scroll-container" style={{ height: "calc(100vh - 320px)", overflowY: "auto" }}>
              <div style={{ height: membersVirtualizer.getTotalSize(), position: "relative" }}>
                {membersVirtualizer.getVirtualItems().map(vItem => {
                  const m = filtered[vItem.index];
                  return (
                    <div key={m.id} style={{ position: "absolute", top: 0, left: 0, width: "100%", transform: `translateY(${vItem.start}px)`, padding: "0 0 12px" }}>
                      <BirthdayListCard member={m} myHealth={me?.account_health ?? 0} onGift={mm => router.push(`/dashboard/contribute?recipient_id=${mm.id}`)} onSave={handleSaveBirthday} isSaved={savedIds.has(m.id)} onDetail={dm => setDetailMember(dm as DetailMember)} />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ══ TAB: SAVED ══ */}
      {activeTab === "saved" && (
        <div>
          {savedMembers.length === 0 ? (
            <div style={{ textAlign: "center", padding: "60px 20px" }}>
              <div style={{ fontSize: 48, marginBottom: 12 }}>📅</div>
              <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 20, color: "var(--text-primary)", marginBottom: 8 }}>No saved birthdays yet</div>
              <div style={{ fontSize: 14, color: "var(--text-muted)", lineHeight: 1.7, maxWidth: 400, margin: "0 auto" }}>
                Tap "Save" on any birthday card to bookmark it here. Saved birthdays persist across sessions.
              </div>
              <button onClick={() => setActiveTab("upcoming")} style={{ marginTop: 20, padding: "11px 24px", borderRadius: 12, border: "none", background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 14, cursor: "pointer" }}>
                Browse upcoming birthdays →
              </button>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {savedMembers.map(m => (
                <BirthdayListCard key={m.id} member={m} myHealth={me?.account_health ?? 0} onGift={(m) => router.push(`/dashboard/contribute?recipient_id=${m.id}`)} onSave={handleSaveBirthday} isSaved onDetail={m => setDetailMember(m as DetailMember)} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* ══ TAB: PAYOUT HISTORY ══ */}
      {activeTab === "payouts" && (
        <div style={{ maxWidth: 640 }}>
          <div style={{ background: "var(--bg-secondary)", border: "1px solid var(--border-default)", borderRadius: 16, padding: "22px", marginBottom: 16, boxShadow: "var(--shadow-card)" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 18 }}>
              Your Birthday Payout History
            </div>
            {myPayouts.length === 0 ? (
              <div style={{ textAlign: "center", padding: "40px 16px" }}>
                <div style={{ fontSize: 44, marginBottom: 12 }}>🎂</div>
                <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 18, color: "var(--text-primary)", marginBottom: 8 }}>
                  No payouts yet
                </div>
                <div style={{ fontSize: 13, color: "var(--text-muted)", lineHeight: 1.7 }}>
                  Your birthday payout will appear here after your community contributes for you.
                </div>
              </div>
            ) : myPayouts.map((p: any) => {
              const isPaid = p.status === "completed" || p.status === "paid";
              const bdYear = new Date(p.birthday_date).getFullYear();
              return (
                <Link
                  key={p.id}
                  href={`/dashboard/birthdays/payout/${p.id}`}
                  style={{ textDecoration: "none", display: "block" }}
                >
                  <div
                    style={{
                      padding: "18px 20px", borderRadius: 14, marginBottom: 10,
                      background: isPaid ? "var(--bg-card)" : "rgba(212,168,32,0.06)",
                      border: `1px solid ${isPaid ? "var(--border-subtle)" : "rgba(212,168,32,0.2)"}`,
                      cursor: "pointer", transition: "border-color 0.2s",
                    }}
                    onMouseOver={e => { e.currentTarget.style.borderColor = isPaid ? "rgba(34,197,94,0.3)" : "rgba(212,168,32,0.4)"; }}
                    onMouseOut={e => { e.currentTarget.style.borderColor = isPaid ? "var(--border-subtle)" : "rgba(212,168,32,0.2)"; }}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <span style={{ fontSize: 24 }}>🎂</span>
                        <div>
                          <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 16, color: "var(--text-primary)" }}>
                            {bdYear} Birthday Payout
                          </div>
                          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                            {p.contributors_count ?? 0} contributors · Tap for details →
                          </div>
                        </div>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 22, color: isPaid ? "#22C55E" : "#F0C93A" }}>
                          ₦{Number(p.total_payout ?? 0).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </div>
                        <div style={{ fontSize: 11, padding: "2px 8px", borderRadius: 99, display: "inline-block", marginTop: 3, background: isPaid ? "rgba(34,197,94,0.12)" : "rgba(212,168,32,0.12)", color: isPaid ? "#22C55E" : "#F0C93A", fontWeight: 700 }}>
                          {isPaid ? "✓ Received" : "⏳ Pending"}
                        </div>
                      </div>
                    </div>
                    <div style={{ height: 4, background: "var(--border-strong)", borderRadius: 99, overflow: "hidden" }}>
                      <div style={{ height: "100%", width: isPaid ? "100%" : `${Math.min(((p.contributors_count ?? 0) / 30) * 100, 100)}%`, background: isPaid ? "linear-gradient(90deg,#22C55E88,#22C55E)" : "linear-gradient(90deg,#D4A820,#F0C93A)", borderRadius: 99 }} />
                    </div>
                    <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 6 }}>
                      {new Date(p.birthday_date).toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric" })}
                      {p.processed_at ? ` · Paid ${new Date(p.processed_at).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}` : ""}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>

          <div style={{ background: "rgba(212,168,32,0.04)", border: "1px solid rgba(212,168,32,0.12)", borderRadius: 16, padding: "22px" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#D4A820", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 14 }}>
              How your payout is calculated
            </div>
            <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 14, color: "#F0C93A", marginBottom: 14, padding: "10px 14px", background: "rgba(212,168,32,0.08)", borderRadius: 10, lineHeight: 1.7 }}>
              Payout = Base Pool Share + Voluntary Boosts + Escrow Contributions
            </div>
            {[
              { label: "Base Pool Share",      desc: "Total mandatory contributions from your 25–30 sub-community members for your birthday" },
              { label: "Voluntary Boosts",     desc: "Extra contributions sent freely by any community member above their minimum" },
              { label: "Escrow Contributions", desc: "Pre-saved contributions sent before your birthday, held in escrow and released on the day" },
              { label: "4% Reserve",           desc: "Withheld from every contribution to cover defaults. Unused reserve boosts the payout further" },
            ].map(r => (
              <div key={r.label} style={{ display: "flex", gap: 12, padding: "10px 0", borderBottom: "1px solid var(--border-subtle)" }}>
                <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#D4A820", flexShrink: 0, marginTop: 6 }} />
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", marginBottom: 2 }}>{r.label}</div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.6 }}>{r.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ══ TAB: WISHES ══ */}
      {activeTab === "wishes" && (() => {
        if (!wishesLoaded) { loadWishes(); }
        const filteredMembers = members.filter(m => m.id !== me?.id && (
          !wishSearch || m.full_name.toLowerCase().includes(wishSearch.toLowerCase()) || (m.username || "").toLowerCase().includes(wishSearch.toLowerCase())
        ));
        return (
          <div>
            {wishSent && (
              <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 16px", background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.25)", borderRadius: 12, marginBottom: 16, fontSize: 13, color: "#22C55E", fontWeight: 600 }}>
                <Heart size={14} fill="#22C55E" /> Wish sent! They'll love it.
              </div>
            )}

            {/* Send a wish */}
            <div style={{ background: "var(--bg-secondary)", border: "1px solid var(--border-default)", borderRadius: 16, padding: "18px 20px", marginBottom: 20 }}>
              <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 16, color: "var(--text-primary)", marginBottom: 14, display: "flex", alignItems: "center", gap: 8 }}>
                <Heart size={16} color="#EF4444" fill="#EF4444" strokeWidth={0} /> Send a Birthday Wish
              </div>

              {/* Member picker */}
              {!wishTarget ? (
                <div>
                  <input
                    value={wishSearch}
                    onChange={e => setWishSearch(e.target.value)}
                    placeholder="Search for a member…"
                    style={{ width: "100%", padding: "11px 14px", background: "var(--bg-input)", border: "1px solid var(--border-input)", borderRadius: 10, color: "var(--text-primary)", fontSize: 14, outline: "none", fontFamily: "system-ui, -apple-system, sans-serif", marginBottom: 10 }}
                    onFocus={e => (e.target.style.borderColor = "#EF4444")}
                    onBlur={e => (e.target.style.borderColor = "var(--border-input)")}
                  />
                  <div style={{ maxHeight: 220, overflowY: "auto", display: "flex", flexDirection: "column", gap: 4 }}>
                    {filteredMembers.slice(0, 12).map(m => (
                      <button
                        key={m.id}
                        onClick={() => { setWishTarget(m); setWishSearch(""); }}
                        style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 12px", borderRadius: 10, background: "var(--bg-card)", border: "1px solid var(--border-subtle)", cursor: "pointer", textAlign: "left", transition: "background 0.15s" }}
                        onMouseOver={e => (e.currentTarget.style.background = "rgba(239,68,68,0.07)")}
                        onMouseOut={e => (e.currentTarget.style.background = "var(--bg-card)")}
                      >
                        <div style={{ width: 36, height: 36, borderRadius: "50%", background: `linear-gradient(135deg,${avatarColor(m.full_name)},${avatarColor(m.full_name)}bb)`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 14, color: "white", flexShrink: 0 }}>
                          {m.full_name?.[0]?.toUpperCase()}
                        </div>
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>{m.full_name}</div>
                          {m.username && <div style={{ fontSize: 11, color: "var(--text-muted)" }}>@{m.username}</div>}
                        </div>
                        {m.date_of_birth && (
                          <div style={{ marginLeft: "auto", fontSize: 11, color: "#EF4444", fontWeight: 700 }}>
                            🎂 {new Date(m.date_of_birth).toLocaleDateString("en-NG", { month: "short", day: "numeric" })}
                          </div>
                        )}
                      </button>
                    ))}
                    {filteredMembers.length === 0 && <div style={{ padding: "12px", fontSize: 13, color: "var(--text-muted)", textAlign: "center" }}>No members found</div>}
                  </div>
                </div>
              ) : (
                <div>
                  {/* Selected target */}
                  <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", background: "rgba(239,68,68,0.07)", border: "1px solid rgba(239,68,68,0.2)", borderRadius: 10, marginBottom: 12 }}>
                    <div style={{ width: 36, height: 36, borderRadius: "50%", background: `linear-gradient(135deg,${avatarColor(wishTarget.full_name)},${avatarColor(wishTarget.full_name)}bb)`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 14, color: "white", flexShrink: 0 }}>
                      {wishTarget.full_name?.[0]?.toUpperCase()}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>{wishTarget.full_name}</div>
                      {wishTarget.username && <div style={{ fontSize: 11, color: "var(--text-muted)" }}>@{wishTarget.username}</div>}
                    </div>
                    <button onClick={() => setWishTarget(null)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", display: "flex", alignItems: "center" }}>
                      <X size={14} />
                    </button>
                  </div>
                  {/* Message */}
                  <textarea
                    value={wishMessage}
                    onChange={e => setWishMessage(e.target.value)}
                    placeholder={`Write a birthday wish for ${wishTarget.full_name.split(" ")[0]}…`}
                    rows={3}
                    style={{ width: "100%", padding: "12px 14px", background: "var(--bg-input)", border: "1px solid var(--border-input)", borderRadius: 10, color: "var(--text-primary)", fontSize: 14, outline: "none", fontFamily: "system-ui, -apple-system, sans-serif", resize: "vertical", marginBottom: 10 }}
                    onFocus={e => (e.target.style.borderColor = "#EF4444")}
                    onBlur={e => (e.target.style.borderColor = "var(--border-input)")}
                  />
                  {/* Public toggle */}
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
                    <button
                      onClick={() => setWishPublic(p => !p)}
                      style={{ width: 36, height: 20, borderRadius: 10, background: wishPublic ? "#EF4444" : "var(--border-strong)", border: "none", cursor: "pointer", position: "relative", transition: "background 0.2s", flexShrink: 0 }}
                    >
                      <div style={{ position: "absolute", top: 3, left: wishPublic ? 18 : 3, width: 14, height: 14, borderRadius: "50%", background: "white", transition: "left 0.2s" }} />
                    </button>
                    <span style={{ fontSize: 12, color: "var(--text-muted)", fontWeight: 600 }}>
                      {wishPublic ? "Public wish (visible to community)" : "Private wish (only recipient sees it)"}
                    </span>
                  </div>
                  <button
                    onClick={sendWish}
                    disabled={sendingWish || !wishMessage.trim()}
                    style={{ width: "100%", padding: "12px", borderRadius: 10, border: "none", background: "linear-gradient(135deg,#EF4444,#DC2626)", color: "white", cursor: sendingWish || !wishMessage.trim() ? "not-allowed" : "pointer", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 14, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, opacity: !wishMessage.trim() ? 0.5 : 1 }}
                  >
                    <Send size={14} /> {sendingWish ? "Sending…" : "Send Wish 🎂"}
                  </button>
                </div>
              )}
            </div>

            {/* Received wishes */}
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 15, color: "var(--text-primary)", marginBottom: 12, display: "flex", alignItems: "center", gap: 8 }}>
                <Heart size={14} color="#EF4444" fill="#EF4444" strokeWidth={0} />
                Received ({wishesReceived.length})
              </div>
              {wishesReceived.length === 0 ? (
                <div style={{ background: "var(--bg-secondary)", border: "1px solid var(--border-subtle)", borderRadius: 12, padding: "28px 20px", textAlign: "center", fontSize: 13, color: "var(--text-muted)" }}>
                  No wishes received yet 🎈
                </div>
              ) : wishesReceived.map(w => (
                <div key={w.id} style={{ background: "var(--card-solid, #0A1628)", border: "1px solid rgba(239,68,68,0.15)", borderRadius: 12, padding: "14px 16px", marginBottom: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                    <div style={{ width: 30, height: 30, borderRadius: "50%", background: "rgba(239,68,68,0.15)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 800, color: "#EF4444", flexShrink: 0 }}>
                      {(w.sender as any)?.full_name?.[0]?.toUpperCase() || "?"}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>{(w.sender as any)?.full_name || "Someone"}</div>
                      <div style={{ fontSize: 10, color: "var(--text-muted)" }}>{new Date(w.created_at).toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" })}</div>
                    </div>
                    {!w.is_public && <span style={{ fontSize: 10, padding: "1px 6px", borderRadius: 99, background: "var(--bg-card-hover)", color: "var(--text-secondary)", fontWeight: 600 }}>Private</span>}
                  </div>
                  <div style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6, fontStyle: "italic" }}>"{w.message}"</div>
                </div>
              ))}
            </div>

            {/* Sent wishes */}
            <div>
              <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 15, color: "var(--text-primary)", marginBottom: 12 }}>
                Sent ({wishesSent.length})
              </div>
              {wishesSent.length === 0 ? (
                <div style={{ background: "var(--bg-secondary)", border: "1px solid var(--border-subtle)", borderRadius: 12, padding: "28px 20px", textAlign: "center", fontSize: 13, color: "var(--text-muted)" }}>
                  You haven't sent any wishes yet
                </div>
              ) : wishesSent.map(w => (
                <div key={w.id} style={{ background: "var(--bg-secondary)", border: "1px solid var(--border-subtle)", borderRadius: 12, padding: "14px 16px", marginBottom: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>To {(w.recipient as any)?.full_name || "—"}</div>
                      <div style={{ fontSize: 10, color: "var(--text-muted)" }}>{new Date(w.created_at).toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" })}</div>
                    </div>
                    {!w.is_public && <span style={{ fontSize: 10, padding: "1px 6px", borderRadius: 99, background: "var(--bg-card-hover)", color: "var(--text-secondary)", fontWeight: 600 }}>Private</span>}
                  </div>
                  <div style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6, fontStyle: "italic" }}>"{w.message}"</div>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* CONTRIBUTE MODAL */}
      {giftTarget && (
        <ContributeModal
          recipient={giftTarget}
          myWallet={myWallet}
          onClose={() => setGiftTarget(null)}
          onGift={handleGift}
        />
      )}

      {/* BIRTHDAY DETAIL POPUP */}
      {detailMember && (
        <BirthdayDetailModal
          member={detailMember}
          totalCollected={bdayProgress[detailMember.id]?.received ?? 0}
          expectedAmount={bdayProgress[detailMember.id]?.expected}
          onClose={() => setDetailMember(null)}
        />
      )}
      </div>
    </TwoTonePage>
  );
}
