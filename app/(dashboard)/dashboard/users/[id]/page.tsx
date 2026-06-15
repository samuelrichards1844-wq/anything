"use client";

import { useEffect, useState, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  ArrowLeft, Cake, Calendar, Users, Star,
  ShieldOff, Flag, Download, ChevronRight, CheckCircle,
  MapPin, Copy, MessageCircle, Heart,
} from "lucide-react";
import Link from "next/link";
import TwoTonePage from "@/components/layout/TwoTonePage";
import BirthdayProgressBar from "@/components/BirthdayProgressBar";

// ─── TYPES ────────────────────────────────────────────────────────
type Profile = {
  id: string;
  full_name: string;
  username?: string;
  role: string;
  tier: string;
  account_health: number;
  engagement_score: number;
  is_verified: boolean;
  bio?: string;
  date_of_birth?: string;
  created_at: string;
  community_id?: string;
  wallet_balance: number;
  wallet_address?: string;
  location?: string;
  followers_count?: number;
  following_count?: number;
};

// ─── DEMO FALLBACKS (matches chat/page.tsx DEMO_USERS) ───────────
const DEMO_PROFILES: Record<string, Partial<Profile>> = {
  "demo-1": { id: "demo-1", full_name: "Kingsley Eze",   username: "kingsley_e",  role: "champion",    tier: "elite",    account_health: 94, engagement_score: 87, is_verified: true,  bio: "Crypto investor and community builder. Web3 since 2019.", date_of_birth: "1993-11-14", created_at: "2024-06-01T00:00:00Z", wallet_balance: 95000, followers_count: 312, following_count: 89 },
  "demo-2": { id: "demo-2", full_name: "Emeka Nwosu",    username: "emeka_n",     role: "reliable",    tier: "premium",  account_health: 88, engagement_score: 72, is_verified: true,  bio: "Software engineer at a Lagos fintech. Dad.", date_of_birth: "1990-06-22", created_at: "2024-07-01T00:00:00Z", wallet_balance: 62000, followers_count: 204, following_count: 61 },
  "demo-3": { id: "demo-3", full_name: "Adaeze Okonkwo", username: "adaeze_o",    role: "contributor", tier: "standard", account_health: 81, engagement_score: 55, is_verified: true,  bio: "HR professional. Abuja.", date_of_birth: "1996-03-08", created_at: "2024-08-01T00:00:00Z", wallet_balance: 28000, followers_count: 176, following_count: 143 },
  "demo-4": { id: "demo-4", full_name: "Fatima Bello",   username: "fatima_b",    role: "newcomer",    tier: "starter",  account_health: 72, engagement_score: 22, is_verified: false, bio: "Student at UniAbuja.", date_of_birth: "2001-09-30", created_at: "2024-09-01T00:00:00Z", wallet_balance: 8000,  followers_count: 43,  following_count: 112 },
  "demo-5": { id: "demo-5", full_name: "Tolu Adeyemi",   username: "tolu_a",      role: "newcomer",    tier: "standard", account_health: 78, engagement_score: 35, is_verified: true,  bio: "Full-stack dev. Lagos.", date_of_birth: "1995-07-04", created_at: "2024-10-01T00:00:00Z", wallet_balance: 19000, followers_count: 98,  following_count: 77 },
};

// ─── CONSTANTS ────────────────────────────────────────────────────
const ROLE_COLORS: Record<string, string> = {
  newcomer: "#888888", contributor: "#1A8FBF",
  reliable: "#22C55E", champion: "#D4A820", odogwu: "#8B5CF6",
};
const TIER_COLORS: Record<string, string> = {
  starter: "#1A8FBF", standard: "#D4A820", premium: "#8B5CF6", elite: "#EF4444",
};
const ROLES = ["newcomer", "contributor", "reliable", "champion", "odogwu"];

// ─── HELPERS ──────────────────────────────────────────────────────
function isBirthdayToday(dob?: string): boolean {
  if (!dob) return false;
  const now = new Date();
  const b = new Date(dob);
  return b.getMonth() === now.getMonth() && b.getDate() === now.getDate();
}

