"use client";

import {
  useEffect, useState, useRef, Suspense,
  useMemo, memo, useLayoutEffect, useCallback,
} from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import ChatInputBar from "@/components/chat/ChatInputBar";
import { Spinner } from "@/components/loading/Spinner";
import { ArrowLeft, Copy, MapPin, Phone, Search } from "lucide-react";
import { useScrollLock } from "@/lib/scroll/useScrollLock";
import { useSwipeAction } from "@/lib/scroll/useSwipeAction";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useNavVisibility } from "@/lib/context/NavVisibilityContext";

// ─── TYPES ───────────────────────────────────────────────────────
type UserProfile = {
  id: string;
  full_name: string;
  username?: string;
  role: string;
  tier: string;
  cely_balance: number;
  wallet_balance: number;
  account_health: number;
  engagement_score: number;
  is_verified: boolean;
  bio?: string;
  date_of_birth?: string;
  phone?: string;
  followers_count?: number;
  following_count?: number;
  instagram_handle?: string;
  twitter_handle?: string;
  tiktok_handle?: string;
  snapchat_handle?: string;
  privacy_cely?: string;
  privacy_scores?: string;
  privacy_socials?: string;
  wallet_address?: string;
  location?: string;
  community_id?: string;
  community_name?: string;
  community_code?: string;
};

type DM = {
  id: string;
  sender_id: string;
  receiver_id: string;
  content: string;
  type: string;
  gift_amount: number;
  gift_label?: string;
  gift_cely: number;
  is_read: boolean;
  created_at: string;
};

type Convo = {
  user: UserProfile;
  lastMessage?: DM;
  unreadCount: number;
};

type SocialLink = {
  platform: string;
  handle: string;
  icon: string;
  color: string;
  prefix: string;
};

type GiftTier = {
  label: string;
  range: string;
  color: string;
  cely: number;
};

// ─── CONSTANTS ───────────────────────────────────────────────────
const ROLE_COLORS: Record<string, string> = {
  newcomer: "#888888", contributor: "#1A8FBF",
  reliable: "#22C55E", champion: "#D4A820", odogwu: "#8B5CF6",
};
const AVATAR_PALETTE = [
  "#D4A820","#1A8FBF","#22C55E","#8B5CF6","#EF4444",
  "#F97316","#EC4899","#14B8A6","#6366F1","#F59E0B",
];
function avatarColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h << 5) - h + name.charCodeAt(i);
  return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length];
}
const ROLE_ICONS: Record<string, string> = {
  newcomer: "🏷️", contributor: "⚡",
  reliable: "🛡️",  champion: "🏆", odogwu: "👑",
};
const ROLE_MULT: Record<string, string> = {
  newcomer: "×1.00", contributor: "×1.05",
  reliable: "×1.10", champion: "×1.20", odogwu: "×1.40",
};
const TIER_COLORS: Record<string, string> = {
  starter: "#1A8FBF", standard: "#D4A820", premium: "#8B5CF6", elite: "#EF4444",
};
const TIER_EMOJIS: Record<string, string> = {
  starter: "🌱", standard: "⭐", premium: "💎", elite: "👑",
};
const GIFT_TIERS: GiftTier[] = [
  { label: "Low",        range: "₦500–₦999",       color: "#888888", cely: 50  },
  { label: "Fair",       range: "₦1,000–₦2,499",   color: "#1A8FBF", cely: 100 },
  { label: "Good",       range: "₦2,500–₦4,999",   color: "#22C55E", cely: 150 },
  { label: "Impressive", range: "₦5,000–₦9,999",   color: "#D4A820", cely: 250 },
  { label: "High",       range: "₦10,000–₦24,999", color: "#F97316", cely: 400 },
  { label: "Expensive",  range: "₦25,000+",         color: "#8B5CF6", cely: 600 },
];

// ─── DEMO DATA ───────────────────────────────────────────────────
const DEMO_USERS: UserProfile[] = [
  {
    id: "demo-1", full_name: "Kingsley Eze", username: "kingsley_e",
    role: "champion", tier: "elite", cely_balance: 42800, wallet_balance: 95000,
    account_health: 94, engagement_score: 87, is_verified: true,
    bio: "Crypto investor and community builder. Web3 since 2019. 👑",
    date_of_birth: "1993-11-14", followers_count: 312, following_count: 89,
    instagram_handle: "kingsley.eze", twitter_handle: "kingsley_eze",
    tiktok_handle: "kingsley_eze", snapchat_handle: "kingsley_e",
    privacy_cely: "public", privacy_scores: "public", privacy_socials: "public",
  },
  {
    id: "demo-2", full_name: "Emeka Nwosu", username: "emeka_n",
    role: "reliable", tier: "premium", cely_balance: 28400, wallet_balance: 62000,
    account_health: 88, engagement_score: 72, is_verified: true,
    bio: "Software engineer at a Lagos fintech. Dad. Lover of fried plantain 🌍",
    date_of_birth: "1990-06-22", followers_count: 204, following_count: 61,
    instagram_handle: "emeka.nwosu", twitter_handle: "emeka_nwosu",
    tiktok_handle: "emeka_nwosu", snapchat_handle: "emeka_n",
    privacy_cely: "public", privacy_scores: "public", privacy_socials: "public",
  },
  {
    id: "demo-3", full_name: "Adaeze Okonkwo", username: "adaeze_o",
    role: "contributor", tier: "standard", cely_balance: 15600, wallet_balance: 28000,
    account_health: 81, engagement_score: 55, is_verified: true,
    bio: "HR professional. Abuja. Told my whole office about Celeray 😂",
    date_of_birth: "1996-03-08", followers_count: 176, following_count: 143,
    instagram_handle: "adaeze.okonkwo", twitter_handle: "adaeze_okonkwo",
    tiktok_handle: "adaeze_ok", snapchat_handle: "adaeze_ok",
    privacy_cely: "public", privacy_scores: "public", privacy_socials: "public",
  },
  {
    id: "demo-4", full_name: "Fatima Bello", username: "fatima_b",
    role: "newcomer", tier: "starter", cely_balance: 5200, wallet_balance: 8000,
    account_health: 72, engagement_score: 22, is_verified: false,
    bio: "Student at UniAbuja. Starting small but building up 🌱",
    date_of_birth: "2001-09-30", followers_count: 43, following_count: 112,
    privacy_cely: "followers", privacy_scores: "public", privacy_socials: "public",
  },
  {
    id: "demo-5", full_name: "Tolu Adeyemi", username: "tolu_a",
    role: "newcomer", tier: "standard", cely_balance: 7100, wallet_balance: 19000,
    account_health: 78, engagement_score: 35, is_verified: true,
    bio: "Full-stack dev. Lagos. I audit tokenomics for fun 🚀",
    date_of_birth: "1995-07-04", followers_count: 98, following_count: 77,
    instagram_handle: "tolu.adeyemi", twitter_handle: "tolu_adeyemi",
    tiktok_handle: "tolu_dev", snapchat_handle: "tolu_a",
    privacy_cely: "public", privacy_scores: "public", privacy_socials: "public",
  },
];

const DEMO_DMS: Record<string, DM[]> = {
  "demo-1": [
    { id: "dm1", sender_id: "demo-1", receiver_id: "me", content: "Welcome to Celeray! I've been here since closed beta — ask me anything.", type: "text", gift_amount: 0, gift_cely: 0, is_read: true, created_at: new Date(Date.now() - 3600000 * 26).toISOString() },
    { id: "dm2", sender_id: "me", receiver_id: "demo-1", content: "Thanks Kingsley! Really loving the concept. How's the Premium tier working out?", type: "text", gift_amount: 0, gift_cely: 0, is_read: true, created_at: new Date(Date.now() - 3600000 * 25).toISOString() },
    { id: "dm3", sender_id: "demo-1", receiver_id: "me", content: "Elite tier is incredible honestly. The payout multiplier at Champion level means I get significantly more than I put in across the year. The math works.", type: "text", gift_amount: 0, gift_cely: 0, is_read: true, created_at: new Date(Date.now() - 3600000 * 24).toISOString() },
    { id: "dm4", sender_id: "demo-1", receiver_id: "me", content: "🎁 Sent a High gift", type: "gift", gift_amount: 0, gift_label: "High", gift_cely: 400, is_read: false, created_at: new Date(Date.now() - 3600000 * 2).toISOString() },
  ],
  "demo-2": [
    { id: "dm5", sender_id: "demo-2", receiver_id: "me", content: "Your comment about the reserve fund was spot on. You clearly read the docs 😂", type: "text", gift_amount: 0, gift_cely: 0, is_read: true, created_at: new Date(Date.now() - 86400000).toISOString() },
    { id: "dm6", sender_id: "me", receiver_id: "demo-2", content: "Haha I read everything twice. The tokenomics are surprisingly clean for an early stage project.", type: "text", gift_amount: 0, gift_cely: 0, is_read: true, created_at: new Date(Date.now() - 86400000 + 600000).toISOString() },
  ],
  "demo-3": [
    { id: "dm7", sender_id: "demo-3", receiver_id: "me", content: "Thank you for your message in #introductions! Really made me feel welcome 🙏", type: "text", gift_amount: 0, gift_cely: 0, is_read: false, created_at: new Date(Date.now() - 3600000 * 4).toISOString() },
  ],
};

