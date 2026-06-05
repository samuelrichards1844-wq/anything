"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";
import { Users, Cake, Bookmark, Banknote } from "lucide-react";


// ─── TYPES ───────────────────────────────────────────────────────
type Profile = {
  id: string;
  full_name: string;
  username?: string;
  role: string;
  tier: string;
  cely_balance: number;
  wallet_balance: number;
  account_health_score: number;
  engagement_score: number;
  is_verified: boolean;
  date_of_birth?: string;
};

type GiftRecord = {
  user_id: string;
  recipient_id: string;
  amount: number;
  label: string;
  created_at: string;
};

// ─── CONSTANTS ───────────────────────────────────────────────────
const ROLE_COLORS: Record<string, string> = {
  newcomer: "#888888", contributor: "#1A8FBF",
  reliable: "#22C55E", champion: "#D4A820", legend: "#8B5CF6",
};
const ROLE_ICONS: Record<string, string> = {
  newcomer: "🏷️", contributor: "⚡",
  reliable: "🛡️",  champion: "🏆", legend: "👑",
};
const TIER_COLORS: Record<string, string> = {
  starter: "#1A8FBF", standard: "#D4A820", premium: "#8B5CF6", elite: "#EF4444",
};
const TIER_EMOJIS: Record<string, string> = {
  starter: "🌱", standard: "⭐", premium: "💎", elite: "👑",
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
  { id: "d1", full_name: "Kingsley Eze",   username: "kingsley_e", role: "champion",    tier: "elite",    cely_balance: 42800, wallet_balance: 95000, account_health_score: 94, engagement_score: 87, is_verified: true,  date_of_birth: "1993-05-15" },
  { id: "d2", full_name: "Emeka Nwosu",    username: "emeka_n",    role: "reliable",    tier: "premium",  cely_balance: 28400, wallet_balance: 62000, account_health_score: 88, engagement_score: 72, is_verified: true,  date_of_birth: "1990-06-22" },
  { id: "d3", full_name: "Adaeze Okonkwo", username: "adaeze_o",   role: "contributor", tier: "standard", cely_balance: 15600, wallet_balance: 28000, account_health_score: 81, engagement_score: 55, is_verified: true,  date_of_birth: "1996-07-08" },
  { id: "d4", full_name: "Fatima Bello",   username: "fatima_b",   role: "newcomer",    tier: "starter",  cely_balance: 5200,  wallet_balance: 8000,  account_health_score: 72, engagement_score: 22, is_verified: false, date_of_birth: "2001-08-30" },
  { id: "d5", full_name: "Tolu Adeyemi",   username: "tolu_a",     role: "newcomer",    tier: "standard", cely_balance: 7100,  wallet_balance: 19000, account_health_score: 78, engagement_score: 35, is_verified: true,  date_of_birth: "1995-09-14" },
  { id: "d6", full_name: "Chioma Obi",     username: "chioma_o",   role: "contributor", tier: "standard", cely_balance: 12300, wallet_balance: 22000, account_health_score: 85, engagement_score: 48, is_verified: true,  date_of_birth: "1994-10-03" },
  { id: "d7", full_name: "Babatunde Lawal",username: "baba_l",     role: "reliable",    tier: "premium",  cely_balance: 31200, wallet_balance: 55000, account_health_score: 91, engagement_score: 68, is_verified: true,  date_of_birth: "1988-11-20" },
  { id: "d8", full_name: "Ngozi Eze",      username: "ngozi_e",    role: "newcomer",    tier: "starter",  cely_balance: 3800,  wallet_balance: 6000,  account_health_score: 70, engagement_score: 15, is_verified: false, date_of_birth: "1999-12-05" },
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

function tierContributionRange(tier: string): string {
  const ranges: Record<string, string> = {
    starter: "₦1,000–₦4,999", standard: "₦5,000–₦9,999",
    premium: "₦10,000–₦24,999", elite: "₦25,000+",
  };
  return ranges[tier] || "₦1,000–₦4,999";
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
  return (
    <div style={{
      width: size, height: size, borderRadius: "50%", flexShrink: 0,
      background: `linear-gradient(135deg,${ROLE_COLORS[profile.role]},${ROLE_COLORS[profile.role]}66)`,
      display: "flex", alignItems: "center", justifyContent: "center",
      fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: size * 0.38, color: "white",
      border: `2px solid ${ROLE_COLORS[profile.role]}44`, position: "relative",
    }}>
      {profile.full_name?.[0]?.toUpperCase()}
      {profile.is_verified && (
        <div style={{
          position: "absolute", bottom: -1, right: -1, width: size * 0.3, height: size * 0.3,
          borderRadius: "50%", background: "#D4A820", border: `1.5px solid #080F1C`,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: size * 0.13, color: "#050D18", fontWeight: 800,
        }}>✓</div>
      )}
    </div>
  );
}

// ─── GIFT MODAL ──────────────────────────────────────────────────
function GiftModal({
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
    <div style={{ position: "fixed", inset: 0, zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }} onClick={onClose}>
      <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.75)", backdropFilter: "blur(8px)" }} />
      <div style={{ position: "relative", zIndex: 1, width: "100%", maxWidth: 460, background: "#0A1628", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 20, padding: "28px", boxShadow: "0 32px 80px rgba(0,0,0,0.6)" }}
        onClick={e => e.stopPropagation()}>

        {done ? (
          <div style={{ textAlign: "center", padding: "20px 0" }}>
            <div style={{ fontSize: 56, marginBottom: 12 }}>🎉</div>
            <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 22, color: "#22C55E", marginBottom: 6 }}>Gift Sent!</div>
            <div style={{ fontSize: 14, color: "rgba(255,255,255,0.5)" }}>
              Your {selectedLabel?.label} gift for {recipient.full_name.split(" ")[0]} is saved in escrow and will be released on their birthday.
            </div>
          </div>
        ) : (
          <>
            {/* Header */}
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
              <Avatar profile={recipient} size={48} />
              <div style={{ flex: 1 }}>
                <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 18, color: "white" }}>
                  Gift {recipient.full_name.split(" ")[0]}
                </div>
                <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)" }}>
                  🎂 Birthday {recipient.date_of_birth ? `on ${birthdayDate(recipient.date_of_birth)}` : "soon"}
                  {recipient.date_of_birth && ` · ${daysUntil(recipient.date_of_birth)} days`}
                </div>
              </div>
              <button onClick={onClose} style={{ background: "none", border: "none", color: "rgba(255,255,255,0.4)", fontSize: 20, cursor: "pointer", padding: 4 }}>✕</button>
            </div>

            {/* Gift label selector */}
            <div style={{ fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,0.35)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>
              Select gift level
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 18 }}>
              {GIFT_LABELS.map(g => (
                <button
                  key={g.label}
                  onClick={() => { setSelectedLabel(g); setCustomAmount(""); }}
                  style={{
                    padding: "10px 12px", borderRadius: 12, border: "none", cursor: "pointer",
                    textAlign: "left", transition: "all 0.2s",
                    background: selectedLabel?.label === g.label ? `${g.color}18` : "rgba(255,255,255,0.03)",
                    outline: `2px solid ${selectedLabel?.label === g.label ? g.color : "rgba(255,255,255,0.06)"}`,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 3 }}>
                    <div style={{ width: 8, height: 8, borderRadius: "50%", background: g.color, flexShrink: 0 }} />
                    <span style={{ fontFamily: "Syne, sans-serif", fontWeight: 700, fontSize: 13, color: selectedLabel?.label === g.label ? g.color : "white" }}>
                      {g.label}
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)" }}>
                    ₦{fmt(g.min)}{g.max === Infinity ? "+" : `–₦${fmt(g.max)}`}
                  </div>
                </button>
              ))}
            </div>

            {/* Custom amount */}
            {selectedLabel && (
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,0.35)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>
                  Exact amount (within {selectedLabel.label} range)
                </div>
                <div style={{ position: "relative" }}>
                  <span style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "rgba(255,255,255,0.4)", fontSize: 15, pointerEvents: "none" }}>₦</span>
                  <input
                    style={{
                      width: "100%", padding: "11px 14px 11px 28px",
                      background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
                      borderRadius: 12, color: "white", fontSize: 15, outline: "none", fontFamily: "DM Sans, sans-serif",
                    }}
                    type="number"
                    placeholder={`${fmt(selectedLabel.min)} – ${selectedLabel.max === Infinity ? "any" : fmt(selectedLabel.max)}`}
                    value={customAmount}
                    min={selectedLabel.min}
                    max={selectedLabel.max === Infinity ? undefined : selectedLabel.max}
                    onChange={e => setCustomAmount(e.target.value)}
                  />
                </div>
                {customAmount && Number(customAmount) < selectedLabel.min && (
                  <div style={{ fontSize: 12, color: "#EF4444", marginTop: 4 }}>
                    Minimum for {selectedLabel.label} is ₦{fmt(selectedLabel.min)}
                  </div>
                )}
                {customAmount && selectedLabel.max !== Infinity && Number(customAmount) > selectedLabel.max && (
                  <div style={{ fontSize: 12, color: "#EF4444", marginTop: 4 }}>
                    Maximum for {selectedLabel.label} is ₦{fmt(selectedLabel.max)}
                  </div>
                )}
              </div>
            )}

            {/* Note */}
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,0.35)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>
                Birthday note (optional)
              </div>
              <textarea
                style={{
                  width: "100%", padding: "11px 14px", background: "rgba(255,255,255,0.05)",
                  border: "1px solid rgba(255,255,255,0.1)", borderRadius: 12,
                  color: "white", fontSize: 13, outline: "none",
                  fontFamily: "DM Sans, sans-serif", resize: "none", lineHeight: 1.6,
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
                  <span style={{ color: "rgba(255,255,255,0.45)" }}>Gift amount</span>
                  <span style={{ color: "white", fontWeight: 700 }}>₦{fmt(amount)}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 4 }}>
                  <span style={{ color: "rgba(255,255,255,0.45)" }}>Gift level</span>
                  <span style={{ color: selectedLabel.color, fontWeight: 700 }}>{selectedLabel.label}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 4 }}>
                  <span style={{ color: "rgba(255,255,255,0.45)" }}>Delivery</span>
                  <span style={{ color: "#22C55E", fontWeight: 700 }}>On their birthday (escrow)</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                  <span style={{ color: "rgba(255,255,255,0.45)" }}>Your wallet after</span>
                  <span style={{ color: amount > myWallet ? "#EF4444" : "white", fontWeight: 700 }}>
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
                background: canSend ? "linear-gradient(135deg,#D4A820,#F0C93A)" : "rgba(255,255,255,0.06)",
                color: canSend ? "#050D18" : "rgba(255,255,255,0.3)",
                fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 15,
                cursor: canSend ? "pointer" : "not-allowed", transition: "all 0.2s",
              }}
            >
              {sending ? "Saving to escrow…" : canSend ? `Send ${selectedLabel?.label} Gift — ₦${fmt(amount)} →` : "Select a gift level"}
            </button>

            <p style={{ textAlign: "center", fontSize: 11, color: "rgba(255,255,255,0.25)", marginTop: 12, lineHeight: 1.6 }}>
              Gift is held in escrow and released on their birthday. Visible to the recipient as "upcoming birthday balance".
            </p>
          </>
        )}
      </div>
    </div>
  );
}

