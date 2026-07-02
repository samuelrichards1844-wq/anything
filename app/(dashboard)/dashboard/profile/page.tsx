"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getCachedProfile, invalidateProfileCache } from "@/lib/profile-cache";
import { Camera, Link, Users, LayoutGrid, Pencil, ShieldCheck, Lock, Bell, X, LogOut, Cake, Gift, Coins, Trophy, CheckCircle2, MessageCircle, Newspaper, AlertTriangle, Calendar, MapPin } from "lucide-react";
import TwoTonePage from "@/components/layout/TwoTonePage";
import { Spinner } from "@/components/loading/Spinner";
import BirthdayProgressBar from "@/components/BirthdayProgressBar";
import RoleBadge from "@/components/RoleBadge";
import RoleHeroCard from "@/components/roles/RoleHeroCard";
import { getRoleConfig } from "@/lib/roles/config";
import HealthScoreWidget from "@/components/HealthScoreWidget";
import HealthExplainer from "@/components/ai/HealthExplainer";
import KYCVerificationForm from "@/components/kyc/KYCVerificationForm";
import VerifiedBadge from "@/components/VerifiedBadge";
import { useScrollLock } from "@/lib/scroll/useScrollLock";

type Profile = {
  community_id: string | undefined;
  id: string;
  full_name: string;
  username: string;
  email?: string;
  phone: string;
  date_of_birth: string;
  tier: string;
  role: string;
  cely_balance: number;
  wallet_balance: number;
  account_health: number;
  engagement_score: number;
  is_verified: boolean;
  bio: string;
  avatar_url: string;
  created_at: string;
  kyc_status?: string;
  verified_name?: string;
  verified_dob?: string;
  shipping_address?: string;
  shipping_phone?: string;
  location?: string;
};

const ROLE_COLORS: Record<string, string> = {
  newcomer: "#888888", contributor: "#1A8FBF",
  reliable: "#22C55E", champion: "#D4A820", odogwu: "#8B5CF6",
};
const ROLE_ICONS: Record<string, string> = {
  newcomer: "🏷️", contributor: "⚡",
  reliable: "🛡️", champion: "🏆", odogwu: "👑",
};
const TIER_COLORS: Record<string, string> = {
  starter: "#1A8FBF", standard: "#D4A820", premium: "#8B5CF6", elite: "#EF4444",
};
const TIER_EMOJIS: Record<string, string> = {
  starter: "🌱", standard: "⭐", premium: "💎", elite: "👑",
};

const TIERS = [
  { id: "starter",  name: "Starter",  emoji: "🌱", range: "₦1,000–₦4,999",   color: "#1A8FBF" },
  { id: "standard", name: "Standard", emoji: "⭐", range: "₦5,000–₦9,999",   color: "#D4A820" },
  { id: "premium",  name: "Premium",  emoji: "💎", range: "₦10,000–₦24,999", color: "#8B5CF6" },
  { id: "elite",    name: "Elite",    emoji: "👑", range: "₦25,000+",         color: "#EF4444" },
];

const TABS = ["Overview", "Edit Profile", "Verification", "Security", "Notifications"] as const;
type Tab = typeof TABS[number];

function daysUntilBirthday(dob: string): number {
  if (!dob) return 365;
  const today = new Date();
  const birth = new Date(dob);
  const next  = new Date(today.getFullYear(), birth.getMonth(), birth.getDate());
  if (next <= today) next.setFullYear(today.getFullYear() + 1);
  return Math.ceil((next.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}
function CommunityBadge({ communityId }: { communityId?: string }) {
  const supabase = createClient();
  const [community, setCommunity] = useState<{ name: string; community_code: string; banner_color: string } | null>(null);

  useEffect(() => {
    if (!communityId) return;
    supabase.from("sub_communities")
      .select("name, community_code, banner_color")
      .eq("id", communityId)
      .single()
      .then(({ data }) => { if (data) setCommunity(data); });
  }, [communityId]);

  if (!communityId) return (
    <Link
      href="/dashboard/search?tab=communities"
      style={{
        display: "inline-flex", alignItems: "center", gap: 6,
        fontSize: 12, padding: "3px 10px", borderRadius: 99,
        background: "var(--bg-input)", border: "1px dashed var(--border-strong)",
        color: "var(--text-muted)", textDecoration: "none",
        fontWeight: 600, transition: "all 0.2s",
      }}
    >
      <Users size={11} strokeWidth={2} />
      No community — Join one
    </Link>
  );

  if (!community) return null;

  return (
    <div style={{
      display: "inline-flex", alignItems: "center", gap: 6,
      fontSize: 12, padding: "3px 12px", borderRadius: 99,
      background: `${community.banner_color || "#D4A820"}18`,
      border: `1px solid ${community.banner_color || "#D4A820"}44`,
      color: community.banner_color || "#D4A820",
      fontWeight: 700,
    }}>
      <Users size={11} strokeWidth={2.5} />
      {community.name}
      <span style={{ fontSize: 10, opacity: 0.6, fontFamily: "monospace" }}>
        {community.community_code}
      </span>
    </div>
  );
}
function fmt(d: string) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric" });
}

function CircularRing({ value, color, size = 120 }: { value: number; color: string; size?: number }) {
  const r = 38;
  const circumference = 2 * Math.PI * r;
  const [offset, setOffset] = useState(circumference);
  useEffect(() => {
    const id = setTimeout(() => setOffset(circumference * (1 - Math.min(value, 100) / 100)), 80);
    return () => clearTimeout(id);
  }, [value, circumference]);
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" style={{ transform: "rotate(-90deg)" }}>
      <circle cx="50" cy="50" r={r} fill="none" style={{ stroke: "var(--border-strong)" }} strokeWidth={7} />
      <circle cx="50" cy="50" r={r} fill="none" stroke={color} strokeWidth={7} strokeLinecap="round"
        strokeDasharray={circumference} strokeDashoffset={offset} style={{ transition: "stroke-dashoffset 1.5s cubic-bezier(0.34,1.56,0.64,1)" }} />
    </svg>
  );
}

const HEALTH_REASON_LABELS: Record<string, string> = {
  contribution_3plus_days_early:  "Contribution 3+ days early",
  contribution_1_2_days_early:    "Contribution 1–2 days early",
  contribution_on_due_date:       "Contribution on due date",
  contribution_after_due_date:    "Contribution after due date",
  above_community_average:        "Above community average",
  voluntary_gift_sent:            "Voluntary gift sent",
  "30_day_clean_record":          "30-day clean record",
  missed_contribution:            "Missed contribution",
  missed_mandatory_assignment:    "Missed mandatory assignment",
  wallet_unfunded_on_due_date:    "Wallet unfunded on due date",
  "30_day_inactivity":            "30-day inactivity",
  left_and_rejoined_community:    "Left & rejoined community",
};

