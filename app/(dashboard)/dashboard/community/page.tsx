"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  Search, MessageCircle, X, Users, CheckCircle,
  Tag, Zap, Shield, Trophy, Crown,
  Gift, Share2, Ban, Flag, BellOff,
  Megaphone, ClipboardList, Map as MapIcon, MessageSquare,
  Cake, Hand, Leaf, Star, Gem, Headphones, CreditCard, Scale,
} from "lucide-react";
import ChatInputBar from "@/components/chat/ChatInputBar";

type Profile = {
  id: string;
  full_name: string;
  username?: string;
  role: string;
  tier: string;
  engagement_score: number;
  is_verified: boolean;
  community_id?: string;
};

type Message = {
  id: string;
  channel: string;
  user_id: string;
  author_name: string;
  author_role: string;
  author_tier: string;
  content: string;
  cely_earned: number;
  created_at: string;
};

type Member = {
  id: string;
  full_name: string;
  username?: string;
  role: string;
  tier: string;
  is_verified: boolean;
  engagement_score: number;
};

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
const ROLE_ICONS: Record<string, typeof Tag> = {
  newcomer: Tag, contributor: Zap,
  reliable: Shield, champion: Trophy, odogwu: Crown,
};
const TIER_COLORS: Record<string, string> = {
  starter: "#1A8FBF", standard: "#D4A820", premium: "#8B5CF6", elite: "#EF4444",
};
const CHANNEL_ICONS = {
  announcements: Megaphone, rules: ClipboardList, roadmap: MapIcon,
  general: MessageSquare, "birthday-shoutouts": Cake, introductions: Hand,
  "tier-starter": Leaf, "tier-standard": Star, "tier-premium": Gem, "tier-elite": Crown,
  "help-desk": Headphones, "wallet-issues": CreditCard, disputes: Scale,
};
function ChanIcon({ id, size = 15 }: { id: string; size?: number }) {
  const Icon = CHANNEL_ICONS[id as keyof typeof CHANNEL_ICONS];
  return Icon ? <Icon size={size} strokeWidth={1.75} /> : null;
}

const CHANNELS = [
  {
    category: "INFORMATION",
    items: [
      { id: "announcements", label: "announcements", icon: "📣", desc: "Official Celeray updates", readonly: true },
      { id: "rules",         label: "rules",         icon: "📋", desc: "Community guidelines",    readonly: true },
      { id: "roadmap",       label: "roadmap",       icon: "🗺️", desc: "Product roadmap updates", readonly: true },
    ],
  },
  {
    category: "COMMUNITY",
    items: [
      { id: "general",          label: "general",           icon: "💬", desc: "General conversation",        readonly: false },
      { id: "birthday-shoutouts", label: "birthday-shoutouts", icon: "🎂", desc: "Celebrate community birthdays", readonly: false },
      { id: "introductions",    label: "introductions",     icon: "👋", desc: "Introduce yourself",           readonly: false },
    ],
  },
  {
    category: "TIERS",
    items: [
      { id: "tier-starter",  label: "starter-lounge",  icon: "🌱", desc: "Starter tier members",  readonly: false },
      { id: "tier-standard", label: "standard-room",   icon: "⭐", desc: "Standard tier members", readonly: false },
      { id: "tier-premium",  label: "premium-suite",   icon: "💎", desc: "Premium tier members",  readonly: false },
      { id: "tier-elite",    label: "elite-chamber",   icon: "👑", desc: "Elite tier members",    readonly: false },
    ],
  },
  {
    category: "SUPPORT",
    items: [
      { id: "help-desk",    label: "help-desk",    icon: "🎧", desc: "Get help from mods",       readonly: false },
      { id: "wallet-issues",label: "wallet-issues",icon: "💳", desc: "Wallet & payment support", readonly: false },
      { id: "disputes",     label: "disputes",     icon: "⚖️", desc: "Formal dispute escalation",readonly: false },
    ],
  },
];

