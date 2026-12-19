"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/db/client";
import { getCachedProfile } from "@/lib/profile-cache";
import VerifiedBadge from "@/components/VerifiedBadge";
import RoleBadge from "@/components/RoleBadge";
import { Skeleton } from "@/components/loading/Skeleton";
import { QRCodeSVG } from "qrcode.react";
import { ResponsiveContainer, AreaChart, Area, Tooltip } from "recharts";
import {
  QrCode, Copy, Share2, ChevronDown, GripHorizontal,
  Search, ChevronRight, HeartHandshake, Zap, X, Gift,
  Cake, Megaphone, Coins, Hash, MessageSquare,
  Ticket, Gamepad2,
} from "lucide-react";
import BirthdayDetailModal, { type DetailMember } from "@/components/birthdays/BirthdayDetailModal";

// ── Types ──────────────────────────────────────────────────────────────────

type Profile = {
  id: string; full_name: string; username?: string;
  role: string; tier: string; is_verified: boolean;
  engagement_score: number; community_id?: string; date_of_birth?: string;
  avatar_url?: string | null;
};

type Member = {
  id: string; full_name: string; username?: string;
  role: string; tier: string; is_verified: boolean;
  engagement_score: number; account_health: number;
  date_of_birth?: string; avatar_url?: string | null;
};

type Channel = {
  id: string; community_id: string; name: string;
  type: "text" | "birthday" | "announcement" | "games";
  description?: string; position: number;
};

type BdayProgress = { received: number; expected: number; pct: number };

type ActivityItem = {
  id: string;
  kind: "message" | "contribution";
  userId: string; userName: string; userRole: string;
  channel?: string; content?: string; celyEarned?: number;
  amount?: number; recipientName?: string;
  createdAt: string;
};

type ChartPoint = { label: string; amount: number };

// ── Constants ──────────────────────────────────────────────────────────────

const ROLE_COLORS: Record<string, string> = {
  newcomer: "#888888", contributor: "#1A8FBF",
  reliable: "#22C55E", champion: "#D4A820", odogwu: "#8B5CF6",
};
const ROLE_ORDER = ["odogwu", "champion", "reliable", "contributor", "newcomer"];
const AVATAR_PALETTE = [
  "#D4A820", "#1A8FBF", "#22C55E", "#8B5CF6",
  "#EF4444", "#F97316", "#EC4899", "#14B8A6",
];

// ── Helpers ────────────────────────────────────────────────────────────────

function avatarColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h << 5) - h + name.charCodeAt(i);
  return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length];
}

function daysUntil(dob?: string): number | null {
  if (!dob) return null;
  const now = new Date();
  const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const b = new Date(dob);
  const next = new Date(now.getFullYear(), b.getMonth(), b.getDate());
  if (next < todayMid) next.setFullYear(now.getFullYear() + 1);
  return Math.round((next.getTime() - todayMid.getTime()) / 86400000);
}

function nextBirthdayDate(dob: string): string {
  const [, mm, dd] = dob.split("-");
  const now = new Date();
  const y = now.getFullYear();
  const todayStr = `${y}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const thisYearBday = `${y}-${mm}-${dd}`;
  return thisYearBday >= todayStr ? thisYearBday : `${y + 1}-${mm}-${dd}`;
}

function timeAgo(d: string): string {
  const diff = Date.now() - new Date(d).getTime();
  const m = Math.floor(diff / 60000);
  const h = Math.floor(diff / 3600000);
  const dy = Math.floor(diff / 86400000);
  if (m < 1)  return "just now";
  if (m < 60) return `${m}m`;
  if (h < 24) return `${h}h`;
  return `${dy}d`;
}

function formatPool(n: number): string {
  if (n >= 1_000_000) return `₦${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000)     return `₦${(n / 1_000).toFixed(1)}K`;
  return `₦${n.toLocaleString()}`;
}

function getChannelIcon(ch: Channel): React.ReactElement {
  if (ch.type === "birthday")                           return <Cake       size={18} color="#D4A820" strokeWidth={1.8} />;
  if (ch.type === "announcement")                       return <Megaphone  size={18} color="#8B5CF6" strokeWidth={1.8} />;
  if (ch.type === "games")                              return <Gamepad2   size={18} color="#8B5CF6" strokeWidth={1.8} />;
  if (ch.name.toLowerCase().includes("gift"))           return <Gift       size={18} color="#EC4899" strokeWidth={1.8} />;
  if (ch.name.toLowerCase().includes("contribut"))      return <Coins      size={18} color="#22C55E" strokeWidth={1.8} />;
  if (ch.name.toLowerCase().includes("general"))        return <MessageSquare size={18} color="#1A8FBF" strokeWidth={1.8} />;
  return <Hash size={18} color="var(--icon-muted)" strokeWidth={2} />;
}

function getChannelIconBg(ch: Channel): string {
  if (ch.type === "birthday")                           return "rgba(212,168,32,0.12)";
  if (ch.type === "announcement")                       return "rgba(139,92,246,0.12)";
  if (ch.type === "games")                              return "rgba(139,92,246,0.10)";
  if (ch.name.toLowerCase().includes("gift"))           return "rgba(236,72,153,0.10)";
  if (ch.name.toLowerCase().includes("contribut"))      return "rgba(34,197,94,0.10)";
  if (ch.name.toLowerCase().includes("general"))        return "rgba(26,143,191,0.10)";
  return "rgba(255,255,255,0.06)";
}

function seedChart(): ChartPoint[] {
  const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const now = new Date();
  const vals = [28000, 35000, 41000, 38000, 52000, 47000];
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
    return { label: months[d.getMonth()], amount: vals[i] };
  });
}

// ── Inline avatar ──────────────────────────────────────────────────────────