export default function ProfilePage() {
  const supabase = createClient();
  const router   = useRouter();

  const [profile, setProfile]     = useState<Profile | null>(null);
  const [email, setEmail]         = useState("");
  const [loading, setLoading]     = useState(true);
  const [activeTab, setActiveTab] = useState<Tab>("Overview");
  const [birthdayActive, setBirthdayActive] = useState(false);
  const [saving, setSaving]       = useState(false);
  const [saved, setSaved]         = useState(false);
  const [error, setError]         = useState("");

  type NotifPrefs = { birthday_due: boolean; low_balance: boolean; monthly_projection: boolean; gift_received: boolean; cely_earned: boolean; role_upgrade: boolean; task_completed: boolean; mentions: boolean; announcements: boolean; };
  const DEFAULT_NOTIF_PREFS: NotifPrefs = { birthday_due: true, low_balance: true, monthly_projection: true, gift_received: true, cely_earned: false, role_upgrade: true, task_completed: false, mentions: true, announcements: true };
  const [notifPrefs, setNotifPrefs] = useState<NotifPrefs>(DEFAULT_NOTIF_PREFS);
  const [savingNotif, setSavingNotif] = useState(false);

  // Edit form state
  const [editName, setEditName]         = useState("");
  const [editUsername, setEditUsername] = useState("");
  const [editPhone, setEditPhone]       = useState("");
  const [editDob, setEditDob]           = useState("");
  const [editBio, setEditBio]           = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editTier, setEditTier]         = useState("");

  // Delivery address state
  const [editAddress, setEditAddress]     = useState("");
  const [editShipPhone, setEditShipPhone] = useState("");
  const [savingAddr, setSavingAddr]       = useState(false);
  const [savedAddr, setSavedAddr]         = useState(false);
  const [addrError, setAddrError]         = useState("");

  // Avatar upload
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarError, setAvatarError]         = useState("");
  const avatarInputRef = useRef<HTMLInputElement>(null);

  // Security
  const [currentPass, setCurrentPass] = useState("");
  const [newPass, setNewPass]         = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  const [passLoading, setPassLoading] = useState(false);
  const [passMsg, setPassMsg]         = useState("");

  // Verification
  const [showKycSheet, setShowKycSheet] = useState(false);
  useScrollLock(showKycSheet);
  const [expandedRole, setExpandedRole] = useState<string | null>(null);
  const [engagementOpen, setEngagementOpen] = useState(false);
  const [engagementLog, setEngagementLog] = useState<{ id: string; change_amount: number; reason: string; created_at: string }[]>([]);
  const [healthOpen, setHealthOpen] = useState(false);
  const [healthLog, setHealthLog] = useState<{ id: string; change_amount: number; reason: string; created_at: string }[]>([]);
  const [esFillPct, setEsFillPct] = useState(0);

  useEffect(() => {
    try {
      const tab = new URLSearchParams(window.location.search).get("tab") as Tab | null;
      if (tab && (["Overview", "Edit Profile", "Verification", "Security", "Notifications"] as const).includes(tab as any)) {
        setActiveTab(tab);
      }
    } catch {}
  }, []);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setEmail(user.email || "");

      const data = await getCachedProfile(supabase, user.id);
      if (data) {
        const p = data as Profile;
        setProfile(p);
        const fp = Math.min(Math.round(((p.engagement_score ?? 0) / 10000) * 100), 100);
        setTimeout(() => setEsFillPct(fp), 100);
        // Check if birthday contribution window is open
        const { data: bp } = await supabase
          .from("birthday_progress")
          .select("is_active")
          .eq("user_id", user.id)
          .eq("birthday_year", new Date().getFullYear())
          .maybeSingle();
        setBirthdayActive(bp?.is_active || false);
        setEditName(p.full_name || "");
        setEditUsername(p.username || "");
        setEditPhone(p.phone || "");
        setEditDob(p.date_of_birth ? p.date_of_birth.slice(0, 10) : "");
        setEditBio(p.bio || "");
        setEditTier(p.tier || "standard");
        setEditAddress(p.shipping_address || "");
        setEditShipPhone(p.shipping_phone || "");
        setEditLocation((data as any).location || "");
        const np = (data as any).notification_preferences;
        if (np) setNotifPrefs(prev => ({ ...prev, ...np }));

        const { data: logData } = await supabase
          .from("engagement_score_log")
          .select("id, change_amount, reason, created_at")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(50);
        setEngagementLog(logData || []);

        const { data: hlData } = await supabase
          .from("account_health_log")
          .select("id, change_amount, reason, created_at")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(20);
        setHealthLog(hlData || []);
      }
      setLoading(false);
    }
    load();
  }, []);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push("/login");
  }

  async function toggleNotif(key: keyof NotifPrefs) {
    if (!profile || savingNotif) return;
    const updated = { ...notifPrefs, [key]: !notifPrefs[key] };
    setNotifPrefs(updated);
    setSavingNotif(true);
    await supabase.from("profiles").update({ notification_preferences: updated }).eq("id", profile.id);
    invalidateProfileCache();
    setSavingNotif(false);
  }

  async function saveProfile() {
    if (!profile) return;
    setSaving(true);
    setError("");
    const updates: Record<string, unknown> = {
      full_name: editName,
      username:  editUsername || null,
      phone:     editPhone,
      bio:       editBio,
      location:  editLocation.trim() || null,
    };
    if (!profile.date_of_birth && editDob) updates.date_of_birth = editDob;
    const { error: err } = await supabase.from("profiles").update(updates).eq("id", profile.id);

    if (err) { setError(err.message); setSaving(false); return; }
    invalidateProfileCache();
    setProfile((p) => p ? { ...p, full_name: editName, username: editUsername, phone: editPhone, bio: editBio, location: editLocation.trim() || undefined, ...(!p.date_of_birth && editDob ? { date_of_birth: editDob } : {}) } : p);
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  }

  async function saveAddress() {
    if (!profile) return;
    setSavingAddr(true);
    setAddrError("");
    const { error: err } = await supabase.from("profiles").update({
      shipping_address: editAddress || null,
      shipping_phone:   editShipPhone || null,
    }).eq("id", profile.id);
    if (err) { setAddrError(err.message); setSavingAddr(false); return; }
    invalidateProfileCache();
    setProfile(p => p ? { ...p, shipping_address: editAddress, shipping_phone: editShipPhone } : p);
    setSavingAddr(false);
    setSavedAddr(true);
    setTimeout(() => setSavedAddr(false), 3000);
  }

  async function uploadAvatar(file: File) {
    setAvatarUploading(true);
    setAvatarError("");
    const form = new FormData();
    form.append("avatar", file);
    const res  = await fetch("/api/profile/avatar", { method: "POST", body: form });
    const json = await res.json();
    if (!res.ok) { setAvatarError(json.error || "Upload failed"); }
    else { invalidateProfileCache(); setProfile(p => p ? { ...p, avatar_url: json.avatar_url } : p); }
    setAvatarUploading(false);
  }

  async function removeAvatar() {
    setAvatarUploading(true);
    setAvatarError("");
    const res = await fetch("/api/profile/avatar", { method: "DELETE" });
    if (res.ok) setProfile(p => p ? { ...p, avatar_url: "" } : p);
    setAvatarUploading(false);
  }

  async function changePassword() {
    if (!newPass || newPass !== confirmPass) { setPassMsg("Passwords do not match."); return; }
    if (newPass.length < 8) { setPassMsg("Password must be at least 8 characters."); return; }
    setPassLoading(true);
    setPassMsg("");
    const { error: err } = await supabase.auth.updateUser({ password: newPass });
    if (err) { setPassMsg(err.message); } else {
      setPassMsg("Password updated successfully!");
      setCurrentPass(""); setNewPass(""); setConfirmPass("");
    }
    setPassLoading(false);
  }

  function handleKycSuccess(verifiedName: string) {
    setShowKycSheet(false);
    setProfile(p => p ? { ...p, is_verified: true, kyc_status: "verified", verified_name: verifiedName } : p);
  }

  if (loading) {
    return (
      <TwoTonePage hero={
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
          <div style={{ width: 88, height: 88, borderRadius: 99 }} className="shimmer" />
          <div style={{ width: 150, height: 22, borderRadius: 8 }} className="shimmer" />
          <div style={{ width: 100, height: 16, borderRadius: 99 }} className="shimmer" />
        </div>
      }>
        <div style={{ padding: "0 18px", display: "flex", flexDirection: "column", gap: 10 }}>
          {[...Array(6)].map((_, i) => (
            <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "12px 0", borderBottom: "1px solid var(--border-subtle)" }}>
              <div style={{ width: 100, height: 14, borderRadius: 7 }} className="shimmer" />
              <div style={{ width: 120, height: 14, borderRadius: 7 }} className="shimmer" />
            </div>
          ))}
        </div>
      </TwoTonePage>
    );
  }
  if (!profile) return null;

  const daysLeft    = daysUntilBirthday(profile.date_of_birth);
  const role        = profile.role || "newcomer";
  const tier        = profile.tier || "standard";
  const ahs         = profile.account_health ?? 60;
  const es          = Math.floor(Number(profile.engagement_score || 0));
  const memberSince = fmt(profile.created_at);

  const accountAgeDays = Math.floor((Date.now() - new Date(profile.created_at).getTime()) / 86400000);
  const healthCeiling = accountAgeDays <= 30 ? 70 : accountAgeDays <= 60 ? 78 : accountAgeDays <= 90 ? 86 : accountAgeDays <= 120 ? 93 : 100;
  const nextCeiling   = healthCeiling === 100 ? 100 : healthCeiling === 93 ? 100 : healthCeiling === 86 ? 93 : healthCeiling === 78 ? 86 : 78;
  const daysToNext    = accountAgeDays <= 30 ? 30 - accountAgeDays : accountAgeDays <= 60 ? 60 - accountAgeDays : accountAgeDays <= 90 ? 90 - accountAgeDays : accountAgeDays <= 120 ? 120 - accountAgeDays : 0;

  const goldText = {
    background: "linear-gradient(135deg,#D4A820,#F0C93A)",
    WebkitBackgroundClip: "text" as const,
    WebkitTextFillColor: "transparent" as const,
    backgroundClip: "text" as const,
  };

  const INPUT: React.CSSProperties = {
    width: "100%", padding: "13px 16px",
    background: "var(--bg-input)",
    border: "1px solid var(--border-strong)",
    borderRadius: 12, fontSize: 15, color: "var(--text-primary)", outline: "none",
    fontFamily: "system-ui, -apple-system, sans-serif", transition: "border-color 0.2s",
  };
  const LABEL: React.CSSProperties = {
    fontSize: 12, fontWeight: 700, color: "var(--text-muted)",
    display: "block", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.08em",
  };

  const TAB_ICONS: Record<Tab, React.ReactNode> = {
    "Overview":      <LayoutGrid size={14} />,
    "Edit Profile":  <Pencil size={14} />,
    "Verification":  <ShieldCheck size={14} />,
    "Security":      <Lock size={14} />,
    "Notifications": <Bell size={14} />,
  };

      return (
    <TwoTonePage heroPaddingBottom={32} hero={<>
        {/* Background glow */}
        <div style={{ position: "absolute", top: -80, right: -80, width: 300, height: 300, borderRadius: "50%",
          background: `${ROLE_COLORS[role]}18`, filter: "blur(60px)", pointerEvents: "none" }} />

        <div style={{ position: "relative", zIndex: 1, display: "flex", alignItems: "flex-start", gap: 24, flexWrap: "wrap" }}>

          {/* Avatar */}
          <div style={{ position: "relative", flexShrink: 0 }}>
            <div style={{
              width: 88, height: 88, borderRadius: "50%",
              background: profile.avatar_url
                ? "transparent"
                : `linear-gradient(135deg, ${ROLE_COLORS[role]}, ${ROLE_COLORS[role]}66)`,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 36, color: "var(--hero-text)",
              border: `3px solid ${ROLE_COLORS[role]}66`,
              boxShadow: `0 0 32px ${ROLE_COLORS[role]}33`,
              overflow: "hidden",
            }}>
              {profile.avatar_url
                ? <img src={profile.avatar_url} alt={profile.full_name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                : profile.full_name?.[0]?.toUpperCase() || "?"}
            </div>
            {/* Online dot */}
            <div style={{
              position: "absolute", bottom: 4, right: 4,
              width: 16, height: 16, borderRadius: "50%",
              background: "#22C55E", border: "3px solid var(--hero-online-border)",
            }} />
            {/* Verified badge */}
            {profile.is_verified && (
              <div style={{
                position: "absolute", top: -4, right: -4,
                width: 24, height: 24, borderRadius: "50%",
                background: "#D4A820", display: "flex", alignItems: "center",
                justifyContent: "center", fontSize: 12, border: "2px solid var(--hero-online-border)",
              }}>
                ✓
              </div>
            )}
          </div>

          {/* Info */}
          <div style={{ flex: 1, minWidth: 200 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 4 }}>
              <h1 style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: "clamp(20px,3vw,28px)", color: "var(--hero-text)", margin: 0 }}>
                {profile.full_name}
              </h1>
              {profile.is_verified && (
                <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 10px", borderRadius: 99,
                  background: "rgba(212,168,32,0.15)", color: "#F0C93A", border: "1px solid rgba(212,168,32,0.3)" }}>
                  ✓ Verified
                </span>
              )}
              <RoleBadge size="md" role={role} />
            </div>

            {profile.username && (
              <div style={{ fontSize: 14, color: "var(--hero-muted)", marginBottom: 8 }}>@{profile.username}</div>
            )}

            {profile.bio && (
              <div style={{ fontSize: 14, color: "var(--hero-muted)", marginBottom: 12, lineHeight: 1.6, maxWidth: 500 }}>
                {profile.bio}
              </div>
            )}

            {/* Badges row */}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <CommunityBadge communityId={profile.community_id} />
            </div>
          </div>

        </div>
    </>}>
      <style>{`.tab-strip::-webkit-scrollbar { display: none; }`}</style>
      <div style={{ padding: "0 18px", color: "var(--text-primary)" }}>

      {/* ── TABS ── */}
      <div className="tab-strip" style={{ display: "flex", gap: 2, marginBottom: 24, background: "var(--bg-card)", padding: 4, borderRadius: 14, overflowX: "auto", scrollbarWidth: "none" } as React.CSSProperties}>
        {TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            style={{
              padding: "9px 18px", borderRadius: 10, border: "none", cursor: "pointer",
              fontFamily: "system-ui, -apple-system, sans-serif", fontSize: 13, fontWeight: 600, transition: "all 0.2s",
              background: activeTab === tab ? "rgba(212,168,32,0.12)" : "transparent",
              color: activeTab === tab ? "#F0C93A" : "var(--text-muted)",
              outline: activeTab === tab ? "1px solid rgba(212,168,32,0.2)" : "1px solid transparent",
              display: "flex", alignItems: "center", gap: 7, whiteSpace: "nowrap" as const,
            }}
          >
            {TAB_ICONS[tab]}{tab}
          </button>
        ))}
      </div>

      {/* ══ TAB: OVERVIEW ══ */}
      {activeTab === "Overview" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>

        {/* Birthday progress bar — shown when window is open */}
        {birthdayActive && (
          <BirthdayProgressBar
            userId={profile.id}
            userName={profile.full_name}
            userHealth={ahs}
          />
        )}

        {profile.is_verified ? (
          <>
        <RoleHeroCard role={role} account_health={profile.account_health} engagement_score={profile.engagement_score} />

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 12 }}>

          {/* Account Health Score */}
          <div style={{ background: "linear-gradient(135deg, rgba(34,197,94,0.12) 0%, rgba(34,197,94,0.04) 100%)", borderRadius: 16, padding: "22px", boxShadow: "0 0 28px rgba(34,197,94,0.1)", position: "relative", overflow: "hidden" }}>
            <div style={{ position: "absolute", top: -40, right: -40, width: 140, height: 140, borderRadius: "50%", background: "rgba(34,197,94,0.18)", filter: "blur(52px)", pointerEvents: "none" }} />
            <div style={{ position: "absolute", bottom: -30, left: -20, width: 100, height: 100, borderRadius: "50%", background: "rgba(34,197,94,0.1)", filter: "blur(40px)", pointerEvents: "none" }} />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                Account Health
              </div>
              <button
                onClick={() => setHealthOpen(o => !o)}
                style={{ background: "none", border: "none", cursor: "pointer", padding: "4px 8px", borderRadius: 6, color: "var(--text-muted)", fontSize: 12 }}
              >
                {healthOpen ? "Hide" : "History"}
              </button>
            </div>
            <div style={{ display: "flex", justifyContent: "center", alignItems: "center", position: "relative", marginBottom: 16 }}>
              <CircularRing value={ahs} color="#22C55E" size={120} />
              <div style={{ position: "absolute", textAlign: "center" }}>
                <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 26, color: "#22C55E" }}>{ahs}</div>
                <div style={{ fontSize: 10, color: "var(--text-label)" }}>/ 100</div>
              </div>
            </div>
            {healthOpen && (
              <div style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: 12, marginBottom: 12 }}>
                {healthLog.length === 0 ? (
                  <div style={{ textAlign: "center", padding: "14px 0" }}>
                    <div style={{ fontSize: 22, marginBottom: 6 }}>📭</div>
                    <div style={{ fontSize: 12, color: "var(--text-disabled)", lineHeight: 1.6 }}>
                      No health events yet.<br />Events appear when contributions are processed.
                    </div>
                  </div>
                ) : (
                  <>
                    <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 8 }}>
                      {healthLog.length} event{healthLog.length !== 1 ? "s" : ""}
                    </div>
                    {healthLog.map(entry => (
                      <div key={entry.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--border-subtle)", gap: 8 }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 12, color: "var(--text-secondary)", fontWeight: 500 }}>
                            {HEALTH_REASON_LABELS[entry.reason] ?? entry.reason}
                          </div>
                          <div style={{ fontSize: 10, color: "var(--text-disabled)", marginTop: 2 }}>
                            {new Date(entry.created_at).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}
                          </div>
                        </div>
                        <div style={{ fontSize: 13, fontWeight: 800, color: entry.change_amount > 0 ? "#22C55E" : "#EF4444", flexShrink: 0, fontFamily: "system-ui, -apple-system, sans-serif" }}>
                          {entry.change_amount > 0 ? "+" : ""}{entry.change_amount} pts
                        </div>
                      </div>
                    ))}
                  </>
                )}
              </div>
            )}
            <HealthExplainer userId={profile.id} accountHealth={ahs} />

            <div style={{ marginTop: 12, padding: "8px 12px", background: "rgba(34,197,94,0.06)", border: "1px solid rgba(34,197,94,0.15)", borderRadius: 10 }}>
              {healthCeiling < 100 ? (
                <>
                  <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 2 }}>
                    Your ceiling this month: <strong style={{ color: "#22C55E" }}>{healthCeiling}</strong>
                  </div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                    Rises to <strong style={{ color: "#22C55E" }}>{nextCeiling}</strong> in {daysToNext} day{daysToNext !== 1 ? "s" : ""}
                  </div>
                </>
              ) : (
                <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                  No ceiling — full range available
                </div>
              )}
            </div>
          </div>

          {/* Engagement Score */}
          <div style={{ background: "linear-gradient(135deg, rgba(80,96,238,0.13) 0%, rgba(120,48,200,0.05) 100%)", borderRadius: 16, padding: "22px", boxShadow: "0 0 28px rgba(100,70,220,0.13)", position: "relative", overflow: "hidden" }}>
            <div style={{ position: "absolute", top: -40, right: -40, width: 140, height: 140, borderRadius: "50%", background: "rgba(100,70,220,0.22)", filter: "blur(52px)", pointerEvents: "none" }} />
            <div style={{ position: "absolute", bottom: -30, left: -20, width: 100, height: 100, borderRadius: "50%", background: "rgba(80,96,238,0.12)", filter: "blur(40px)", pointerEvents: "none" }} />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                Engagement Score
              </div>
              <button
                onClick={() => setEngagementOpen(o => !o)}
                style={{ background: "none", border: "none", cursor: "pointer", padding: "4px 8px", borderRadius: 6, color: "var(--text-muted)", fontSize: 12 }}
              >
                {engagementOpen ? "Hide" : "Details"}
              </button>
            </div>
            {/* Engagement score — liquid sphere */}
            <div style={{ display: "flex", justifyContent: "center", marginBottom: 16 }}>
              <style>{`
                @keyframes es-w1 {
                  0%,100% { transform: translateX(0%); }
                  50%      { transform: translateX(-28%); }
                }
                @keyframes es-w2 {
                  0%,100% { transform: translateX(-10%); }
                  50%      { transform: translateX(24%); }
                }
                @keyframes es-dot {
                  0%,100% { opacity: 0.5; transform: translate(-50%, 0px); }
                  50%      { opacity: 1;   transform: translate(-50%, -8px); }
                }
                @keyframes es-bubble {
                  0%   { transform: translateY(0) scale(1); opacity: 0; }
                  8%   { opacity: 0.9; }
                  72%  { opacity: 0.9; }
                  88%  { transform: translateY(-130px) scale(2); opacity: 0.3; }
                  100% { transform: translateY(-160px) scale(4); opacity: 0; }
                }
              `}</style>
              {(() => {
                return (
                  <div style={{ position: "relative", width: 154, height: 154 }}>
                    {/* Outer glow */}
                    <div style={{
                      position: "absolute", inset: -3, borderRadius: "50%",
                      boxShadow: "0 0 28px rgba(140,60,220,0.4), 0 0 56px rgba(140,60,220,0.18)",
                      pointerEvents: "none",
                    }} />
                    {/* Circle */}
                    <div style={{
                      width: 154, height: 154, borderRadius: "50%",
                      background: "linear-gradient(145deg, #0C1030 0%, #060818 100%)",
                      border: "1.5px solid rgba(120,80,230,0.28)",
                      overflow: "hidden", position: "relative",
                    }}>
                      {/* Liquid fill */}
                      <div style={{
                        position: "absolute", bottom: 0, left: 0, right: 0,
                        height: `${esFillPct}%`,
                        background: "linear-gradient(180deg, #5060EE 0%, #7830C8 48%, #C840B8 100%)",
                        transition: "height 1.8s cubic-bezier(0.34,1.56,0.64,1)",
                      }}>
                        {/* Wave 1 */}
                        <div style={{
                          position: "absolute", top: -24, left: "-32%",
                          width: "164%", height: 48,
                          borderRadius: "50%",
                          background: "rgba(110,130,255,0.85)",
                          animation: "es-w1 1.5s ease-in-out infinite",
                        }} />
                        {/* Wave 2 */}
                        <div style={{
                          position: "absolute", top: -16, left: "-22%",
                          width: "144%", height: 36,
                          borderRadius: "50%",
                          background: "rgba(80,90,230,0.6)",
                          animation: "es-w2 1.1s ease-in-out infinite",
                        }} />
                        {/* Rising bubbles */}
                        {[
                          { s: 5,  l: "28%", b: "18%", dur: 1.6, delay: 0   },
                          { s: 9,  l: "56%", b: "8%",  dur: 2.0, delay: 0.7 },
                          { s: 4,  l: "74%", b: "25%", dur: 1.3, delay: 1.4 },
                          { s: 6,  l: "18%", b: "12%", dur: 1.7, delay: 0.3 },
                          { s: 3,  l: "44%", b: "20%", dur: 1.2, delay: 2.0 },
                          { s: 8,  l: "64%", b: "6%",  dur: 2.2, delay: 1.0 },
                        ].map(({ s, l, b, dur, delay }, i) => (
                          <div key={i} style={{
                            position: "absolute", bottom: b, left: l,
                            width: s, height: s, borderRadius: "50%",
                            background: "rgba(160,130,255,0.75)",
                            boxShadow: `0 0 ${s + 3}px rgba(140,100,255,0.5)`,
                            animation: `es-bubble ${dur}s ease-in infinite ${delay}s`,
                            pointerEvents: "none",
                          }} />
                        ))}
                      </div>

                      {/* Floating dot */}
                      <div style={{
                        position: "absolute",
                        top: 22, left: "50%",
                        width: 7, height: 7, borderRadius: "50%",
                        background: "#5B9FFF",
                        boxShadow: "0 0 8px #5B9FFF, 0 0 18px rgba(91,159,255,0.55)",
                        animation: "es-dot 1.4s ease-in-out infinite",
                      }} />

                      {/* Score overlay */}
                      <div style={{
                        position: "absolute", inset: 0,
                        display: "flex", flexDirection: "column",
                        alignItems: "center", justifyContent: "center",
                        zIndex: 1, pointerEvents: "none",
                      }}>
                        <div style={{
                          fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800,
                          fontSize: 26, color: "#fff", lineHeight: 1,
                          textShadow: "0 2px 10px rgba(0,0,0,0.7)",
                        }}>
                          {es < 1000 ? es : ((es / 1000) % 1 === 0 ? (es / 1000).toFixed(0) : (es / 1000).toFixed(1)) + "k"}
                        </div>
                        <div style={{ fontSize: 10, fontWeight: 600, color: "rgba(255,255,255,0.55)", marginTop: 4 }}>/ 10k</div>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
            <div style={{ fontSize: 11, color: "var(--text-label)", textAlign: "center", marginBottom: 10 }}>
              Points earned from contributions &amp; activity
            </div>
            {engagementOpen && (
              <div style={{ marginTop: 14, borderTop: "1px solid var(--border-subtle)", paddingTop: 14 }}>
                {engagementLog.length === 0 ? (
                  <div style={{ textAlign: "center", padding: "18px 0" }}>
                    <div style={{ fontSize: 24, marginBottom: 8 }}>📭</div>
                    <div style={{ fontSize: 12, color: "var(--text-disabled)", lineHeight: 1.6 }}>No engagement history yet.<br />Start contributing to earn points.</div>
                  </div>
                ) : (
                  <>
                    <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 10 }}>
                      {engagementLog.length} event{engagementLog.length !== 1 ? "s" : ""}
                    </div>
                    {engagementLog.map(entry => (
                      <div key={entry.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--border-subtle)", gap: 8 }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 12, color: "var(--text-secondary)", fontWeight: 500 }}>{entry.reason}</div>
                          <div style={{ fontSize: 10, color: "var(--text-disabled)", marginTop: 2 }}>
                            {new Date(entry.created_at).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}
                          </div>
                        </div>
                        <div style={{ fontSize: 13, fontWeight: 800, color: entry.change_amount > 0 ? "#1A8FBF" : "#EF4444", flexShrink: 0, fontFamily: "system-ui, -apple-system, sans-serif" }}>
                          {entry.change_amount > 0 ? "+" : ""}{Number(entry.change_amount) % 1 === 0 ? Number(entry.change_amount).toFixed(0) : Number(entry.change_amount).toFixed(2)} pts
                        </div>
                      </div>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Role progress — expandable */}
          <div style={{ background: `linear-gradient(135deg, ${ROLE_COLORS[role]}1E 0%, ${ROLE_COLORS[role]}08 100%)`, borderRadius: 16, padding: "22px", boxShadow: `0 0 28px ${ROLE_COLORS[role]}1A`, position: "relative", overflow: "hidden" }}>
            <div style={{ position: "absolute", top: -40, right: -40, width: 140, height: 140, borderRadius: "50%", background: `${ROLE_COLORS[role]}28`, filter: "blur(52px)", pointerEvents: "none" }} />
            <div style={{ position: "absolute", bottom: -30, left: -20, width: 100, height: 100, borderRadius: "50%", background: `${ROLE_COLORS[role]}14`, filter: "blur(40px)", pointerEvents: "none" }} />
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 18 }}>
              Role Ladder
            </div>
            {[
              {
                role: "newcomer",
                requirements: (() => {
                  const monthsOld = Math.floor((Date.now() - new Date(profile.created_at).getTime()) / (1000 * 60 * 60 * 24 * 30));
                  return [
                    { text: "Create your account",              check: () => true },
                    { text: "Set a username",                   check: () => !!profile.username },
                    { text: "Write a bio",                      check: () => !!profile.bio },
                    { text: "Verify your identity",             check: () => profile.is_verified },
                    { text: "Join a community",                 check: () => !!profile.community_id },
                    { text: "Earn your first engagement point", check: () => es > 0 },
                    { text: "Be active for 3+ months",          check: () => monthsOld >= 3 },
                    { text: "Reach engagement score 3,000+",    check: () => es >= 3000 },
                    { text: "Reach engagement score 6,000+",    check: () => es >= 6000 },
                    { text: "Reach engagement score 9,000+",    check: () => es >= 9000 },
                  ];
                })(),
              },
              {
                role: "contributor",
                requirements: [
                  { text: "Be a member for 3+ months", check: () => Math.floor((Date.now() - new Date(profile.created_at).getTime()) / (1000*60*60*24*30)) >= 3 },
                  { text: "Set a username", check: () => !!profile.username },
                  { text: "Write a bio", check: () => !!profile.bio },
                  { text: "Verify your identity", check: () => profile.is_verified },
                ],
              },
              {
                role: "reliable",
                requirements: [
                  { text: "Be a member for 6+ months", check: () => Math.floor((Date.now() - new Date(profile.created_at).getTime()) / (1000*60*60*24*30)) >= 6 },
                  { text: "Engagement score 4,000+", check: () => es >= 4000 },
                  { text: "Join a community", check: () => !!profile.community_id },
                  { text: "Account health 70+", check: () => ahs >= 70 },
                ],
              },
              {
                role: "champion",
                requirements: [
                  { text: "Be a member for 12+ months", check: () => Math.floor((Date.now() - new Date(profile.created_at).getTime()) / (1000*60*60*24*30)) >= 12 },
                  { text: "Engagement score 7,000+", check: () => es >= 7000 },
                  { text: "Account health 80+", check: () => ahs >= 80 },
                  { text: "Be at Reliable for 6+ months", check: () => false },
                ],
              },
              {
                role: "odogwu",
                requirements: [
                  { text: "Be at Champion for 12+ months", check: () => false },
                  { text: "Account health 90+", check: () => ahs >= 90 },
                  { text: "Engagement score 9,000+", check: () => es >= 9000 },
                  { text: "Zero missed contributions", check: () => ahs >= 95 },
                ],
              },
            ].map((r) => {
              const roles    = ["newcomer","contributor","reliable","champion","odogwu"];
              const current  = roles.indexOf(profile.role);
              const thisIdx  = roles.indexOf(r.role);
              const isDone    = thisIdx < current;
              const isCurrent = thisIdx === current;
              const isOpen    = expandedRole === r.role;
              const cfg       = getRoleConfig(r.role);
              const { Icon }  = cfg;
              return (
                <div key={r.role}>
                  <button
                    onClick={() => setExpandedRole(isOpen ? null : r.role)}
                    style={{ width: "100%", background: "none", border: "none", cursor: "pointer", padding: 0, textAlign: "left" }}
                  >
                    <div style={{
                      display: "flex", alignItems: "center", gap: 12,
                      padding: "10px 12px", borderRadius: 12, marginBottom: 4,
                      background: isCurrent ? `${cfg.color}12` : "transparent",
                      border: `1px solid ${isCurrent ? cfg.borderColor : "transparent"}`,
                      boxShadow: isCurrent ? `0 0 14px ${cfg.glow}` : "none",
                      transition: "all 0.15s",
                    }}>
                      {/* Icon circle */}
                      <div style={{
                        width: 36, height: 36, borderRadius: "50%", flexShrink: 0,
                        background: isDone ? cfg.gradient : isCurrent ? `${cfg.color}20` : "var(--bg-input)",
                        border: `2px solid ${isDone || isCurrent ? cfg.borderColor : "var(--border-strong)"}`,
                        display: "flex", alignItems: "center", justifyContent: "center",
                        boxShadow: isCurrent ? `0 0 8px ${cfg.glow}` : "none",
                      }}>
                        {isDone ? (
                          <span style={{ fontSize: 12, color: cfg.textColor, fontWeight: 800 }}>✓</span>
                        ) : (
                          <span style={{ display: "flex", alignItems: "center", animation: isCurrent ? cfg.iconAnimation : "none" }}>
                            <Icon size={16} strokeWidth={2} color={isCurrent ? cfg.color : "var(--text-disabled)"} />
                          </span>
                        )}
                      </div>
                      {/* Label */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                          <span style={{ fontSize: 13, fontWeight: 700, color: isCurrent || isDone ? cfg.color : "var(--text-disabled)" }}>
                            {cfg.name}
                          </span>
                          {isCurrent && (
                            <span style={{ fontSize: 10, padding: "1px 7px", borderRadius: 99, background: `${cfg.color}22`, color: cfg.color, fontWeight: 700, border: `1px solid ${cfg.borderColor}` }}>
                              CURRENT
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 11, color: "var(--text-disabled)" }}>{r.requirements.length} requirements</div>
                      </div>
                      {/* Chevron */}
                      <span style={{ fontSize: 14, color: "var(--text-disabled)", transition: "transform 0.2s", display: "inline-block", transform: isOpen ? "rotate(90deg)" : "rotate(0deg)" }}>›</span>
                    </div>
                  </button>
                  {isOpen && (
                    <div style={{ margin: "0 12px 8px 60px", padding: "10px 14px", background: `${cfg.color}08`, border: `1px solid ${cfg.borderColor}`, borderRadius: 10 }}>
                      {r.requirements.map(req => {
                        const met = req.check();
                        return (
                          <div key={req.text} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 0", borderBottom: "1px solid var(--border-subtle)" }}>
                            <div style={{ width: 16, height: 16, borderRadius: "50%", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9,
                              background: met ? "rgba(34,197,94,0.15)" : "var(--bg-card)",
                              border: `1.5px solid ${met ? "#22C55E55" : "var(--border-strong)"}`,
                              color: met ? "#22C55E" : "var(--text-disabled)",
                            }}>
                              {met ? "✓" : ""}
                            </div>
                            <span style={{ fontSize: 12, color: met ? "var(--text-secondary)" : "var(--text-label)" }}>{req.text}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Account details */}
          <div style={{ background: "linear-gradient(135deg, rgba(212,168,32,0.12) 0%, rgba(212,168,32,0.04) 100%)", borderRadius: 16, padding: "22px", boxShadow: "0 0 28px rgba(212,168,32,0.09)", position: "relative", overflow: "hidden" }}>
            <div style={{ position: "absolute", top: -40, right: -40, width: 140, height: 140, borderRadius: "50%", background: "rgba(212,168,32,0.2)", filter: "blur(52px)", pointerEvents: "none" }} />
            <div style={{ position: "absolute", bottom: -30, left: -20, width: 100, height: 100, borderRadius: "50%", background: "rgba(240,201,58,0.1)", filter: "blur(40px)", pointerEvents: "none" }} />
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 18 }}>
              Account Details
            </div>
            {[
              { label: "Full name",    val: profile.full_name },
              { label: "Username",     val: profile.username ? `@${profile.username}` : "Not set" },
              { label: "Email",        val: email },
              { label: "Phone",        val: profile.phone || "Not set" },
              { label: "Date of birth",val: fmt(profile.date_of_birth) },
              { label: "Birthday in",  val: daysLeft === 0 ? "Today! 🎉" : `${daysLeft} days` },
              { label: "Member since", val: memberSince },
              { label: "Verified",     val: profile.is_verified ? "✓ Identity verified" : "⚠ Pending verification" },
            ].map((r) => (
              <div key={r.label} style={{
                display: "flex", justifyContent: "space-between", alignItems: "center",
                padding: "10px 0", borderBottom: "1px solid var(--border-subtle)", fontSize: 13,
              }}>
                <span style={{ color: "var(--text-muted)" }}>{r.label}</span>
                <span style={{ color: "var(--text-primary)", fontWeight: 600, textAlign: "right", maxWidth: "60%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {r.val}
                </span>
              </div>
            ))}
            <button
              onClick={() => setActiveTab("Edit Profile")}
              style={{
                marginTop: 16, width: "100%", padding: "10px", borderRadius: 10,
                background: "rgba(212,168,32,0.08)", border: "1px solid rgba(212,168,32,0.2)",
                color: "#F0C93A", fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "system-ui, -apple-system, sans-serif",
              }}
            >
              Edit profile →
            </button>
          </div>

          {/* $CELY summary */}
          <div style={{ background: "rgba(212,168,32,0.05)", border: "1px solid rgba(212,168,32,0.15)", borderRadius: 16, padding: "22px" }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 18 }}>
              🪙 $CELY Summary
            </div>
            <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 40, color: "#F0C93A", marginBottom: 4 }}>
              {(profile.cely_balance || 0).toLocaleString()}
            </div>
            <div style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 20 }}>Total $CELY earned (testnet)</div>

            {[
              { label: "Signup bonus",         val: "500 $CELY",   done: true },
              { label: "Identity verification", val: "800 $CELY",   done: profile.is_verified },
              { label: "Early Adopter bonus",   val: "1,000 $CELY", done: profile.is_verified },
              { label: "First contribution",    val: "100 $CELY",   done: false },
              { label: "First task",            val: "500 $CELY",   done: false },
              { label: "First referral",        val: "1,000 $CELY", done: false },
            ].map((s) => (
              <div key={s.label} style={{
                display: "flex", justifyContent: "space-between", alignItems: "center",
                padding: "8px 0", borderBottom: "1px solid var(--border-subtle)", fontSize: 13,
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 14 }}>{s.done ? "✅" : "⭕"}</span>
                  <span style={{ color: s.done ? "var(--text-secondary)" : "var(--text-disabled)" }}>{s.label}</span>
                </div>
                <span style={{ color: s.done ? "#F0C93A" : "var(--text-disabled)", fontWeight: 700 }}>{s.val}</span>
              </div>
            ))}

            <div style={{ marginTop: 16, padding: "12px 14px", background: "var(--bg-card)", borderRadius: 10, fontSize: 12, color: "var(--text-label)", lineHeight: 1.7 }}>
              $CELY converts to real tokens at TGE (Q2 2026) at 1:1 ratio with 12-month linear vesting.
            </div>
          </div>
        </div>
          </>
        ) : (
          <div style={{ background: "rgba(212,168,32,0.06)", border: "1px solid rgba(212,168,32,0.2)", borderRadius: 16, padding: "28px 20px", textAlign: "center" }}>
            <div style={{ fontSize: 36, marginBottom: 12 }}>🔒</div>
            <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 16, color: "var(--text-primary)", marginBottom: 8 }}>Reputation unlocks after verification</div>
            <div style={{ fontSize: 13, color: "var(--text-muted)", lineHeight: 1.7, maxWidth: 300, margin: "0 auto 18px" }}>
              Your health score, engagement score, and role become active once your identity is verified.
            </div>
            <button
              onClick={() => setShowKycSheet(true)}
              style={{ padding: "10px 22px", borderRadius: 10, border: "none", background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 13, cursor: "pointer" }}
            >
              Verify identity →
            </button>
          </div>
        )}
        </div>
      )}

      {/* ══ TAB: EDIT PROFILE ══ */}
      {activeTab === "Edit Profile" && (
        <div style={{ maxWidth: 600 }}>
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 16, padding: "28px" }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 24 }}>Edit your profile</div>

            {saved && (
              <div style={{ marginBottom: 20, padding: "13px 16px", background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.25)", borderRadius: 10, fontSize: 13, color: "#86EFAC", display: "flex", gap: 8, alignItems: "center" }}>
                ✅ Profile saved successfully!
              </div>
            )}
            {error && (
              <div style={{ marginBottom: 20, padding: "13px 16px", background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.25)", borderRadius: 10, fontSize: 13, color: "#FCA5A5" }}>
                {error}
              </div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>

              {/* Avatar upload */}
              <div>
                <label style={LABEL}>Profile picture</label>
                <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                  <div style={{
                    width: 72, height: 72, borderRadius: "50%", flexShrink: 0,
                    background: profile.avatar_url ? "transparent" : `linear-gradient(135deg,${ROLE_COLORS[role]},${ROLE_COLORS[role]}66)`,
                    border: `2px solid ${ROLE_COLORS[role]}66`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 28,
                    color: "var(--text-primary)", overflow: "hidden",
                  }}>
                    {profile.avatar_url
                      ? <img src={profile.avatar_url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                      : profile.full_name?.[0]?.toUpperCase() || "?"}
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      style={{ display: "none" }}
                      onChange={e => { const f = e.target.files?.[0]; if (f) uploadAvatar(f); e.target.value = ""; }}
                    />
                    <button
                      onClick={() => avatarInputRef.current?.click()}
                      disabled={avatarUploading}
                      style={{
                        display: "flex", alignItems: "center", gap: 7,
                        padding: "8px 14px", borderRadius: 10, cursor: avatarUploading ? "not-allowed" : "pointer",
                        background: "var(--bg-input)", border: "1px solid var(--border-input)",
                        color: "var(--text-primary)", fontSize: 13, fontWeight: 600,
                        opacity: avatarUploading ? 0.6 : 1,
                      }}
                    >
                      <Camera size={14} />
                      {avatarUploading ? "Uploading…" : "Upload photo"}
                    </button>
                    {profile.avatar_url && (
                      <button
                        onClick={removeAvatar}
                        disabled={avatarUploading}
                        style={{
                          display: "flex", alignItems: "center", gap: 7,
                          padding: "6px 14px", borderRadius: 10, cursor: "pointer",
                          background: "transparent", border: "1px solid var(--border-subtle)",
                          color: "var(--text-muted)", fontSize: 12, fontWeight: 600,
                        }}
                      >
                        <X size={12} /> Remove photo
                      </button>
                    )}
                    <div style={{ fontSize: 11, color: "var(--text-disabled)" }}>
                      JPEG, PNG, WebP or GIF — max 2 MB
                    </div>
                  </div>
                </div>
                {avatarError && (
                  <div style={{ marginTop: 8, fontSize: 12, color: "#FCA5A5" }}>{avatarError}</div>
                )}
              </div>

              <div>
                <label style={LABEL}>Full legal name</label>
                <input style={INPUT} type="text" value={editName} onChange={(e) => setEditName(e.target.value)} />
              </div>

              <div>
                <label style={LABEL}>Username</label>
                <div style={{ position: "relative" }}>
                  <span style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "var(--text-disabled)", fontSize: 15, pointerEvents: "none" }}>@</span>
                  <input style={{ ...INPUT, paddingLeft: 30 }} type="text" value={editUsername}
                    onChange={(e) => setEditUsername(e.target.value.toLowerCase().replace(/\s/g, "_"))}
                    placeholder="your_handle" />
                </div>
              </div>

              <div>
                <label style={LABEL}>Phone number</label>
                <input style={INPUT} type="tel" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} placeholder="+234 800 000 0000" />
              </div>

              <div>
                <label style={LABEL}>Date of birth{!profile.date_of_birth && <span style={{ color: "#EF4444" }}> *</span>}</label>
                {profile.date_of_birth ? (
                  <div style={{ padding: "13px 16px", background: "var(--bg-input)", border: "1px solid var(--border-input)", borderRadius: 12, fontSize: 15, color: "var(--text-muted)" }}>
                    {new Date(profile.date_of_birth).toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric" })}
                    <span style={{ fontSize: 11, marginLeft: 10, color: "var(--text-disabled)" }}>Cannot be changed</span>
                  </div>
                ) : (
                  <>
                    <input style={INPUT} type="date" value={editDob} onChange={(e) => setEditDob(e.target.value)}
                      max={new Date(Date.now() - 18 * 365.25 * 86400000).toISOString().slice(0, 10)} />
                    <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 6 }}>
                      Your birthday determines when your community sends you contributions. This can only be set once.
                    </div>
                  </>
                )}
              </div>

              <div>
                <label style={LABEL}>Bio</label>
                <textarea
                  style={{ ...INPUT, minHeight: 90, resize: "vertical" } as React.CSSProperties}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  placeholder="Tell your community about yourself…"
                  maxLength={200}
                />
                <div style={{ fontSize: 11, color: "var(--text-disabled)", marginTop: 4, textAlign: "right" }}>
                  {editBio.length}/200
                </div>
              </div>

              <div>
                <label style={LABEL}>Location</label>
                <div style={{ position: "relative" }}>
                  <MapPin size={14} style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", flexShrink: 0 }} />
                  <input
                    style={{ ...INPUT, paddingLeft: 36 }}
                    type="text"
                    placeholder="City, Country — e.g. Lagos, Nigeria"
                    value={editLocation}
                    onChange={e => setEditLocation(e.target.value.slice(0, 60))}
                    maxLength={60}
                  />
                </div>
              </div>

              <button
                onClick={saveProfile}
                disabled={saving}
                style={{
                  width: "100%", padding: "14px", borderRadius: 12, border: "none",
                  background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18",
                  fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 15,
                  cursor: saving ? "not-allowed" : "pointer", opacity: saving ? 0.7 : 1, transition: "all 0.2s",
                }}
              >
                {saving ? "Saving…" : "Save Changes →"}
              </button>
            </div>
          </div>

          {/* Delivery Address */}
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 16, padding: "28px", marginTop: 16 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 6 }}>Delivery Address</div>
            <div style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 20, lineHeight: 1.6 }}>
              Add your address so community members can send wishlist gifts directly to you.
            </div>

            {savedAddr && (
              <div style={{ marginBottom: 16, padding: "13px 16px", background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.25)", borderRadius: 10, fontSize: 13, color: "#86EFAC" }}>
                ✅ Delivery address saved!
              </div>
            )}
            {addrError && (
              <div style={{ marginBottom: 16, padding: "13px 16px", background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.25)", borderRadius: 10, fontSize: 13, color: "#FCA5A5" }}>
                {addrError}
              </div>
            )}

            {!editAddress ? (
              <div style={{
                border: "1px dashed var(--border-default)", borderRadius: 12,
                padding: "24px", textAlign: "center", marginBottom: 16,
              }}>
                <div style={{ fontSize: 28, marginBottom: 8 }}>📦</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)", marginBottom: 4 }}>
                  No delivery address yet
                </div>
                <div style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.6 }}>
                  Add a delivery address so loved ones can send wishlist gifts to you
                </div>
              </div>
            ) : null}

            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div>
                <label style={LABEL}>Address</label>
                <textarea
                  style={{ ...INPUT, minHeight: 72, resize: "vertical" } as React.CSSProperties}
                  value={editAddress}
                  onChange={e => setEditAddress(e.target.value)}
                  placeholder="House number, street, city, state…"
                  rows={3}
                />
              </div>
              <div>
                <label style={LABEL}>Phone (for delivery)</label>
                <input
                  style={INPUT}
                  type="tel"
                  value={editShipPhone}
                  onChange={e => setEditShipPhone(e.target.value)}
                  placeholder="+234 800 000 0000"
                />
              </div>
              <button
                onClick={saveAddress}
                disabled={savingAddr}
                style={{
                  width: "100%", padding: "14px", borderRadius: 12, border: "none",
                  background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18",
                  fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 15,
                  cursor: savingAddr ? "not-allowed" : "pointer", opacity: savingAddr ? 0.7 : 1,
                }}
              >
                {savingAddr ? "Saving…" : "Save Address →"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══ TAB: VERIFICATION ══ */}
      {activeTab === "Verification" && (
        <div style={{ maxWidth: 600 }}>
          {profile.is_verified ? (
            <div style={{ background: "rgba(34,197,94,0.06)", border: "1px solid rgba(34,197,94,0.2)", borderRadius: 16, padding: "32px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
                <VerifiedBadge size="lg" />
                <div>
                  <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 20, color: "var(--text-primary)" }}>Identity Verified</div>
                  <div style={{ fontSize: 12, color: "#22C55E", marginTop: 2 }}>Your NIN has been confirmed via {profile.kyc_status === "verified" ? "Prembly" : "our identity provider"}</div>
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
                {[
                  { label: "Verified name", val: profile.verified_name || profile.full_name },
                  { label: "Verified DOB",  val: profile.verified_dob
                      ? new Date(profile.verified_dob).toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric" })
                      : "On file" },
                  { label: "Provider",      val: profile.kyc_status === "verified" ? "Prembly (NIMC)" : "Identity provider" },
                  { label: "Status",        val: "Verified ✓" },
                ].map((r) => (
                  <div key={r.label} style={{ display: "flex", justifyContent: "space-between", padding: "11px 0", borderBottom: "1px solid var(--border-subtle)", fontSize: 13 }}>
                    <span style={{ color: "var(--text-muted)" }}>{r.label}</span>
                    <span style={{ color: "var(--text-primary)", fontWeight: 600 }}>{r.val}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {/* Banner */}
              <div style={{ background: "rgba(212,168,32,0.08)", border: "1px solid rgba(212,168,32,0.25)", borderRadius: 14, padding: "18px 20px", display: "flex", alignItems: "flex-start", gap: 14 }}>
                <div style={{ fontSize: 28, flexShrink: 0 }}>🛡️</div>
                <div>
                  <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 15, color: "#F0C93A", marginBottom: 4 }}>Verify your identity to unlock payouts</div>
                  <div style={{ fontSize: 13, color: "var(--text-muted)", lineHeight: 1.6 }}>
                    You need to verify your NIN before you can receive birthday contributions from your community. Verification also earns you 800 $CELY instantly.
                  </div>
                </div>
              </div>

              {/* Benefits */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                {[
                  { icon: "🪙", title: "+800 $CELY",        desc: "Instant reward on verification" },
                  { icon: "🎂", title: "Birthday payouts",  desc: "Unlock your birthday contribution window" },
                  { icon: "⭐", title: "1.5× Multiplier",   desc: "All future $CELY earnings boosted" },
                  { icon: "✅", title: "Trusted member",    desc: "Verified badge on your profile" },
                ].map((b) => (
                  <div key={b.title} style={{ padding: "14px", background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 12 }}>
                    <div style={{ fontSize: 20, marginBottom: 6 }}>{b.icon}</div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", marginBottom: 3 }}>{b.title}</div>
                    <div style={{ fontSize: 11, color: "var(--text-muted)", lineHeight: 1.5 }}>{b.desc}</div>
                  </div>
                ))}
              </div>

              <button
                onClick={() => setShowKycSheet(true)}
                style={{
                  width: "100%", padding: "14px", borderRadius: 12, border: "none",
                  background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18",
                  fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 15, cursor: "pointer",
                }}
              >
                Verify with NIN → Earn 800 $CELY
              </button>

              <div style={{ fontSize: 11, color: "var(--text-disabled)", textAlign: "center", lineHeight: 1.7 }}>
                Your NIN is hashed and never stored in plain text. Protected under NDPR.
              </div>
            </div>
          )}
        </div>
      )}

      {/* KYC Bottom Sheet */}
      {showKycSheet && (
        <div
          onClick={() => setShowKycSheet(false)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", zIndex: 200, display: "flex", alignItems: "flex-end", justifyContent: "center" }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{ width: "100%", maxWidth: 520, background: "var(--bg-secondary)", borderRadius: "20px 20px 0 0", padding: "28px 24px calc(36px + env(safe-area-inset-bottom))", animation: "sheet-enter 0.25s ease-out forwards" }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
              <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 17, color: "var(--text-primary)" }}>NIN Verification</div>
              <button onClick={() => setShowKycSheet(false)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", padding: 4 }}>
                <X size={20} />
              </button>
            </div>
            <KYCVerificationForm
              onSuccess={handleKycSuccess}
              onCancel={() => setShowKycSheet(false)}
              initialDob={profile?.date_of_birth ? profile.date_of_birth.slice(0, 10) : undefined}
            />
          </div>
        </div>
      )}

      {/* ══ TAB: SECURITY ══ */}
      {activeTab === "Security" && (
        <div style={{ maxWidth: 520 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>

            {/* Change password */}
            <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 16, padding: "24px" }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 20 }}>Change Password</div>

              {passMsg && (
                <div style={{
                  marginBottom: 16, padding: "12px 14px", borderRadius: 10, fontSize: 13,
                  background: passMsg.includes("success") ? "rgba(34,197,94,0.1)" : "rgba(239,68,68,0.1)",
                  border: `1px solid ${passMsg.includes("success") ? "rgba(34,197,94,0.25)" : "rgba(239,68,68,0.25)"}`,
                  color: passMsg.includes("success") ? "#86EFAC" : "#FCA5A5",
                }}>
                  {passMsg}
                </div>
              )}

              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div>
                  <label style={LABEL}>New password</label>
                  <input style={INPUT} type="password" value={newPass} onChange={(e) => setNewPass(e.target.value)} placeholder="At least 8 characters" />
                </div>
                <div>
                  <label style={LABEL}>Confirm new password</label>
                  <input style={INPUT} type="password" value={confirmPass} onChange={(e) => setConfirmPass(e.target.value)} placeholder="Repeat new password" />
                  {confirmPass && newPass !== confirmPass && (
                    <p style={{ fontSize: 12, color: "#EF4444", marginTop: 4 }}>Passwords do not match</p>
                  )}
                </div>
                <button
                  onClick={changePassword}
                  disabled={passLoading || !newPass || !confirmPass}
                  style={{
                    padding: "12px", borderRadius: 10, border: "none",
                    background: "rgba(212,168,32,0.1)", color: "#F0C93A",
                    outline: "1px solid rgba(212,168,32,0.2)",
                    fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 14,
                    cursor: passLoading || !newPass || !confirmPass ? "not-allowed" : "pointer",
                    opacity: passLoading || !newPass || !confirmPass ? 0.5 : 1,
                  }}
                >
                  {passLoading ? "Updating…" : "Update Password"}
                </button>
              </div>
            </div>

            {/* Security info */}
            <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 16, padding: "24px" }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 16 }}>Account Security</div>
              {[
                { icon: "🔐", label: "BVN Linked",          val: profile.is_verified ? "Yes" : "Not yet", ok: profile.is_verified },
                { icon: "📧", label: "Email",               val: email, ok: true },
                { icon: "📱", label: "Phone",               val: profile.phone || "Not set", ok: !!profile.phone },
                { icon: "🛡️", label: "Identity verified",   val: profile.is_verified ? "Verified" : "Pending", ok: profile.is_verified },
                { icon: "🔒", label: "Two-factor auth",     val: "Coming soon", ok: false },
              ].map((s) => (
                <div key={s.label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "11px 0", borderBottom: "1px solid var(--border-subtle)", fontSize: 13 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span style={{ fontSize: 16 }}>{s.icon}</span>
                    <span style={{ color: "var(--text-secondary)" }}>{s.label}</span>
                  </div>
                  <span style={{ color: s.ok ? "#22C55E" : "var(--text-disabled)", fontWeight: 600 }}>{s.val}</span>
                </div>
              ))}
            </div>

            {/* Danger zone */}
            <div style={{ background: "rgba(239,68,68,0.04)", border: "1px solid rgba(239,68,68,0.15)", borderRadius: 16, padding: "24px" }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: "#FCA5A5", marginBottom: 6 }}>⚠️ Danger Zone</div>
              <p style={{ fontSize: 13, color: "var(--text-muted)", lineHeight: 1.7, marginBottom: 16 }}>
                Account closure requires a 30-day notice period. All pending contributions will be honoured and any upcoming birthday payout will be paid before closure. Outstanding defaults must be settled first.
              </p>
              <button style={{
                padding: "10px 18px", borderRadius: 10, border: "none", cursor: "pointer",
                background: "rgba(239,68,68,0.1)", color: "#FCA5A5",
                outline: "1px solid rgba(239,68,68,0.2)",
                fontSize: 13, fontWeight: 600, fontFamily: "system-ui, -apple-system, sans-serif",
              }}>
                Request account closure
              </button>
            </div>

            {/* Sign out */}
            <button
              onClick={handleLogout}
              style={{
                display: "flex", alignItems: "center", gap: 10,
                padding: "14px 20px", borderRadius: 14, border: "none", cursor: "pointer",
                background: "var(--bg-card)", outline: "1px solid var(--border-default)",
                color: "var(--text-secondary)", fontSize: 14, fontWeight: 600,
                fontFamily: "system-ui, -apple-system, sans-serif", width: "100%",
              }}
            >
              <LogOut size={16} strokeWidth={2} />
              Sign out
            </button>
          </div>
        </div>
      )}

      {/* ══ TAB: NOTIFICATIONS ══ */}
      {activeTab === "Notifications" && (
        <div style={{ maxWidth: 560 }}>
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 16, padding: "24px" }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 20 }}>Notification Preferences</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {([
                { key: "birthday_due"       as const, Icon: Cake,          title: "Birthday contribution reminders", desc: "48h and 24h before a contribution is due",      color: "#D4A820" },
                { key: "low_balance"        as const, Icon: AlertTriangle,  title: "Low wallet balance alert",        desc: "When your balance drops below your threshold",   color: "#F97316" },
                { key: "monthly_projection" as const, Icon: Calendar,       title: "Monthly spend projection",        desc: "Sent on the 1st of every month",                 color: "#1A8FBF" },
                { key: "gift_received"      as const, Icon: Gift,           title: "Gift received",                   desc: "When someone sends you a birthday gift",         color: "#22C55E" },
                { key: "cely_earned"        as const, Icon: Coins,          title: "$CELY earned",                    desc: "When you earn $CELY from any action",            color: "#F0C93A" },
                { key: "role_upgrade"       as const, Icon: Trophy,         title: "Role upgrade",                    desc: "When you level up to a new role",                color: "#8B5CF6" },
                { key: "task_completed"     as const, Icon: CheckCircle2,   title: "Task completed",                  desc: "When a task is marked as complete",              color: "#22C55E" },
                { key: "mentions"           as const, Icon: MessageCircle,  title: "Community mentions",              desc: "When someone mentions you in chat",              color: "#1A8FBF" },
                { key: "announcements"      as const, Icon: Newspaper,      title: "Platform announcements",          desc: "Celeray product and roadmap updates",            color: "#8B5CF6" },
              ] as const).map((n) => {
                const on = notifPrefs[n.key];
                return (
                  <div key={n.key} style={{
                    display: "flex", alignItems: "center", gap: 14, padding: "14px 16px",
                    background: "var(--bg-card)", border: "1px solid var(--border-subtle)",
                    borderRadius: 12,
                  }}>
                    <div style={{ width: 36, height: 36, borderRadius: "50%", background: `${n.color}18`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      <n.Icon size={16} color={n.color} strokeWidth={2} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", marginBottom: 2 }}>{n.title}</div>
                      <div style={{ fontSize: 11, color: "var(--text-label)", lineHeight: 1.5 }}>{n.desc}</div>
                    </div>
                    <div
                      onClick={() => toggleNotif(n.key)}
                      style={{
                        width: 40, height: 22, borderRadius: 99, flexShrink: 0,
                        background: on ? `linear-gradient(90deg,${n.color}88,${n.color})` : "var(--border-default)",
                        position: "relative", cursor: "pointer", transition: "all 0.3s",
                        opacity: savingNotif ? 0.6 : 1,
                      }}
                    >
                      <div style={{
                        position: "absolute", top: 3, width: 16, height: 16,
                        borderRadius: "50%", background: "white",
                        left: on ? 21 : 3, transition: "left 0.3s",
                        boxShadow: "0 1px 4px rgba(0,0,0,0.3)",
                      }} />
                    </div>
                  </div>
                );
              })}
            </div>
            <p style={{ marginTop: 16, fontSize: 12, color: "var(--text-disabled)", lineHeight: 1.7, textAlign: "center" }}>
              Full notification customisation with push, SMS, and email channel selection comes in the next update.
            </p>
          </div>
        </div>
      )}

    </div>
  </TwoTonePage>
  );
}