// Seeded demo messages per channel
const SEED_MESSAGES: Record<string, Message[]> = {
  announcements: [
    { id: "a1", channel: "announcements", user_id: "system", author_name: "Celeray Team", author_role: "odogwu", author_tier: "elite", content: "🎉 Welcome to the Celeray testnet! You are among the first 500 founding members. Your Early Adopter badge is pending identity verification. Complete your profile to unlock the 1.5× $CELY multiplier.", cely_earned: 0, created_at: new Date(Date.now() - 3600000 * 48).toISOString() },
    { id: "a2", channel: "announcements", user_id: "system", author_name: "Celeray Team", author_role: "odogwu", author_tier: "elite", content: "📅 Testnet Phase A is now live. Simulated birthday cycles begin this week. Every on-time contribution earns you 100 $CELY. Check the #roadmap channel for the full timeline to TGE.", cely_earned: 0, created_at: new Date(Date.now() - 3600000 * 24).toISOString() },
    { id: "a3", channel: "announcements", user_id: "system", author_name: "Celeray Team", author_role: "odogwu", author_tier: "elite", content: "🔒 Smart contract development is underway. Security audit by Halborn is scheduled before TGE. Full audit report will be published publicly. $CELY minting on Solana mainnet targets Q2 2026.", cely_earned: 0, created_at: new Date(Date.now() - 3600000 * 2).toISOString() },
  ],
  rules: [
    { id: "r1", channel: "rules", user_id: "system", author_name: "Celeray Team", author_role: "odogwu", author_tier: "elite", content: "📋 COMMUNITY RULES\n\n1. No payment solicitation outside the platform\n2. No harassment, hate speech, or discrimination\n3. No spam — max 10 messages per hour in #general\n4. No promotion of external investment schemes\n5. Respect all community members regardless of tier\n6. Quality messages only — mods flag relevant contributions for Engagement Score\n7. Disputes must be raised in #disputes — not in public channels\n8. Moderators (Legend role) have final say on all conduct matters", cely_earned: 0, created_at: new Date(Date.now() - 3600000 * 72).toISOString() },
  ],
  roadmap: [
    { id: "rm1", channel: "roadmap", user_id: "system", author_name: "Celeray Team", author_role: "odogwu", author_tier: "elite", content: "🗺️ CELERAY ROADMAP\n\nQ2 2025 — Legal & Seed: Entity incorporation, SAFT round ($1M target), CBN advisory\nQ3 2025 — Foundation: Wallet, tier system, admin dashboard, payment rails\nQ4 2025 — Testnet A: 500 founding members, $CELY ledger, simulated birthday cycles ← YOU ARE HERE\nQ1-Q2 2026 — Testnet B: Public testnet (5,000 Early Adopter cap), leaderboard live\nQ2 2026 — TGE: $CELY minted on Solana, Raydium listing, Yellow Card / Luno\nQ3 2026 — Mainnet: First real birthday payouts (July 2026) 🎂", cely_earned: 0, created_at: new Date(Date.now() - 3600000 * 36).toISOString() },
  ],
  general: [
    { id: "g1", channel: "general", user_id: "u1", author_name: "Adaeze Okonkwo", author_role: "contributor", author_tier: "standard", content: "Just joined yesterday and already loving the concept. The birthday payout formula makes so much sense — been doing manual ajo collections for years and this is exactly what was missing 🙌", cely_earned: 25, created_at: new Date(Date.now() - 3600000 * 5).toISOString() },
    { id: "g2", channel: "general", user_id: "u2", author_name: "Emeka Nwosu", author_role: "reliable", author_tier: "premium", content: "The Standard tier quarterly estimate looks very manageable honestly. Spread across the month it barely feels like anything but that birthday payout is going to be meaningful. Smart design.", cely_earned: 25, created_at: new Date(Date.now() - 3600000 * 4).toISOString() },
    { id: "g3", channel: "general", user_id: "u3", author_name: "Fatima Bello", author_role: "newcomer", author_tier: "starter", content: "Quick question — does the 4% reserve fund get returned if nobody defaults in my sub-community?", cely_earned: 0, created_at: new Date(Date.now() - 3600000 * 3).toISOString() },
    { id: "g4", channel: "general", user_id: "u2", author_name: "Emeka Nwosu", author_role: "reliable", author_tier: "premium", content: "@Fatima — yes! Unused reserve at the end of a quarter rolls forward and boosts the final birthday payout of that quarter. It's a nice surprise for whoever has the last birthday.", cely_earned: 25, created_at: new Date(Date.now() - 3600000 * 2.5).toISOString() },
    { id: "g5", channel: "general", user_id: "u4", author_name: "Kingsley Eze", author_role: "champion", author_tier: "elite", content: "The $CELY tokenomics look solid. 30% to community is unusually generous for a crypto project — most do 10-15%. Holding is definitely worth it for the governance vote weight at Legend tier.", cely_earned: 25, created_at: new Date(Date.now() - 3600000 * 1).toISOString() },
  ],
  "birthday-shoutouts": [
    { id: "b1", channel: "birthday-shoutouts", user_id: "u1", author_name: "Adaeze Okonkwo", author_role: "contributor", author_tier: "standard", content: "🎂 Happy birthday to @ChukwudiAmaka who just received her first testnet birthday simulation payout! The community contributed across all gift tiers — she hit Impressive level from 4 members alone! This is what Celeray is about 🔥", cely_earned: 25, created_at: new Date(Date.now() - 3600000 * 6).toISOString() },
    { id: "b2", channel: "birthday-shoutouts", user_id: "u4", author_name: "Kingsley Eze", author_role: "champion", author_tier: "elite", content: "Big birthday energy in the Elite chamber today 👑 Watching the escrow gifts unlock in real time is actually very satisfying. The 'Gifters Wall' feature is going to be huge when mainnet launches.", cely_earned: 25, created_at: new Date(Date.now() - 3600000 * 2).toISOString() },
  ],
  introductions: [
    { id: "i1", channel: "introductions", user_id: "u3", author_name: "Fatima Bello", author_role: "newcomer", author_tier: "starter", content: "Hi everyone! I'm Fatima from Abuja. Heard about Celeray through a friend and the concept immediately made sense to me — I've been in 3 different ajo groups and the accountability problem is real. Starting on Starter tier to get a feel for it but planning to move to Standard after Q1. Looking forward to building here 🌱", cely_earned: 25, created_at: new Date(Date.now() - 3600000 * 8).toISOString() },
    { id: "i2", channel: "introductions", user_id: "u5", author_name: "Tolu Adeyemi", author_role: "newcomer", author_tier: "standard", content: "Lagos checking in! Software engineer, been in the crypto space since 2019. What got me excited here is that the token has actual utility built into the product — not just a fundraising wrapper. Joined Standard tier. Let's build this thing 🚀", cely_earned: 25, created_at: new Date(Date.now() - 3600000 * 4).toISOString() },
  ],
  "help-desk": [
    { id: "h1", channel: "help-desk", user_id: "system", author_name: "Celeray Team", author_role: "odogwu", author_tier: "elite", content: "👋 Welcome to the Help Desk. Mods and the core team monitor this channel actively. For wallet issues use #wallet-issues. For formal disputes use #disputes. For everything else — ask here and we'll respond within 2 hours during business hours (WAT).", cely_earned: 0, created_at: new Date(Date.now() - 3600000 * 24).toISOString() },
  ],
};

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins  = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days  = Math.floor(diff / 86400000);
  if (mins < 1)   return "just now";
  if (mins < 60)  return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  return `${days}d ago`;
}

function Avatar({ name, role, size = 36 }: { name: string; role: string; size?: number }) {
  const ac = avatarColor(name);
  return (
    <div style={{
      width: size, height: size, borderRadius: "50%", flexShrink: 0,
      background: `linear-gradient(135deg, ${ac}, ${ac}bb)`,
      display: "flex", alignItems: "center", justifyContent: "center",
      fontFamily: "Syne, sans-serif", fontWeight: 800,
      fontSize: size * 0.38, color: "var(--text-primary)",
      border: `2px solid ${ac}55`,
    }}>
      {name?.[0]?.toUpperCase() || "?"}
    </div>
  );
}