// ─── BIRTHDAY CARD ───────────────────────────────────────────────
// Add this countdown component at the top of the file
function Countdown({ targetDate }: { targetDate: Date }) {
  const [timeLeft, setTimeLeft] = useState({ days:0, hours:0, mins:0, secs:0 });

  useEffect(() => {
    function calc() {
      const diff = targetDate.getTime() - Date.now();
      if (diff <= 0) return;
      setTimeLeft({
        days:  Math.floor(diff / 86400000),
        hours: Math.floor((diff % 86400000) / 3600000),
        mins:  Math.floor((diff % 3600000)  / 60000),
        secs:  Math.floor((diff % 60000)    / 1000),
      });
    }
    calc();
    const t = setInterval(calc, 1000);
    return () => clearInterval(t);
  }, [targetDate]);

  return (
    <div style={{ display:"flex", gap:6, alignItems:"center" }}>
      {[
        { val:timeLeft.days,  label:"d" },
        { val:timeLeft.hours, label:"h" },
        { val:timeLeft.mins,  label:"m" },
        { val:timeLeft.secs,  label:"s" },
      ].map(u => (
        <div key={u.label} style={{ textAlign:"center" }}>
          <div style={{ fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:18, color:"#F0C93A", lineHeight:1, minWidth:24 }}>
            {String(u.val).padStart(2,"0")}
          </div>
          <div style={{ fontSize:9, color:"rgba(255,255,255,0.35)", textTransform:"uppercase", letterSpacing:"0.06em" }}>{u.label}</div>
        </div>
      ))}
    </div>
  );
}
function BirthdayCard({
  member, myTier, myWallet, onGift, compact = false,
}: {
  member: Profile; myTier: string; myWallet: number;
  onGift: (member: Profile) => void; compact?: boolean;
}) {
  const days    = member.date_of_birth ? daysUntil(member.date_of_birth) : 999;
  const urgency = urgencyColor(days);
  const label   = urgencyLabel(days);
  const isToday = days === 0;

  return (
    <div style={{
      background: isToday ? "rgba(212,168,32,0.06)" : "rgba(255,255,255,0.03)",
      border: `1px solid ${isToday ? "rgba(212,168,32,0.25)" : days <= 7 ? urgency + "22" : "rgba(255,255,255,0.07)"}`,
      borderRadius: 16, padding: compact ? "14px 16px" : "20px",
      transition: "all 0.2s", position: "relative", overflow: "hidden",
    }}>
      {/* Urgency stripe */}
      <div style={{ position: "absolute", top: 0, left: 0, width: 4, height: "100%", background: urgency, borderRadius: "16px 0 0 16px" }} />

      <div style={{ paddingLeft: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: compact ? 8 : 14 }}>
          <Avatar profile={member} size={compact ? 36 : 44} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <span style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: compact ? 14 : 16, color: "white" }}>
                {member.full_name}
              </span>
              {member.is_verified && <span style={{ fontSize: 10, color: "#F0C93A" }}>✓</span>}
            </div>
            <div style={{ display: "flex", gap: 6, marginTop: 3, flexWrap: "wrap" }}>
              <span style={{ fontSize: 10, fontWeight: 700, padding: "1px 7px", borderRadius: 99, background: `${ROLE_COLORS[member.role]}18`, color: ROLE_COLORS[member.role], border: `1px solid ${ROLE_COLORS[member.role]}33`, textTransform: "capitalize" }}>
                {ROLE_ICONS[member.role]} {member.role}
              </span>
              <span style={{ fontSize: 10, fontWeight: 700, padding: "1px 7px", borderRadius: 99, background: `${TIER_COLORS[member.tier]}18`, color: TIER_COLORS[member.tier], border: `1px solid ${TIER_COLORS[member.tier]}33`, textTransform: "capitalize" }}>
                {TIER_EMOJIS[member.tier]} {member.tier}
              </span>
            </div>
          </div>

          {/* Countdown pill */}
          {/* Show countdown if within 3 days */}
{days !== null && days <= 3 && days > 0 && (
  <div style={{
    marginBottom:12, padding:"12px 14px",
    background:"rgba(212,168,32,0.08)", border:"1px solid rgba(212,168,32,0.2)",
    borderRadius:12,
  }}>
    <div style={{ fontSize:10, color:"rgba(212,168,32,0.7)", textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:6, fontWeight:700 }}>
      ⏱ Contribution window — Live countdown
    </div>
    <Countdown targetDate={(() => {
      const b = new Date(member.date_of_birth!);
      return new Date(new Date().getFullYear(), b.getMonth(), b.getDate(), 23, 59, 59);
    })()} />
    <div style={{ fontSize:11, color:"rgba(255,255,255,0.4)", marginTop:6 }}>
      Contributions close at end of birthday
    </div>
  </div>
)}