function monthsOld(created_at: string) {
  return Math.floor((Date.now() - new Date(created_at).getTime()) / (1000 * 60 * 60 * 24 * 30));
}

function fmtBirthday(dob?: string) {
  if (!dob) return null;
  return new Date(dob).toLocaleDateString("en-NG", { day: "numeric", month: "long" });
}

function fmtMemberSince(created_at: string) {
  return new Date(created_at).toLocaleDateString("en-NG", { month: "long", year: "numeric" });
}

function healthColor(score: number) {
  if (score >= 95) return "#D4A820";
  if (score >= 75) return "#22C55E";
  if (score >= 50) return "#F97316";
  return "#EF4444";
}

function calcRoleProgress(profile: Profile): number {
  const idx = ROLES.indexOf(profile.role);
  if (idx === ROLES.length - 1) return 100; // Odogwu — max
  const months = monthsOld(profile.created_at);
  const es = profile.engagement_score || 0;
  const ah = profile.account_health || 0;

  const nextCriteria: Record<string, (() => boolean)[]> = {
    newcomer: [
      () => months >= 3,
      () => !!profile.username,
      () => !!profile.bio,
      () => profile.is_verified,
    ],
    contributor: [
      () => months >= 6,
      () => es >= 40,
      () => !!profile.community_id,
      () => ah >= 70,
    ],
    reliable: [
      () => months >= 12,
      () => es >= 70,
      () => ah >= 80,
      () => false, // "Be at Reliable for 6+ months" — cannot verify from snapshot
    ],
    champion: [
      () => false, // "Be at Champion for 12+ months"
      () => ah >= 90,
      () => es >= 90,
      () => ah >= 95,
    ],
  };

  const criteria = nextCriteria[profile.role] || [];
  if (criteria.length === 0) return 100;
  const met = criteria.filter(c => c()).length;
  return Math.round((met / criteria.length) * 100);
}

// ─── CIRCULAR RING ────────────────────────────────────────────────
const CIRC = 2 * Math.PI * 38; // ≈ 238.76

function CircularRing({
  value, max = 100, color, animated,
}: {
  value: number; max?: number; color: string; animated: boolean;
}) {
  const pct    = Math.min(value, max) / max;
  const offset = animated ? CIRC * (1 - pct) : CIRC;
  return (
    <svg width={88} height={88} viewBox="0 0 88 88" style={{ transform: "rotate(-90deg)" }}>
      <circle cx="44" cy="44" r="38" fill="none" strokeWidth={6} style={{ stroke: "var(--border-subtle)" }} />
      <circle cx="44" cy="44" r="38" fill="none" stroke={color} strokeWidth={6} strokeLinecap="round"
        strokeDasharray={CIRC} strokeDashoffset={offset}
        style={{ transition: animated ? "stroke-dashoffset 1s ease" : "none" }} />
    </svg>
  );
}

// ─── SECTION LABEL ───────────────────────────────────────────────
function SectionLabel({ children }: { children: string }) {
  return (
    <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 12 }}>
      {children}
    </div>
  );
}