export default function CommunityPage() {
  const supabase = createClient();
  const router   = useRouter();

  const [profile, setProfile]             = useState<Profile | null>(null);
  const [members, setMembers]             = useState<Member[]>([]);
  const [activeChannel, setActiveChannel] = useState("general");
  const [messages, setMessages]           = useState<Message[]>([]);
  const [input, setInput]                 = useState("");
  const [sending, setSending]             = useState(false);
  const [showMembers, setShowMembers]     = useState(false);
  const [channelOpen, setChannelOpen]     = useState(true);
  const [commSearch, setCommSearch]       = useState("");
  const [commResults, setCommResults]     = useState<any[]>([]);
  const [searchFocused, setSearchFocused] = useState(false);
  const [memberSearch, setMemberSearch]   = useState("");
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const [isMobile,     setIsMobile]       = useState(false);
  const [mobileShowChat, setMobileShowChat] = useState(false);
  const [leavingComm,  setLeavingComm]    = useState(false);
  const [communityName, setCommunityName] = useState("Celeray Community");
  const [typingUsers, setTypingUsers]     = useState<string[]>([]);
  const bottomRef       = useRef<HTMLDivElement>(null);
  const inputRef        = useRef<HTMLTextAreaElement>(null);
  const typingChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth <= 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  const activeChannelObj = CHANNELS.flatMap(c => c.items).find(c => c.id === activeChannel);
  const isReadonly = activeChannelObj?.readonly ?? false;

  // Determine if user can post (must be at least Contributor for most channels)
  const canPost = !isReadonly && (
    profile?.role !== "newcomer" || ["introductions","help-desk"].includes(activeChannel)
  );

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: prof } = await supabase.from("profiles").select("*").eq("id", user.id).single();
      if (prof) {
        setProfile(prof as Profile);
        if (prof.community_id) {
          const { data: comm } = await supabase
            .from("sub_communities")
            .select("name")
            .eq("id", prof.community_id)
            .single();
          if (comm?.name) setCommunityName(comm.name);
        }
      }

      // Load members of the user's community only
      if (prof?.community_id) {
        const { data: mems } = await supabase
          .from("profiles")
          .select("id,full_name,username,role,tier,is_verified,engagement_score")
          .eq("community_id", prof.community_id)
          .order("engagement_score", { ascending: false });
        if (mems) setMembers(mems as Member[]);
      }
    }
    load();
  }, []);

  // Load messages when channel changes
  useEffect(() => {
    const channelObj = CHANNELS.flatMap(c => c.items).find(c => c.id === activeChannel);
    if (channelObj?.readonly) {
      // Readonly channels always show static seed content
      setMessages(SEED_MESSAGES[activeChannel] || []);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
      return;
    }

    if (!profile?.community_id) {
      setMessages(SEED_MESSAGES[activeChannel] || []);
      return;
    }

    // Load real messages from DB
    supabase
      .from("community_messages")
      .select("*")
      .eq("community_id", profile.community_id)
      .eq("channel", activeChannel)
      .order("created_at", { ascending: true })
      .limit(100)
      .then(({ data }) => {
        if (data && data.length > 0) {
          setMessages(data as Message[]);
        } else {
          setMessages(SEED_MESSAGES[activeChannel] || []);
        }
        setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
      });

    // Realtime subscription for new messages
    const sub = supabase
      .channel(`community-msgs-${profile.community_id}-${activeChannel}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "community_messages",
          filter: `community_id=eq.${profile.community_id}`,
        },
        (payload) => {
          const msg = payload.new as Message;
          if (msg.channel === activeChannel) {
            setMessages(prev => [...prev, msg]);
          }
        }
      )
      .subscribe();

    return () => { sub.unsubscribe(); };
  }, [activeChannel, profile?.community_id]);

  // Scroll to bottom when new message arrives
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function sendMessage() {
    if (!input.trim() || !profile || sending || !canPost || !profile.community_id) return;
    setSending(true);

    const content = input.trim();
    setInput("");

    // Persist to DB — realtime subscription will deliver it back to state
    await supabase.from("community_messages").insert({
      community_id: profile.community_id,
      channel:      activeChannel,
      user_id:      profile.id,
      author_name:  profile.full_name || "You",
      author_role:  profile.role || "newcomer",
      author_tier:  profile.tier || "standard",
      content,
      cely_earned:  25,
    });

    // Bump engagement score
    await supabase.from("profiles").update({
      engagement_score: Math.min((profile.engagement_score || 0) + 2, 100),
    }).eq("id", profile.id);

    setProfile((p) => p ? {
      ...p,
      engagement_score: Math.min((p.engagement_score || 0) + 2, 100),
    } : p);

    setSending(false);
    inputRef.current?.focus();
  }

  // Typing presence per channel
  useEffect(() => {
    if (!profile) return;
    if (typingChannelRef.current) {
      typingChannelRef.current.unsubscribe();
    }
    const ch = supabase.channel(`community-typing-${activeChannel}`, {
      config: { presence: { key: profile.id } },
    });
    ch.on("presence", { event: "sync" }, () => {
      const state = ch.presenceState<{ user_id: string; user_name: string; typing: boolean }>();
      const names = Object.values(state)
        .flat()
        .filter((p) => p.user_id !== profile.id && p.typing)
        .map((p) => p.user_name.split(" ")[0]);
      setTypingUsers(names);
    });
    ch.subscribe(async (status) => {
      if (status === "SUBSCRIBED")
        await ch.track({ user_id: profile.id, user_name: profile.full_name, typing: false });
    });
    typingChannelRef.current = ch;
    return () => { ch.unsubscribe(); };
  }, [activeChannel, profile?.id]);

  async function handleTypingStart() {
    if (!typingChannelRef.current || !profile) return;
    await typingChannelRef.current.track({ user_id: profile.id, user_name: profile.full_name, typing: true });
  }
  async function handleTypingStop() {
    if (!typingChannelRef.current || !profile) return;
    await typingChannelRef.current.track({ user_id: profile.id, user_name: profile.full_name, typing: false });
  }

  async function leaveCommunity() {
    if (!profile || leavingComm) return;
    const confirmed = window.confirm("Leave this community? You can rejoin anytime from Find Communities.");
    if (!confirmed) return;
    setLeavingComm(true);
    await supabase.from("profiles").update({ community_id: null }).eq("id", profile.id);
    setProfile(p => p ? { ...p, community_id: undefined } : p);
    setLeavingComm(false);
    router.push("/dashboard/search?tab=communities");
  }

  // Community search
  useEffect(() => {
    if (!commSearch.trim()) { setCommResults([]); return; }
    const t = setTimeout(async () => {
      const { data } = await supabase
        .from("sub_communities")
        .select("id, community_code, community_name, name")
        .or(`community_name.ilike.%${commSearch}%,community_code.ilike.%${commSearch}%`)
        .limit(6);
      setCommResults(data || []);
    }, 300);
    return () => clearTimeout(t);
  }, [commSearch]);

  // Group members by role
  const ODOGWU      = members.filter(m => m.role === "odogwu");
  const champions    = members.filter(m => m.role === "champion");
  const reliables    = members.filter(m => m.role === "reliable");
  const contributors = members.filter(m => m.role === "contributor");
  const newcomers    = members.filter(m => m.role === "newcomer");

  const memberGroups = [
    { label: `ODOGWU — ${ODOGWU.length}`,          members: ODOGWU },
    { label: `CHAMPIONS — ${champions.length}`,      members: champions },
    { label: `RELIABLE — ${reliables.length}`,       members: reliables },
    { label: `CONTRIBUTORS — ${contributors.length}`,members: contributors },
    { label: `NEWCOMERS — ${newcomers.length}`,      members: newcomers },
  ].filter(g => g.members.length > 0);

  // Also add yourself if not in the list
  const selfInList = members.some(m => m.id === profile?.id);
  if (profile && !selfInList) {
    const selfMember: Member = {
      id: profile.id,
      full_name: profile.full_name,
      username: profile.username,
      role: profile.role,
      tier: profile.tier,
      is_verified: profile.is_verified,
      engagement_score: profile.engagement_score,
    };
    members.push(selfMember);
  }

  return (
    <div style={{ color: "var(--text-primary, white)", height: "calc(100vh - 88px)", display: "flex", overflow: "hidden", margin: "-28px -24px", background: "var(--page-bg, #050D18)", borderRadius: 0, position: "relative" }}>
      <style>{`
        .msg-hover:hover { background: var(--bg-card) !important; }
        .channel-item:hover { background: var(--bg-card-hover) !important; color: var(--text-primary) !important; }
        .member-item:hover { background: var(--bg-card-hover) !important; }
        textarea:focus { outline: none; }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: var(--border-strong); border-radius: 2px; }
        .msg-content { white-space: pre-wrap; word-break: break-word; }
        @keyframes typing-bounce {
          0%, 80%, 100% { transform: translateY(0); }
          40%           { transform: translateY(-5px); }
        }
        @media (max-width: 768px) {
          .channel-item { padding: 10px 14px 10px 16px !important; margin: 2px 10px !important; }
        }
        [data-theme="light"] .msg-hover:hover   { background: var(--bg-card-hover) !important; }
        [data-theme="light"] .channel-item:hover { background: var(--bg-card-hover) !important; color: var(--text-primary) !important; }
        [data-theme="light"] .member-item:hover  { background: var(--bg-card-hover) !important; }
        [data-theme="light"] ::-webkit-scrollbar-thumb { background: var(--scrollbar-thumb); }
        [data-theme="light"] .channel-item[data-active="true"] { color: var(--gold) !important; }
      `}</style>

      {/* ── CHANNEL SIDEBAR ── */}
      <div style={
        isMobile
          ? (mobileShowChat
            ? { display: "none" }
            : { width: "100%", flexShrink: 0, background: "var(--page-bg, #060E1A)", display: "flex", flexDirection: "column", overflow: "hidden" })
          : { width: channelOpen ? 240 : 0, flexShrink: 0, background: "var(--page-bg, #060E1A)", borderRight: channelOpen ? "1px solid var(--border-subtle)" : "none", display: "flex", flexDirection: "column", overflow: "hidden", transition: "width 0.22s ease" }
      }>

        {/* Server header */}
        <div style={{
          padding: "0 10px 0 16px", height: 48, minWidth: 240,
          display: "flex", alignItems: "center", justifyContent: "space-between",
          borderBottom: "1px solid var(--border-default)",
          background: "var(--page-bg, #060E1A)",
        }}>
          <button
            onClick={() => router.push(profile?.community_id ? `/dashboard/community/${profile.community_id}` : "/dashboard/search?tab=communities")}
            style={{ background: "none", border: "none", cursor: "pointer", padding: 0, display: "flex", alignItems: "center", gap: 4, maxWidth: "calc(100% - 40px)" }}
          >
            <span style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 14, color: "var(--text-primary, white)", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>
              {communityName}
            </span>
            <span style={{ fontSize: 11, color: "var(--text-disabled)", flexShrink: 0 }}>›</span>
          </button>
          <div style={{ display: "flex", alignItems: "center", gap: 2, flexShrink: 0 }}>
            <button onClick={() => setShowMembers(true)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", padding: 4, display: "flex", alignItems: "center" }}>
              <Users size={15} />
            </button>
          </div>
        </div>

        {/* Community search */}
        <div style={{ padding: "8px 10px", borderBottom: "1px solid var(--border-subtle)", flexShrink: 0, minWidth: 240, position: "relative" }}>
          <div style={{ position: "relative" }}>
            <Search size={12} color="var(--icon-muted)" style={{ position: "absolute", left: 9, top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }} />
            <input
              value={commSearch}
              onChange={e => setCommSearch(e.target.value)}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 150)}
              placeholder="Find channels…"
              style={{ width: "100%", padding: "6px 10px 6px 28px", background: "var(--bg-input)", border: "1px solid var(--border-default)", borderRadius: 8, color: "var(--text-primary)", fontSize: 12, outline: "none", fontFamily: "DM Sans, sans-serif" }}
            />
          </div>
          {/* Channel search dropdown */}
          {searchFocused && (() => {
            const q = commSearch.toLowerCase();
            const allChannels = CHANNELS.flatMap(cat => cat.items.map(ch => ({ ...ch, category: cat.category })));
            const filtered = q ? allChannels.filter(ch => ch.label.includes(q) || ch.desc.toLowerCase().includes(q)) : allChannels;
            return filtered.length > 0 ? (
              <div style={{ position: "absolute", top: "calc(100% + 2px)", left: 10, right: 10, background: "var(--bg-secondary)", border: "1px solid var(--border-strong)", borderRadius: 10, zIndex: 60, overflow: "hidden", boxShadow: "0 8px 24px rgba(0,0,0,0.5)", maxHeight: 220, overflowY: "auto" }}>
                {filtered.map((ch, i) => (
                  <button
                    key={ch.id}
                    onClick={() => {
                      setActiveChannel(ch.id);
                      setCommSearch("");
                      setSearchFocused(false);
                      if (isMobile) setMobileShowChat(true);
                    }}
                    style={{
                      display: "flex", alignItems: "center", gap: 10, width: "100%",
                      padding: "9px 13px", cursor: "pointer", textAlign: "left",
                      background: "transparent", border: "none",
                      borderBottom: i < filtered.length - 1 ? "1px solid var(--border-subtle)" : "none",
                      color: "var(--text-primary)", fontFamily: "DM Sans, sans-serif",
                    }}
                    onMouseOver={e => (e.currentTarget.style.background = "var(--bg-card-hover)")}
                    onMouseOut={e => (e.currentTarget.style.background = "transparent")}
                  >
                    <span style={{ flexShrink: 0, display: "flex", alignItems: "center" }}><ChanIcon id={ch.id} size={15} /></span>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>#{ch.label}</div>
                      <div style={{ fontSize: 11, color: "var(--text-label)", marginTop: 1 }}>{ch.desc}</div>
                    </div>
                    {ch.readonly && <span style={{ marginLeft: "auto", fontSize: 10, color: "var(--text-disabled)" }}>🔒</span>}
                  </button>
                ))}
                {commResults.length > 0 && (
                  <>
                    <div style={{ padding: "4px 13px", fontSize: 10, color: "var(--text-disabled)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em" }}>External Communities</div>
                    {commResults.map((c: any, i: number) => (
                      <div key={c.id}
                        onClick={() => { setCommSearch(""); setSearchFocused(false); router.push(`/dashboard/community/${c.id}`); }}
                        style={{ padding: "9px 13px", cursor: "pointer", borderTop: "1px solid var(--border-subtle)" }}
                        onMouseOver={e => (e.currentTarget.style.background = "var(--bg-card-hover)")}
                        onMouseOut={e => (e.currentTarget.style.background = "transparent")}
                      >
                        <div style={{ fontSize: 13, fontWeight: 600 }}>{c.community_name || c.name}</div>
                        {c.community_code && <div style={{ fontSize: 11, color: "var(--text-label)" }}>Code: {c.community_code}</div>}
                      </div>
                    ))}
                  </>
                )}
              </div>
            ) : commSearch.trim() ? (
              <div style={{ position: "absolute", top: "calc(100% + 2px)", left: 10, right: 10, background: "var(--bg-secondary)", border: "1px solid var(--border-default)", borderRadius: 10, zIndex: 60, padding: "12px 13px", fontSize: 12, color: "var(--text-disabled)" }}>
                No channels found for "{commSearch}"
              </div>
            ) : null;
          })()}
        </div>

        {/* Channels list */}
        <div style={{ flex: 1, overflowY: "auto", padding: "8px 0", minWidth: 240 }}>
          {CHANNELS.map((cat) => (
            <div key={cat.category} style={{ marginBottom: 4 }}>
              <div style={{ padding: "16px 16px 4px", fontSize: 11, fontWeight: 700, color: "var(--text-disabled)", letterSpacing: "0.08em", textTransform: "uppercase" }}>
                {cat.category}
              </div>
              {cat.items.map((ch) => {
                const active = activeChannel === ch.id;
                return (
                  <button
                    key={ch.id}
                    className="channel-item"
                    onClick={() => { setActiveChannel(ch.id); if (isMobile) setMobileShowChat(true); }}
                    style={{
                      textAlign: "left", border: "none", cursor: "pointer",
                      display: "flex", alignItems: "center", gap: 8,
                      padding: "5px 8px 5px 12px", margin: "1px 8px", width: "calc(100% - 16px)",
                      borderRadius: 6,
                      background: active ? "rgba(212,168,32,0.1)" : "transparent",
                      color: active ? "var(--text-primary)" : "var(--text-muted)",
                      transition: "all 0.15s",
                    }}
                  >
                    <span style={{ flexShrink: 0, opacity: active ? 1 : 0.5, display: "flex", alignItems: "center" }}><ChanIcon id={ch.id} size={14} /></span>
                    <span style={{ fontSize: 14, fontWeight: active ? 600 : 400, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      #{ch.label}
                    </span>
                    {ch.readonly && (
                      <span style={{ marginLeft: "auto", fontSize: 10, color: "var(--text-disabled)", flexShrink: 0 }}>🔒</span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Self user strip */}
        {profile && (
          <div style={{
            padding: "8px 12px", background: "var(--bg-primary)",
            borderTop: "1px solid var(--border-subtle)",
            display: "flex", alignItems: "center", gap: 8,
          }}>
            <div style={{ position: "relative", flexShrink: 0 }}>
              <Avatar name={profile.full_name} role={profile.role} size={32} />
              <div style={{ position: "absolute", bottom: -1, right: -1, width: 10, height: 10, borderRadius: "50%", background: "#22C55E", border: "2px solid var(--page-bg)" }} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {profile.full_name?.split(" ")[0]}
              </div>
              <div style={{ fontSize: 11, color: ROLE_COLORS[profile.role], fontWeight: 600, textTransform: "capitalize" }}>
                {profile.role} · {(profile.cely_balance || 0).toLocaleString()} $CELY
              </div>
            </div>
            <div style={{ display: "flex", gap: 4 }}>
              {["🎙️","🔇"].map((ic, i) => (
                <button key={i} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 14, opacity: 0.4, padding: 2 }}>{ic}</button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ── MAIN CHAT AREA ── */}
      <div style={{ flex: 1, display: isMobile && !mobileShowChat ? "none" : "flex", flexDirection: "column", minWidth: 0, background: "var(--bg-primary)" }}>

        {/* Channel header */}
        <div style={{
          height: 48, flexShrink: 0,
          padding: "0 16px",
          display: "flex", alignItems: "center", justifyContent: "space-between",
          borderBottom: "1px solid var(--border-subtle)",
          background: "var(--bg-primary)",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {isMobile && (
              <button
                onClick={() => setMobileShowChat(false)}
                style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-secondary)", padding: "4px 8px 4px 0", display: "flex", alignItems: "center", fontSize: 20 }}
              >
                ←
              </button>
            )}
            <span style={{ display: "flex", alignItems: "center", color: "var(--text-secondary)" }}>{activeChannelObj && <ChanIcon id={activeChannelObj.id} size={18} />}</span>
            <span style={{ fontWeight: 700, fontSize: 15, color: "var(--text-primary)" }}>#{activeChannelObj?.label}</span>
            <div style={{ width: 1, height: 18, background: "var(--border-strong)", margin: "0 4px" }} />
            <span style={{ fontSize: 12, color: "var(--text-label)" }}>{activeChannelObj?.desc}</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            {isReadonly && (
              <span style={{ fontSize: 11, color: "#F97316", fontWeight: 700, background: "rgba(249,115,22,0.1)", padding: "2px 10px", borderRadius: 99 }}>
                READ ONLY
              </span>
            )}
            <button
              onClick={() => setShowMembers(!showMembers)}
              style={{
                background: showMembers ? "rgba(212,168,32,0.1)" : "var(--bg-card)",
                border: `1px solid ${showMembers ? "rgba(212,168,32,0.2)" : "var(--border-subtle)"}`,
                borderRadius: 6, padding: "4px 10px", cursor: "pointer",
                color: showMembers ? "#F0C93A" : "var(--text-muted)", fontSize: 12, fontWeight: 600,
              }}
            >
              <Users size={14} strokeWidth={2} style={{ marginRight: 5 }} />{members.length + (selfInList ? 0 : 1)}
            </button>
          </div>
        </div>

        {/* Messages area */}
        <div style={{ flex: 1, overflowY: "auto", padding: "16px 0" }}>

          {/* Channel intro */}
          <div style={{ padding: "0 16px 24px", borderBottom: "1px solid var(--border-subtle)", marginBottom: 16 }}>
            <div style={{ marginBottom: 12, color: "var(--text-disabled)" }}>{activeChannelObj && <ChanIcon id={activeChannelObj.id} size={48} />}</div>
            <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 22, color: "var(--text-primary)", marginBottom: 6 }}>
              Welcome to #{activeChannelObj?.label}
            </div>
            <div style={{ fontSize: 14, color: "var(--text-muted)" }}>{activeChannelObj?.desc}</div>
            {isReadonly && (
              <div style={{ marginTop: 10, fontSize: 12, color: "#F97316", display: "flex", alignItems: "center", gap: 6 }}>
                🔒 Only Celeray Team can post in this channel
              </div>
            )}
          </div>

          {/* Messages — WhatsApp-style bubbles */}
          {messages.map((msg, i) => {
            const isMe = msg.user_id === profile?.id;
            const prev = messages[i - 1];
            const next = messages[i + 1];
            const isFirst = !prev || prev.user_id !== msg.user_id ||
              new Date(msg.created_at).getTime() - new Date(prev.created_at).getTime() > 300000;
            const isLast = !next || next.user_id !== msg.user_id ||
              new Date(next.created_at).getTime() - new Date(msg.created_at).getTime() > 300000;

            return (
              <div
                key={msg.id}
                style={{
                  display: "flex",
                  flexDirection: isMe ? "row-reverse" : "row",
                  alignItems: "flex-end",
                  gap: 8,
                  marginTop: isFirst ? 12 : 2,
                  padding: "0 16px",
                }}
              >
                {/* Avatar — shown only for first message in a received group */}
                {!isMe && (
                  <div style={{ width: 32, flexShrink: 0 }}>
                    {isFirst && <Avatar name={msg.author_name} role={msg.author_role} size={32} />}
                  </div>
                )}

                <div style={{ maxWidth: "68%", display: "flex", flexDirection: "column", alignItems: isMe ? "flex-end" : "flex-start" }}>
                  {/* Sender name + role for received, first in group */}
                  {!isMe && isFirst && (
                    <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 3, paddingLeft: 4 }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: ROLE_COLORS[msg.author_role] || "white" }}>
                        {msg.author_name}
                      </span>
                      {msg.user_id === "system" && (
                        <span style={{ fontSize: 9, fontWeight: 700, padding: "1px 5px", borderRadius: 99, background: "rgba(139,92,246,0.2)", color: "#A78BFA" }}>TEAM</span>
                      )}
                    </div>
                  )}

                  {/* Bubble */}
                  <div
                    className={isMe ? "chat-bubble-sent" : "chat-bubble-recv"}
                    style={{
                      padding: "10px 14px",
                      background: isMe
                        ? "linear-gradient(135deg,#D4A820,#F0C93A)"
                        : "var(--bg-card)",
                      color: isMe ? "#050D18" : "var(--text-primary)",
                      borderRadius: isMe ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
                      fontSize: 14, lineHeight: 1.55,
                      wordBreak: "break-word", whiteSpace: "pre-wrap",
                    }}>
                    {msg.content}
                  </div>

                  {/* Timestamp + $CELY */}
                  {isLast && (
                    <div style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 3, paddingLeft: 4, paddingRight: 4 }}>
                      <span style={{ fontSize: 10, color: "var(--text-disabled)" }}>{timeAgo(msg.created_at)}</span>
                      {msg.cely_earned > 0 && (
                        <span style={{ fontSize: 10, color: "#F0C93A" }}>🪙 +{msg.cely_earned}</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {/* Typing indicator */}
          {typingUsers.length > 0 && (
            <div style={{ display: "flex", alignItems: "flex-end", gap: 8, marginTop: 4, padding: "0 16px" }}>
              <div style={{ width: 32, flexShrink: 0 }} />
              <div>
                <div style={{ padding: "10px 14px", background: "var(--bg-card)", borderRadius: "18px 18px 18px 4px", display: "inline-flex", alignItems: "center", gap: 4 }}>
                  {[0, 1, 2].map(i => (
                    <div key={i} style={{ width: 7, height: 7, borderRadius: "50%", background: "var(--icon-muted)", animation: "typing-bounce 1.2s ease infinite", animationDelay: `${i * 0.2}s` }} />
                  ))}
                </div>
                <div style={{ fontSize: 10, color: "var(--text-disabled)", marginTop: 2, paddingLeft: 4 }}>
                  {typingUsers.join(", ")} {typingUsers.length === 1 ? "is" : "are"} typing…
                </div>
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Input area */}
        {isReadonly ? (
          <div style={{ padding: "12px 16px", flexShrink: 0 }}>
            <div style={{ padding: "14px 16px", background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 12, fontSize: 13, color: "var(--text-disabled)", display: "flex", alignItems: "center", gap: 8 }}>
              🔒 This channel is read-only
            </div>
          </div>
        ) : (
          <>
            {!canPost && profile?.role === "newcomer" && (
              <div style={{ padding: "0 16px 6px", flexShrink: 0 }}>
                <div style={{ padding: "10px 14px", background: "rgba(249,115,22,0.08)", border: "1px solid rgba(249,115,22,0.2)", borderRadius: 10, fontSize: 12, color: "#FDBA74", display: "flex", alignItems: "center", gap: 8 }}>
                  <span>🔒</span>
                  <span>You need <strong>Contributor</strong> role to post here. Use <strong>#introductions</strong> or <strong>#help-desk</strong> as a Newcomer.</span>
                </div>
              </div>
            )}
            <ChatInputBar
              value={input}
              onChange={setInput}
              onSend={sendMessage}
              onTypingStart={handleTypingStart}
              onTypingStop={handleTypingStop}
              placeholder={canPost ? `Message #${activeChannelObj?.label} — Quality messages earn +25 $CELY` : "You cannot post in this channel"}
              disabled={!canPost || sending}
            />
          </>
        )}
      </div>

      {/* ── MEMBERS POPUP (overlay) ── */}
      {showMembers && (
        <>
          <div style={{ position: "absolute", inset: 0, zIndex: 30 }} onClick={() => setShowMembers(false)} />
          <div style={{ position: "absolute", top: 0, right: 0, bottom: 0, width: 240, zIndex: 31, background: "var(--page-bg, #060E1A)", borderLeft: "1px solid var(--border-default)", display: "flex", flexDirection: "column", overflow: "hidden", boxShadow: "-6px 0 32px rgba(0,0,0,0.5)" }}>
            {/* Panel header */}
            <div style={{ padding: "0 12px", height: 48, display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid var(--border-subtle)", flexShrink: 0 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em" }}>Members — {members.length || 5}</span>
              <button onClick={() => setShowMembers(false)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", display: "flex", alignItems: "center" }}>
                <X size={14} />
              </button>
            </div>
            {/* Search */}
            <div style={{ padding: "8px 10px", borderBottom: "1px solid var(--border-subtle)", flexShrink: 0 }}>
              <div style={{ position: "relative" }}>
                <Search size={12} color="var(--icon-muted)" style={{ position: "absolute", left: 9, top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }} />
                <input value={memberSearch} onChange={e => setMemberSearch(e.target.value)} placeholder="Search members…"
                  style={{ width: "100%", padding: "7px 10px 7px 28px", background: "var(--bg-input)", border: "1px solid var(--border-default)", borderRadius: 8, color: "var(--text-primary)", fontSize: 12, outline: "none", fontFamily: "DM Sans, sans-serif" }} />
              </div>
            </div>
            {/* Member list */}
            <div style={{ flex: 1, overflowY: "auto", padding: "8px 0" }}>
              {(() => {
                const q = memberSearch.toLowerCase();
                const allMems: Member[] = memberGroups.length > 0
                  ? memberGroups.flatMap(g => g.members)
                  : [
                      { id: "d1", full_name: "Kingsley Eze",   role: "champion",    tier: "elite",    is_verified: true,  engagement_score: 87, username: "kingsley_e" },
                      { id: "d2", full_name: "Emeka Nwosu",    role: "reliable",    tier: "premium",  is_verified: true,  engagement_score: 72, username: "emeka_n" },
                      { id: "d3", full_name: "Adaeze Okonkwo", role: "contributor", tier: "standard", is_verified: true,  engagement_score: 55, username: "adaeze_o" },
                      { id: "d4", full_name: "Tolu Adeyemi",   role: "newcomer",    tier: "standard", is_verified: false, engagement_score: 20, username: "tolu_a" },
                      { id: "d5", full_name: "Fatima Bello",   role: "newcomer",    tier: "starter",  is_verified: false, engagement_score: 10, username: "fatima_b" },
                    ] as Member[];
                if (q) {
                  const filtered = allMems.filter(m => m.full_name.toLowerCase().includes(q) || (m.username || "").toLowerCase().includes(q));
                  return filtered.length === 0
                    ? <div style={{ padding: "20px 14px", fontSize: 12, color: "var(--text-disabled)", textAlign: "center" }}>No members found</div>
                    : <div style={{ padding: "0 10px" }}>{filtered.map(m => <MemberItem key={m.id} member={m} isYou={m.id === profile?.id} onProfileClick={() => { setShowMembers(false); setSelectedMember(m); }} />)}</div>;
                }
                if (memberGroups.length === 0) {
                  return <div style={{ padding: "0 10px" }}>{allMems.map(m => <MemberItem key={m.id} member={m} isYou={false} onProfileClick={() => { setShowMembers(false); setSelectedMember(m); }} />)}</div>;
                }
                return memberGroups.map(group => (
                  <div key={group.label} style={{ marginBottom: 16, padding: "0 10px" }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-disabled)", letterSpacing: "0.08em", textTransform: "uppercase", padding: "0 6px 8px" }}>{group.label}</div>
                    {group.members.map(m => <MemberItem key={m.id} member={m} isYou={m.id === profile?.id} onProfileClick={() => { setShowMembers(false); setSelectedMember(m); }} />)}
                  </div>
                ));
              })()}
            </div>
          </div>
        </>
      )}
      {/* ── MEMBER PROFILE POPUP ── */}
      {selectedMember && (() => {
        const roleColor = ROLE_COLORS[selectedMember.role] || "#888";
        const tierColor = TIER_COLORS[selectedMember.tier] || "#D4A820";
        const RoleIcon  = ROLE_ICONS[selectedMember.role];
        return (
          <div
            style={{ position: "fixed", inset: 0, zIndex: 1000, display: "flex", alignItems: "flex-end", justifyContent: "center" }}
            onClick={() => setSelectedMember(null)}
          >
            <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.7)", backdropFilter: "blur(8px)" }} />
            <div
              style={{ position: "relative", zIndex: 1, width: "100%", maxWidth: 440, background: "var(--bg-secondary)", border: "1px solid var(--border-strong)", borderRadius: "20px 20px 0 0", boxShadow: "0 -24px 80px rgba(0,0,0,0.6)", maxHeight: "92vh", overflowY: "auto" }}
              onClick={e => e.stopPropagation()}
            >
              {/* Banner */}
              <div style={{ height: 80, background: `linear-gradient(135deg,${roleColor}44,${tierColor}22)`, position: "relative", borderRadius: "20px 20px 0 0" }}>
                <button onClick={() => setSelectedMember(null)} style={{ position: "absolute", top: 12, right: 12, width: 28, height: 28, borderRadius: "50%", background: "rgba(0,0,0,0.45)", border: "none", cursor: "pointer", color: "var(--text-primary)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <X size={14} />
                </button>
              </div>

              {/* Avatar + action buttons */}
              <div style={{ padding: "0 20px", marginTop: -38, display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginBottom: 14 }}>
                <div style={{ width: 76, height: 76, borderRadius: "50%", background: `linear-gradient(135deg,${avatarColor(selectedMember.full_name)},${avatarColor(selectedMember.full_name)}bb)`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 30, color: "var(--text-primary)", border: "4px solid var(--bg-secondary)", boxShadow: `0 0 24px ${roleColor}44` }}>
                  {selectedMember.full_name?.[0]?.toUpperCase()}
                </div>
                <div style={{ display: "flex", gap: 8, paddingBottom: 4 }}>
                  <button
                    onClick={() => { setSelectedMember(null); router.push(`/dashboard/chat?user=${selectedMember.id}`); }}
                    style={{ display: "flex", alignItems: "center", gap: 6, padding: "9px 16px", borderRadius: 10, border: "none", cursor: "pointer", background: "var(--bg-card)", outline: "1px solid var(--border-default)", color: "var(--text-primary)", fontFamily: "DM Sans, sans-serif", fontWeight: 700, fontSize: 13 }}
                  >
                    <MessageCircle size={14} strokeWidth={2} /> Message
                  </button>
                  <button
                    onClick={() => { setSelectedMember(null); router.push(`/dashboard/chat?user=${selectedMember.id}`); }}
                    style={{ display: "flex", alignItems: "center", gap: 6, padding: "9px 16px", borderRadius: 10, border: "none", cursor: "pointer", background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "DM Sans, sans-serif", fontWeight: 700, fontSize: 13 }}
                  >
                    <Gift size={14} strokeWidth={2} /> Gift
                  </button>
                </div>
              </div>

              {/* Name + username */}
              <div style={{ padding: "0 20px 14px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 2 }}>
                  <span style={{ fontFamily: "DM Sans, sans-serif", fontWeight: 700, fontSize: 20, color: "var(--text-primary)" }}>
                    {selectedMember.full_name}
                  </span>
                  {selectedMember.is_verified && <CheckCircle size={16} color="#F0C93A" strokeWidth={2.5} />}
                </div>
                {selectedMember.username && (
                  <div style={{ fontSize: 13, color: "var(--text-label)", marginBottom: 12 }}>@{selectedMember.username}</div>
                )}

                {/* Role + tier badges */}
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 700, padding: "3px 10px", borderRadius: 99, background: `${roleColor}18`, color: roleColor, border: `1px solid ${roleColor}44`, textTransform: "capitalize" }}>
                    {RoleIcon && <RoleIcon size={10} strokeWidth={2} />}
                    {selectedMember.role}
                  </span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 700, padding: "3px 10px", borderRadius: 99, background: `${tierColor}18`, color: tierColor, border: `1px solid ${tierColor}44`, textTransform: "capitalize" }}>
                    {selectedMember.tier}
                  </span>
                </div>

                {/* Stats */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <div style={{ padding: "10px 12px", background: "var(--bg-card)", border: "1px solid var(--border-subtle)", borderRadius: 10 }}>
                    <div style={{ fontSize: 18, fontWeight: 800, color: "#1A8FBF", fontFamily: "Syne, sans-serif", marginBottom: 2 }}>{selectedMember.engagement_score || 0}<span style={{ fontSize: 12, color: "var(--text-disabled)" }}>/100</span></div>
                    <div style={{ fontSize: 10, color: "var(--text-disabled)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Engagement</div>
                  </div>
                  <div style={{ padding: "10px 12px", background: "var(--bg-card)", border: "1px solid var(--border-subtle)", borderRadius: 10 }}>
                    <div style={{ fontSize: 18, fontWeight: 800, color: selectedMember.is_verified ? "#22C55E" : "#888", fontFamily: "Syne, sans-serif", marginBottom: 2 }}>{selectedMember.is_verified ? "Verified" : "Unverified"}</div>
                    <div style={{ fontSize: 10, color: "var(--text-disabled)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Identity</div>
                  </div>
                </div>
              </div>

              {/* Divider */}
              <div style={{ height: 1, background: "var(--border-subtle)" }} />

              {/* Action list */}
              <div style={{ padding: "4px 20px 32px" }}>
                {([
                  { icon: Share2, label: "Share contact",      action: () => { navigator.clipboard?.writeText(`https://celeray.com/u/${selectedMember.username || selectedMember.id}`); } },
                  { icon: BellOff, label: "Mute notifications", action: () => {} },
                  { icon: Ban,    label: "Block user",          action: () => { if (window.confirm(`Block ${selectedMember.full_name}?`)) setSelectedMember(null); }, danger: true },
                  { icon: Flag,   label: "Report",              action: () => { setSelectedMember(null); }, danger: true },
                ] as { icon: typeof Share2; label: string; action: () => void; danger?: boolean }[]).map(({ icon: Icon, label, action, danger }) => (
                  <button
                    key={label}
                    onClick={action}
                    style={{ display: "flex", alignItems: "center", gap: 14, width: "100%", padding: "13px 0", background: "none", border: "none", cursor: "pointer", borderBottom: "1px solid var(--border-subtle)", color: danger ? "#EF4444" : "var(--text-secondary)", fontSize: 14, fontWeight: 500, fontFamily: "DM Sans, sans-serif", textAlign: "left" }}
                  >
                    <Icon size={17} strokeWidth={1.75} />
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

function MemberItem({ member, isYou, onProfileClick }: { member: Member; isYou: boolean; onProfileClick?: () => void }) {
  const [hover, setHover] = useState(false);

  return (
    <div
      className="member-item"
      onClick={onProfileClick}
      onMouseOver={() => setHover(true)}
      onMouseOut={() => setHover(false)}
      style={{
        display: "flex", alignItems: "center", gap: 8,
        padding: "5px 6px", borderRadius: 6, cursor: "pointer",
        background: hover ? "var(--bg-input)" : "transparent",
        transition: "background 0.15s", marginBottom: 1,
        opacity: member.is_verified ? 1 : 0.6,
      }}
    >
      <div style={{ position: "relative", flexShrink: 0 }}>
        <Avatar name={member.full_name} role={member.role} size={32} />
        <div style={{
          position: "absolute", bottom: -1, right: -1, width: 10, height: 10,
          borderRadius: "50%", border: "2px solid var(--page-bg)",
          background: member.is_verified ? "#22C55E" : "#888",
        }} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: ROLE_COLORS[member.role] || "white", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {member.full_name?.split(" ")[0]}
            {isYou && <span style={{ color: "var(--text-disabled)", fontWeight: 400 }}> (you)</span>}
          </span>
        </div>
        {hover && (
          <div style={{ fontSize: 10, color: "var(--text-label)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            ES: {member.engagement_score || 0} · {member.tier}
          </div>
        )}
      </div>
    </div>
  );
}