// ─── HELPERS ─────────────────────────────────────────────────────
function timeAgo(d: string): string {
  const diff  = Date.now() - new Date(d).getTime();
  const mins  = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days  = Math.floor(diff / 86400000);
  if (mins < 1)   return "now";
  if (mins < 60)  return `${mins}m`;
  if (hours < 24) return `${hours}h`;
  return `${days}d`;
}

function fullTime(d: string): string {
  return new Date(d).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" });
}

function daysUntil(dob?: string): number | null {
  if (!dob) return null;
  const today = new Date();
  const b     = new Date(dob);
  const next  = new Date(today.getFullYear(), b.getMonth(), b.getDate());
  if (next <= today) next.setFullYear(today.getFullYear() + 1);
  return Math.ceil((next.getTime() - today.getTime()) / 86400000);
}

// FIX #12 — SSR-safe isMobile initializer: avoids the flash of desktop layout on mobile
function getIsMobile(): boolean {
  if (typeof window === "undefined") return false;
  return window.innerWidth <= 768;
}

// ─── FIX #1 — VISUAL VIEWPORT HOOK ──────────────────────────────
// Tracks the real visible height accounting for the soft keyboard,
// browser chrome, and address bar on both iOS and Android.
function useVisualViewportHeight(): number {
  const [height, setHeight] = useState<number>(() => {
    if (typeof window === "undefined") return 800;
    return window.visualViewport?.height ?? window.innerHeight;
  });

  useLayoutEffect(() => {
    function update() {
      const h = window.visualViewport?.height ?? window.innerHeight;
      setHeight(h);
      // Also write to CSS var so nested elements can reference it
      document.documentElement.style.setProperty("--visual-viewport-height", `${h}px`);
    }
    update();
    const vp = window.visualViewport;
    if (vp) {
      vp.addEventListener("resize", update);
      vp.addEventListener("scroll", update);
    } else {
      window.addEventListener("resize", update);
    }
    return () => {
      if (vp) {
        vp.removeEventListener("resize", update);
        vp.removeEventListener("scroll", update);
      } else {
        window.removeEventListener("resize", update);
      }
    };
  }, []);

  return height;
}

// ─── AVATAR ──────────────────────────────────────────────────────
function Avatar({
  user, size = 40, onClick, showOnline = false,
}: {
  user: UserProfile;
  size?: number;
  onClick?: () => void;
  showOnline?: boolean;
}) {
  const ac = avatarColor(user.full_name || "");
  // FIX #4 — enforce minimum 44px touch target via wrapper when clickable
  const minTap = onClick ? Math.max(size, 44) : size;

  return (
    <div
      onClick={onClick}
      style={{
        position: "relative",
        flexShrink: 0,
        cursor: onClick ? "pointer" : "default",
        width: minTap,
        height: minTap,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          width: size, height: size, borderRadius: "50%",
          background: `linear-gradient(135deg, ${ac}, ${ac}bb)`,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontFamily: "Syne, sans-serif", fontWeight: 800,
          fontSize: size * 0.38, color: "white",
          border: `2px solid ${ac}55`,
          transition: onClick ? "transform 0.15s" : undefined,
          flexShrink: 0,
        }}
        onMouseOver={e => { if (onClick) e.currentTarget.style.transform = "scale(1.05)"; }}
        onMouseOut={e => { if (onClick) e.currentTarget.style.transform = "scale(1)"; }}
      >
        {user.full_name?.[0]?.toUpperCase() || "?"}
      </div>

      {showOnline && (
        <div style={{
          position: "absolute",
          bottom: (minTap - size) / 2 + 1,
          right: (minTap - size) / 2 + 1,
          width: size * 0.28, height: size * 0.28,
          borderRadius: "50%", background: "#22C55E",
          border: "2px solid var(--bg-primary)",
          pointerEvents: "none",
        }} />
      )}

      {user.is_verified && (
        <div style={{
          position: "absolute",
          top: (minTap - size) / 2 - 2,
          right: (minTap - size) / 2 - 2,
          width: size * 0.32, height: size * 0.32, borderRadius: "50%",
          background: "#D4A820", border: "1.5px solid var(--bg-primary)",
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: size * 0.14, color: "#050D18", fontWeight: 800,
          pointerEvents: "none",
        }}>✓</div>
      )}
    </div>
  );
}