{/* View contributors link */}
<Link
  href={`/dashboard/birthdays/${member.id}`}
  style={{ display:"flex", alignItems:"center", justifyContent:"center", gap:6, padding:"8px", borderRadius:10, background:"rgba(255,255,255,0.04)", outline:"1px solid rgba(255,255,255,0.07)", color:"rgba(255,255,255,0.5)", fontSize:12, fontWeight:600, textDecoration:"none", marginTop:8 }}
>
  <Users size={13} strokeWidth={2} />
  View contributors
</Link>
          <div style={{
            padding: "4px 12px", borderRadius: 99, flexShrink: 0,
            background: `${urgency}18`, border: `1px solid ${urgency}44`,
          }}>
            <div style={{ fontSize: 10, fontWeight: 800, color: urgency, textTransform: "uppercase", letterSpacing: "0.08em" }}>
              {label}
            </div>
          </div>
        </div>

        {!compact && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 14 }}>
            {[
              { label: "Birthday",    val: member.date_of_birth ? birthdayDate(member.date_of_birth) : "—", color: urgency },
              { label: "Contribute",  val: tierContributionRange(myTier), color: "white" },
              { label: "$CELY",       val: member.cely_balance.toLocaleString(), color: "#F0C93A" },
            ].map(s => (
              <div key={s.label} style={{ padding: "8px 10px", background: "rgba(255,255,255,0.03)", borderRadius: 10, textAlign: "center" }}>
                <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 700, fontSize: 13, color: s.color, marginBottom: 2 }}>{s.val}</div>
                <div style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", textTransform: "uppercase", letterSpacing: "0.05em" }}>{s.label}</div>
              </div>
            ))}
          </div>
        )}

        <div style={{ display: "flex", gap: 8 }}>
          <button
            onClick={() => onGift(member)}
            style={{
              flex: 1, padding: compact ? "8px" : "10px 14px", borderRadius: 10, border: "none",
              background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18",
              fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 13, cursor: "pointer",
              transition: "all 0.2s",
            }}
          >
            🎁 {isToday ? "Gift Today!" : "Send Gift"}
          </button>
          {!compact && (
            <button
              style={{
                padding: "10px 14px", borderRadius: 10,
                background: "rgba(255,255,255,0.04)", outline: "1px solid rgba(255,255,255,0.08)",
                border: "none", color: "rgba(255,255,255,0.6)", fontSize: 12, fontWeight: 600, cursor: "pointer",
              }}
            >
              📅 Save
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── MAIN PAGE ───────────────────────────────────────────────────
type TabType = "upcoming" | "community" | "saved" | "payouts";

export default function BirthdaysPage() {
  const supabase = createClient();
  const [mySchedule,     setMySchedule]     = useState<any[]>([]);
const [myPayouts,      setMyPayouts]      = useState<any[]>([]);
const [upcomingDue,    setUpcomingDue]    = useState<any[]>([]);
const [communityInfo,  setCommunityInfo]  = useState<any | null>(null);

useEffect(() => {
  async function load() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data: prof } = await supabase
      .from("profiles")
      .select("*, sub_communities(*)")
      .eq("id", user.id)
      .single();

    if (prof) {
      setMe(prof as Profile);
      if (prof.sub_communities) setCommunityInfo(prof.sub_communities);
    }

    // Load my contribution schedule (what I owe others)
    const { data: schedule } = await supabase
      .from("scheduled_contributions")
      .select(`
        *,
        profiles!recipient_id (
          id, full_name, username, role, tier,
          date_of_birth, is_verified, cely_balance,
          account_health_score, engagement_score,
          followers_count, following_count
        )
      `)
      .eq("contributor_id", user.id)
      .gte("due_date", new Date().toISOString().split("T")[0])
      .order("due_date", { ascending: true })
      .limit(50);

    if (schedule) setMySchedule(schedule);

    // Load upcoming due (within next 7 days)
    const nextWeek = new Date();
    nextWeek.setDate(nextWeek.getDate() + 7);
    const urgentItems = (schedule || []).filter(s => {
      const due = new Date(s.due_date);
      return due <= nextWeek && s.status === "pending";
    });
    setUpcomingDue(urgentItems);

    // Load my birthday payout history
    const { data: payouts } = await supabase
      .from("birthday_payouts")
      .select("*")
      .eq("recipient_id", user.id)
      .order("birthday_date", { ascending: false });

    if (payouts) setMyPayouts(payouts);

    // Load community members for the "All Members" tab
    if (prof?.community_id) {
      const { data: mems } = await supabase
        .from("community_members")
        .select(`
          profiles (
            id, full_name, username, role, tier,
            date_of_birth, is_verified, cely_balance,
            account_health_score, engagement_score,
            followers_count, following_count
          )
        `)
        .eq("community_id", prof.community_id);

      const memberProfiles = (mems || [])
        .map((m: any) => m.profiles)
        .filter(Boolean)
        .filter((m: any) => m.id !== user.id);

      setMembers(memberProfiles as Profile[]);
    } else {
      setMembers(DEMO_MEMBERS);
    }

    setLoading(false);
  }
  load();
}, []);

  

  const [me,          setMe]          = useState<Profile | null>(null);
  const [members,     setMembers]     = useState<Profile[]>([]);
  const [activeTab,   setActiveTab]   = useState<TabType>("upcoming");
  const [giftTarget,  setGiftTarget]  = useState<Profile | null>(null);
  const [giftedIds,   setGiftedIds]   = useState<Set<string>>(new Set());
  const [filterTier,  setFilterTier]  = useState("all");
  const [search,      setSearch]      = useState("");
  const [loading,     setLoading]     = useState(true);
  const [successMsg,  setSuccessMsg]  = useState("");
  
  

  async function handleGift(recipientId: string, amount: number, label: string) {
    if (!me) return;
    // Record the gift as a transaction
    await supabase.from("transactions").insert({
      user_id: me.id, type: "gift_sent",
      amount, cely_amount: 50,
      description: `${label} birthday gift saved to escrow`,
      status: "pending",
    });
    await supabase.from("profiles").update({
      wallet_balance: Math.max((me.wallet_balance || 0) - amount, 0),
      cely_balance:   (me.cely_balance || 0) + 50,
    }).eq("id", me.id);
    setMe(p => p ? { ...p, wallet_balance: Math.max((p.wallet_balance || 0) - amount, 0), cely_balance: (p.cely_balance || 0) + 50 } : p);
    setGiftedIds(prev => new Set([...prev, recipientId]));
    setGiftTarget(null);
    setSuccessMsg(`${label} gift sent! It will be released on their birthday. +50 $CELY earned.`);
    setTimeout(() => setSuccessMsg(""), 5000);
  }

  if (loading) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 400, flexDirection: "column", gap: 16 }}>
        <div style={{ fontSize: 32 }}>🎂</div>
        <div style={{ color: "rgba(255,255,255,0.4)", fontSize: 14 }}>Loading birthdays…</div>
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
        padding: "9px 18px", borderRadius: 10, border: "none", cursor: "pointer",
        fontFamily: "DM Sans, sans-serif", fontSize: 13, fontWeight: 600, transition: "all 0.2s",
        background: activeTab === id ? "rgba(212,168,32,0.12)" : "transparent",
        color: activeTab === id ? "#F0C93A" : "var(--text-muted, rgba(255,255,255,0.4))",
        outline: activeTab === id ? "1px solid rgba(212,168,32,0.2)" : "1px solid transparent",
        display: "flex", alignItems: "center", gap: 7, whiteSpace: "nowrap" as const,
      }}
    >
      {icon}{text}
    </button>
  );

  // Sort all members by days until birthday
  const withDays = members
    .filter(m => !!m.date_of_birth)
    .map(m => ({ ...m, days: daysUntil(m.date_of_birth!) }))
    .sort((a, b) => a.days - b.days);

  const today      = withDays.filter(m => m.days === 0);
  const thisWeek   = withDays.filter(m => m.days > 0 && m.days <= 7);
  const thisMonth  = withDays.filter(m => m.days > 7 && m.days <= 30);
  const upcoming   = withDays.filter(m => m.days > 30);

  // Filtered community view
  const filtered = withDays
    .filter(m => filterTier === "all" || m.tier === filterTier)
    .filter(m => !search || m.full_name.toLowerCase().includes(search.toLowerCase()) || (m.username || "").includes(search.toLowerCase()));

  // Simulated past payouts (your own birthday history)
  const PAYOUTS = [
    { year: 2024, amount: 47500,  contributors: 28, label: "Standard", multiplier: "×1.00" },
    { year: 2025, amount: 73200,  contributors: 30, label: "Standard", multiplier: "×1.05", upcoming: true },
  ];

  const myTier    = me?.tier    || "standard";
  const myWallet  = me?.wallet_balance || 0;

  return (
    <div style={{ color: "var(--text-primary, white)" }}>
      <style>{`.tab-strip::-webkit-scrollbar { display: none; }`}</style>

      {/* HEADER */}
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: "clamp(24px,4vw,34px)", color: "white", marginBottom: 6 }}>
          <span style={goldText}>Birthdays</span>
        </h1>
        <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 14 }}>
          Track, gift, and celebrate your community. Every contribution earns $CELY and builds your reputation.
        </p>
      </div>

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
          background: "linear-gradient(135deg,#0A1628,#0F2040)",
          border: "1px solid rgba(212,168,32,0.2)", borderRadius: 20,
          padding: "24px 28px", marginBottom: 24, position: "relative", overflow: "hidden",
        }}>
          <div style={{ position: "absolute", top: -60, right: -60, width: 200, height: 200, borderRadius: "50%", background: "rgba(212,168,32,0.06)", filter: "blur(40px)", pointerEvents: "none" }} />
          <div style={{ position: "relative", zIndex: 1, display: "flex", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
            <div style={{ fontSize: 52 }}>🎂</div>
            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 4, fontWeight: 700 }}>
                Your Birthday Countdown
              </div>
              <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: "clamp(22px,4vw,32px)", color: "white", marginBottom: 6 }}>
                {(() => {
                  const d = daysUntil(me.date_of_birth!);
                  if (d === 0) return <span style={goldText}>Your birthday is TODAY! 🎉</span>;
                  return <><span style={goldText}>{d} days</span> until your payout</>;
                })()}
              </div>
              <div style={{ fontSize: 13, color: "rgba(255,255,255,0.5)" }}>
                {birthdayDate(me.date_of_birth!)} · Your community will contribute for you · Payout multiplier: <span style={{ color: ROLE_COLORS[me.role || "newcomer"], fontWeight: 700 }}>{ { newcomer:"×1.00",contributor:"×1.05",reliable:"×1.10",champion:"×1.20",legend:"×1.40" }[me.role || "newcomer"]}</span>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              {[
                { label: "Days left",      val: `${daysUntil(me.date_of_birth!)}d`,            color: "#F0C93A" },
                { label: "Your tier",      val: `${TIER_EMOJIS[myTier]} ${myTier}`,            color: TIER_COLORS[myTier] },
                { label: "Contribute range",val: tierContributionRange(myTier),                color: "white" },
                { label: "Community size", val: "25–30 members",                               color: "white" },
              ].map(s => (
                <div key={s.label} style={{ padding: "10px 12px", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.06)", borderRadius: 10, textAlign: "center" }}>
                  <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 14, color: s.color, marginBottom: 2, textTransform: "capitalize" }}>{s.val}</div>
                  <div style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", textTransform: "uppercase", letterSpacing: "0.05em" }}>{s.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* QUICK STATS */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12, marginBottom: 24 }}>
        {[
          { icon: "🔴", label: "Birthdays today",     val: today.length,         color: "#EF4444" },
          { icon: "🟠", label: "This week",           val: thisWeek.length,       color: "#F97316" },
          { icon: "🟡", label: "This month",          val: thisMonth.length,      color: "#D4A820" },
          { icon: "💙", label: "Total community",     val: withDays.length,       color: "#1A8FBF" },
          { icon: "🎁", label: "Gifts you've sent",   val: giftedIds.size,        color: "#22C55E" },
          { icon: "🪙", label: "Your $CELY",          val: (me?.cely_balance || 0).toLocaleString(), color: "#F0C93A" },
        ].map(s => (
          <div key={s.label} style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 14, padding: "16px" }}>
            <div style={{ fontSize: 20, marginBottom: 8 }}>{s.icon}</div>
            <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 22, color: s.color, marginBottom: 2 }}>{s.val}</div>
            <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", textTransform: "uppercase", letterSpacing: "0.05em" }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* TABS */}
      <div className="tab-strip" style={{ display: "flex", gap: 2, marginBottom: 24, background: "rgba(255,255,255,0.02)", padding: 4, borderRadius: 14, overflowX: "auto", scrollbarWidth: "none" } as React.CSSProperties}>
        {TAB("upcoming",  <Cake size={14} />, "Upcoming")}
        {TAB("community", <Users size={14} />, "All Members")}
        {TAB("saved",     <Bookmark size={14} />, "Saved")}
        {TAB("payouts",   <Banknote size={14} />, "Payout History")}
      </div>

      {/* ══ TAB: UPCOMING ══ */}
      {activeTab === "upcoming" && (
        <div>
          {/* Today */}
          {today.length > 0 && (
            <div style={{ marginBottom: 28 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
                <div style={{ width: 10, height: 10, borderRadius: "50%", background: "#EF4444" }} />
                <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 18, color: "white" }}>🎉 Today's Birthdays</div>
                <div style={{ padding: "2px 10px", borderRadius: 99, background: "rgba(239,68,68,0.15)", color: "#EF4444", fontSize: 11, fontWeight: 700 }}>{today.length}</div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 12 }}>
                {today.map(m => (
                  <BirthdayCard key={m.id} member={m} myTier={myTier} myWallet={myWallet} onGift={setGiftTarget} />
                ))}
              </div>
            </div>
          )}

          {/* This week */}
          {thisWeek.length > 0 && (
            <div style={{ marginBottom: 28 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
                <div style={{ width: 10, height: 10, borderRadius: "50%", background: "#F97316" }} />
                <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 18, color: "white" }}>This Week</div>
                <div style={{ padding: "2px 10px", borderRadius: 99, background: "rgba(249,115,22,0.15)", color: "#F97316", fontSize: 11, fontWeight: 700 }}>{thisWeek.length}</div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 12 }}>
                {thisWeek.map(m => (
                  <BirthdayCard key={m.id} member={m} myTier={myTier} myWallet={myWallet} onGift={setGiftTarget} />
                ))}
              </div>
            </div>
          )}

          {/* This month */}
          {thisMonth.length > 0 && (
            <div style={{ marginBottom: 28 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
                <div style={{ width: 10, height: 10, borderRadius: "50%", background: "#D4A820" }} />
                <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 18, color: "white" }}>This Month</div>
                <div style={{ padding: "2px 10px", borderRadius: 99, background: "rgba(212,168,32,0.15)", color: "#D4A820", fontSize: 11, fontWeight: 700 }}>{thisMonth.length}</div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 12 }}>
                {thisMonth.map(m => (
                  <BirthdayCard key={m.id} member={m} myTier={myTier} myWallet={myWallet} onGift={setGiftTarget} />
                ))}
              </div>
            </div>
          )}

          {/* Later */}
          {upcoming.length > 0 && (
            <div style={{ marginBottom: 28 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
                <div style={{ width: 10, height: 10, borderRadius: "50%", background: "#888" }} />
                <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 18, color: "white" }}>Later this year</div>
                <div style={{ padding: "2px 10px", borderRadius: 99, background: "rgba(255,255,255,0.07)", color: "rgba(255,255,255,0.4)", fontSize: 11, fontWeight: 700 }}>{upcoming.length}</div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 12 }}>
                {upcoming.map(m => (
                  <BirthdayCard key={m.id} member={m} myTier={myTier} myWallet={myWallet} onGift={setGiftTarget} compact />
                ))}
              </div>
            </div>
          )}

          {withDays.length === 0 && (
            <div style={{ textAlign: "center", padding: "60px 20px" }}>
              <div style={{ fontSize: 48, marginBottom: 12 }}>🎂</div>
              <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 20, color: "white", marginBottom: 8 }}>No birthdays yet</div>
              <div style={{ fontSize: 14, color: "rgba(255,255,255,0.4)", lineHeight: 1.7 }}>Community members will appear here as they join and verify their date of birth.</div>
            </div>
          )}
        </div>
      )}

      {/* ══ TAB: ALL MEMBERS ══ */}
      {activeTab === "community" && (
        <div>
          {/* Filters */}
          <div style={{ display: "flex", gap: 12, marginBottom: 20, flexWrap: "wrap", alignItems: "center" }}>
            <div style={{ position: "relative", flex: 1, minWidth: 200 }}>
              <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "rgba(255,255,255,0.3)", pointerEvents: "none" }}>🔍</span>
              <input
                style={{ width: "100%", padding: "9px 12px 9px 34px", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 10, color: "white", fontSize: 13, outline: "none", fontFamily: "DM Sans, sans-serif" }}
                placeholder="Search members…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {["all","starter","standard","premium","elite"].map(t => (
                <button
                  key={t}
                  onClick={() => setFilterTier(t)}
                  style={{
                    padding: "6px 14px", borderRadius: 99, border: "none", cursor: "pointer", fontSize: 12, fontWeight: 700,
                    background: filterTier === t ? `${t === "all" ? "rgba(212,168,32" : TIER_COLORS[t]?.slice(0,-2) || "rgba(212,168,32"},0.15)` : "rgba(255,255,255,0.04)",
                    color: filterTier === t ? (t === "all" ? "#F0C93A" : TIER_COLORS[t]) : "rgba(255,255,255,0.4)",
                    outline: filterTier === t ? `1px solid ${t === "all" ? "rgba(212,168,32,0.3)" : (TIER_COLORS[t] || "#D4A820") + "44"}` : "1px solid rgba(255,255,255,0.06)",
                    textTransform: "capitalize", transition: "all 0.2s",
                  }}
                >
                  {t === "all" ? "All tiers" : `${TIER_EMOJIS[t]} ${t}`}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 12 }}>
            {filtered.map(m => (
              <BirthdayCard key={m.id} member={m} myTier={myTier} myWallet={myWallet} onGift={setGiftTarget} />
            ))}
          </div>

          {filtered.length === 0 && (
            <div style={{ textAlign: "center", padding: "40px 0", color: "rgba(255,255,255,0.3)", fontSize: 14 }}>
              No members match your search.
            </div>
          )}
        </div>
      )}

      {/* ══ TAB: SAVED ══ */}
      {activeTab === "saved" && (
        <div>
          {giftedIds.size === 0 ? (
            <div style={{ textAlign: "center", padding: "60px 20px" }}>
              <div style={{ fontSize: 48, marginBottom: 12 }}>📅</div>
              <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 20, color: "white", marginBottom: 8 }}>No saved birthdays yet</div>
              <div style={{ fontSize: 14, color: "rgba(255,255,255,0.4)", lineHeight: 1.7, maxWidth: 400, margin: "0 auto" }}>
                When you gift someone or save their birthday, they appear here. You can set automated contributions for people you care about.
              </div>
              <button onClick={() => setActiveTab("upcoming")} style={{ marginTop: 20, padding: "11px 24px", borderRadius: 12, border: "none", background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 14, cursor: "pointer" }}>
                Browse upcoming birthdays →
              </button>
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 12 }}>
              {withDays.filter(m => giftedIds.has(m.id)).map(m => (
                <BirthdayCard key={m.id} member={m} myTier={myTier} myWallet={myWallet} onGift={setGiftTarget} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* ══ TAB: PAYOUT HISTORY ══ */}
      {activeTab === "payouts" && (
        <div style={{ maxWidth: 640 }}>
          <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "22px", marginBottom: 16 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 18 }}>
              Your Birthday Payout History
            </div>
            {PAYOUTS.map(p => (
              <div
                key={p.year}
                style={{
                  padding: "18px 20px", borderRadius: 14, marginBottom: 10,
                  background: p.upcoming ? "rgba(212,168,32,0.06)" : "rgba(255,255,255,0.03)",
                  border: `1px solid ${p.upcoming ? "rgba(212,168,32,0.2)" : "rgba(255,255,255,0.06)"}`,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span style={{ fontSize: 24 }}>🎂</span>
                    <div>
                      <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 16, color: "white" }}>
                        {p.year} Birthday Payout
                      </div>
                      <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)" }}>
                        {p.contributors} contributors · {p.label} tier · {p.multiplier} multiplier
                      </div>
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 22, color: p.upcoming ? "#F0C93A" : "#22C55E" }}>
                      ₦{p.amount.toLocaleString()}
                    </div>
                    <div style={{ fontSize: 11, padding: "2px 8px", borderRadius: 99, display: "inline-block", marginTop: 3, background: p.upcoming ? "rgba(212,168,32,0.12)" : "rgba(34,197,94,0.12)", color: p.upcoming ? "#F0C93A" : "#22C55E", fontWeight: 700 }}>
                      {p.upcoming ? "⏳ Upcoming" : "✓ Received"}
                    </div>
                  </div>
                </div>
                <div style={{ height: 4, background: "rgba(255,255,255,0.06)", borderRadius: 99, overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${(p.contributors / 30) * 100}%`, background: p.upcoming ? "linear-gradient(90deg,#D4A820,#F0C93A)" : "linear-gradient(90deg,#22C55E88,#22C55E)", borderRadius: 99 }} />
                </div>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.3)", marginTop: 6 }}>
                  {p.contributors} of 30 community members contributed
                </div>
              </div>
            ))}
          </div>

          {/* Payout formula explainer */}
          <div style={{ background: "rgba(212,168,32,0.04)", border: "1px solid rgba(212,168,32,0.12)", borderRadius: 16, padding: "22px" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#D4A820", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 14 }}>
              How your payout is calculated
            </div>
            <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 700, fontSize: 14, color: "#F0C93A", marginBottom: 14, padding: "10px 14px", background: "rgba(212,168,32,0.08)", borderRadius: 10, lineHeight: 1.7 }}>
              Payout = (Base Pool Share × Reputation Multiplier) + Voluntary Boosts + Escrow Gifts
            </div>
            {[
              { label: "Base Pool Share",       desc: "Total mandatory contributions from your 25–30 sub-community members for your birthday" },
              { label: "Reputation Multiplier", desc: "Based on your role: Newcomer ×1.00 → Legend ×1.40. Rewards consistent, active members" },
              { label: "Voluntary Boosts",      desc: "Extra contributions sent freely by any community member above their minimum" },
              { label: "Escrow Gifts",          desc: "Pre-saved gifts sent before your birthday, held in escrow and released on the day" },
              { label: "4% Reserve",            desc: "Withheld from every contribution to cover defaults. Unused reserve boosts the payout further" },
            ].map(r => (
              <div key={r.label} style={{ display: "flex", gap: 12, padding: "10px 0", borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#D4A820", flexShrink: 0, marginTop: 6 }} />
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "white", marginBottom: 2 }}>{r.label}</div>
                  <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)", lineHeight: 1.6 }}>{r.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* GIFT MODAL */}
      {giftTarget && (
        <GiftModal
          recipient={giftTarget}
          myWallet={myWallet}
          onClose={() => setGiftTarget(null)}
          onGift={handleGift}
        />
      )}
    </div>
  );
}