// ─── MAIN PAGE ───────────────────────────────────────────────────
export default function UserProfilePage() {
  const params  = useParams();
  const router  = useRouter();
  const supabase = createClient();

  const userId = Array.isArray(params.id) ? params.id[0] : params.id as string;

  const [profile, setProfile]       = useState<Profile | null>(null);
  const [community, setCommunity]   = useState<string | null>(null);
  const [commCode, setCommCode]     = useState<string | null>(null);
  const [copyToast, setCopyToast]   = useState("");
  const [loading, setLoading]       = useState(true);
  const [animated, setAnimated]     = useState(false);

  // Follow state
  const [myId,          setMyId]          = useState<string | null>(null);
  const [following,     setFollowing]     = useState(false);
  const [followLoading, setFollowLoading] = useState(false);

  const [wishlistCount, setWishlistCount] = useState(0);

  // Chat settings (local state)
  const [notifOn, setNotifOn]     = useState(true);
  const [chatColor, setChatColor] = useState("#D4A820");

  // Regulation bottom sheets
  const [showBlockSheet, setShowBlockSheet]   = useState(false);
  const [showReportSheet, setShowReportSheet] = useState(false);
  const [reportCategory, setReportCategory]  = useState<string | null>(null);
  const [reportNote, setReportNote]           = useState("");
  const [reportSent, setReportSent]           = useState(false);
  const [blockDone, setBlockDone]             = useState(false);
  const [exported, setExported]               = useState(false);

  // Fetch profile + current user
  useEffect(() => {
    if (!userId) return;
    (async () => {
      // Demo users never exist in Supabase — resolve from local data
      if (userId.startsWith("demo")) {
        const demo = DEMO_PROFILES[userId];
        if (demo) setProfile(demo as Profile);
        setLoading(false);
        return;
      }

      const [{ data: { user: authUser } }, { data, error }] = await Promise.all([
        supabase.auth.getUser(),
        supabase
          .from("profiles")
          .select("id,full_name,username,role,tier,account_health,engagement_score,is_verified,bio,date_of_birth,created_at,community_id,wallet_balance,wallet_address,location,followers_count,following_count")
          .eq("id", userId)
          .single(),
      ]);

      if (error) console.error("[UserProfile] fetch error:", error);

      if (authUser) {
        setMyId(authUser.id);
        if (authUser.id !== userId) {
          const { data: followRow } = await supabase
            .from("follows")
            .select("id")
            .eq("follower_id", authUser.id)
            .eq("following_id", userId)
            .maybeSingle();
          setFollowing(!!followRow);
        }
      }

      if (data) {
        setProfile(data as Profile);
        if (data.community_id) {
          const { data: comm } = await supabase
            .from("sub_communities")
            .select("name,community_code")
            .eq("id", data.community_id)
            .single();
          if (comm) {
            setCommunity(comm.name);
            setCommCode(comm.community_code || null);
          }
        }
      }

      // Fetch wishlist count for this user
      const { count } = await supabase
        .from("wishlist_items")
        .select("*", { count: "exact", head: true })
        .eq("user_id", userId);
      setWishlistCount(count ?? 0);

      setLoading(false);
    })();
  }, [userId]);

  // Trigger animation after first paint
  useEffect(() => {
    const t = setTimeout(() => setAnimated(true), 80);
    return () => clearTimeout(t);
  }, []);

  function copyText(text: string, label: string) {
    navigator.clipboard.writeText(text).then(() => {
      setCopyToast(label);
      setTimeout(() => setCopyToast(""), 2000);
    });
  }

  async function toggleFollow() {
    if (!myId || myId === userId) return;
    setFollowLoading(true);
    const action = following ? "unfollow" : "follow";
    const res = await fetch("/api/social/follow", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ following_id: userId, action }),
    });
    if (res.ok) {
      const data = await res.json();
      setFollowing(f => !f);
      setProfile(p => p ? { ...p, followers_count: data.followers_count } : p);
    }
    setFollowLoading(false);
  }

  async function submitBlock() {
    if (!myId) return;
    await supabase.from("flags").insert({ reporter_id: myId, target_id: userId, reason: "block", status: "active", notes: null });
    setBlockDone(true);
  }

  async function submitReport() {
    if (!myId || !reportCategory) return;
    await supabase.from("flags").insert({ reporter_id: myId, target_id: userId, reason: reportCategory, status: "pending", notes: reportNote || null });
    setReportSent(true);
  }

  function exportChat() {
    const lines = ["[Celeray Chat Export]", `User: ${profile?.full_name}`, `Date: ${new Date().toLocaleDateString()}`, "─".repeat(40)];
    const blob  = new Blob([lines.join("\n")], { type: "text/plain" });
    const url   = URL.createObjectURL(blob);
    const a     = document.createElement("a");
    a.href      = url;
    a.download  = `celeray-chat-${profile?.username || userId}-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    setExported(true);
    setTimeout(() => setExported(false), 3000);
  }

  if (loading) {
    return (
      <TwoTonePage hero={
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
          <div style={{ width: 72, height: 72, borderRadius: "50%" }} className="shimmer" />
          <div style={{ width: 140, height: 20, borderRadius: 8 }} className="shimmer" />
          <div style={{ width: 90, height: 14, borderRadius: 99 }} className="shimmer" />
          <div style={{ display: "flex", gap: 10, marginTop: 4 }}>
            <div style={{ width: 110, height: 38, borderRadius: 12 }} className="shimmer" />
            <div style={{ width: 110, height: 38, borderRadius: 12 }} className="shimmer" />
          </div>
        </div>
      }>
        <div style={{ padding: "0 18px" }}>
          {[...Array(5)].map((_, i) => (
            <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "14px 0", borderBottom: "1px solid var(--border-subtle)" }}>
              <div style={{ width: 90, height: 13, borderRadius: 6 }} className="shimmer" />
              <div style={{ width: 130, height: 13, borderRadius: 6 }} className="shimmer" />
            </div>
          ))}
        </div>
      </TwoTonePage>
    );
  }

  if (!profile) {
    return (
      <div style={{ textAlign: "center", padding: "80px 20px", color: "var(--text-label)" }}>
        <div style={{ fontSize: 40, marginBottom: 12 }}>?</div>
        <div style={{ fontSize: 16, fontWeight: 700, color: "var(--text-primary)", marginBottom: 6 }}>User not found</div>
        <button onClick={() => router.back()} style={{ marginTop: 16, padding: "10px 24px", borderRadius: 10, border: "none", background: "var(--bg-card-hover)", color: "var(--text-secondary)", cursor: "pointer", fontSize: 13 }}>Go back</button>
      </div>
    );
  }

  const roleColor  = ROLE_COLORS[profile.role] || "#888";
  const tierColor  = TIER_COLORS[profile.tier] || "#D4A820";
  const ahColor    = healthColor(profile.account_health || 0);
  const roleProgress = calcRoleProgress(profile);
  const isOdogwu   = profile.role === "odogwu";

  const THEME_COLORS = [
    { color: "#D4A820", label: "Gold"    },
    { color: "#1A8FBF", label: "Blue"    },
    { color: "#22C55E", label: "Green"   },
    { color: "#8B5CF6", label: "Purple"  },
    { color: "rgba(255,255,255,0.08)", label: "Default" },
  ];

  const REPORT_CATS = ["Harassment", "Spam", "Fake account", "Inappropriate content", "Other"];

  return (
    <TwoTonePage
      hero={
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0 }}>
          {/* Back */}
          <div style={{ width: "100%", display: "flex", marginBottom: 16 }}>
            <button onClick={() => router.back()} style={{ background: "var(--hero-pill-bg)", border: "1px solid var(--hero-border)", borderRadius: 10, width: 36, height: 36, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "var(--hero-text)" }}>
              <ArrowLeft size={18} strokeWidth={2} />
            </button>
          </div>
          {/* Avatar */}
          <div style={{ width: 76, height: 76, borderRadius: "50%", background: `linear-gradient(135deg,${roleColor},${roleColor}66)`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 30, color: "white", boxShadow: `0 0 28px ${roleColor}44`, marginBottom: 10 }}>
            {profile.full_name?.[0]?.toUpperCase() || "?"}
          </div>
          <span style={{ fontSize: 10, fontWeight: 800, padding: "3px 10px", borderRadius: 99, background: `${roleColor}28`, color: roleColor, border: `1px solid ${roleColor}55`, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 8 }}>
            {profile.role}
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 3 }}>
            <span style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 20, color: "var(--hero-text)", textAlign: "center" }}>{profile.full_name}</span>
            {profile.is_verified && <CheckCircle size={15} color="#F0C93A" strokeWidth={2.5} />}
          </div>
          {profile.username && (
            <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 13, color: "var(--hero-muted)", marginBottom: 16 }}>
              <div style={{ width: 7, height: 7, borderRadius: "50%", background: "#22C55E", flexShrink: 0 }} />
              @{profile.username}
            </div>
          )}
          <div style={{ display: "flex", gap: 10 }}>
            <button onClick={() => router.push(`/dashboard/chat?user=${userId}`)} style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 20px", borderRadius: 12, border: "none", background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 14, cursor: "pointer" }}>
              <MessageCircle size={16} strokeWidth={2.5} /> Message
            </button>
            {myId && myId !== userId && !userId.startsWith("demo") && (
              <button onClick={toggleFollow} disabled={followLoading} style={{ display: "flex", alignItems: "center", gap: 6, padding: "10px 20px", borderRadius: 12, border: "1px solid var(--hero-border)", cursor: followLoading ? "default" : "pointer", fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 14, transition: "all 0.2s", background: following ? "rgba(255,255,255,0.1)" : "var(--hero-pill-bg)", color: "var(--hero-text)" }}>
                {followLoading ? "…" : following ? "Following" : "Follow"}
              </button>
            )}
          </div>
        </div>
      }
      heroPaddingBottom={32}
    >
      <div style={{ color: "var(--text-primary)", fontFamily: "DM Sans, sans-serif" }}>

      {/* ── COPY TOAST ── */}
      {copyToast && (
        <div style={{ position: "fixed", bottom: 90, left: "50%", transform: "translateX(-50%)", zIndex: 2000, padding: "10px 20px", background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 12, boxShadow: "0 8px 24px rgba(0,0,0,0.3)", fontSize: 13, fontWeight: 600, color: "var(--text-primary)", whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: 8 }}>
          <CheckCircle size={14} color="#22C55E" strokeWidth={2.5} /> {copyToast}
        </div>
      )}

      {/* ── SECTION 1: DETAILS + CIRCLES ── */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-subtle)", borderRadius: 16, padding: 16, marginBottom: 12, marginLeft: 16, marginRight: 16 }}>
        <SectionLabel>Details</SectionLabel>

        {/* Detail rows */}
        <div>
          {/* Birthday */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 0", borderBottom: "1px solid var(--border-subtle)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Cake size={14} color="#D4A820" strokeWidth={2} />
              <span style={{ fontSize: 13, color: "var(--text-muted)" }}>Birthday</span>
            </div>
            <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>{fmtBirthday(profile.date_of_birth) || "—"}</span>
          </div>

          {/* Member since */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 0", borderBottom: "1px solid var(--border-subtle)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Calendar size={14} color="var(--icon-muted)" strokeWidth={2} />
              <span style={{ fontSize: 13, color: "var(--text-muted)" }}>Member since</span>
            </div>
            <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>{fmtMemberSince(profile.created_at)}</span>
          </div>

          {/* Community — click to copy code */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 0", borderBottom: "1px solid var(--border-subtle)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Users size={14} color="#1A8FBF" strokeWidth={2} />
              <span style={{ fontSize: 13, color: "var(--text-muted)" }}>Community</span>
            </div>
            {community && commCode ? (
              <button
                onClick={() => copyText(commCode, "Community code copied!")}
                title={`Copy code: ${commCode}`}
                style={{ display: "flex", alignItems: "center", gap: 5, background: "none", border: "none", cursor: "pointer", padding: 0 }}
              >
                <span style={{ fontSize: 13, fontWeight: 600, color: "#1A8FBF" }}>{community}</span>
                <Copy size={11} color="#1A8FBF" strokeWidth={2} />
              </button>
            ) : (
              <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-muted)" }}>{community || "No community"}</span>
            )}
          </div>

          {/* Location */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 0", borderBottom: "1px solid var(--border-subtle)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <MapPin size={14} color="#22C55E" strokeWidth={2} />
              <span style={{ fontSize: 13, color: "var(--text-muted)" }}>Location</span>
            </div>
            <span style={{ fontSize: 13, fontWeight: 600, color: profile.location ? "var(--text-primary)" : "var(--text-muted)" }}>
              {profile.location || "—"}
            </span>
          </div>

          {/* Wallet address */}
          {profile.wallet_address && (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 0" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Copy size={14} color="var(--icon-muted)" strokeWidth={2} />
                <span style={{ fontSize: 13, color: "var(--text-muted)" }}>Wallet</span>
              </div>
              <button
                onClick={() => copyText(profile.wallet_address!, "Wallet address copied!")}
                style={{ display: "flex", alignItems: "center", gap: 5, background: "none", border: "none", cursor: "pointer", padding: 0 }}
              >
                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)", fontFamily: "monospace", maxWidth: 140, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {profile.wallet_address}
                </span>
                <Copy size={11} color="var(--icon-muted)" strokeWidth={2} />
              </button>
            </div>
          )}
        </div>

      </div>

      {/* ── BIRTHDAY PAYOUT PROGRESS ── */}
      {myId && myId !== userId && isBirthdayToday(profile.date_of_birth) && (
        <div style={{ marginBottom: 12, marginLeft: 16, marginRight: 16 }}>
          <BirthdayProgressBar
            userId={userId}
            userName={profile.full_name}
            userHealth={profile.account_health || 0}
            compact
            viewerVerified
          />
        </div>
      )}

      {/* ── WISHLIST BANNER ── */}
      {myId && myId !== userId && !userId.startsWith("demo") && wishlistCount > 0 && (
        <div style={{
          marginBottom: 12, marginLeft: 16, marginRight: 16,
          display: "flex", alignItems: "center", gap: 12, padding: "14px 16px",
          background: "rgba(236,72,153,0.07)", border: "1px solid rgba(236,72,153,0.25)",
          borderRadius: 14,
        }}>
          <Heart size={18} fill="#EC4899" color="#EC4899" strokeWidth={0} style={{ flexShrink: 0 }} />
          <div style={{ flex: 1, fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>
            {profile.full_name.split(" ")[0]} has a birthday wishlist
          </div>
          <Link
            href={`/dashboard/wishlist/${userId}`}
            style={{
              fontSize: 13, fontWeight: 700, color: "#EC4899",
              textDecoration: "none", whiteSpace: "nowrap",
              padding: "6px 14px", borderRadius: 8,
              background: "rgba(236,72,153,0.1)", border: "1px solid rgba(236,72,153,0.2)",
            }}
          >
            View wishlist →
          </Link>
        </div>
      )}

      {/* ── PROGRESS RINGS ── */}
      <div style={{ display: "flex", gap: 12, marginBottom: 12, marginLeft: 16, marginRight: 16 }}>

        {/* Role Progress */}
        <div style={{ flex: 1, background: "var(--bg-card)", border: "1px solid var(--border-subtle)", borderRadius: 16, padding: 16, display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
          <div style={{ position: "relative", width: 88, height: 88, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <CircularRing value={roleProgress} color="#D4A820" animated={animated} />
            <div style={{ position: "absolute", textAlign: "center" }}>
              {isOdogwu
                ? <Star size={20} color="#D4A820" strokeWidth={2} />
                : <span style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 13, color: "#D4A820", textTransform: "capitalize", lineHeight: 1.2 }}>
                    {profile.role}
                  </span>
              }
            </div>
          </div>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-secondary)" }}>Role Progress</div>
            {!isOdogwu && <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 2 }}>{roleProgress}% to next</div>}
          </div>
        </div>

        {/* Account Health */}
        <div style={{ flex: 1, background: "var(--bg-card)", border: "1px solid var(--border-subtle)", borderRadius: 16, padding: 16, display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
          <div style={{ position: "relative", width: 88, height: 88, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <CircularRing value={profile.account_health || 0} color={ahColor} animated={animated} />
            <div style={{ position: "absolute", textAlign: "center" }}>
              <span style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 16, color: "var(--text-primary)" }}>
                {profile.account_health || 0}
              </span>
            </div>
          </div>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-secondary)" }}>Account Health</div>
          </div>
        </div>
      </div>

      {/* ── SECTION 2: CHAT SETTINGS ── */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-subtle)", borderRadius: 16, padding: 16, marginBottom: 12, marginLeft: 16, marginRight: 16 }}>
        <SectionLabel>Chat Settings</SectionLabel>

        {/* Notifications toggle */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingBottom: 16, borderBottom: "1px solid var(--border-subtle)" }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", marginBottom: 2 }}>Notifications for this chat</div>
            <div style={{ fontSize: 11, color: "var(--text-label)" }}>Get notified when this person messages you</div>
          </div>
          <button
            onClick={() => setNotifOn(v => !v)}
            style={{ position: "relative", width: 40, height: 22, borderRadius: 99, border: "none", cursor: "pointer", padding: 0, flexShrink: 0, background: notifOn ? "linear-gradient(90deg,#D4A820,#F0C93A)" : "var(--border-strong)", transition: "background 0.25s" }}
          >
            <div style={{ position: "absolute", top: 2, left: notifOn ? 20 : 2, width: 18, height: 18, borderRadius: "50%", background: "white", transition: "left 0.25s", boxShadow: "0 1px 4px rgba(0,0,0,0.3)" }} />
          </button>
        </div>

        {/* Chat theme */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingTop: 14 }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", marginBottom: 2 }}>Chat theme</div>
            <div style={{ fontSize: 11, color: "var(--text-label)" }}>Colour of your message bubbles</div>
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            {THEME_COLORS.map(({ color, label }) => (
              <button
                key={label}
                onClick={() => setChatColor(color)}
                title={label}
                style={{ width: 22, height: 22, borderRadius: "50%", border: "none", cursor: "pointer", background: color, outline: chatColor === color ? "2px solid white" : "2px solid transparent", outlineOffset: 2, transition: "outline 0.15s", flexShrink: 0 }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* ── SECTION 3: REGULATIONS ── */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-subtle)", borderRadius: 16, padding: 16, marginLeft: 16, marginRight: 16 }}>
        <SectionLabel>Regulations</SectionLabel>

        {[
          {
            icon: <ShieldOff size={16} color="var(--icon-muted)" strokeWidth={1.75} />,
            label: `Block ${profile.full_name?.split(" ")[0]}`,
            sub: "They won't be able to message you",
            onClick: () => setShowBlockSheet(true),
          },
          {
            icon: <Flag size={16} color="var(--icon-muted)" strokeWidth={1.75} />,
            label: `Report ${profile.full_name?.split(" ")[0]}`,
            sub: "Report inappropriate behaviour to admins",
            onClick: () => setShowReportSheet(true),
          },
          {
            icon: <Download size={16} color="var(--icon-muted)" strokeWidth={1.75} />,
            label: "Export this chat",
            sub: exported ? "Chat exported successfully" : "Download a copy of your conversation",
            onClick: exportChat,
          },
        ].map((row, i, arr) => (
          <button
            key={row.label}
            onClick={row.onClick}
            style={{ display: "flex", alignItems: "center", gap: 14, width: "100%", padding: "14px 0", background: "none", border: "none", cursor: "pointer", borderBottom: i < arr.length - 1 ? "1px solid var(--border-subtle)" : "none", textAlign: "left" }}
          >
            <div style={{ flexShrink: 0 }}>{row.icon}</div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 500, color: "var(--text-primary)" }}>{row.label}</div>
              <div style={{ fontSize: 11, color: exported && row.label === "Export this chat" ? "#22C55E" : "var(--text-muted)", marginTop: 1 }}>{row.sub}</div>
            </div>
            <ChevronRight size={16} color="var(--icon-faint)" strokeWidth={1.75} />
          </button>
        ))}
      </div>

      {/* ── BLOCK BOTTOM SHEET ── */}
      {showBlockSheet && (
        <div style={{ position: "fixed", inset: 0, zIndex: 1000, display: "flex", alignItems: "flex-end", justifyContent: "center" }} onClick={() => setShowBlockSheet(false)}>
          <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.7)", backdropFilter: "blur(6px)" }} />
          <div style={{ position: "relative", zIndex: 1, width: "100%", maxWidth: 480, background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: "20px 20px 0 0", padding: "24px 20px", paddingBottom: "calc(24px + env(safe-area-inset-bottom))", animation: "sheet-enter 0.25s ease-out forwards" }} onClick={e => e.stopPropagation()}>
            <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 18, color: "var(--text-primary)", marginBottom: 8 }}>Block {profile.full_name}?</div>
            <div style={{ fontSize: 13, color: "var(--text-muted)", lineHeight: 1.7, marginBottom: 20 }}>
              They will not be able to send you messages or see your profile.
            </div>
            <button onClick={async () => { await submitBlock(); setShowBlockSheet(false); router.back(); }} style={{ width: "100%", padding: "13px", borderRadius: 12, border: "none", background: "#EF4444", color: "white", fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 15, cursor: "pointer", marginBottom: 10 }}>Block</button>
            <button onClick={() => setShowBlockSheet(false)} style={{ width: "100%", padding: "13px", borderRadius: 12, border: "1px solid var(--border-default)", background: "transparent", color: "var(--text-secondary)", fontFamily: "DM Sans, sans-serif", fontWeight: 600, fontSize: 14, cursor: "pointer" }}>Cancel</button>
          </div>
        </div>
      )}

      {/* ── REPORT BOTTOM SHEET ── */}
      {showReportSheet && (
        <div style={{ position: "fixed", inset: 0, zIndex: 1000, display: "flex", alignItems: "flex-end", justifyContent: "center" }} onClick={() => { if (!reportSent) setShowReportSheet(false); }}>
          <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.7)", backdropFilter: "blur(6px)" }} />
          <div style={{ position: "relative", zIndex: 1, width: "100%", maxWidth: 480, background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: "20px 20px 0 0", padding: "24px 20px", paddingBottom: "calc(24px + env(safe-area-inset-bottom))", maxHeight: "80vh", overflowY: "auto", animation: "sheet-enter 0.25s ease-out forwards" }} onClick={e => e.stopPropagation()}>
            {reportSent ? (
              <div style={{ textAlign: "center", padding: "20px 0" }}>
                <CheckCircle size={40} color="#22C55E" strokeWidth={1.5} style={{ marginBottom: 12 }} />
                <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 18, color: "var(--text-primary)", marginBottom: 6 }}>Report submitted</div>
                <div style={{ fontSize: 13, color: "var(--text-label)" }}>Thank you. Our team will review this.</div>
                <button onClick={() => { setShowReportSheet(false); setReportSent(false); setReportCategory(null); setReportNote(""); }} style={{ marginTop: 20, padding: "10px 24px", borderRadius: 10, border: "none", background: "var(--bg-card-hover)", color: "var(--text-secondary)", cursor: "pointer", fontSize: 13 }}>Close</button>
              </div>
            ) : (
              <>
                <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 18, color: "var(--text-primary)", marginBottom: 16 }}>Report {profile.full_name?.split(" ")[0]}</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 1, marginBottom: 16 }}>
                  {REPORT_CATS.map(cat => (
                    <button
                      key={cat}
                      onClick={() => setReportCategory(cat)}
                      style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "13px 12px", borderRadius: 10, border: `1px solid ${reportCategory === cat ? "rgba(212,168,32,0.3)" : "var(--border-subtle)"}`, background: reportCategory === cat ? "rgba(212,168,32,0.07)" : "var(--bg-secondary)", cursor: "pointer", textAlign: "left", marginBottom: 6 }}
                    >
                      <span style={{ fontSize: 13, color: reportCategory === cat ? "#F0C93A" : "var(--text-secondary)", fontWeight: reportCategory === cat ? 600 : 400 }}>{cat}</span>
                      {reportCategory === cat && <CheckCircle size={14} color="#F0C93A" strokeWidth={2.5} />}
                    </button>
                  ))}
                </div>
                {reportCategory && (
                  <textarea
                    placeholder="Add details… (optional)"
                    value={reportNote}
                    onChange={e => setReportNote(e.target.value)}
                    rows={3}
                    style={{ width: "100%", boxSizing: "border-box", padding: "11px 13px", borderRadius: 10, border: "1px solid var(--border-subtle)", background: "var(--bg-input)", color: "var(--text-primary)", fontSize: 13, fontFamily: "DM Sans, sans-serif", resize: "none", marginBottom: 14 }}
                  />
                )}
                <button
                  disabled={!reportCategory}
                  onClick={() => submitReport()}
                  style={{ width: "100%", padding: "13px", borderRadius: 12, border: "none", background: reportCategory ? "linear-gradient(135deg,#D4A820,#F0C93A)" : "var(--bg-card)", color: reportCategory ? "#050D18" : "var(--text-muted)", fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 15, cursor: reportCategory ? "pointer" : "not-allowed" }}
                >
                  Submit Report
                </button>
              </>
            )}
          </div>
        </div>
      )}
      </div>
    </TwoTonePage>
  );
}