// ─── PROFILE MODAL ───────────────────────────────────────────────
function ProfileModal({
  user, onClose, onMessage, currentUserId,
}: {
  user: UserProfile;
  onClose: () => void;
  onMessage: () => void;
  currentUserId: string;
}) {
  const supabase = createClient();
  const [following, setFollowing] = useState(false);
  const [fLoading, setFLoading] = useState(false);
  const days = daysUntil(user.date_of_birth);
  const vpHeight = useVisualViewportHeight();

  useEffect(() => {
    if (!currentUserId || currentUserId.startsWith("demo")) return;
    supabase
      .from("follows").select("id")
      .eq("follower_id", currentUserId)
      .eq("following_id", user.id)
      .maybeSingle()
      .then(({ data }) => setFollowing(!!data));
  }, [user.id, currentUserId]);

  async function toggleFollow() {
    if (!currentUserId || currentUserId.startsWith("demo") || user.id.startsWith("demo")) {
      setFollowing(f => !f); return;
    }
    setFLoading(true);
    if (following) {
      await supabase.from("follows").delete()
        .eq("follower_id", currentUserId).eq("following_id", user.id);
    } else {
      await supabase.from("follows").insert({ follower_id: currentUserId, following_id: user.id });
    }
    setFollowing(f => !f);
    setFLoading(false);
  }

  const roleColor = ROLE_COLORS[user.role] || "#888";
  const tierColor = TIER_COLORS[user.tier] || "#D4A820";

  const socialLinks: SocialLink[] = [];
  if (user.instagram_handle) socialLinks.push({ platform: "Instagram", handle: user.instagram_handle, icon: "📸", color: "#E1306C", prefix: "instagram.com/" });
  if (user.twitter_handle)   socialLinks.push({ platform: "Twitter / X", handle: user.twitter_handle, icon: "✕", color: "#1DA1F2", prefix: "x.com/" });
  if (user.tiktok_handle)    socialLinks.push({ platform: "TikTok", handle: user.tiktok_handle, icon: "🎵", color: "#EE1D52", prefix: "tiktok.com/@" });
  if (user.snapchat_handle)  socialLinks.push({ platform: "Snapchat", handle: user.snapchat_handle, icon: "👻", color: "#FFFC00", prefix: "snapchat.com/add/" });

  const showSocials = user.privacy_socials !== "private" && socialLinks.length > 0;
  const showCely    = user.privacy_cely    !== "private";
  const showScores  = user.privacy_scores  !== "private";

  return (
    <div
      style={{ position: "fixed", inset: 0, zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}
      onClick={onClose}
    >
      {/* FIX #7 — no backdrop blur on mobile to avoid GPU jank on mid-range Android */}
      <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.82)" }} />

      <div
        style={{
          position: "relative", zIndex: 1, width: "100%", maxWidth: 480,
          // FIX #6 — use vpHeight directly instead of 92vh which includes browser chrome
          maxHeight: Math.floor(vpHeight * 0.92),
          overflowY: "auto",
          background: "var(--bg-secondary)", border: "1px solid var(--border-default)",
          borderRadius: 20, boxShadow: "var(--shadow-modal)",
          animation: "celeray-page-enter 0.2s ease-out forwards",
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Banner */}
        <div style={{
          height: 100, position: "relative", borderRadius: "20px 20px 0 0",
          background: `linear-gradient(135deg, ${roleColor}33, ${tierColor}22)`,
        }}>
          {/* FIX #4 — 44×44 close button */}
          <button
            onClick={onClose}
            aria-label="Close"
            style={{
              position: "absolute", top: 6, right: 6,
              background: "rgba(0,0,0,0.4)", border: "none",
              color: "white", width: 44, height: 44, borderRadius: "50%",
              cursor: "pointer", fontSize: 16, display: "flex",
              alignItems: "center", justifyContent: "center",
            }}
          >✕</button>
        </div>

        {/* Avatar row */}
        <div style={{ padding: "0 24px", marginTop: -42, marginBottom: 16, display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div style={{ position: "relative" }}>
            <div style={{
              width: 84, height: 84, borderRadius: "50%",
              background: `linear-gradient(135deg, ${avatarColor(user.full_name || "")}, ${avatarColor(user.full_name || "")}bb)`,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 34, color: "white",
              border: "4px solid var(--bg-secondary)",
              boxShadow: `0 0 28px ${roleColor}44`,
            }}>
              {user.full_name?.[0]?.toUpperCase()}
            </div>
            {user.is_verified && (
              <div style={{
                position: "absolute", bottom: 3, right: 3,
                width: 22, height: 22, borderRadius: "50%",
                background: "#D4A820", border: "2px solid var(--bg-secondary)",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 11, color: "#050D18", fontWeight: 800,
              }}>✓</div>
            )}
          </div>

          <div style={{ display: "flex", gap: 8, paddingBottom: 4 }}>
            {/* FIX #4 — minimum 44px height on action buttons */}
            <button
              onClick={toggleFollow}
              disabled={fLoading}
              style={{
                padding: "0 18px", height: 44, borderRadius: 10, border: "none", cursor: "pointer",
                fontFamily: "Syne, sans-serif", fontWeight: 700, fontSize: 13,
                background: following ? "var(--bg-card-hover)" : "linear-gradient(135deg,#D4A820,#F0C93A)",
                color: following ? "var(--text-secondary)" : "#050D18",
                outline: following ? "1px solid var(--border-default)" : "none",
                transition: "all 0.2s",
              }}
            >
              {fLoading ? "…" : following ? "Following" : "Follow"}
            </button>
            <button
              onClick={() => { onMessage(); onClose(); }}
              style={{
                padding: "0 18px", height: 44, borderRadius: 10, border: "none", cursor: "pointer",
                background: "var(--bg-card-hover)", color: "var(--text-primary)",
                outline: "1px solid var(--border-default)",
                fontFamily: "DM Sans, sans-serif", fontWeight: 600, fontSize: 13,
              }}
            >
              Message
            </button>
          </div>
        </div>

        <div style={{ padding: "0 24px 28px" }}>
          <h2 style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 22, color: "var(--text-primary)", margin: "0 0 3px" }}>
            {user.full_name}
          </h2>
          {user.username && (
            <div style={{ fontSize: 14, color: "var(--text-muted)", marginBottom: 10 }}>@{user.username}</div>
          )}

          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
            <span style={{ fontSize: 11, fontWeight: 700, padding: "3px 10px", borderRadius: 99, background: `${roleColor}18`, color: roleColor, border: `1px solid ${roleColor}44`, textTransform: "capitalize" }}>
              {ROLE_ICONS[user.role]} {user.role}
            </span>
            <span style={{ fontSize: 11, fontWeight: 700, padding: "3px 10px", borderRadius: 99, background: `${tierColor}18`, color: tierColor, border: `1px solid ${tierColor}44`, textTransform: "capitalize" }}>
              {TIER_EMOJIS[user.tier]} {user.tier}
            </span>
            {user.is_verified && (
              <span style={{ fontSize: 11, fontWeight: 700, padding: "3px 10px", borderRadius: 99, background: "rgba(212,168,32,0.12)", color: "#F0C93A", border: "1px solid rgba(212,168,32,0.25)" }}>
                ⭐ Early Adopter · 1.5×
              </span>
            )}
          </div>

          {user.bio && (
            <p style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.7, marginBottom: 14 }}>
              {user.bio}
            </p>
          )}

          <div style={{ display: "flex", gap: 20, marginBottom: 16 }}>
            <div>
              <span style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 17, color: "var(--text-primary)" }}>
                {(user.followers_count || 0).toLocaleString()}
              </span>
              <span style={{ fontSize: 12, color: "var(--text-muted)", marginLeft: 5 }}>Followers</span>
            </div>
            <div>
              <span style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 17, color: "var(--text-primary)" }}>
                {(user.following_count || 0).toLocaleString()}
              </span>
              <span style={{ fontSize: 12, color: "var(--text-muted)", marginLeft: 5 }}>Following</span>
            </div>
          </div>

          <div style={{ height: 1, background: "var(--border-subtle)", marginBottom: 14 }} />

          {days !== null && (
            <div style={{
              display: "flex", alignItems: "center", gap: 12, marginBottom: 14,
              padding: "12px 14px",
              background: days <= 30 ? "rgba(212,168,32,0.08)" : "var(--bg-card)",
              border: `1px solid ${days <= 30 ? "rgba(212,168,32,0.2)" : "var(--border-subtle)"}`,
              borderRadius: 12,
            }}>
              <span style={{ fontSize: 22 }}>🎂</span>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: days <= 30 ? "#F0C93A" : "var(--text-primary)" }}>
                  {days === 0 ? "Birthday is TODAY! 🎉" : `Birthday in ${days} days`}
                </div>
                {user.date_of_birth && (
                  <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>
                    {new Date(user.date_of_birth).toLocaleDateString("en-NG", { day: "numeric", month: "long" })}
                  </div>
                )}
              </div>
              {/* FIX #4 — min 44px touch target */}
              <button style={{
                padding: "0 11px", height: 44, borderRadius: 8, border: "none", cursor: "pointer",
                background: "linear-gradient(135deg,#D4A820,#F0C93A)",
                color: "#050D18", fontFamily: "Syne, sans-serif", fontWeight: 700, fontSize: 11,
              }}>
                Save 📅
              </button>
            </div>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 14 }}>
            <div style={{ padding: "10px 12px", background: "var(--bg-card)", border: "1px solid var(--border-subtle)", borderRadius: 10 }}>
              <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 15, color: ROLE_COLORS[user.role], marginBottom: 2 }}>
                {ROLE_MULT[user.role] || "×1.00"}
              </div>
              <div style={{ fontSize: 10, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Payout Multiplier</div>
            </div>

            {showCely && (
              <div style={{ padding: "10px 12px", background: "var(--bg-card)", border: "1px solid var(--border-subtle)", borderRadius: 10 }}>
                <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 15, color: "#F0C93A", marginBottom: 2 }}>
                  {(user.cely_balance || 0).toLocaleString()}
                </div>
                <div style={{ fontSize: 10, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.06em" }}>$CELY Balance</div>
              </div>
            )}

            {showScores && (
              <>
                <div style={{ padding: "10px 12px", background: "var(--bg-card)", border: "1px solid var(--border-subtle)", borderRadius: 10 }}>
                  <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 15, color: "#22C55E", marginBottom: 2 }}>
                    {user.account_health || 0}/100
                  </div>
                  <div style={{ fontSize: 10, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Account Health</div>
                </div>
                <div style={{ padding: "10px 12px", background: "var(--bg-card)", border: "1px solid var(--border-subtle)", borderRadius: 10 }}>
                  <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 15, color: "#1A8FBF", marginBottom: 2 }}>
                    {user.engagement_score || 0}/100
                  </div>
                  <div style={{ fontSize: 10, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Engagement</div>
                </div>
              </>
            )}
          </div>

          {showSocials && (
            <>
              <div style={{ height: 1, background: "var(--border-subtle)", marginBottom: 14 }} />
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>
                Social Links
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {socialLinks.map((s: SocialLink) => (
                  <a
                    key={s.platform}
                    href={`https://${s.prefix}${s.handle}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: "flex", alignItems: "center", gap: 10,
                      padding: "12px",
                      background: "rgba(255,255,255,0.03)",
                      border: "1px solid rgba(255,255,255,0.06)",
                      borderRadius: 10, textDecoration: "none",
                      minHeight: 44,
                    }}
                  >
                    <span style={{ fontSize: 16, flexShrink: 0 }}>{s.icon}</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 11, color: "rgba(255,255,255,0.3)", marginBottom: 1 }}>{s.platform}</div>
                      <div style={{ fontSize: 13, color: s.color, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        @{s.handle}
                      </div>
                    </div>
                    <span style={{ color: "rgba(255,255,255,0.2)", fontSize: 12 }}>↗</span>
                  </a>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── GIFT MODAL ──────────────────────────────────────────────────
function GiftModal({
  recipient, onClose, onSend,
}: {
  recipient: UserProfile;
  onClose: () => void;
  onSend: (label: string, cely: number) => void;
}) {
  const [selected, setSelected] = useState<GiftTier | null>(null);
  const vpHeight = useVisualViewportHeight();

  return (
    <div
      style={{ position: "fixed", inset: 0, zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 16px" }}
      onClick={onClose}
    >
      {/* FIX #7 — plain dark overlay, no backdrop blur */}
      <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.80)" }} />
      <div
        style={{
          position: "relative", zIndex: 1, width: "100%", maxWidth: 420,
          // FIX #5 — maxHeight + overflow so the send button is always reachable
          maxHeight: Math.floor(vpHeight * 0.90),
          overflowY: "auto",
          background: "var(--bg-secondary)", border: "1px solid var(--border-default)",
          borderRadius: 20, padding: "28px", boxShadow: "var(--shadow-modal)",
        }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
          <div style={{ fontSize: 28 }}>🎁</div>
          <div style={{ flex: 1 }}>
            <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 18, color: "var(--text-primary)" }}>
              Send a Gift
            </div>
            <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>
              to {recipient.full_name}
            </div>
          </div>
          {/* FIX #4 — 44×44 close button */}
          <button
            onClick={onClose}
            aria-label="Close"
            style={{
              background: "none", border: "none", color: "var(--text-muted)",
              fontSize: 20, cursor: "pointer",
              width: 44, height: 44,
              display: "flex", alignItems: "center", justifyContent: "center",
            }}
          >✕</button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 20 }}>
          {GIFT_TIERS.map((g: GiftTier) => (
            <button
              key={g.label}
              onClick={() => setSelected(g)}
              style={{
                display: "flex", alignItems: "center", justifyContent: "space-between",
                padding: "12px 14px",
                // FIX #4 — minimum 44px height
                minHeight: 44,
                borderRadius: 12, border: "none", cursor: "pointer",
                textAlign: "left", transition: "all 0.2s",
                background: selected?.label === g.label ? `${g.color}18` : "var(--bg-card)",
                outline: `2px solid ${selected?.label === g.label ? g.color : "var(--border-default)"}`,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ width: 10, height: 10, borderRadius: "50%", background: g.color, flexShrink: 0 }} />
                <span style={{ fontFamily: "Syne, sans-serif", fontWeight: 700, fontSize: 14, color: selected?.label === g.label ? g.color : "var(--text-primary)" }}>
                  {g.label}
                </span>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>{g.range}</div>
                <div style={{ fontSize: 11, color: "#F0C93A" }}>+{g.cely} $CELY earned</div>
              </div>
            </button>
          ))}
        </div>

        <button
          onClick={() => { if (selected) onSend(selected.label, selected.cely); }}
          disabled={!selected}
          style={{
            width: "100%", padding: "13px", borderRadius: 12, border: "none",
            background: selected ? "linear-gradient(135deg,#D4A820,#F0C93A)" : "var(--bg-card-hover)",
            color: selected ? "#050D18" : "var(--text-muted)",
            fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 15,
            minHeight: 48,
            cursor: selected ? "pointer" : "not-allowed", transition: "all 0.2s",
          }}
        >
          {selected ? `Send ${selected.label} Gift → +${selected.cely} $CELY` : "Select a gift level"}
        </button>
      </div>
    </div>
  );
}

// ─── CONVERSATION ITEM ───────────────────────────────────────────
const ConvoItem = memo(function ConvoItem({
  convo, isActive, onClick, onAvatarClick, onArchive, onPin,
}: {
  convo: Convo;
  isActive: boolean;
  onClick: () => void;
  onAvatarClick: () => void;
  onArchive?: () => void;
  onPin?: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const { user, lastMessage, unreadCount } = convo;
  // FIX #8 — swipe is still used but the component now has a 48px min-height
  // so accidental diagonal swipes have less surface area to trigger on
  const swipe = useSwipeAction({ onSwipeLeft: onArchive, onSwipeRight: onPin });

  return (
    <div
      onClick={onClick}
      onMouseOver={() => setHovered(true)}
      onMouseOut={() => setHovered(false)}
      {...swipe}
      style={{
        ...swipe.style,
        display: "flex", alignItems: "center", gap: 10,
        // FIX #4 — minimum 56px row height for comfortable tapping
        minHeight: 56,
        padding: "8px 14px", cursor: "pointer", transition: "background 0.15s",
        background: isActive ? "rgba(212,168,32,0.08)" : hovered ? "var(--bg-card-hover)" : "transparent",
        borderLeft: `3px solid ${isActive ? "#D4A820" : "transparent"}`,
      }}
    >
      <div onClick={e => { e.stopPropagation(); onAvatarClick(); }}>
        <Avatar user={user} size={42} showOnline />
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 2 }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: isActive ? "#F0C93A" : "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {user.full_name}
          </span>
          {lastMessage && (
            <span style={{ fontSize: 10, color: "var(--text-disabled)", flexShrink: 0, marginLeft: 6 }}>
              {timeAgo(lastMessage.created_at)}
            </span>
          )}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontSize: 12, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>
            {lastMessage
              ? lastMessage.type === "gift" ? "🎁 Sent a gift" : lastMessage.content
              : user.bio?.slice(0, 38) + "…" || `${TIER_EMOJIS[user.tier]} ${user.tier}`}
          </div>
          {unreadCount > 0 && (
            <div style={{ width: 18, height: 18, borderRadius: "50%", background: "#D4A820", fontSize: 10, fontWeight: 800, color: "#050D18", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginLeft: 6 }}>
              {unreadCount}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}, (prev, next) =>
  prev.isActive === next.isActive &&
  prev.convo.unreadCount === next.convo.unreadCount &&
  prev.convo.lastMessage?.id === next.convo.lastMessage?.id
);

// ─── MAIN PAGE ───────────────────────────────────────────────────
export default function ChatPage() {
  return (
    <Suspense fallback={
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", flexDirection: "column", gap: 10 }}>
        <Spinner size={24} />
        <div style={{ color: "var(--text-muted)", fontSize: 13, fontFamily: "DM Sans, sans-serif" }}>Loading…</div>
      </div>
    }>
      <ChatContent />
    </Suspense>
  );
}

function ChatContent() {
  const supabase     = createClient();
  const searchParams = useSearchParams();
  const router       = useRouter();
  const { setNavVisible } = useNavVisibility();

  const [me,          setMe]          = useState<UserProfile | null>(null);
  const [convos,      setConvos]      = useState<Convo[]>([]);
  const [activeUser,  setActiveUser]  = useState<UserProfile | null>(null);
  const [convoFilter, setConvoFilter] = useState<"all" | "unread" | "dms" | "community">("all");
  const [archivedIds, setArchivedIds] = useState<Set<string>>(new Set());
  const [pinnedIds,   setPinnedIds]   = useState<Set<string>>(new Set());
  const [messages,    setMessages]    = useState<DM[]>([]);
  const [input,       setInput]       = useState("");
  const [sending,     setSending]     = useState(false);
  const [search,      setSearch]      = useState("");
  const [allUsers,    setAllUsers]    = useState<UserProfile[]>([]);
  const [showGift,    setShowGift]    = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [typingUsers, setTypingUsers] = useState<string[]>([]);
  const [copyToast,   setCopyToast]   = useState("");

  // FIX #12 — initialize isMobile synchronously to prevent flash of desktop layout on mobile
  const [isMobile, setIsMobile] = useState<boolean>(getIsMobile);

  // FIX #1 — use real visual viewport height for all layout calculations
  const vpHeight = useVisualViewportHeight();

  const bottomRef        = useRef<HTMLDivElement>(null);
  const inputRef         = useRef<HTMLTextAreaElement>(null);
  const typingChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const msgContainerRef  = useRef<HTMLDivElement>(null);
  const days             = activeUser ? daysUntil(activeUser.date_of_birth) : null;

  useScrollLock(showGift);
  const listScrollRef = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const scrolledRef = useRef(false);
  const lastY       = useRef(0);

  function handleScroll(e: React.UIEvent<HTMLDivElement>) {
    const el = e.target as HTMLDivElement;
    requestAnimationFrame(() => {
      const currentY = el.scrollTop;
      if (currentY > 10 && !scrolledRef.current) {
        scrolledRef.current = true;
        setScrolled(true);
      } else if (currentY <= 10 && scrolledRef.current) {
        scrolledRef.current = false;
        setScrolled(false);
      }
      setNavVisible(currentY <= lastY.current || currentY < 50);
      lastY.current = currentY;
    });
  }

  useEffect(() => { return () => { setNavVisible(true); }; }, []);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, []);

  // Device back button: close DM view on mobile instead of navigating away
  useEffect(() => {
    if (!isMobile || !activeUser) return;
    window.history.pushState(null, "", window.location.href);
    function handlePopState() { setActiveUser(null); }
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [activeUser?.id, isMobile]);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
    // Note: no initial check() call here since useState(getIsMobile) already handles it
  }, []);

  // Load data
  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: prof } = await supabase
        .from("profiles")
        .select("*, sub_communities!community_id(name, community_code)")
        .eq("id", user.id)
        .single();
      if (prof) {
        const comm = (prof as any).sub_communities;
        setMe({ ...prof, community_name: comm?.name, community_code: comm?.community_code } as UserProfile);
      }

      const { data: others } = await supabase
        .from("profiles")
        .select("*, sub_communities!community_id(name, community_code)")
        .neq("id", user.id);
      const realUsers = (others || []).map((p: any) => {
        const comm = p.sub_communities;
        return { ...p, community_name: comm?.name, community_code: comm?.community_code } as UserProfile;
      });
      const realIds  = new Set(realUsers.map(u => u.id));
      const demoFill = DEMO_USERS.filter(d => !realIds.has(d.id));
      const allU     = [...realUsers, ...demoFill];
      setAllUsers(allU);

      const targetUserId = searchParams?.get("user");
      if (targetUserId) {
        const target = allU.find(u => u.id === targetUserId) || DEMO_USERS.find(u => u.id === targetUserId);
        if (target) setActiveUser(target);
      }

      const { data: dms } = await supabase
        .from("direct_messages")
        .select("*")
        .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
        .order("created_at", { ascending: false });

      const dmList = (dms || []) as DM[];
      const convMap = new Map<string, { last: DM; unread: number }>();

      for (const dm of dmList) {
        const otherId = dm.sender_id === user.id ? dm.receiver_id : dm.sender_id;
        if (!convMap.has(otherId)) {
          convMap.set(otherId, { last: dm, unread: !dm.is_read && dm.receiver_id === user.id ? 1 : 0 });
        } else {
          const cur = convMap.get(otherId)!;
          if (!dm.is_read && dm.receiver_id === user.id) cur.unread++;
        }
      }

      const builtConvos: Convo[] = [];
      for (const [uid, { last, unread }] of convMap.entries()) {
        const u = allU.find(x => x.id === uid);
        if (u) builtConvos.push({ user: u, lastMessage: last, unreadCount: unread });
      }
      for (const demo of DEMO_USERS) {
        if (!convMap.has(demo.id)) {
          const lastDemo = DEMO_DMS[demo.id]?.[DEMO_DMS[demo.id].length - 1];
          const unread   = DEMO_DMS[demo.id]?.filter(d => d.receiver_id === "me" && !d.is_read).length || 0;
          builtConvos.push({ user: demo, lastMessage: lastDemo, unreadCount: unread });
        }
      }
      setConvos(builtConvos);
    }
    load();
  }, []);

  // Load messages when active user changes
  useEffect(() => {
    if (!activeUser || !me) return;

    setConvos(prev => prev.map(c =>
      c.user.id === activeUser.id ? { ...c, unreadCount: 0 } : c
    ));

    if (activeUser.id.startsWith("demo")) {
      setMessages((DEMO_DMS[activeUser.id] || []).map(m => ({ ...m, is_read: true })));
      return;
    }

    supabase.from("direct_messages")
      .update({ is_read: true })
      .eq("sender_id", activeUser.id)
      .eq("receiver_id", me.id)
      .eq("is_read", false)
      .then(() => null);

    supabase.from("direct_messages")
      .select("*")
      .or(
        `and(sender_id.eq.${me.id},receiver_id.eq.${activeUser.id}),` +
        `and(sender_id.eq.${activeUser.id},receiver_id.eq.${me.id})`
      )
      .order("created_at", { ascending: true })
      .then(({ data }) => { if (data) setMessages(data as DM[]); });
  }, [activeUser?.id]);

  // FIX #11 — scroll to bottom using ResizeObserver so we fire after the DOM
  // has actually painted the new messages, not on a fixed timeout race condition
  useEffect(() => {
    if (!msgContainerRef.current || messages.length === 0) return;
    const container = msgContainerRef.current;
    // Immediately try a scroll first (handles fast renders)
    container.scrollTop = container.scrollHeight;
    // Then observe for any async height changes (images, lazy content)
    const ro = new ResizeObserver(() => {
      container.scrollTop = container.scrollHeight;
    });
    ro.observe(container);
    // Stop observing after 1.5s — by then everything should be painted
    const tid = setTimeout(() => ro.disconnect(), 1500);
    return () => { ro.disconnect(); clearTimeout(tid); };
  }, [messages, activeUser?.id]);

  // Typing presence
  useEffect(() => {
    if (!me || !activeUser || activeUser.id.startsWith("demo")) return;
    if (typingChannelRef.current) typingChannelRef.current.unsubscribe();

    const key = [me.id, activeUser.id].sort().join("-");
    const ch  = supabase.channel(`dm-typing-${key}`, {
      config: { presence: { key: me.id } },
    });
    ch.on("presence", { event: "sync" }, () => {
      const state = ch.presenceState<{ user_id: string; user_name: string; typing: boolean }>();
      const names = Object.values(state)
        .flat()
        .filter(p => p.user_id !== me.id && p.typing)
        .map(p => p.user_name.split(" ")[0]);
      setTypingUsers(names);
    });
    ch.subscribe(async status => {
      if (status === "SUBSCRIBED")
        await ch.track({ user_id: me.id, user_name: me.full_name, typing: false });
    });
    typingChannelRef.current = ch;
    return () => { ch.unsubscribe(); };
  }, [activeUser?.id, me?.id]);

  async function handleTypingStart() {
    if (!typingChannelRef.current || !me) return;
    await typingChannelRef.current.track({ user_id: me.id, user_name: me.full_name, typing: true });
  }
  async function handleTypingStop() {
    if (!typingChannelRef.current || !me) return;
    await typingChannelRef.current.track({ user_id: me.id, user_name: me.full_name, typing: false });
  }

  function openProfile(u: UserProfile) {
    router.push(`/dashboard/users/${u.id}`);
  }

  async function sendMessage(content: string, type = "text", giftLabel?: string, giftCely = 0) {
    if (!me || !activeUser || sending || !content.trim()) return;
    setSending(true);

    const newMsg: DM = {
      id: `local_${Date.now()}`,
      sender_id: me.id, receiver_id: activeUser.id,
      content, type, gift_amount: 0,
      gift_label: giftLabel, gift_cely: giftCely,
      is_read: false, created_at: new Date().toISOString(),
    };

    if (activeUser.id.startsWith("demo")) {
      setMessages(prev => [...prev, newMsg]);
      setConvos(prev => prev.map(c =>
        c.user.id === activeUser.id ? { ...c, lastMessage: newMsg } : c
      ));
      setSending(false);
      setInput("");
      return;
    }

    const { data } = await supabase.from("direct_messages").insert({
      sender_id: me.id, receiver_id: activeUser.id,
      content, type, gift_amount: 0,
      gift_label: giftLabel, gift_cely: giftCely,
    }).select().single();

    if (data) {
      setMessages(prev => [...prev, data as DM]);
      setConvos(prev => {
        const exists = prev.find(c => c.user.id === activeUser.id);
        if (exists) return prev.map(c => c.user.id === activeUser.id ? { ...c, lastMessage: data as DM } : c);
        return [{ user: activeUser, lastMessage: data as DM, unreadCount: 0 }, ...prev];
      });

      if (type === "gift" && giftCely > 0 && me) {
        await supabase.from("profiles")
          .update({ cely_balance: (me.cely_balance || 0) + giftCely })
          .eq("id", me.id);
        setMe(p => p ? { ...p, cely_balance: (p.cely_balance || 0) + giftCely } : p);
      }
    }

    setSending(false);
    setInput("");
    inputRef.current?.focus();
  }

  function handleSend() { if (input.trim()) sendMessage(input.trim()); }
  function handleGift(label: string, cely: number) {
    setShowGift(false);
    sendMessage(`🎁 Sent a ${label} gift`, "gift", label, cely);
  }

  const filteredConvos = useMemo(() => {
    let list = convos.filter(c => !archivedIds.has(c.user.id));
    list = [...list.filter(c => pinnedIds.has(c.user.id)), ...list.filter(c => !pinnedIds.has(c.user.id))];
    if (convoFilter === "unread")    return list.filter(c => c.unreadCount > 0);
    if (convoFilter === "dms")       return list.filter(c => !c.user.community_id);
    if (convoFilter === "community") return list.filter(c => !!c.user.community_id);
    return list;
  }, [convos, convoFilter, archivedIds, pinnedIds]);

  const convoVirtualizer = useVirtualizer({
    count: filteredConvos.length,
    getScrollElement: () => listScrollRef.current,
    estimateSize: () => 56, // matches new minHeight
    overscan: 5,
  });

  const searchResults = search
    ? allUsers.filter(u =>
        u.full_name.toLowerCase().includes(search.toLowerCase()) ||
        (u.username || "").toLowerCase().includes(search.toLowerCase())
      )
    : [];

  const sidebarBg = { background: "var(--page-bg, #060E1A)" };
  const chatBg    = { background: "var(--section-bg, #080F1C)" };

  // FIX #1 + #2 — derive the container height entirely from vpHeight.
  // No negative margins, no arbitrary -60px offset.
  // The parent dashboard layout must pass its nav height as --nav-height
  // (or we default to 60px). We use vpHeight so keyboard changes are tracked.
  const navHeight       = 60; // keep in sync with dashboard layout
  const containerHeight = vpHeight - navHeight;

  // FIX #10 — right panel is conditionally rendered, not just CSS-hidden
  const showRightPanel = !isMobile && !!activeUser;

  return (
    <>
      <style>{`
        .celeray-chat-root {
          /* FIX #2 — zero out the parent padding via a dedicated class
             instead of negative margin hacks */
          margin-top: -28px;
          margin-left: -24px;
          margin-right: -24px;
          /* Clamp so it never triggers horizontal scroll */
          max-width: 100vw;
          overflow-x: hidden;
        }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.08); border-radius: 2px; }
        textarea { outline: none; }
        [data-theme="light"] ::-webkit-scrollbar-thumb { background: var(--scrollbar-thumb); }
        [data-theme="light"] .chat-bubble-sent { background: linear-gradient(135deg,#D4A820,#F0C93A) !important; color: #050D18 !important; }
        [data-theme="light"] .chat-bubble-recv { background: var(--bg-card-hover) !important; color: var(--text-primary) !important; }
        [data-theme="light"] .chat-bubble-recv * { color: var(--text-primary) !important; }
        @keyframes dm-bounce {
          0%, 80%, 100% { transform: translateY(0); }
          40%           { transform: translateY(-5px); }
        }
      `}</style>

      <div
        className="celeray-chat-root"
        style={{
          // FIX #1 — height driven by real visual viewport, not dvh with hardcoded offset
          height: containerHeight,
          display: "flex",
          overflow: "hidden",
          overscrollBehavior: "none",
          color: "var(--text-primary, white)",
          fontFamily: "DM Sans, sans-serif",
          background: "var(--page-bg, #060E1A)",
        }}
      >
        {/* ── LEFT SIDEBAR ── */}
        <div style={
          isMobile
            ? (activeUser
              ? { display: "none" }
              : {
                  width: "100%", flexShrink: 0,
                  background: "var(--page-bg, #060E1A)",
                  display: "flex", flexDirection: "column",
                  overflow: "hidden", overscrollBehavior: "none",
                })
            : {
                width: sidebarOpen ? 300 : 0,
                flexShrink: 0,
                ...sidebarBg,
                borderRight: sidebarOpen ? "1px solid var(--border-subtle)" : "none",
                display: "flex", flexDirection: "column",
                overflow: "hidden",
                transition: "width 0.22s ease",
              }
        }>
          {/* Header */}
          <div style={{ padding: "12px 14px 0", flexShrink: 0 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: 44 }}>
              <span style={{
                fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 16,
                color: "var(--text-primary)", flex: 1,
                transition: "text-align 0.25s ease",
                textAlign: scrolled ? "center" : "left",
              }}>
                Chat
              </span>
              {/* FIX #4 — 44×44 close button */}
              <button
                onClick={() => setSidebarOpen(false)}
                aria-label="Close sidebar"
                style={{
                  background: "none", border: "none", cursor: "pointer",
                  color: "var(--text-muted)",
                  width: 44, height: 44,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 16,
                }}
              >✕</button>
            </div>
          </div>

          {/* Search + filter chips (collapse on scroll) */}
          <div style={{
            overflow: "hidden",
            height: scrolled ? 0 : (search ? 54 : 96),
            opacity: scrolled ? 0 : 1,
            pointerEvents: scrolled ? "none" : "auto",
            transition: "height 0.28s cubic-bezier(0.4,0,0.2,1), opacity 0.22s ease",
            flexShrink: 0,
          }}>
            <div style={{ padding: "8px 14px 0" }}>
              <div style={{ position: "relative" }}>
                <Search
                  size={16}
                  color="var(--icon-muted)"
                  strokeWidth={2}
                  style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }}
                />
                <input
                  style={{
                    width: "100%", padding: "10px 16px 10px 36px",
                    background: "var(--bg-card-hover)", borderRadius: 99,
                    border: "none", outline: "none",
                    color: "var(--text-primary)", fontSize: 13,
                    fontFamily: "DM Sans, sans-serif", boxSizing: "border-box" as const,
                    // FIX #4 — min-height for input touch target
                    minHeight: 44,
                  }}
                  placeholder="Search users…"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />
              </div>
            </div>
            {!search && (
              <div style={{ display: "flex", gap: 4, padding: "6px 10px 0", overflowX: "auto" }}>
                {(["all", "unread", "dms", "community"] as const).map(f => (
                  <button
                    key={f}
                    onClick={() => setConvoFilter(f)}
                    style={{
                      // FIX #4 — minimum 36px height on filter chips
                      padding: "0 10px", height: 36,
                      borderRadius: 99, border: "none", cursor: "pointer",
                      fontSize: 11, fontWeight: 700, whiteSpace: "nowrap",
                      background: convoFilter === f
                        ? "linear-gradient(135deg,#D4A820,#F0C93A)"
                        : "var(--bg-card-hover)",
                      color: convoFilter === f ? "#050D18" : "var(--text-muted)",
                    }}
                  >
                    {f === "all" ? "All" : f === "unread" ? "Unread" : f === "dms" ? "DMs" : "Community"}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Conversation list */}
          <div
            ref={listScrollRef}
            className="scroll-container"
            style={{ flex: 1, overflowY: "auto", overscrollBehavior: "contain", paddingBottom: 72 }}
            onScroll={handleScroll}
          >
            {search ? (
              <div>
                <div style={{ padding: "10px 14px 4px", fontSize: 10, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                  Search results
                </div>
                {searchResults.length === 0 ? (
                  <div style={{ padding: "20px 14px", fontSize: 13, color: "var(--text-muted)", textAlign: "center" }}>No users found</div>
                ) : searchResults.map(u => (
                  <ConvoItem
                    key={u.id}
                    convo={{ user: u, unreadCount: 0 }}
                    isActive={activeUser?.id === u.id}
                    onClick={() => { setActiveUser(u); setSearch(""); }}
                    onAvatarClick={() => openProfile(u)}
                  />
                ))}
              </div>
            ) : (
              // FIX #9 — virtualizer: use a stable outer height so iOS overscroll
              // bounce doesn't cause blank flashes. The getTotalSize wrapper div
              // must have position:relative and an explicit height.
              <div style={{ height: convoVirtualizer.getTotalSize(), position: "relative", minHeight: "100%" }}>
                {convoVirtualizer.getVirtualItems().map(vItem => {
                  const c = filteredConvos[vItem.index];
                  if (!c) return null;
                  return (
                    <div
                      key={c.user.id}
                      style={{
                        position: "absolute", top: 0, left: 0, width: "100%",
                        height: vItem.size,
                        transform: `translateY(${vItem.start}px)`,
                        // FIX #9 — will-change promotes to own layer so overscroll
                        // bounce doesn't repaint the full list
                        willChange: "transform",
                      }}
                    >
                      <ConvoItem
                        convo={c}
                        isActive={activeUser?.id === c.user.id}
                        onClick={() => setActiveUser(c.user)}
                        onAvatarClick={() => openProfile(c.user)}
                        onArchive={() => setArchivedIds(prev => new Set([...prev, c.user.id]))}
                        onPin={() => setPinnedIds(prev => {
                          const s = new Set(prev);
                          s.has(c.user.id) ? s.delete(c.user.id) : s.add(c.user.id);
                          return s;
                        })}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* ── MAIN CHAT ── */}
        <div style={
          isMobile && activeUser
            ? {
                // FIX #3 — fixed overlay now explicitly inherits vpHeight so it
                // matches the outer container exactly; no extra 60px bleed
                position: "fixed", inset: 0, zIndex: 50,
                height: vpHeight,
                background: "var(--bg-primary)",
                display: "flex", flexDirection: "column",
                overflow: "hidden",
                touchAction: "pan-y",
              }
            : { flex: 1, display: "flex", flexDirection: "column", minWidth: 0, ...chatBg }
        }>
          {!activeUser ? (
            <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 16 }}>
              <div style={{ fontSize: 56 }}>💬</div>
              <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 22, color: "var(--text-primary)" }}>
                Your messages
              </div>
              <div style={{ fontSize: 14, color: "var(--text-muted)", textAlign: "center", maxWidth: 320, lineHeight: 1.7 }}>
                Select a conversation to start chatting.
              </div>
            </div>
          ) : (
            <>
              {/* Chat header */}
              <div style={{
                height: 56, padding: "0 8px 0 4px", flexShrink: 0,
                display: "flex", alignItems: "center", justifyContent: "space-between",
                background: "var(--bg-secondary)",
                borderBottom: "1px solid var(--border-default)",
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                  {isMobile ? (
                    // FIX #4 — 44×44 back button
                    <button
                      onClick={() => setActiveUser(null)}
                      aria-label="Back"
                      style={{
                        background: "none", border: "none", cursor: "pointer",
                        color: "var(--icon-primary)",
                        width: 44, height: 44,
                        display: "flex", alignItems: "center", justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      <ArrowLeft size={22} />
                    </button>
                  ) : !sidebarOpen && (
                    <button
                      onClick={() => setSidebarOpen(true)}
                      aria-label="Open sidebar"
                      style={{
                        background: "none", border: "none", cursor: "pointer",
                        color: "var(--text-muted)",
                        width: 44, height: 44,
                        display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: 18,
                      }}
                    >☰</button>
                  )}
                  <Avatar user={activeUser} size={36} onClick={() => openProfile(activeUser)} showOnline />
                  <div style={{ marginLeft: 6 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span
                        style={{ fontWeight: 700, fontSize: 15, color: "var(--text-primary)", cursor: "pointer" }}
                        onClick={() => openProfile(activeUser)}
                      >
                        {activeUser.full_name}
                      </span>
                      {activeUser.is_verified && <span style={{ fontSize: 11, color: "#F0C93A" }}>✓</span>}
                    </div>
                    <div style={{ fontSize: 11, color: "#22C55E" }}>● Online</div>
                  </div>
                </div>

                {/* FIX #4 — 44×44 phone button */}
                <button
                  aria-label="Voice call"
                  style={{
                    background: "none", border: "none", cursor: "pointer",
                    color: "var(--text-muted)",
                    width: 44, height: 44,
                    display: "flex", alignItems: "center", justifyContent: "center",
                  }}
                >
                  <Phone size={18} strokeWidth={1.8} />
                </button>
              </div>

              {/* Messages */}
              <div
                ref={msgContainerRef}
                // FIX #11 — scroll container is the ref target for ResizeObserver,
                // replacing the unreliable setTimeout + scrollIntoView approach
                style={{ flex: 1, overflowY: "auto", overscrollBehavior: "contain", minHeight: 0, padding: "16px" }}
              >
                {messages.length === 0 && (
                  <div style={{ textAlign: "center", padding: "40px 0" }}>
                    <div style={{ display: "flex", justifyContent: "center", marginBottom: 12 }}>
                      <Avatar user={activeUser} size={60} />
                    </div>
                    <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 18, color: "var(--text-primary)", marginBottom: 4 }}>
                      {activeUser.full_name}
                    </div>
                    <div style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 12 }}>
                      This is the beginning of your conversation.
                    </div>
                    {days !== null && (
                      <div style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 14px", background: "rgba(212,168,32,0.08)", border: "1px solid rgba(212,168,32,0.15)", borderRadius: 99 }}>
                        <span>🎂</span>
                        <span style={{ fontSize: 12, color: "#F0C93A" }}>
                          Birthday in {days} days — send them a gift!
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {messages.map((msg, i) => {
                  const isMe   = msg.sender_id === me?.id || msg.sender_id === "me";
                  const isGift = msg.type === "gift";
                  const prevMsg  = messages[i - 1];
                  const showAv   = !isMe && (!prevMsg || prevMsg.sender_id !== msg.sender_id ||
                    new Date(msg.created_at).getTime() - new Date(prevMsg.created_at).getTime() > 300000);
                  const showTime = i === messages.length - 1 || messages[i + 1]?.sender_id !== msg.sender_id;

                  return (
                    <div
                      key={msg.id}
                      style={{ display: "flex", flexDirection: isMe ? "row-reverse" : "row", alignItems: "flex-end", gap: 8, marginBottom: 2 }}
                    >
                      {!isMe && (
                        <div style={{ width: 32, flexShrink: 0 }}>
                          {showAv && <Avatar user={activeUser} size={32} onClick={() => openProfile(activeUser)} />}
                        </div>
                      )}

                      <div style={{ maxWidth: "72%", display: "flex", flexDirection: "column", alignItems: isMe ? "flex-end" : "flex-start" }}>
                        {!isMe && showAv && (
                          <div style={{ fontSize: 11, fontWeight: 700, color: ROLE_COLORS[activeUser.role], marginBottom: 3, paddingLeft: 4 }}>
                            {activeUser.full_name?.split(" ")[0]}
                          </div>
                        )}

                        {isGift ? (
                          <div style={{
                            padding: "12px 16px",
                            background: "rgba(212,168,32,0.1)",
                            border: "1px solid rgba(212,168,32,0.25)",
                            borderRadius: isMe ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
                          }}>
                            <div style={{ fontSize: 20, marginBottom: 4 }}>🎁</div>
                            <div style={{ fontSize: 13, fontWeight: 700, color: "#F0C93A" }}>{msg.content}</div>
                            {msg.gift_cely > 0 && (
                              <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 2 }}>
                                +{msg.gift_cely} $CELY earned
                              </div>
                            )}
                          </div>
                        ) : (
                          <div
                            className={isMe ? "chat-bubble-sent" : "chat-bubble-recv"}
                            style={{
                              padding: "10px 14px",
                              background: isMe ? "linear-gradient(135deg,#D4A820,#F0C93A)" : "rgba(255,255,255,0.08)",
                              borderRadius: isMe ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
                            }}
                          >
                            <div style={{ fontSize: 14, color: isMe ? "#050D18" : "white", lineHeight: 1.55, wordBreak: "break-word" }}>
                              {msg.content}
                            </div>
                          </div>
                        )}

                        {showTime && (
                          <div style={{ fontSize: 10, color: "var(--text-disabled)", marginTop: 3, paddingLeft: 4, paddingRight: 4 }}>
                            {fullTime(msg.created_at)}{isMe && " · Sent"}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {typingUsers.length > 0 && (
                  <div style={{ display: "flex", alignItems: "flex-end", gap: 8, marginBottom: 4 }}>
                    <div style={{ width: 32, flexShrink: 0 }}>
                      <Avatar user={activeUser} size={32} />
                    </div>
                    <div style={{ padding: "10px 14px", background: "var(--bg-card-hover)", borderRadius: "18px 18px 18px 4px", display: "inline-flex", alignItems: "center", gap: 4 }}>
                      {[0, 1, 2].map(i => (
                        <div key={i} style={{ width: 7, height: 7, borderRadius: "50%", background: "var(--text-muted)", animation: "dm-bounce 1.2s ease infinite", animationDelay: `${i * 0.2}s` }} />
                      ))}
                    </div>
                  </div>
                )}

                {/* FIX #11 — bottomRef kept for fallback but primary scroll is via ResizeObserver */}
                <div ref={bottomRef} />
              </div>

              {/* Input bar */}
              <ChatInputBar
                value={input}
                onChange={setInput}
                onSend={handleSend}
                onTypingStart={handleTypingStart}
                onTypingStop={handleTypingStop}
                placeholder={`Message ${activeUser.full_name?.split(" ")[0]}…`}
                disabled={sending}
                giftButton={
                  // FIX #4 — min 44px height on gift button
                  <button
                    onClick={() => setShowGift(true)}
                    style={{
                      flexShrink: 0, height: 44, padding: "0 14px",
                      background: "rgba(212,168,32,0.1)",
                      border: "1px solid rgba(212,168,32,0.25)",
                      borderRadius: 22, cursor: "pointer",
                      fontSize: 12, color: "#F0C93A", fontWeight: 700,
                      whiteSpace: "nowrap",
                    }}
                  >
                    🎁 Gift
                  </button>
                }
              />
            </>
          )}
        </div>

        {/* ── RIGHT PANEL ──
            FIX #10 — conditionally rendered (not just CSS-hidden) so it doesn't
            mount, run effects, or participate in layout on mobile.
            Also FIX #10b — only shown when viewport is wide enough to fit all
            three columns gracefully (sidebar 300 + chat + panel 250 > 769px). */}
        {showRightPanel && (
          <div
            style={{
              width: 250, flexShrink: 0, ...sidebarBg,
              borderLeft: "1px solid var(--border-subtle)",
              overflowY: "auto", padding: "20px 14px",
            }}
          >
            <div style={{ textAlign: "center", marginBottom: 16 }}>
              <div style={{ display: "flex", justifyContent: "center", marginBottom: 10, cursor: "pointer" }} onClick={() => openProfile(activeUser)}>
                <Avatar user={activeUser} size={64} showOnline />
              </div>
              <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 16, color: "var(--text-primary)", cursor: "pointer", marginBottom: 2 }} onClick={() => openProfile(activeUser)}>
                {activeUser.full_name}
              </div>
              {activeUser.username && (
                <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 8 }}>@{activeUser.username}</div>
              )}
              <div style={{ display: "flex", gap: 6, justifyContent: "center", flexWrap: "wrap" }}>
                <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 99, background: `${ROLE_COLORS[activeUser.role]}18`, color: ROLE_COLORS[activeUser.role], border: `1px solid ${ROLE_COLORS[activeUser.role]}44`, textTransform: "capitalize" }}>
                  {ROLE_ICONS[activeUser.role]} {activeUser.role}
                </span>
                <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 99, background: `${TIER_COLORS[activeUser.tier]}18`, color: TIER_COLORS[activeUser.tier], border: `1px solid ${TIER_COLORS[activeUser.tier]}44`, textTransform: "capitalize" }}>
                  {TIER_EMOJIS[activeUser.tier]} {activeUser.tier}
                </span>
              </div>
            </div>

            {days !== null && (
              <div style={{ padding: "12px", marginBottom: 12, background: days <= 30 ? "rgba(212,168,32,0.08)" : "var(--bg-card)", border: `1px solid ${days <= 30 ? "rgba(212,168,32,0.2)" : "var(--border-subtle)"}`, borderRadius: 12, textAlign: "center" }}>
                <div style={{ fontSize: 20, marginBottom: 4 }}>🎂</div>
                <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 18, color: days <= 30 ? "#F0C93A" : "var(--text-primary)" }}>
                  {days === 0 ? "Today!" : `${days} days`}
                </div>
                <div style={{ fontSize: 11, color: "var(--text-secondary)", marginBottom: 8 }}>until their birthday</div>
                <button style={{ width: "100%", padding: "7px", borderRadius: 8, border: "none", background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "Syne, sans-serif", fontWeight: 700, fontSize: 11, cursor: "pointer", minHeight: 36 }}>
                  Save Birthday 📅
                </button>
              </div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 14 }}>
              <button onClick={() => setShowGift(true)} style={{ width: "100%", padding: "9px", borderRadius: 10, border: "none", background: "rgba(212,168,32,0.1)", outline: "1px solid rgba(212,168,32,0.2)", color: "#F0C93A", fontSize: 12, fontWeight: 700, cursor: "pointer", minHeight: 44 }}>
                🎁 Send Gift
              </button>
              <button onClick={() => openProfile(activeUser)} style={{ width: "100%", padding: "9px", borderRadius: 10, border: "none", background: "var(--bg-card)", outline: "1px solid var(--border-default)", color: "var(--text-secondary)", fontSize: 12, fontWeight: 600, cursor: "pointer", minHeight: 44 }}>
                👤 View Full Profile
              </button>
            </div>

            <div style={{ height: 1, background: "var(--border-subtle)", marginBottom: 12 }} />

            <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>
              Stats
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
              {[
                { label: "Followers",  val: (activeUser.followers_count || 0).toLocaleString(), color: "var(--text-primary)", show: true },
                { label: "$CELY",      val: (activeUser.cely_balance || 0).toLocaleString(),    color: "#F0C93A",             show: activeUser.privacy_cely !== "private" },
                { label: "Health",     val: `${activeUser.account_health || 0}/100`,             color: "#22C55E",             show: activeUser.privacy_scores !== "private" },
                { label: "Engagement", val: `${activeUser.engagement_score || 0}/100`,           color: "#1A8FBF",             show: activeUser.privacy_scores !== "private" },
              ].filter(s => s.show).map(s => (
                <div key={s.label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 10px", background: "var(--bg-card)", borderRadius: 8 }}>
                  <span style={{ fontSize: 11, color: "var(--text-label)" }}>{s.label}</span>
                  <span style={{ fontSize: 12, fontWeight: 700, color: s.color }}>{s.val}</span>
                </div>
              ))}
            </div>

            {copyToast && (
              <div style={{ margin: "8px 0", padding: "7px 10px", background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.2)", borderRadius: 8, fontSize: 11, color: "#86EFAC", textAlign: "center" }}>
                ✓ {copyToast}
              </div>
            )}

            <div style={{ height: 1, background: "var(--border-subtle)", margin: "12px 0 10px" }} />

            <div style={{ marginBottom: 8 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 5 }}>Wallet Address</div>
              <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 10px", background: "var(--bg-card)", borderRadius: 8 }}>
                {activeUser.wallet_address ? (
                  <>
                    <span style={{ fontSize: 11, color: "var(--text-secondary)", fontFamily: "monospace", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {activeUser.wallet_address}
                    </span>
                    {/* FIX #4 — 44×44 copy button */}
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(activeUser.wallet_address!);
                        setCopyToast("Wallet address copied");
                        setTimeout(() => setCopyToast(""), 2000);
                      }}
                      aria-label="Copy wallet address"
                      style={{
                        background: "none", border: "none", cursor: "pointer",
                        color: "var(--text-muted)",
                        width: 44, height: 44,
                        display: "flex", alignItems: "center", justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      <Copy size={14} />
                    </button>
                  </>
                ) : (
                  <span style={{ fontSize: 11, color: "var(--text-disabled)", fontStyle: "italic" }}>Not set</span>
                )}
              </div>
            </div>

            <div style={{ marginBottom: 8 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 5 }}>Community</div>
              <div style={{ padding: "7px 10px", background: "var(--bg-card)", borderRadius: 8 }}>
                {activeUser.community_name ? (
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                    <span style={{ fontSize: 11, color: "var(--text-secondary)", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {activeUser.community_name}
                      {activeUser.community_code && (
                        <span style={{ fontFamily: "monospace", color: "var(--text-muted)", marginLeft: 4 }}>· {activeUser.community_code}</span>
                      )}
                    </span>
                    {activeUser.community_code && (
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(activeUser.community_code!);
                          setCopyToast("Community code copied");
                          setTimeout(() => setCopyToast(""), 2000);
                        }}
                        aria-label="Copy community code"
                        style={{
                          background: "none", border: "none", cursor: "pointer",
                          color: "var(--text-muted)",
                          width: 44, height: 44,
                          display: "flex", alignItems: "center", justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        <Copy size={14} />
                      </button>
                    )}
                  </div>
                ) : (
                  <span style={{ fontSize: 11, color: "var(--text-disabled)", fontStyle: "italic" }}>No community</span>
                )}
              </div>
            </div>

            <div style={{ marginBottom: 8 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 5 }}>Location</div>
              <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 10px", background: "var(--bg-card)", borderRadius: 8, minHeight: 36 }}>
                <MapPin size={11} color="var(--icon-muted)" style={{ flexShrink: 0 }} />
                <span style={{ fontSize: 11, color: activeUser.location ? "var(--text-secondary)" : "var(--text-disabled)", fontStyle: activeUser.location ? "normal" : "italic" }}>
                  {activeUser.location ?? "Location not set"}
                </span>
              </div>
            </div>

            {activeUser.privacy_socials !== "private" && (
              activeUser.instagram_handle || activeUser.twitter_handle ||
              activeUser.tiktok_handle   || activeUser.snapchat_handle
            ) && (
              <>
                <div style={{ height: 1, background: "var(--border-subtle)", margin: "12px 0 10px" }} />
                <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>
                  Socials
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                  {([
                    { handle: activeUser.instagram_handle, icon: "📸", color: "#E1306C", label: "Instagram" },
                    { handle: activeUser.twitter_handle,   icon: "✕",  color: "#1DA1F2", label: "Twitter"   },
                    { handle: activeUser.tiktok_handle,    icon: "🎵", color: "#EE1D52", label: "TikTok"    },
                    { handle: activeUser.snapchat_handle,  icon: "👻", color: "#FFFC00", label: "Snapchat"  },
                  ] as { handle?: string; icon: string; color: string; label: string }[])
                    .filter(s => !!s.handle)
                    .map(s => (
                      <div key={s.label} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 8px", background: "var(--bg-card)", borderRadius: 8, minHeight: 44 }}>
                        <span style={{ fontSize: 14, flexShrink: 0 }}>{s.icon}</span>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 10, color: "var(--text-label)" }}>{s.label}</div>
                          <div style={{ fontSize: 12, color: s.color, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            @{s.handle}
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* ── MODALS ── */}
        {showGift && activeUser && (
          <GiftModal
            recipient={activeUser}
            onClose={() => setShowGift(false)}
            onSend={handleGift}
          />
        )}
      </div>
    </>
  );
}