function MiniAvatar({ name, size = 36, pulse = false, avatarUrl }: { name: string; size?: number; pulse?: boolean; avatarUrl?: string | null }) {
  const bg = avatarColor(name || "?");
  const [imgError, setImgError] = useState(false);
  return (
    <div style={{
      width: size, height: size, borderRadius: "50%", flexShrink: 0,
      background: `linear-gradient(135deg,${bg},${bg}bb)`,
      display: "flex", alignItems: "center", justifyContent: "center",
      fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800,
      fontSize: Math.round(size * 0.38), color: "white",
      animation: pulse ? "pulse-ring 2s ease-out infinite" : undefined,
      overflow: "hidden",
    }}>
      {avatarUrl && !imgError ? (
        <img src={avatarUrl} onError={() => setImgError(true)} style={{ width: "100%", height: "100%", objectFit: "cover" }} alt={name} />
      ) : (
        (name || "?")[0].toUpperCase()
      )}
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────

type InitialData = {
  prof: Profile;
  comm: { name: string; member_count: number } | null;
  channels: Channel[];
  members: Member[];
  messages: any[];
  contribActivity: any[];
  communityId: string;
} | null;

export default function CommunityPageClient({ userId, initialData }: { userId: string; initialData: InitialData }) {
  const sb     = createClient();
  const router = useRouter();

  const [loading,      setLoading]     = useState(!initialData);
  const [me,           setMe]          = useState<Profile | null>(initialData?.prof ?? null);
  const [commName,     setCommName]    = useState(initialData?.comm?.name ?? "My Community");
  const [commId,       setCommId]      = useState<string | null>(initialData?.communityId ?? null);
  const [memberCount,  setMemberCount] = useState(initialData?.comm?.member_count ?? 0);
  const [period,       setPeriod]      = useState<"month" | "year" | "all">("month");
  const [poolMonth,    setPoolMonth]   = useState(0);
  const [poolYear,     setPoolYear]    = useState(0);
  const [poolAll,      setPoolAll]     = useState(0);
  const [chartData,    setChartData]   = useState<ChartPoint[]>([]);
  const [members,      setMembers]     = useState<Member[]>(initialData?.members ?? []);
  const [channels,     setChannels]    = useState<Channel[]>(initialData?.channels ?? []);
  const [bdayMembers,  setBdayMembers] = useState<Member[]>([]);
  const [detailMember, setDetailMember] = useState<DetailMember | null>(null);
  const [activity,     setActivity]    = useState<ActivityItem[]>([]);
  const [drawerOpen,   setDrawerOpen]  = useState(false);
  const [activeTab,    setActiveTab]   = useState<"channels" | "members">("channels");
  const [memberSearch, setSearch]      = useState("");
  const [qrOpen,       setQrOpen]      = useState(false);
  const [copied,       setCopied]      = useState(false);
  const [onlineIds,    setOnlineIds]   = useState<Set<string>>(new Set());
  const [bdayProgress, setBdayProgress] = useState<Record<string, BdayProgress>>({});
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [newGameAlert, setNewGameAlert] = useState(false);
  const [ongoingGame,  setOngoingGame]  = useState(false);

  // ── Phase 8: single Promise.all data fetch ────────────────────────────

  useEffect(() => {
    async function load() {
      // ── Determine data source ────────────────────────────────────────────
      let currentUserId: string;
      let activeChannels: Channel[];
      let activeMembers: Member[];

      if (initialData) {
        // Server pre-fetched the primary data — build derived state and skip to secondary
        currentUserId = userId;
        activeChannels = initialData.channels;
        activeMembers = initialData.members;

        const profileMap: Record<string, Member> = Object.fromEntries(activeMembers.map(m => [m.id, m]));
        const msgItems: ActivityItem[] = initialData.messages.map((m: any) => ({
          id: m.id, kind: "message" as const,
          userId: m.user_id, userName: m.author_name,
          userRole: m.author_role, channel: m.channel,
          content: m.content, celyEarned: m.cely_earned, createdAt: m.created_at,
        }));
        const contribItems: ActivityItem[] = initialData.contribActivity
          .filter((t: any) => profileMap[t.user_id])
          .map((t: any) => {
            const sender = profileMap[t.user_id];
            const recipientProfile = t.recipient_id ? profileMap[t.recipient_id] : null;
            return {
              id: t.id, kind: "contribution" as const,
              userId: t.user_id,
              userName: sender?.full_name || "Unknown",
              userRole: sender?.role || "newcomer",
              amount: t.amount,
              recipientName: t.type === "contribution"
                ? (recipientProfile?.full_name || t.description?.match(/for ([^(]+)/)?.[1]?.trim() || "someone")
                : undefined,
              createdAt: t.created_at,
            };
          });
        setActivity(
          [...msgItems, ...contribItems]
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
            .slice(0, 20)
        );

        const bdays = activeMembers
          .filter(m => daysUntil(m.date_of_birth) !== null)
          .sort((a, b) => (daysUntil(a.date_of_birth) ?? 999) - (daysUntil(b.date_of_birth) ?? 999))
          .slice(0, 4);
        setBdayMembers(bdays);
        setChartData(seedChart());
        // loading is already false — page is visible immediately
      } else {
        // Full client-side load (no server data available)
        const { data: { user } } = await sb.auth.getUser();
        if (!user) { setLoading(false); return; }
        currentUserId = user.id;

        const prof = await getCachedProfile(sb, currentUserId);
        if (!prof) { setLoading(false); return; }
        setMe(prof as Profile);
        if (!prof.community_id) { setLoading(false); return; }

        const cid = prof.community_id;
        setCommId(cid);

        const [commRes, chansRes, memsRes, actRes] = await Promise.all([
          sb.from("sub_communities").select("name,member_count").eq("id", cid).single(),
          sb.from("community_channels").select("*").eq("community_id", cid).order("position"),
          sb.from("profiles")
            .select("id,full_name,username,role,tier,is_verified,engagement_score,account_health,date_of_birth,avatar_url")
            .eq("community_id", cid).order("engagement_score", { ascending: false }),
          sb.from("community_messages")
            .select("id,user_id,author_name,author_role,channel,content,cely_earned,created_at")
            .eq("community_id", cid).order("created_at", { ascending: false }).limit(15),
        ]);

        activeMembers = (memsRes.data || []) as Member[];
        activeChannels = (chansRes.data || []) as Channel[];

        const memberIds2 = activeMembers.map(m => m.id);
        const contribActRes = memberIds2.length > 0
          ? await sb.from("transactions")
              .select("id,type,amount,description,created_at,user_id,recipient_id")
              .in("type", ["contribution", "birthday_payout_unlocked"])
              .in("user_id", memberIds2)
              .order("created_at", { ascending: false })
              .limit(20)
          : { data: [] };

        if (commRes.data?.name) setCommName(commRes.data.name);
        setChannels(activeChannels);
        setMembers(activeMembers);
        setMemberCount(commRes.data?.member_count || activeMembers.length);

        const bdays = activeMembers
          .filter(m => daysUntil(m.date_of_birth) !== null)
          .sort((a, b) => (daysUntil(a.date_of_birth) ?? 999) - (daysUntil(b.date_of_birth) ?? 999))
          .slice(0, 4);
        setBdayMembers(bdays);

        const profileMap: Record<string, Member> = Object.fromEntries(activeMembers.map(m => [m.id, m]));
        const msgItems: ActivityItem[] = (actRes.data || []).map((m: any) => ({
          id: m.id, kind: "message" as const,
          userId: m.user_id, userName: m.author_name,
          userRole: m.author_role, channel: m.channel,
          content: m.content, celyEarned: m.cely_earned, createdAt: m.created_at,
        }));
        const contribItems: ActivityItem[] = (contribActRes.data || [])
          .filter((t: any) => profileMap[t.user_id])
          .map((t: any) => {
            const sender = profileMap[t.user_id];
            const recipientProfile = t.recipient_id ? profileMap[t.recipient_id] : null;
            return {
              id: t.id, kind: "contribution" as const,
              userId: t.user_id,
              userName: sender?.full_name || "Unknown",
              userRole: sender?.role || "newcomer",
              amount: t.amount,
              recipientName: t.type === "contribution"
                ? (recipientProfile?.full_name || t.description?.match(/for ([^(]+)/)?.[1]?.trim() || "someone")
                : undefined,
              createdAt: t.created_at,
            };
          });
        setActivity(
          [...msgItems, ...contribItems]
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
            .slice(0, 20)
        );
        setChartData(seedChart());
        setLoading(false);
      }

      // ── SECONDARY — same for both paths ─────────────────────────────────
      const memberIds = activeMembers.map(m => m.id);

      if (activeChannels.length > 0) {
        try {
          const chanIds = activeChannels.map(c => c.id);
          const { data: reads } = await sb
            .from("community_channel_reads")
            .select("channel_id, last_read_at")
            .eq("user_id", currentUserId)
            .in("channel_id", chanIds);
          const readMap = Object.fromEntries((reads || []).map((r: any) => [r.channel_id, r.last_read_at]));
          const countResults = await Promise.all(
            chanIds.map(cid => {
              const lastRead = readMap[cid] || "1970-01-01T00:00:00Z";
              return sb.from("community_messages")
                .select("*", { count: "exact", head: true })
                .eq("channel_id", cid)
                .gt("created_at", lastRead)
                .neq("user_id", currentUserId);
            })
          );
          const counts: Record<string, number> = {};
          chanIds.forEach((cid, i) => { counts[cid] = countResults[i].count || 0; });
          setUnreadCounts(counts);
        } catch {}
      }

      if (activeMembers.length > 0) {
        const bdays = activeMembers
          .filter(m => daysUntil(m.date_of_birth) !== null)
          .sort((a, b) => (daysUntil(a.date_of_birth) ?? 999) - (daysUntil(b.date_of_birth) ?? 999))
          .slice(0, 4);
        const windowBdays = bdays.filter(m => { const d = daysUntil(m.date_of_birth); return d !== null && d <= 3; });
        if (windowBdays.length > 0) {
          const progResults = await Promise.all(
            windowBdays.map(m => sb.rpc("get_birthday_contribution_progress", {
              p_recipient_id: m.id,
              p_birthday_date: nextBirthdayDate(m.date_of_birth!),
            }))
          );
          const progMap: Record<string, BdayProgress> = {};
          windowBdays.forEach((m, i) => {
            const d = progResults[i].data as any;
            if (d) progMap[m.id] = { received: d.received, expected: d.expected, pct: d.progress_pct };
          });
          setBdayProgress(progMap);
        }
      }

      if (memberIds.length > 0) {
        const now        = new Date();
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
        const yearStart  = new Date(now.getFullYear(), 0, 1).toISOString();
        const sumPool    = (rows: any[] | null) =>
          (rows || []).reduce((s: number, r: any) => s + Number(r.amount || 0), 0);
        const [pmRes, pyRes, paRes] = await Promise.all([
          sb.from("transactions").select("amount")
            .in("user_id", memberIds).eq("type", "contribution").gte("created_at", monthStart),
          sb.from("transactions").select("amount")
            .in("user_id", memberIds).eq("type", "contribution").gte("created_at", yearStart),
          sb.from("transactions").select("amount")
            .in("user_id", memberIds).eq("type", "contribution"),
        ]);
        setPoolMonth(sumPool(pmRes.data));
        setPoolYear(sumPool(pyRes.data));
        setPoolAll(sumPool(paRes.data));
      }
    }
    load();
  }, []);

  // ── Realtime presence: track who's online in this community ───────────
  useEffect(() => {
    if (!me?.community_id || !me?.id) return;
    const ch = sb.channel(`pres-${me.community_id}`, {
      config: { presence: { key: me.id } },
    });
    ch.on("presence", { event: "sync" }, () => {
      const state = ch.presenceState<{ user_id: string }>();
      setOnlineIds(new Set(Object.values(state).flat().map(p => p.user_id)));
    });
    ch.subscribe(async (status) => {
      if (status === "SUBSCRIBED") await ch.track({ user_id: me.id });
    });
    return () => { ch.unsubscribe(); };
  }, [me?.community_id, me?.id]);

  // ── Realtime: refresh contribution progress for today's birthday members ──
  useEffect(() => {
    const windowMembers = bdayMembers
      .filter(m => { const d = daysUntil(m.date_of_birth); return d !== null && d <= 3; });
    const todayIds = windowMembers.map(m => m.id);
    if (todayIds.length === 0) return;

    async function refreshProgress() {
      const results = await Promise.all(
        windowMembers.map(m => sb.rpc("get_birthday_contribution_progress", {
          p_recipient_id: m.id,
          p_birthday_date: nextBirthdayDate(m.date_of_birth!),
        }))
      );
      setBdayProgress(prev => {
        const next = { ...prev };
        windowMembers.forEach((m, i) => {
          const d = results[i].data as any;
          if (d) next[m.id] = { received: d.received, expected: d.expected, pct: d.progress_pct };
        });
        return next;
      });
    }

    const channel = sb
      .channel("bday-progress-rt")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "birthday_progress" }, refreshProgress)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "birthday_progress" }, refreshProgress)
      .subscribe();

    return () => { channel.unsubscribe(); };
  }, [bdayMembers]);

  // ── Realtime: increment unread counts on new messages ────────────────
  useEffect(() => {
    if (!me?.id || channels.length === 0) return;
    const ch = sb
      .channel("community-unread-rt")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "community_messages" },
        (payload) => {
          const msg = payload.new as any;
          if (msg.user_id === me.id) return;
          setUnreadCounts(prev => ({ ...prev, [msg.channel_id]: (prev[msg.channel_id] || 0) + 1 }));
        }
      )
      .subscribe();
    return () => { ch.unsubscribe(); };
  }, [me?.id, channels]);

  // ── Realtime: game notifications + ongoing game glow ─────────────────
  useEffect(() => {
    if (!commId) return;

    async function checkOngoing() {
      const { data } = await sb
        .from("game_challenges")
        .select("id")
        .eq("community_id", commId)
        .eq("status", "in_progress")
        .limit(1);
      setOngoingGame((data?.length ?? 0) > 0);
    }
    checkOngoing();

    const ch = sb
      .channel(`games-room-rt-${commId}`)
      .on("postgres_changes", {
        event: "INSERT", schema: "public", table: "game_challenges",
        filter: `community_id=eq.${commId}`,
      }, (payload) => {
        const g = payload.new as any;
        if (g.creator_id !== me?.id) setNewGameAlert(true);
        if (g.status === "in_progress") setOngoingGame(true);
      })
      .on("postgres_changes", {
        event: "UPDATE", schema: "public", table: "game_challenges",
        filter: `community_id=eq.${commId}`,
      }, (payload) => {
        const g = payload.new as any;
        if (g.status === "in_progress") setOngoingGame(true);
        else if (["completed", "cancelled", "expired"].includes(g.status)) checkOngoing();
      })
      .subscribe();
    return () => { ch.unsubscribe(); };
  }, [commId, me?.id]);

  // ── Derived ───────────────────────────────────────────────────────────

  const poolAmount = period === "month" ? poolMonth : period === "year" ? poolYear : poolAll;

  const inviteUrl = typeof window !== "undefined"
    ? `${window.location.origin}/join/${commId || ""}`
    : `https://celeray.app/join/${commId || ""}`;

  async function copyInvite() {
    try { await navigator.clipboard.writeText(inviteUrl); } catch {}
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function shareInvite() {
    if (navigator.share) {
      try { await navigator.share({ title: commName, url: inviteUrl }); } catch {}
    } else {
      copyInvite();
    }
  }

  const filteredMembers = members.filter(m =>
    m.full_name?.toLowerCase().includes(memberSearch.toLowerCase()) ||
    m.username?.toLowerCase().includes(memberSearch.toLowerCase())
  );

  const memberGroups = ROLE_ORDER
    .map(role => ({ role, color: ROLE_COLORS[role] || "#888", items: filteredMembers.filter(m => m.role === role) }))
    .filter(g => g.items.length > 0);

  // ── Render ────────────────────────────────────────────────────────────

  return (
    <div style={{
      height: "calc(var(--visual-viewport-height, 100dvh) - 60px - var(--viewport-offset-top, 0px))",
      marginTop: "var(--viewport-offset-top, 0px)",
      overflowY: "auto", overflowX: "hidden",
      background: "var(--comm-hero-bg)",
    }}>

      {/* Phase 9 global styles */}
      <style>{`
        :root {
          --comm-hero-bg: #050D18;
          --comm-hero-text: #ffffff;
          --comm-hero-muted: rgba(255,255,255,0.42);
          --comm-hero-pill-bg: rgba(255,255,255,0.07);
          --comm-hero-pill-text: rgba(255,255,255,0.45);
          --comm-hero-glass: rgba(255,255,255,0.09);
          --comm-hero-glass-text: rgba(255,255,255,0.85);
          --comm-hero-glass-label: rgba(255,255,255,0.7);
          --comm-hero-glass-border: rgba(255,255,255,0.13);
        }
        [data-theme="light"] {
          --comm-hero-bg: var(--bg-primary);
          --comm-hero-text: var(--text-primary);
          --comm-hero-muted: var(--text-muted);
          --comm-hero-pill-bg: rgba(0,0,0,0.06);
          --comm-hero-pill-text: var(--text-muted);
          --comm-hero-glass: rgba(0,0,0,0.05);
          --comm-hero-glass-text: var(--text-primary);
          --comm-hero-glass-label: var(--text-muted);
          --comm-hero-glass-border: rgba(0,0,0,0.1);
        }
        @keyframes game-icon-pulse {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0.65; }
        }
        @keyframes pulse-ring {
          0%   { box-shadow: 0 0 0 0px  rgba(212,168,32,0.5); }
          70%  { box-shadow: 0 0 0 10px rgba(212,168,32,0);   }
          100% { box-shadow: 0 0 0 0px  rgba(212,168,32,0);   }
        }
        @keyframes bday-card-pulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(240,201,58,0.45), 0 4px 16px rgba(212,168,32,0.1); }
          50%       { box-shadow: 0 0 0 8px rgba(240,201,58,0), 0 4px 28px rgba(212,168,32,0.4); }
        }
        .bday-card { position: relative; cursor: pointer; overflow: hidden; }
        .bday-card:hover .bday-tip { opacity: 1 !important; transform: translateX(-50%) translateY(-2px) !important; }
        .comm-period:hover { opacity: 0.8; }
        .comm-fab { transition: transform 0.14s, filter 0.14s; }
        .comm-fab:hover { transform: translateY(-2px); filter: brightness(1.1); }
        .comm-ch-row:hover  { background: rgba(255,255,255,0.04) !important; }
        .comm-mem-row:hover { background: rgba(255,255,255,0.04) !important; }
        .comm-tab:hover:not(.comm-tab-active) { background: rgba(255,255,255,0.04) !important; }
        [data-theme="light"] .comm-ch-row:hover  { background: rgba(0,0,0,0.04) !important; }
        [data-theme="light"] .comm-mem-row:hover { background: rgba(0,0,0,0.04) !important; }
        [data-theme="light"] .comm-tab:hover:not(.comm-tab-active) { background: rgba(0,0,0,0.04) !important; }
        [data-theme="light"] .comm-ch-icon-soft  { background: rgba(0,0,0,0.06) !important; }
        ::-webkit-scrollbar { width: 3px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.08); border-radius: 3px; }
        [data-theme="light"] ::-webkit-scrollbar-thumb { background: rgba(0,0,0,0.12); }
      `}</style>

      {/* ═══════════════════════════════════════════════════
          PHASE 2 — Dark top block
      ═══════════════════════════════════════════════════ */}
      <div style={{ background: "var(--comm-hero-bg)", padding: "22px 20px 92px" }}>

        {/* Community name + avatar */}
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 26 }}>
          <div>
            {loading ? (
              <>
                <Skeleton width={150} height={20} style={{ marginBottom: 6 }} />
                <Skeleton width={90} height={12} />
              </>
            ) : (
              <>
                <button
                  onClick={() => commId && router.push(`/dashboard/community/${commId}`)}
                  style={{ background: "none", border: "none", padding: 0, cursor: commId ? "pointer" : "default", display: "flex", alignItems: "center", gap: 5 }}
                >
                  <span style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 20, color: "var(--comm-hero-text)" }}>
                    {commName}
                  </span>
                  {commId && <ChevronRight size={14} color="var(--comm-hero-muted)" strokeWidth={2.5} />}
                </button>
                <div style={{ fontSize: 12, color: "var(--comm-hero-muted)", marginTop: 3 }}>
                  {memberCount} members
                </div>
              </>
            )}
          </div>
          {me && (
            <div style={{ position: "relative", flexShrink: 0 }}>
              <MiniAvatar name={me.full_name} size={40} avatarUrl={me.avatar_url} />
              <div style={{ position: "absolute", bottom: 1, right: 1, width: 11, height: 11, borderRadius: "50%", background: "#22C55E", border: "2.5px solid var(--comm-hero-bg)" }} />
            </div>
          )}
        </div>

        {/* Pool hero number */}
        <div style={{ textAlign: "center", marginBottom: 18 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--comm-hero-muted)", textTransform: "uppercase", letterSpacing: "0.12em", marginBottom: 8 }}>
            Community Pool
          </div>
          {loading ? (
            <Skeleton width={180} height={44} borderRadius={8} style={{ margin: "0 auto 6px" }} />
          ) : (
            <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 40, color: "var(--comm-hero-text)", letterSpacing: "-1.5px", lineHeight: 1 }}>
              {formatPool(poolAmount)}
            </div>
          )}
          <div style={{ fontSize: 12, color: "var(--comm-hero-muted)", marginTop: 6 }}>
            {period === "month" ? "this month" : period === "year" ? "this year" : "all time"}
          </div>
        </div>

        {/* Period selector */}
        <div style={{ display: "flex", justifyContent: "center", gap: 6, marginBottom: 18 }}>
          {(["month", "year", "all"] as const).map(p => (
            <button
              key={p}
              className="comm-period"
              onClick={() => setPeriod(p)}
              style={{
                padding: "5px 14px", borderRadius: 99, border: "none", cursor: "pointer",
                fontSize: 12, fontWeight: 600, transition: "all 0.14s",
                background: period === p ? "rgba(212,168,32,0.22)" : "var(--comm-hero-pill-bg)",
                color: period === p ? "#F0C93A" : "var(--comm-hero-pill-text)",
              }}
            >
              {p === "month" ? "This Month" : p === "year" ? "This Year" : "All Time"}
            </button>
          ))}
        </div>

        {/* View breakdown pill */}
        <div style={{ display: "flex", justifyContent: "center" }}>
          <button
            onClick={() => commId && router.push(`/dashboard/community/${commId}/breakdown`)}
            style={{
              display: "flex", alignItems: "center", gap: 6,
              padding: "7px 18px", borderRadius: 99, border: "none", cursor: "pointer",
              background: "linear-gradient(135deg,#D4A820,#F0C93A)",
              fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 12, color: "#050D18",
            }}
          >
            <Zap size={12} strokeWidth={2.5} />
            View breakdown
          </button>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════
          PHASE 3 — Middle action bar (overlapping the seam)
      ═══════════════════════════════════════════════════ */}
      <div style={{
        position: "relative", zIndex: 10, margin: "0 20px",
        marginTop: "-60px", display: "flex", gap: 10, alignItems: "flex-end",
      }}>
        {/* Contribute */}
        <button
          className="comm-fab"
          onClick={() => router.push("/dashboard/contribute")}
          style={{
            flex: 1, padding: "14px 8px", borderRadius: 16, border: "none", cursor: "pointer",
            background: "linear-gradient(135deg,#D4A820,#F0C93A)",
            display: "flex", flexDirection: "column", alignItems: "center", gap: 5,
          }}
        >
          <HeartHandshake size={20} color="#050D18" strokeWidth={2} />
          <span style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 11, color: "#050D18" }}>Contribute</span>
        </button>

        {/* QR — centre, taller */}
        <button
          className="comm-fab"
          onClick={() => setQrOpen(true)}
          style={{
            width: 76, height: 76, borderRadius: 22, flexShrink: 0, border: "none", cursor: "pointer",
            background: "var(--comm-hero-glass)",
            backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)",
            outline: "1.5px solid var(--comm-hero-glass-border)",
            display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4,
            boxShadow: "0 10px 30px rgba(0,0,0,0.4)",
          }}
        >
          <QrCode size={24} color="var(--comm-hero-text)" strokeWidth={1.5} />
          <span style={{ fontSize: 9, fontWeight: 700, color: "var(--comm-hero-muted)", letterSpacing: "0.06em" }}>INVITE</span>
        </button>

        {/* Support */}
        <button
          className="comm-fab"
          onClick={() => router.push("/dashboard/support")}
          style={{
            flex: 1, padding: "14px 8px", borderRadius: 16, border: "none", cursor: "pointer",
            background: "var(--comm-hero-glass)",
            backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)",
            outline: "1.5px solid var(--comm-hero-glass-border)",
            display: "flex", flexDirection: "column", alignItems: "center", gap: 5,
            boxShadow: "0 10px 30px rgba(0,0,0,0.3)",
          }}
        >
          <Zap size={20} color="var(--comm-hero-glass-text)" strokeWidth={2} />
          <span style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 11, color: "var(--comm-hero-glass-label)" }}>Support</span>
        </button>
      </div>

      {/* ═══════════════════════════════════════════════════
          PHASE 9 — Card surface
      ═══════════════════════════════════════════════════ */}
      <div style={{
        background: "var(--bg-secondary)", borderRadius: "24px 24px 0 0",
        marginTop: -16, paddingTop: 28, paddingBottom: 100, minHeight: "55vh",
      }}>

        {/* ── PHASE 4a: Birthdays 2×2 grid ── */}
        <div style={{ padding: "0 18px 24px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
            <span style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 14, color: "var(--text-primary)" }}>
              🎂 Upcoming Birthdays
            </span>
            <button
              onClick={() => setActiveTab("members")}
              style={{ background: "none", border: "none", cursor: "pointer", fontSize: 11, color: "var(--text-muted)", fontWeight: 600 }}
            >
              See all
            </button>
          </div>

          {loading ? (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              {[0,1,2,3].map(i => <Skeleton key={i} height={80} borderRadius={14} />)}
            </div>
          ) : bdayMembers.length === 0 ? (
            <div style={{ padding: "20px", textAlign: "center", background: "var(--bg-card)", borderRadius: 14, border: "1px solid var(--border-subtle)" }}>
              <div style={{ fontSize: 26, marginBottom: 6 }}>🎂</div>
              <div style={{ fontSize: 12, color: "var(--text-muted)" }}>No upcoming birthdays in your community</div>
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              {bdayMembers.map((m, index) => {
                const d = daysUntil(m.date_of_birth);
                const isToday = d === 0;
                const inWindow = d !== null && d <= 3;
                const isFirst = index === 0;
                const prog = bdayProgress[m.id];
                return (
                  <div
                    key={m.id}
                    className="bday-card"
                    onClick={() => setDetailMember({ id: m.id, full_name: m.full_name, role: m.role, account_health: m.account_health ?? 0, engagement_score: m.engagement_score, is_verified: m.is_verified, date_of_birth: m.date_of_birth, avatar_url: m.avatar_url })}
                    style={{
                      padding: "12px", borderRadius: 14, cursor: "pointer",
                      background: isFirst ? "rgba(212,168,32,0.06)" : "var(--bg-card)",
                      border: `1px solid ${isFirst ? "rgba(212,168,32,0.4)" : "var(--border-subtle)"}`,
                      animation: isFirst ? "bday-card-pulse 2.2s ease-in-out infinite" : undefined,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                      <MiniAvatar name={m.full_name} size={32} avatarUrl={m.avatar_url} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {m.full_name.split(" ")[0]}
                        </div>
                        <div style={{ fontSize: 10, fontWeight: 600, color: isToday ? "#F0C93A" : inWindow ? "#F97316" : "var(--text-muted)" }}>
                          {isToday ? "🎂 Today!" : `in ${d}d`}
                        </div>
                      </div>
                    </div>

                    {inWindow ? (
                      <div>
                        <div style={{ height: 4, background: "var(--border-strong)", borderRadius: 99, overflow: "hidden" }}>
                          <div style={{
                            height: "100%",
                            width: prog ? `${Math.min((prog.received / Math.max(prog.expected, 1)) * 100, 100)}%` : "0%",
                            background: "linear-gradient(90deg,#D4A820,#F0C93A)",
                            borderRadius: 99, transition: "width 0.4s ease",
                          }} />
                        </div>
                        {prog && (
                          <div style={{ marginTop: 3, fontSize: 10, display: "flex", gap: 3 }}>
                            <span style={{ color: "#D4A820", fontWeight: 700 }}>₦{prog.received.toLocaleString("en-NG")}</span>
                            <span style={{ color: "var(--text-muted)" }}>of ₦{prog.expected.toLocaleString("en-NG")}</span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <RoleBadge size="sm" role={m.role} />
                    )}
                    <div
                      className="bday-tip"
                      style={{
                        position: "absolute", bottom: "calc(100% + 6px)", left: "50%",
                        transform: "translateX(-50%) translateY(4px)",
                        background: "var(--bg-card)", border: "1px solid var(--border-default)",
                        borderRadius: 10, padding: "8px 12px", minWidth: 140, zIndex: 20,
                        opacity: 0, transition: "opacity 0.14s, transform 0.14s",
                        pointerEvents: "none", whiteSpace: "nowrap",
                        boxShadow: "0 8px 24px rgba(0,0,0,0.28)",
                        fontSize: 12, color: "var(--text-primary)", textAlign: "center",
                      }}
                    >
                      <div style={{ fontWeight: 700 }}>{m.full_name}</div>
                      <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 2 }}>
                        {isToday ? "Birthday today! 🎂" : `Birthday in ${d} day${d !== 1 ? "s" : ""}`}
                      </div>
                      <div style={{ color: "#D4A820", fontWeight: 600, fontSize: 11, marginTop: 4 }}>
                        Tap to view profile →
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ── PHASE 4b: Community stats (recharts area chart) ── */}
        <div style={{ padding: "0 18px 24px" }}>
          <div style={{ background: "var(--bg-card)", borderRadius: 18, padding: "16px 16px 10px", border: "1px solid var(--border-subtle)" }}>
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 12 }}>
              <div>
                <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 14, color: "var(--text-primary)" }}>Contribution Trend</div>
                <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>Last 6 months</div>
              </div>
              <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 16, color: "#D4A820" }}>
                {loading
                  ? <Skeleton width={60} height={18} />
                  : formatPool(chartData.reduce((s, p) => s + p.amount, 0) / (chartData.length || 1))}
              </div>
            </div>
            {loading ? (
              <Skeleton height={88} borderRadius={8} />
            ) : (
              <ResponsiveContainer width="100%" height={88}>
                <AreaChart data={chartData} margin={{ top: 4, right: 2, left: 2, bottom: 0 }}>
                  <defs>
                    <linearGradient id="goldArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor="#D4A820" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#D4A820" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <Tooltip
                    contentStyle={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 8, fontSize: 11, padding: "6px 10px" }}
                    formatter={(v) => [formatPool(Number(v ?? 0)), "Pool"]}
                    labelStyle={{ color: "var(--text-muted)", fontWeight: 600 }}
                    cursor={{ stroke: "rgba(212,168,32,0.25)", strokeWidth: 1 }}
                  />
                  <Area type="monotone" dataKey="amount" stroke="#D4A820" strokeWidth={2} fill="url(#goldArea)" dot={false} activeDot={{ r: 4, fill: "#D4A820", strokeWidth: 0 }} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* ── PHASE 5: Recent Activity drawer (tap-toggle) ── */}
        <div style={{ padding: "0 18px 24px" }}>
          <button
            onClick={() => setDrawerOpen(o => !o)}
            style={{
              width: "100%", padding: "12px 16px",
              background: "var(--bg-card)", border: "1px solid var(--border-subtle)",
              borderRadius: drawerOpen ? "16px 16px 0 0" : 16,
              cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "space-between",
              transition: "border-radius 0.2s",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <GripHorizontal size={14} color="var(--text-muted)" strokeWidth={2} />
              <span style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 13, color: "var(--text-primary)" }}>
                Recent Activity
              </span>
              {activity.length > 0 && (
                <span style={{ fontSize: 10, fontWeight: 700, padding: "1px 7px", borderRadius: 99, background: "rgba(212,168,32,0.14)", color: "#D4A820" }}>
                  {activity.length}
                </span>
              )}
            </div>
            <ChevronDown
              size={16} color="var(--text-muted)"
              style={{ transform: drawerOpen ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.22s" }}
            />
          </button>

          {drawerOpen && (
            <div style={{
              background: "var(--bg-card)", border: "1px solid var(--border-subtle)", borderTop: "none",
              borderRadius: "0 0 16px 16px", maxHeight: 264, overflowY: "auto", overscrollBehavior: "contain",
            }}>
              {loading ? (
                <div style={{ padding: "14px 16px" }}>
                  {[0,1,2].map(i => (
                    <div key={i} style={{ display: "flex", gap: 10, marginBottom: 14 }}>
                      <Skeleton width={30} height={30} borderRadius={99} />
                      <div style={{ flex: 1 }}>
                        <Skeleton width="55%" height={12} style={{ marginBottom: 4 }} />
                        <Skeleton width="85%" height={10} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : activity.length === 0 ? (
                <div style={{ padding: "20px", textAlign: "center", fontSize: 12, color: "var(--text-muted)" }}>
                  No activity yet
                </div>
              ) : activity.map((item, idx) => (
                <div key={item.id} style={{ display: "flex", gap: 10, padding: "10px 16px", borderBottom: idx < activity.length - 1 ? "1px solid var(--border-subtle)" : "none" }}>
                  {item.kind === "contribution" ? (
                    <div style={{ width: 30, height: 30, borderRadius: "50%", background: "rgba(212,168,32,0.12)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      <Gift size={14} color="#D4A820" strokeWidth={2} />
                    </div>
                  ) : (
                    <MiniAvatar name={item.userName} size={30} />
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 2, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>
                        {item.userName.split(" ")[0]}
                      </span>
                      <RoleBadge size="sm" showName={false} role={item.userRole} />
                      {item.kind === "message" && <span style={{ fontSize: 10, color: "var(--text-muted)" }}>#{item.channel}</span>}
                      <span style={{ fontSize: 10, color: "var(--text-disabled)", marginLeft: "auto", flexShrink: 0 }}>{timeAgo(item.createdAt)}</span>
                    </div>
                    {item.kind === "contribution" ? (
                      <p style={{ margin: 0, fontSize: 12, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {item.recipientName
                          ? <>contributed <span style={{ color: "#D4A820", fontWeight: 700 }}>₦{(item.amount || 0).toLocaleString("en-NG")}</span> for {item.recipientName}</>
                          : <>{item.userName.split(" ")[0]}&apos;s birthday payout unlocked</>}
                      </p>
                    ) : (
                      <>
                        <p style={{ margin: 0, fontSize: 12, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {item.content}
                        </p>
                        {(item.celyEarned ?? 0) > 0 && (
                          <span style={{ fontSize: 10, color: "#D4A820", fontWeight: 600 }}>+{item.celyEarned} $CELY</span>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── PHASE 7: Channels + Members tabs ── */}
        <div style={{ padding: "0 18px" }}>

          {/* Tab bar */}
          <div style={{ display: "flex", gap: 3, padding: 3, background: "var(--bg-card)", border: "1px solid var(--border-subtle)", borderRadius: 13, marginBottom: 16 }}>
            {(["channels", "members"] as const).map(tab => (
              <button
                key={tab}
                className={`comm-tab${activeTab === tab ? " comm-tab-active" : ""}`}
                onClick={() => setActiveTab(tab)}
                style={{
                  flex: 1, padding: "8px 0", borderRadius: 10, border: "none", cursor: "pointer",
                  fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 13, transition: "all 0.14s",
                  background: activeTab === tab ? "var(--bg-secondary)" : "transparent",
                  color: activeTab === tab ? "var(--text-primary)" : "var(--text-muted)",
                  boxShadow: activeTab === tab ? "0 1px 6px rgba(0,0,0,0.08)" : "none",
                  textTransform: "capitalize",
                }}
              >
                {tab === "channels"
                  ? `Channels${channels.length ? ` (${channels.length})` : ""}`
                  : `Members${members.length ? ` (${members.length})` : ""}`}
              </button>
            ))}
          </div>

          {/* Channels tab */}
          {activeTab === "channels" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {loading ? (
                Array.from({ length: 4 }, (_, i) => (
                  <div key={i} style={{ display: "flex", gap: 12, alignItems: "center", padding: "12px 14px", background: "var(--bg-card)", borderRadius: 14 }}>
                    <Skeleton width={34} height={34} borderRadius={10} />
                    <div style={{ flex: 1 }}>
                      <Skeleton width="45%" height={13} style={{ marginBottom: 5 }} />
                      <Skeleton width="70%" height={10} />
                    </div>
                  </div>
                ))
              ) : channels.length === 0 ? (
                <div style={{ padding: "28px", textAlign: "center" }}>
                  <div style={{ fontSize: 28, marginBottom: 8 }}>💬</div>
                  <div style={{ fontSize: 13, color: "var(--text-muted)" }}>No channels yet</div>
                </div>
              ) : channels.map(ch => {
                const unread = unreadCounts[ch.id] || 0;
                return (
                <button
                  key={ch.id}
                  className="comm-ch-row"
                  onClick={() => {
                    setUnreadCounts(prev => ({ ...prev, [ch.id]: 0 }));
                    if (me?.id) {
                      const uid = me.id;
                      (async () => {
                        try {
                          await sb.from("community_channel_reads")
                            .upsert(
                              { user_id: uid, channel_id: ch.id, last_read_at: new Date().toISOString() },
                              { onConflict: "user_id,channel_id" }
                            );
                        } catch {}
                      })();
                    }
                    if (ch.type === "games") {
                      router.push(`/dashboard/community/games?communityId=${commId}`);
                    } else {
                      router.push(`/dashboard/community/channel/${ch.id}`);
                    }
                  }}
                  style={{
                    display: "flex", alignItems: "center", gap: 12,
                    padding: "12px 14px", borderRadius: 14, border: "none",
                    background: "var(--bg-card)", cursor: "pointer", width: "100%", textAlign: "left",
                    outline: `1px solid ${unread > 0 ? "rgba(212,168,32,0.25)" : "var(--border-subtle)"}`,
                    transition: "background 0.12s",
                  }}
                >
                  <div style={{
                    width: 36, height: 36, borderRadius: 10, flexShrink: 0,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    background: getChannelIconBg(ch),
                  }}>
                    {getChannelIcon(ch)}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: unread > 0 ? 800 : 700, color: "var(--text-primary)", marginBottom: 1 }}>{ch.name}</div>
                    {ch.description && (
                      <div style={{ fontSize: 11, color: "var(--text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {ch.description}
                      </div>
                    )}
                  </div>
                  {unread > 0 ? (
                    <span style={{ flexShrink: 0, minWidth: 20, height: 20, borderRadius: 99, background: "#D4A820", color: "#050D18", fontSize: 10, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 5px" }}>
                      {unread > 99 ? "99+" : unread}
                    </span>
                  ) : (
                    <ChevronRight size={14} color="var(--text-muted)" strokeWidth={2} />
                  )}
                </button>
              );})}

              {/* ── 2.0: Ajo and Contributions ── */}
              <button
                className="comm-ch-row"
                onClick={() => router.push("/dashboard/community/ajo")}
                style={{
                  display: "flex", alignItems: "center", gap: 12,
                  padding: "12px 14px", borderRadius: 14, border: "none",
                  background: "var(--bg-card)", cursor: "pointer", width: "100%", textAlign: "left",
                  outline: "1px solid var(--border-subtle)", transition: "background 0.12s",
                }}
              >
                <div style={{ width: 36, height: 36, borderRadius: 10, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(57,119,79,0.12)", fontSize: 18 }}>🪙</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)", marginBottom: 1 }}>ajo</div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Rotating savings groups in your community</div>
                </div>
                <ChevronRight size={14} color="var(--text-muted)" strokeWidth={2} />
              </button>

              <button
                className="comm-ch-row"
                onClick={() => router.push("/dashboard/community/contributions")}
                style={{
                  display: "flex", alignItems: "center", gap: 12,
                  padding: "12px 14px", borderRadius: 14, border: "none",
                  background: "var(--bg-card)", cursor: "pointer", width: "100%", textAlign: "left",
                  outline: "1px solid var(--border-subtle)", transition: "background 0.12s",
                }}
              >
                <div style={{ width: 36, height: 36, borderRadius: 10, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(57,119,79,0.12)", fontSize: 18 }}>🏦</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)", marginBottom: 1 }}>contributions</div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Community wallet, dues and levies</div>
                </div>
                <ChevronRight size={14} color="var(--text-muted)" strokeWidth={2} />
              </button>

              {/* ── Static: Tickets ── */}
              <button
                className="comm-ch-row"
                onClick={() => router.push("/dashboard/community/tickets")}
                style={{
                  display: "flex", alignItems: "center", gap: 12,
                  padding: "12px 14px", borderRadius: 14, border: "none",
                  background: "var(--bg-card)", cursor: "pointer", width: "100%", textAlign: "left",
                  outline: "1px solid var(--border-subtle)", transition: "background 0.12s",
                }}
              >
                <div style={{ width: 36, height: 36, borderRadius: 10, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(249,115,22,0.10)" }}>
                  <Ticket size={18} color="#F97316" strokeWidth={1.8} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)", marginBottom: 1 }}>tickets</div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Create a support case — get a case ID</div>
                </div>
                <ChevronRight size={14} color="var(--text-muted)" strokeWidth={2} />
              </button>

              {/* ── Static: Games Room ── */}
              <button
                className="comm-ch-row"
                onClick={() => { setNewGameAlert(false); router.push(`/dashboard/community/games?communityId=${commId}`); }}
                style={{
                  display: "flex", alignItems: "center", gap: 12,
                  padding: "12px 14px", borderRadius: 14, border: "none",
                  background: ongoingGame ? "rgba(139,92,246,0.08)" : "var(--bg-card)",
                  cursor: "pointer", width: "100%", textAlign: "left",
                  outline: ongoingGame ? "1px solid rgba(139,92,246,0.45)" : "1px solid var(--border-subtle)",
                  boxShadow: ongoingGame ? "0 0 18px rgba(139,92,246,0.22)" : "none",
                  transition: "background 0.12s, box-shadow 0.3s",
                }}
              >
                <div style={{
                  width: 36, height: 36, borderRadius: 10, flexShrink: 0,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  background: ongoingGame ? "rgba(139,92,246,0.22)" : "rgba(139,92,246,0.10)",
                  animation: ongoingGame ? "game-icon-pulse 2s ease-in-out infinite" : "none",
                }}>
                  <Gamepad2 size={18} color="#8B5CF6" strokeWidth={1.8} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)", marginBottom: 1 }}>games-room</div>
                  <div style={{ fontSize: 11, color: ongoingGame ? "#8B5CF6" : "var(--text-muted)" }}>
                    {ongoingGame ? "Game in progress" : "Play games with your community"}
                  </div>
                </div>
                {newGameAlert ? (
                  <span style={{
                    padding: "2px 8px", borderRadius: 99, fontSize: 10, fontWeight: 800,
                    background: "rgba(139,92,246,0.22)", color: "#8B5CF6",
                    border: "1px solid rgba(139,92,246,0.4)",
                    animation: "game-icon-pulse 2s ease-in-out infinite",
                  }}>
                    NEW
                  </span>
                ) : (
                  <ChevronRight size={14} color="var(--text-muted)" strokeWidth={2} />
                )}
              </button>

            </div>
          )}

          {/* Members tab */}
          {activeTab === "members" && (
            <div>
              <div style={{ position: "relative", marginBottom: 14 }}>
                <Search size={14} color="var(--text-muted)" strokeWidth={2} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }} />
                <input
                  type="text"
                  placeholder="Search members…"
                  value={memberSearch}
                  onChange={e => setSearch(e.target.value)}
                  style={{
                    width: "100%", boxSizing: "border-box",
                    padding: "10px 12px 10px 34px", borderRadius: 11,
                    background: "var(--bg-card)", border: "1px solid var(--border-subtle)",
                    fontSize: 13, color: "var(--text-primary)", outline: "none",
                  }}
                />
              </div>

              {loading ? (
                Array.from({ length: 5 }, (_, i) => (
                  <div key={i} style={{ display: "flex", gap: 10, alignItems: "center", padding: "8px 0" }}>
                    <Skeleton width={36} height={36} borderRadius={99} />
                    <div style={{ flex: 1 }}>
                      <Skeleton width="50%" height={13} style={{ marginBottom: 4 }} />
                      <Skeleton width="28%" height={10} />
                    </div>
                  </div>
                ))
              ) : memberGroups.length === 0 ? (
                <div style={{ padding: "28px", textAlign: "center" }}>
                  <div style={{ fontSize: 28, marginBottom: 8 }}>👥</div>
                  <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
                    {memberSearch ? "No members match" : "No members yet"}
                  </div>
                </div>
              ) : memberGroups.map(group => (
                <div key={group.role} style={{ marginBottom: 22 }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: group.color, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 8, padding: "0 2px" }}>
                    {group.role} · {group.items.length}
                  </div>
                  {group.items.map(m => (
                    <button
                      key={m.id}
                      className="comm-mem-row"
                      onClick={() => router.push(`/dashboard/users/${m.id}`)}
                      style={{
                        display: "flex", alignItems: "center", gap: 10,
                        padding: "8px 10px", borderRadius: 10, border: "none",
                        background: "transparent", cursor: "pointer", width: "100%",
                        textAlign: "left", marginBottom: 2, transition: "background 0.12s",
                      }}
                    >
                      <div style={{ position: "relative" }}>
                        <MiniAvatar name={m.full_name} size={36} avatarUrl={m.avatar_url} />
                        {onlineIds.has(m.id) && (
                          <div style={{ position: "absolute", bottom: 0, right: 0, width: 10, height: 10, borderRadius: "50%", background: "#22C55E", border: "2px solid var(--bg-secondary)" }} />
                        )}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 2 }}>
                          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {m.full_name}
                          </span>
                          {m.is_verified && <VerifiedBadge size="sm" />}
                          {m.id === me?.id && <span style={{ fontSize: 10, color: "var(--text-disabled)" }}>you</span>}
                        </div>
                        <RoleBadge size="sm" role={m.role} />
                      </div>
                      {m.engagement_score > 0 && (
                        <div style={{ fontSize: 10, fontWeight: 700, color: "#D4A820", flexShrink: 0 }}>
                          {(() => { const n = m.engagement_score || 0; return n < 1000 ? n : ((n/1000)%1===0?(n/1000).toFixed(0):(n/1000).toFixed(1))+"k"; })()}pts
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════
          PHASE 6 — QR Code modal
      ═══════════════════════════════════════════════════ */}
      {qrOpen && (
        <div
          onClick={e => { if (e.target === e.currentTarget) setQrOpen(false); }}
          style={{
            position: "fixed", inset: 0, zIndex: 200,
            background: "rgba(0,0,0,0.72)", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)",
            display: "flex", alignItems: "flex-end", justifyContent: "center",
          }}
        >
          <div style={{
            background: "var(--bg-secondary)", width: "100%", maxWidth: 480,
            borderRadius: "24px 24px 0 0",
            padding: "0 24px calc(28px + env(safe-area-inset-bottom))",
          }}>
            <div style={{ display: "flex", justifyContent: "center", padding: "14px 0 10px" }}>
              <div style={{ width: 36, height: 4, background: "var(--border-strong)", borderRadius: 2 }} />
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
              <div>
                <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 18, color: "var(--text-primary)" }}>
                  Invite to {commName}
                </div>
                <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>Scan or share to join</div>
              </div>
              <button
                onClick={() => setQrOpen(false)}
                style={{ background: "var(--bg-card)", border: "none", cursor: "pointer", borderRadius: "50%", width: 30, height: 30, display: "flex", alignItems: "center", justifyContent: "center" }}
              >
                <X size={15} color="var(--text-muted)" strokeWidth={2} />
              </button>
            </div>

            <div style={{ display: "flex", justifyContent: "center", marginBottom: 18 }}>
              <div style={{ padding: 18, background: "white", borderRadius: 20, boxShadow: "0 12px 40px rgba(0,0,0,0.22)" }}>
                <QRCodeSVG value={inviteUrl || "https://celeray.app"} size={172} bgColor="#ffffff" fgColor="#050D18" level="M" />
              </div>
            </div>

            <div style={{ padding: "10px 14px", background: "var(--bg-card)", border: "1px solid var(--border-subtle)", borderRadius: 10, marginBottom: 16, fontSize: 12, color: "var(--text-muted)", wordBreak: "break-all" }}>
              {inviteUrl || "—"}
            </div>

            <div style={{ display: "flex", gap: 10 }}>
              <button
                onClick={copyInvite}
                style={{
                  flex: 1, padding: "13px", borderRadius: 12, cursor: "pointer",
                  background: copied ? "rgba(34,197,94,0.12)" : "var(--bg-card)",
                  border: `1px solid ${copied ? "rgba(34,197,94,0.3)" : "var(--border-default)"}`,
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
                  fontSize: 13, fontWeight: 600,
                  color: copied ? "#22C55E" : "var(--text-primary)",
                  transition: "all 0.15s",
                }}
              >
                <Copy size={15} strokeWidth={2} />
                {copied ? "Copied!" : "Copy Link"}
              </button>
              <button
                onClick={shareInvite}
                style={{
                  flex: 1, padding: "13px", borderRadius: 12, border: "none", cursor: "pointer",
                  background: "linear-gradient(135deg,#D4A820,#F0C93A)",
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
                  fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 13, color: "#050D18",
                }}
              >
                <Share2 size={15} strokeWidth={2} />
                Share
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BIRTHDAY DETAIL POPUP */}
      {detailMember && (
        <BirthdayDetailModal
          member={detailMember}
          totalCollected={bdayProgress[detailMember.id]?.received ?? 0}
          expectedAmount={bdayProgress[detailMember.id]?.expected}
          onClose={() => setDetailMember(null)}
          onContribute={() => { setDetailMember(null); router.push(`/dashboard/contribute?recipient_id=${detailMember.id}`); }}
          onMessage={() => { setDetailMember(null); router.push(`/dashboard/chat/${detailMember.id}`); }}
        />
      )}
    </div>
  );
}
