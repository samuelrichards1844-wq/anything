"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import ChatInputBar from "@/components/chat/ChatInputBar";
import { useNavVisibility } from "@/lib/context/NavVisibilityContext";
import {
  Menu, Users, Search, ChevronDown, ChevronRight,
  Pin, X, Reply, Settings,
} from "lucide-react";

// ── Types ──────────────────────────────────────────────────────────

type Profile = {
  id: string;
  full_name: string;
  username?: string;
  role: string;
  tier: string;
  is_verified: boolean;
  engagement_score: number;
  community_id?: string;
  date_of_birth?: string;
};

type Channel = {
  id: string;
  community_id: string;
  name: string;
  type: "text" | "birthday" | "announcement";
  description?: string;
  position: number;
};

type Msg = {
  id: string;
  community_id: string;
  channel: string;
  channel_id?: string;
  user_id: string;
  author_name: string;
  author_role: string;
  author_tier: string;
  content: string;
  cely_earned: number;
  reply_to_id?: string;
  is_pinned: boolean;
  created_at: string;
  edited_at?: string;
};

type Reaction = {
  id: string;
  message_id: string;
  user_id: string;
  emoji: string;
};

type Member = {
  id: string;
  full_name: string;
  username?: string;
  role: string;
  tier: string;
  is_verified: boolean;
  engagement_score: number;
  date_of_birth?: string;
};

type DmContact = {
  user: Member;
  lastMsg?: string;
  unread: number;
};

// ── Constants ──────────────────────────────────────────────────────

const ROLE_COLORS: Record<string, string> = {
  newcomer: "#888888", contributor: "#1A8FBF",
  reliable: "#22C55E", champion: "#D4A820", odogwu: "#8B5CF6",
};
const ROLE_ORDER = ["odogwu", "champion", "reliable", "contributor", "newcomer"];

const AVATAR_PALETTE = ["#D4A820","#1A8FBF","#22C55E","#8B5CF6","#EF4444","#F97316","#EC4899","#14B8A6","#6366F1","#F59E0B"];
function avatarColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h << 5) - h + name.charCodeAt(i);
  return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length];
}

const CATEGORY_OF: Record<string, string> = {
  general: "CHANNELS", announcements: "CHANNELS", contributions: "CHANNELS",
  birthdays: "BIRTHDAY HUB", gifting: "BIRTHDAY HUB",
};
const CATEGORY_ORDER = ["CHANNELS", "BIRTHDAY HUB"];

const QUICK_REACTIONS = ["👍","❤️","😂","🎂","🎉","🙏"];

const PANEL_L = 280;
const PANEL_R = 260;

// ── Seed messages (shown when no real data yet) ────────────────────

const now = Date.now();
const SEEDS: Record<string, Msg[]> = {
  general: [
    { id:"g1", community_id:"", channel:"general", user_id:"u1", author_name:"Adaeze Okonkwo", author_role:"contributor", author_tier:"standard", content:"Just joined yesterday and already loving the concept. The birthday payout formula makes so much sense 🙌", cely_earned:25, is_pinned:false, created_at:new Date(now - 3600000*5).toISOString() },
    { id:"g2", community_id:"", channel:"general", user_id:"u2", author_name:"Emeka Nwosu",    author_role:"reliable",    author_tier:"premium",  content:"The Standard tier quarterly estimate is very manageable. Spread across the month it barely feels like anything but the birthday payout is meaningful.", cely_earned:25, is_pinned:false, created_at:new Date(now - 3600000*4).toISOString() },
    { id:"g3", community_id:"", channel:"general", user_id:"u3", author_name:"Fatima Bello",   author_role:"newcomer",    author_tier:"starter",  content:"Quick question — does the 4% reserve fund get returned if nobody defaults in my sub-community?", cely_earned:0, is_pinned:false, created_at:new Date(now - 3600000*3).toISOString() },
    { id:"g4", community_id:"", channel:"general", user_id:"u2", author_name:"Emeka Nwosu",    author_role:"reliable",    author_tier:"premium",  content:"@Fatima — yes! Unused reserve rolls forward and boosts the final birthday payout of that quarter.", cely_earned:25, is_pinned:false, created_at:new Date(now - 3600000*2).toISOString() },
    { id:"g5", community_id:"", channel:"general", user_id:"u4", author_name:"Kingsley Eze",   author_role:"champion",    author_tier:"elite",    content:"The $CELY tokenomics look solid. 30% to community is unusually generous — most projects do 10-15%. Holding is worth it for governance weight at Legend tier.", cely_earned:25, is_pinned:false, created_at:new Date(now - 3600000*1).toISOString() },
  ],
  announcements: [
    { id:"a1", community_id:"", channel:"announcements", user_id:"system", author_name:"Celeray Team", author_role:"odogwu", author_tier:"elite", content:"🎉 Welcome to the Celeray testnet! You are among the first 500 founding members. Complete your profile to unlock the 1.5× $CELY multiplier.", cely_earned:0, is_pinned:true, created_at:new Date(now - 3600000*48).toISOString() },
    { id:"a2", community_id:"", channel:"announcements", user_id:"system", author_name:"Celeray Team", author_role:"odogwu", author_tier:"elite", content:"📅 Testnet Phase A is now live. Every on-time contribution earns you 100 $CELY. Check #contributions for the full schedule.", cely_earned:0, is_pinned:false, created_at:new Date(now - 3600000*24).toISOString() },
    { id:"a3", community_id:"", channel:"announcements", user_id:"system", author_name:"Celeray Team", author_role:"odogwu", author_tier:"elite", content:"🔒 Smart contract development is underway. Security audit by Halborn scheduled before TGE. $CELY minting on Solana targets Q2 2026.", cely_earned:0, is_pinned:false, created_at:new Date(now - 3600000*2).toISOString() },
  ],
  contributions: [
    { id:"c1", community_id:"", channel:"contributions", user_id:"u2", author_name:"Emeka Nwosu", author_role:"reliable", author_tier:"premium", content:"Reminder: Kingsley's birthday is in 3 days — contribution window is open now. Let's make it a Good gift from the whole community 🙏", cely_earned:25, is_pinned:false, created_at:new Date(now - 3600000*6).toISOString() },
  ],
  birthdays: [
    { id:"b1", community_id:"", channel:"birthdays", user_id:"u1", author_name:"Adaeze Okonkwo", author_role:"contributor", author_tier:"standard", content:"Happy birthday to @ChukwudiAmaka! 🎂 The community pulled together — she hit Impressive level from 4 members alone! This is what Celeray is about 🔥", cely_earned:25, is_pinned:false, created_at:new Date(now - 3600000*3).toISOString() },
  ],
  gifting: [
    { id:"gi1", community_id:"", channel:"gifting", user_id:"u4", author_name:"Kingsley Eze", author_role:"champion", author_tier:"elite", content:"Sent an Impressive gift to Emeka for his birthday. The escrow unlock feeling is genuinely satisfying 👑", cely_earned:25, is_pinned:false, created_at:new Date(now - 3600000*8).toISOString() },
  ],
};

// ── Helpers ────────────────────────────────────────────────────────

function timeAgo(d: string) {
  const diff = Date.now() - new Date(d).getTime();
  const m = Math.floor(diff / 60000);
  const h = Math.floor(diff / 3600000);
  const dy = Math.floor(diff / 86400000);
  if (m < 1)  return "just now";
  if (m < 60) return `${m}m ago`;
  if (h < 24) return `${h}h ago`;
  return `${dy}d ago`;
}

function fullTime(d: string) {
  return new Date(d).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" });
}

function dateLabel(d: string) {
  const date = new Date(d);
  const today = new Date();
  const yest  = new Date(today); yest.setDate(yest.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yest.toDateString())  return "Yesterday";
  return date.toLocaleDateString("en-NG", { day: "numeric", month: "long" });
}

function daysUntil(dob?: string): number | null {
  if (!dob) return null;
  const today = new Date();
  const b = new Date(dob);
  const next = new Date(today.getFullYear(), b.getMonth(), b.getDate());
  if (next <= today) next.setFullYear(today.getFullYear() + 1);
  return Math.ceil((next.getTime() - today.getTime()) / 86400000);
}

// ── Mini components ────────────────────────────────────────────────

function MiniAvatar({ name, size = 38 }: { name: string; size?: number }) {
  const ac = avatarColor(name || "?");
  return (
    <div style={{
      width: size, height: size, borderRadius: "50%", flexShrink: 0,
      background: `linear-gradient(135deg,${ac},${ac}bb)`,
      display: "flex", alignItems: "center", justifyContent: "center",
      fontFamily: "Syne, sans-serif", fontWeight: 800,
      fontSize: size * 0.4, color: "white",
    }}>
      {(name || "?")[0].toUpperCase()}
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────

export default function CommunityPage() {
  const sb     = createClient();
  const router = useRouter();
  const { setNavVisible } = useNavVisibility();

  // ── State ──
  const [me,          setMe]        = useState<Profile | null>(null);
  const [commName,    setCommName]  = useState("My Community");
  const [channels,    setChannels]  = useState<Channel[]>([]);
  const [active,      setActive]    = useState<Channel | null>(null);
  const [collapsed,   setCollapsed] = useState<Set<string>>(new Set());
  const [messages,    setMessages]  = useState<Msg[]>([]);
  const [reactions,   setReactions] = useState<Record<string, Reaction[]>>({});
  const [pinned,      setPinned]    = useState<Msg[]>([]);
  const [showPins,    setShowPins]  = useState(false);
  const [members,     setMembers]   = useState<Member[]>([]);
  const [online,      setOnline]    = useState<Set<string>>(new Set());
  const [dmContacts,  setDmCont]    = useState<DmContact[]>([]);
  const [bdayMembers, setBdayMems]  = useState<Member[]>([]);
  const [input,       setInput]     = useState("");
  const [replyTo,     setReplyTo]   = useState<Msg | null>(null);
  const [sending,     setSending]   = useState(false);
  const [typingUsers, setTyping]    = useState<string[]>([]);
  const [hoveredMsg,  setHovered]   = useState<string | null>(null);
  const [leftOpen,    setLeftOpen]  = useState(true);
  const [rightOpen,   setRightOpen] = useState(false);
  const [isDesktop,   setIsDesktop] = useState(false);
  const [isWide,      setIsWide]    = useState(false);

  const bottomRef       = useRef<HTMLDivElement>(null);
  const typingChanRef   = useRef<ReturnType<typeof sb.channel> | null>(null);
  const presenceChanRef = useRef<ReturnType<typeof sb.channel> | null>(null);
  const chatScrollRef   = useRef<HTMLDivElement>(null);
  const prevMsgCountRef = useRef(0);
  const [newMsgCount,  setNewMsgCount]  = useState(0);

  function isNearBottom(): boolean {
    const el = chatScrollRef.current;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  }

  function scrollToBottom(behavior: ScrollBehavior = "smooth") {
    const el = chatScrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior });
  }

  // ── Breakpoints ──
  useEffect(() => {
    function check() {
      setIsDesktop(window.innerWidth >= 900);
      setIsWide(window.innerWidth >= 1200);
    }
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  // ── Initial load ──
  useEffect(() => {
    async function load() {
      const { data: { user } } = await sb.auth.getUser();
      if (!user) return;

      const { data: prof } = await sb.from("profiles")
        .select("id,full_name,username,role,tier,is_verified,engagement_score,community_id,date_of_birth")
        .eq("id", user.id).single();
      if (!prof) return;
      setMe(prof as Profile);
      if (!prof.community_id) return;

      // Fire all independent queries in parallel
      const [commRes, chansRes, memsRes, dmsRes] = await Promise.all([
        sb.from("sub_communities").select("name,member_count").eq("id", prof.community_id).single(),
        sb.from("community_channels").select("*").eq("community_id", prof.community_id).order("position"),
        sb.from("profiles").select("id,full_name,username,role,tier,is_verified,engagement_score,date_of_birth").eq("community_id", prof.community_id).order("engagement_score", { ascending: false }),
        sb.from("direct_messages").select("id,sender_id,receiver_id,content,is_read,created_at").or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`).order("created_at", { ascending: false }).limit(50),
      ]);

      if (commRes.data?.name) setCommName(commRes.data.name);

      if (chansRes.data && chansRes.data.length > 0) {
        setChannels(chansRes.data as Channel[]);
        const def = (chansRes.data as Channel[]).find(c => c.name === "general") || chansRes.data[0];
        setActive(def as Channel);
      }

      if (memsRes.data) {
        setMembers(memsRes.data as Member[]);
        const bday = (memsRes.data as Member[])
          .filter(m => { const d = daysUntil(m.date_of_birth); return d !== null && d <= 3; })
          .sort((a, b) => (daysUntil(a.date_of_birth) ?? 999) - (daysUntil(b.date_of_birth) ?? 999));
        setBdayMems(bday);
      }

      if (dmsRes.data && dmsRes.data.length > 0) {
        const seen = new Map<string, { lastMsg: string; unread: number }>();
        for (const dm of dmsRes.data) {
          const otherId = dm.sender_id === user.id ? dm.receiver_id : dm.sender_id;
          if (!seen.has(otherId)) {
            seen.set(otherId, { lastMsg: dm.content, unread: !dm.is_read && dm.receiver_id === user.id ? 1 : 0 });
          } else {
            if (!dm.is_read && dm.receiver_id === user.id) seen.get(otherId)!.unread++;
          }
        }
        if (seen.size > 0) {
          const { data: dmProfs } = await sb.from("profiles").select("id,full_name,username,role,tier,is_verified,engagement_score").in("id", [...seen.keys()]);
          if (dmProfs) {
            setDmCont(dmProfs.map((p: any) => ({ user: p as Member, lastMsg: seen.get(p.id)?.lastMsg, unread: seen.get(p.id)?.unread || 0 })));
          }
        }
      }
    }
    load();
  }, []);

  // ── Presence ──
  useEffect(() => {
    if (!me?.community_id || !me.id) return;
    if (presenceChanRef.current) presenceChanRef.current.unsubscribe();
    const ch = sb.channel(`pres-${me.community_id}`, { config: { presence: { key: me.id } } });
    ch.on("presence", { event: "sync" }, () => {
      const ids = new Set(Object.values(ch.presenceState<{ user_id: string }>()).flat().map(p => p.user_id));
      setOnline(ids);
    });
    ch.subscribe(async (status) => { if (status === "SUBSCRIBED") await ch.track({ user_id: me.id }); });
    presenceChanRef.current = ch;
    return () => { ch.unsubscribe(); };
  }, [me?.community_id, me?.id]);

  // ── Load messages when channel changes ──
  useEffect(() => {
    if (!active) return;
    setMessages([]);
    setPinned([]);
    setReplyTo(null);
    setNewMsgCount(0);
    prevMsgCountRef.current = 0;

    const cid = me?.community_id;
    if (!cid) {
      setMessages(SEEDS[active.name] || []);
      setTimeout(() => scrollToBottom("auto"), 80);
      return;
    }

    sb.from("community_messages").select("*").eq("community_id", cid).eq("channel", active.name).order("created_at", { ascending: true }).limit(100)
      .then(({ data }) => {
        if (data && data.length > 0) setMessages(data as Msg[]);
        else setMessages(SEEDS[active.name] || []);
        setTimeout(() => scrollToBottom("auto"), 80);
      });

    sb.from("community_messages").select("*").eq("community_id", cid).eq("channel", active.name).eq("is_pinned", true).order("created_at", { ascending: false }).limit(10)
      .then(({ data }) => { if (data) setPinned(data as Msg[]); });

    // Realtime: new messages
    const sub = sb.channel(`msgs-${cid}-${active.name}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "community_messages", filter: `community_id=eq.${cid}` },
        (payload) => {
          const msg = payload.new as Msg;
          if (msg.channel === active.name) setMessages(prev => [...prev, msg]);
        })
      .subscribe();

    return () => { sub.unsubscribe(); };
  }, [active?.id, me?.community_id]);

  // ── Load reactions when messages load ──
  useEffect(() => {
    if (!messages.length) return;
    const realIds = messages.map(m => m.id).filter(id => id.length === 36);
    if (!realIds.length) return;

    sb.from("message_reactions").select("*").in("message_id", realIds)
      .then(({ data }) => {
        if (!data) return;
        const map: Record<string, Reaction[]> = {};
        for (const r of data) {
          if (!map[r.message_id]) map[r.message_id] = [];
          map[r.message_id].push(r as Reaction);
        }
        setReactions(map);
      });

    const rxSub = sb.channel(`rx-${active?.id || "x"}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "message_reactions" },
        (payload) => {
          const r = payload.new as Reaction;
          setReactions(prev => ({ ...prev, [r.message_id]: [...(prev[r.message_id] || []), r] }));
        })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "message_reactions" },
        (payload) => {
          const r = payload.old as Reaction;
          setReactions(prev => ({ ...prev, [r.message_id]: (prev[r.message_id] || []).filter(x => x.id !== r.id) }));
        })
      .subscribe();

    return () => { rxSub.unsubscribe(); };
  }, [messages.length, active?.id]);

  // ── Smart scroll: auto-scroll only when near bottom; show pill otherwise ──
  useEffect(() => {
    const prev = prevMsgCountRef.current;
    const curr = messages.length;
    prevMsgCountRef.current = curr;
    if (prev === 0 || curr === 0) return;
    if (isNearBottom()) {
      scrollToBottom();
      setNewMsgCount(0);
    } else {
      setNewMsgCount(c => c + (curr - prev));
    }
  }, [messages.length]);

  // ── Clear pill + nav visibility on message scroll ──
  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    let lastScrollY = 0;
    function onScroll() {
      requestAnimationFrame(() => {
        if (!el) return;
        if (isNearBottom()) setNewMsgCount(0);
        const y = el.scrollTop;
        setNavVisible(y <= lastScrollY || y < 80);
        lastScrollY = y;
      });
    }
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      setNavVisible(true);
    };
  }, []);

  // Body scroll is constrained by the layout's overflow:hidden on the
  // content column — no explicit body lock needed here.

  // ── Typing presence ──
  useEffect(() => {
    if (!me || !active) return;
    if (typingChanRef.current) typingChanRef.current.unsubscribe();
    const ch = sb.channel(`typing-${active.id || active.name}`, { config: { presence: { key: me.id } } });
    ch.on("presence", { event: "sync" }, () => {
      const names = Object.values(ch.presenceState<{ user_id: string; name: string; typing: boolean }>())
        .flat().filter(p => p.user_id !== me.id && p.typing).map(p => p.name.split(" ")[0]);
      setTyping(names);
    });
    ch.subscribe(async (status) => { if (status === "SUBSCRIBED") await ch.track({ user_id: me.id, name: me.full_name, typing: false }); });
    typingChanRef.current = ch;
    return () => { ch.unsubscribe(); };
  }, [active?.id, me?.id]);

  async function handleTypingStart() {
    if (!typingChanRef.current || !me) return;
    await typingChanRef.current.track({ user_id: me.id, name: me.full_name, typing: true });
  }
  async function handleTypingStop() {
    if (!typingChanRef.current || !me) return;
    await typingChanRef.current.track({ user_id: me.id, name: me.full_name, typing: false });
  }

  // ── Send message ──
  async function sendMessage() {
    if (!input.trim() || !me || !active || sending || !me.community_id) return;
    setSending(true);
    const content = input.trim();
    setInput("");
    setReplyTo(null);
    await sb.from("community_messages").insert({
      community_id: me.community_id, channel: active.name, channel_id: active.id,
      user_id: me.id, author_name: me.full_name, author_role: me.role || "newcomer",
      author_tier: me.tier || "starter", content, cely_earned: 25,
      reply_to_id: replyTo?.id || null,
    });
    await sb.from("profiles").update({ engagement_score: Math.min((me.engagement_score || 0) + 2, 100) }).eq("id", me.id);
    setMe(p => p ? { ...p, engagement_score: Math.min((p.engagement_score || 0) + 2, 100) } : p);
    setSending(false);
  }

  // ── Toggle reaction ──
  async function toggleReaction(msgId: string, emoji: string) {
    if (!me || msgId.length !== 36) return;
    const existing = (reactions[msgId] || []).find(r => r.user_id === me.id && r.emoji === emoji);
    if (existing) {
      await sb.from("message_reactions").delete().eq("id", existing.id);
      setReactions(prev => ({ ...prev, [msgId]: (prev[msgId] || []).filter(r => r.id !== existing.id) }));
    } else {
      const { data } = await sb.from("message_reactions").insert({ message_id: msgId, user_id: me.id, emoji }).select().single();
      if (data) setReactions(prev => ({ ...prev, [msgId]: [...(prev[msgId] || []), data as Reaction] }));
    }
  }

  // ── Select channel ──
  function selectChannel(ch: Channel) {
    setActive(ch);
    if (!isDesktop) setLeftOpen(false);
    setInput("");
    setReplyTo(null);
  }

  // ── Build channel categories ──
  const channelGroups = CATEGORY_ORDER.map(cat => ({
    label: cat,
    items: channels.filter(ch => (CATEGORY_OF[ch.name] || "CHANNELS") === cat),
  })).filter(g => g.items.length > 0);

  // ── Build member groups by role ──
  const allMems: Member[] = [...members];
  if (me && !allMems.some(m => m.id === me.id)) {
    allMems.push({ id: me.id, full_name: me.full_name, username: me.username, role: me.role, tier: me.tier, is_verified: me.is_verified, engagement_score: me.engagement_score });
  }
  const memberGroups = ROLE_ORDER.map(role => ({
    role, color: ROLE_COLORS[role],
    members: allMems.filter(m => m.role === role).sort((a, b) => (online.has(b.id) ? 1 : 0) - (online.has(a.id) ? 1 : 0)),
  })).filter(g => g.members.length > 0);

  // ── Build message groups (Discord-style) ──
  type MsgGroup = { senderId: string; name: string; role: string; msgs: Msg[]; dateDivider?: string };
  const groups: MsgGroup[] = [];
  let lastDate = "";
  for (let i = 0; i < messages.length; i++) {
    const msg  = messages[i];
    const prev = messages[i - 1];
    const ds   = new Date(msg.created_at).toDateString();
    const divider = ds !== lastDate ? dateLabel(msg.created_at) : undefined;
    lastDate = ds;
    const newGroup = !prev || prev.user_id !== msg.user_id || divider ||
      new Date(msg.created_at).getTime() - new Date(prev.created_at).getTime() > 300000;
    if (newGroup) groups.push({ senderId: msg.user_id, name: msg.author_name, role: msg.author_role, msgs: [msg], dateDivider: divider });
    else groups[groups.length - 1].msgs.push(msg);
  }

  const isAnnouncement = active?.type === "announcement";
  const isBirthday     = active?.type === "birthday";
  const totalMembers   = allMems.length;

  return (
    <div style={{
      height: "calc(var(--visual-viewport-height, 100dvh) - 60px)", display: "flex", overflow: "hidden",
      overflowX: "hidden", position: "relative", background: "var(--bg-primary)",
      color: "var(--text-primary)",
    }}>
      <style>{`
        :root {
          --comm-panel-bg: #07101E;
          --comm-self-bg: #040C18;
        }
        [data-theme="light"] {
          --comm-panel-bg: var(--bg-secondary);
          --comm-self-bg: var(--bg-card);
        }
        .ch-item:hover  { background: rgba(255,255,255,0.06) !important; }
        .ch-active      { background: rgba(212,168,32,0.12) !important; }
        .mem-item:hover { background: rgba(255,255,255,0.06) !important; }
        .msg-row:hover .rxbar { opacity:1 !important; pointer-events:auto !important; }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 2px; }
        [data-theme="light"] ::-webkit-scrollbar-thumb { background: var(--scrollbar-thumb); }
        [data-theme="light"] .ch-active { background: rgba(212,168,32,0.15) !important; }
        [data-theme="light"] .ch-item:hover { background: var(--bg-card-hover) !important; }
        [data-theme="light"] .mem-item:hover { background: var(--bg-card-hover) !important; }
        [data-theme="light"] .comm-panel { background: rgba(242,243,247,0.78) !important; border-color: rgba(0,0,0,0.08) !important; }
        [data-theme="light"] .comm-self { background: var(--comm-self-bg) !important; border-color: var(--border-default) !important; }
        @keyframes tbounce { 0%,80%,100%{ transform:translateY(0) } 40%{ transform:translateY(-5px) } }
      `}</style>

      {/* ── Mobile overlay ── */}
      {!isDesktop && (leftOpen || rightOpen) && (
        <div onClick={() => { setLeftOpen(false); setRightOpen(false); }}
          style={{ position: "absolute", inset: 0, zIndex: 15, background: "rgba(0,0,0,0.5)" }} />
      )}

      {/* ════════════════════════════════════
          LEFT PANEL — Channel list
      ════════════════════════════════════ */}
      <div className="comm-panel" style={{
        width: PANEL_L, flexShrink: 0,
        background: "rgba(5,13,24,0.72)",
        backdropFilter: "blur(24px) saturate(180%)",
        WebkitBackdropFilter: "blur(24px) saturate(180%)",
        borderRight: "1px solid rgba(255,255,255,0.07)",
        display: "flex", flexDirection: "column", overflow: "hidden",
        ...(isDesktop
          ? { position: "relative", zIndex: 10 }
          : { position: "absolute", top: 0, bottom: 0, left: 0, zIndex: 20, transform: `translateX(${leftOpen ? "0" : "-100%"})`, transition: "transform 0.25s ease" }),
      }}>

        {/* Community header */}
        <div style={{
          padding: "0 16px", height: 48, flexShrink: 0, position: "relative",
          display: "flex", flexDirection: "column", justifyContent: "center",
          borderBottom: "1px solid var(--border-default)", background: "var(--comm-panel-bg)",
        }}>
          <button
            onClick={() => me?.community_id && router.push(`/dashboard/community/${me.community_id}`)}
            style={{ background: "none", border: "none", cursor: "pointer", padding: 0, textAlign: "left", display: "flex", alignItems: "center", gap: 5 }}
          >
            <span style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 15, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {commName}
            </span>
            <ChevronRight size={13} color="var(--text-muted)" strokeWidth={2.5} style={{ flexShrink: 0 }} />
          </button>
          <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 1 }}>{totalMembers} members</div>
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 2, background: "linear-gradient(90deg,#D4A820,#F0C93A,transparent)" }} />
        </div>

        {/* Channel scroll list */}
        <div className="scroll-container" style={{ flex: 1, overflowY: "auto", overscrollBehavior: "contain", padding: "6px 0" }}>
          {channelGroups.map(cat => (
            <div key={cat.label} style={{ marginBottom: 2 }}>
              <button
                onClick={() => setCollapsed(prev => { const s = new Set(prev); s.has(cat.label) ? s.delete(cat.label) : s.add(cat.label); return s; })}
                style={{ display: "flex", alignItems: "center", gap: 4, padding: "14px 16px 4px", width: "100%", background: "none", border: "none", cursor: "pointer", color: "var(--text-label)" }}
              >
                {collapsed.has(cat.label) ? <ChevronRight size={11} strokeWidth={2.5} /> : <ChevronDown size={11} strokeWidth={2.5} />}
                <span style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em" }}>{cat.label}</span>
              </button>

              {!collapsed.has(cat.label) && cat.items.map(ch => {
                const isAct = active?.id === ch.id;
                const isBd  = ch.type === "birthday";
                const icon  = ch.type === "birthday" ? "🎂" : ch.type === "announcement" ? "📢" : ch.name === "gifting" ? "🎁" : "#";
                return (
                  <div key={ch.id} style={{ position: "relative" }}>
                    {isAct && <div style={{ position: "absolute", left: 0, top: "50%", transform: "translateY(-50%)", width: 3, height: 18, background: "#D4A820", borderRadius: "0 3px 3px 0" }} />}
                    <button
                      className={`ch-item${isAct ? " ch-active" : ""}`}
                      onClick={() => selectChannel(ch)}
                      style={{
                        display: "flex", alignItems: "center", gap: 8,
                        padding: "6px 8px 6px 14px", margin: "1px 8px", width: "calc(100% - 16px)",
                        borderRadius: 6, background: "transparent", border: "none", cursor: "pointer",
                        color: isAct ? "var(--text-primary)" : "var(--text-secondary)", textAlign: "left", transition: "all 0.12s",
                      }}
                    >
                      <span style={{ fontSize: isBd ? 16 : 14, flexShrink: 0, opacity: isAct ? 1 : 0.55, color: isBd ? "#D4A820" : undefined }}>{icon}</span>
                      <span style={{ fontSize: 14, fontWeight: isAct ? 600 : 400, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: isBd ? (isAct ? "#F0C93A" : "#C49818") : undefined }}>
                        {ch.name}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          ))}

          {/* DM section */}
          {dmContacts.length > 0 && (
            <div style={{ marginTop: 8 }}>
              <div style={{ padding: "10px 16px 4px", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--text-label)" }}>
                DIRECT MESSAGES
              </div>
              {dmContacts.slice(0, 6).map(dc => (
                <button key={dc.user.id} className="ch-item"
                  onClick={() => router.push(`/dashboard/chat?user=${dc.user.id}`)}
                  style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 14px", margin: "1px 8px", width: "calc(100% - 16px)", borderRadius: 6, background: "transparent", border: "none", cursor: "pointer", textAlign: "left" }}
                >
                  <div style={{ position: "relative", flexShrink: 0 }}>
                    <MiniAvatar name={dc.user.full_name} size={24} />
                    <div style={{ position: "absolute", bottom: -1, right: -1, width: 8, height: 8, borderRadius: "50%", background: online.has(dc.user.id) ? "#22C55E" : "#555", border: "1.5px solid var(--comm-panel-bg)" }} />
                  </div>
                  <span style={{ fontSize: 13, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>
                    {dc.user.full_name?.split(" ")[0]}
                  </span>
                  {dc.unread > 0 && (
                    <div style={{ width: 16, height: 16, borderRadius: "50%", background: "#D4A820", fontSize: 9, fontWeight: 800, color: "#050D18", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      {dc.unread}
                    </div>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Self strip */}
        {me && (
          <div className="comm-self" style={{ padding: "8px 10px", background: "var(--comm-self-bg)", borderTop: "1px solid var(--border-subtle)", display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
            <div style={{ position: "relative", flexShrink: 0 }}>
              <MiniAvatar name={me.full_name} size={32} />
              <div style={{ position: "absolute", bottom: -1, right: -1, width: 10, height: 10, borderRadius: "50%", background: "#22C55E", border: "2px solid var(--comm-self-bg)" }} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{me.full_name?.split(" ")[0]}</div>
              <div style={{ fontSize: 10, color: ROLE_COLORS[me.role] || "#888", fontWeight: 600, textTransform: "capitalize" }}>{me.role}</div>
            </div>
            <div style={{ display: "flex", gap: 2 }}>
              {(["🎙️","🔇"] as const).map((ic, idx) => (
                <button key={idx} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 13, opacity: 0.4, padding: 3 }}>{ic}</button>
              ))}
              <button onClick={() => router.push("/dashboard/settings")} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", opacity: 0.5, padding: 3, display: "flex", alignItems: "center" }}>
                <Settings size={13} strokeWidth={2} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ════════════════════════════════════
          CENTRE PANEL — Chat
      ════════════════════════════════════ */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, background: "var(--bg-primary)" }}>

        {/* Channel header */}
        <div style={{ height: 48, flexShrink: 0, padding: "0 12px", display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid var(--border-default)", background: "var(--bg-secondary)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            {!isDesktop && (
              <button onClick={() => { setLeftOpen(true); setRightOpen(false); }} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", padding: 4, display: "flex", flexShrink: 0 }}>
                <Menu size={18} />
              </button>
            )}
            <span style={{ fontSize: 16, flexShrink: 0, opacity: 0.7 }}>
              {active?.type === "birthday" ? "🎂" : active?.type === "announcement" ? "📢" : active?.name === "gifting" ? "🎁" : "#"}
            </span>
            <span style={{ fontFamily: "Syne, sans-serif", fontWeight: 700, fontSize: 15, color: "var(--text-primary)", flexShrink: 0 }}>
              {active?.name || "general"}
            </span>
            {active?.description && (
              <>
                <div style={{ width: 1, height: 16, background: "var(--border-strong)", flexShrink: 0 }} />
                <span style={{ fontSize: 12, color: "var(--text-label)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{active.description}</span>
              </>
            )}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
            <button style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", padding: 6, display: "flex", borderRadius: 4 }}>
              <Search size={16} />
            </button>
            <button
              onClick={() => { setRightOpen(o => !o); setLeftOpen(false); }}
              style={{ background: (isWide || rightOpen) ? "rgba(212,168,32,0.1)" : "none", border: "none", cursor: "pointer", color: (isWide || rightOpen) ? "#F0C93A" : "var(--text-muted)", padding: 6, display: "flex", borderRadius: 4 }}
            >
              <Users size={16} />
            </button>
          </div>
        </div>

        {/* Pinned bar */}
        {pinned.length > 0 && (
          <>
            <button onClick={() => setShowPins(p => !p)} style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 16px", background: "rgba(212,168,32,0.05)", borderBottom: "1px solid rgba(212,168,32,0.12)", border: "none", cursor: "pointer", width: "100%", textAlign: "left", flexShrink: 0 }}>
              <Pin size={12} color="#D4A820" />
              <span style={{ fontSize: 12, color: "#D4A820", fontWeight: 600 }}>{pinned.length} pinned message{pinned.length > 1 ? "s" : ""}</span>
              <span style={{ marginLeft: "auto", fontSize: 11, color: "var(--text-muted)" }}>{showPins ? "hide ▲" : "view ▼"}</span>
            </button>
            {showPins && (
              <div style={{ background: "rgba(212,168,32,0.04)", borderBottom: "1px solid var(--border-subtle)", padding: "8px 16px", maxHeight: 150, overflowY: "auto", flexShrink: 0 }}>
                {pinned.map(p => (
                  <div key={p.id} style={{ padding: "5px 0", borderBottom: "1px solid var(--border-subtle)", fontSize: 12, display: "flex", gap: 8 }}>
                    <span style={{ color: ROLE_COLORS[p.author_role], fontWeight: 700, flexShrink: 0 }}>{p.author_name}</span>
                    <span style={{ color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.content.slice(0, 90)}{p.content.length > 90 ? "…" : ""}</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* Birthday hub cards */}
        {isBirthday && bdayMembers.length > 0 && (
          <div style={{ padding: "12px 16px", borderBottom: "1px solid var(--border-subtle)", background: "rgba(212,168,32,0.04)", flexShrink: 0 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#D4A820", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>🎂 Active Contribution Windows</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {bdayMembers.map(m => {
                const d = daysUntil(m.date_of_birth);
                return (
                  <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", background: "var(--bg-card)", border: `1px solid ${d === 0 ? "rgba(212,168,32,0.3)" : "rgba(249,115,22,0.2)"}`, borderRadius: 10 }}>
                    <MiniAvatar name={m.full_name} size={36} />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>{m.full_name}</div>
                      <div style={{ fontSize: 11, color: d === 0 ? "#F0C93A" : "#F97316", fontWeight: 600 }}>{d === 0 ? "🎉 Today!" : `Birthday in ${d} day${d !== 1 ? "s" : ""}`}</div>
                    </div>
                    <button onClick={() => router.push(`/dashboard/contribute?recipient_id=${m.id}`)}
                      style={{ padding: "6px 14px", borderRadius: 8, border: "none", background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "Syne, sans-serif", fontWeight: 700, fontSize: 12, cursor: "pointer", flexShrink: 0 }}>
                      Contribute
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Message list */}
        <div ref={chatScrollRef} className="scroll-container" style={{
          flex: 1, overflowY: "auto", overscrollBehavior: "contain", minHeight: 0,
          padding: "4px 0 8px", position: "relative",
          paddingBottom: !isDesktop ? "calc(70px + env(safe-area-inset-bottom, 0px))" : "8px",
        }}>

          {/* Channel intro */}
          <div style={{ padding: "20px 16px 16px", borderBottom: "1px solid var(--border-subtle)", marginBottom: 8 }}>
            <div style={{ fontSize: 40, marginBottom: 8 }}>
              {active?.type === "birthday" ? "🎂" : active?.type === "announcement" ? "📢" : active?.name === "gifting" ? "🎁" : "#"}
            </div>
            <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 20, color: "var(--text-primary)", marginBottom: 4 }}>
              Welcome to #{active?.name || "general"}
            </div>
            <div style={{ fontSize: 13, color: "var(--text-muted)" }}>{active?.description || "This is the start of this channel."}</div>
          </div>

          {/* Discord-style message groups */}
          {groups.map((group, gi) => (
            <div key={`g-${gi}`}>
              {/* Date divider */}
              {group.dateDivider && (
                <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 16px" }}>
                  <div style={{ flex: 1, height: 1, background: "var(--border-subtle)" }} />
                  <span style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted)", whiteSpace: "nowrap" }}>{group.dateDivider}</span>
                  <div style={{ flex: 1, height: 1, background: "var(--border-subtle)" }} />
                </div>
              )}

              {group.msgs.map((msg, mi) => {
                const isFirst = mi === 0;
                const rxMap: Record<string, { count: number; mine: boolean }> = {};
                for (const r of reactions[msg.id] || []) {
                  if (!rxMap[r.emoji]) rxMap[r.emoji] = { count: 0, mine: false };
                  rxMap[r.emoji].count++;
                  if (r.user_id === me?.id) rxMap[r.emoji].mine = true;
                }

                return (
                  <div key={msg.id} className="msg-row"
                    onMouseEnter={() => setHovered(msg.id)} onMouseLeave={() => setHovered(null)}
                    style={{ position: "relative", display: "flex", gap: 12, padding: isFirst ? "8px 16px 2px" : "1px 16px", alignItems: "flex-start" }}
                  >
                    {/* Avatar column (38px wide, always) */}
                    <div style={{ width: 38, flexShrink: 0 }}>
                      {isFirst
                        ? <MiniAvatar name={group.name} size={38} />
                        : <span style={{ display: "block", fontSize: 9, color: "var(--text-disabled)", textAlign: "right", paddingTop: 4, opacity: hoveredMsg === msg.id ? 1 : 0, transition: "opacity 0.1s" }}>
                            {fullTime(msg.created_at).slice(0, 5)}
                          </span>
                      }
                    </div>

                    {/* Content */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      {isFirst && (
                        <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginBottom: 2, flexWrap: "wrap" }}>
                          <span style={{ fontFamily: "Syne, sans-serif", fontSize: 14, fontWeight: 700, color: ROLE_COLORS[group.role] || "var(--text-primary)" }}>
                            {group.name}
                          </span>
                          {msg.user_id === "system" && (
                            <span style={{ fontSize: 9, fontWeight: 700, padding: "1px 5px", borderRadius: 99, background: "rgba(139,92,246,0.2)", color: "#A78BFA" }}>TEAM</span>
                          )}
                          <span style={{ fontSize: 11, color: "var(--text-disabled)" }}>{timeAgo(msg.created_at)}</span>
                        </div>
                      )}

                      {/* Reply quote */}
                      {msg.reply_to_id && (
                        <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 3, paddingLeft: 8, borderLeft: "2px solid var(--border-strong)", fontSize: 12, color: "var(--text-muted)", opacity: 0.8 }}>
                          <Reply size={10} style={{ flexShrink: 0 }} />
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>replying to a message</span>
                        </div>
                      )}

                      <p style={{ fontSize: 14, lineHeight: 1.55, color: "var(--text-primary)", margin: 0, wordBreak: "break-word", whiteSpace: "pre-wrap" }}>
                        {msg.content}
                      </p>

                      {/* Reactions row */}
                      {Object.keys(rxMap).length > 0 && (
                        <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 5 }}>
                          {Object.entries(rxMap).map(([emoji, { count, mine }]) => (
                            <button key={emoji} onClick={() => toggleReaction(msg.id, emoji)}
                              style={{ display: "flex", alignItems: "center", gap: 4, padding: "2px 8px", borderRadius: 20, background: mine ? "rgba(212,168,32,0.12)" : "rgba(255,255,255,0.06)", border: mine ? "1px solid rgba(212,168,32,0.4)" : "1px solid rgba(255,255,255,0.08)", cursor: "pointer", fontSize: 13 }}>
                              <span>{emoji}</span>
                              <span style={{ fontSize: 11, fontWeight: 700, color: mine ? "#F0C93A" : "var(--text-secondary)" }}>{count}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Hover action bar */}
                    <div className="rxbar" style={{
                      position: "absolute", right: 12, top: -14,
                      opacity: 0, pointerEvents: "none", transition: "opacity 0.12s",
                      display: "flex", alignItems: "center", gap: 1,
                      background: "var(--bg-card)", border: "1px solid var(--border-default)",
                      borderRadius: 20, padding: "3px 6px", boxShadow: "0 4px 12px rgba(0,0,0,0.35)", zIndex: 5,
                    }}>
                      {QUICK_REACTIONS.map(emoji => (
                        <button key={emoji} onClick={() => toggleReaction(msg.id, emoji)}
                          style={{ background: "none", border: "none", cursor: "pointer", fontSize: 15, padding: "2px 3px", borderRadius: 6, lineHeight: 1 }}
                          onMouseOver={e => (e.currentTarget.style.background = "rgba(255,255,255,0.1)")}
                          onMouseOut={e  => (e.currentTarget.style.background = "none")}
                        >{emoji}</button>
                      ))}
                      <div style={{ width: 1, height: 16, background: "var(--border-strong)", margin: "0 3px" }} />
                      <button onClick={() => setReplyTo(msg)}
                        style={{ background: "none", border: "none", cursor: "pointer", padding: "3px 5px", borderRadius: 6, color: "var(--text-muted)", display: "flex", alignItems: "center" }}
                        onMouseOver={e => (e.currentTarget.style.background = "rgba(255,255,255,0.1)")}
                        onMouseOut={e  => (e.currentTarget.style.background = "none")}
                      >
                        <Reply size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}

          {/* Typing indicator */}
          {typingUsers.length > 0 && (
            <div style={{ display: "flex", alignItems: "flex-start", gap: 12, padding: "4px 16px 0" }}>
              <div style={{ width: 38, flexShrink: 0 }} />
              <div>
                <div style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "6px 10px", background: "var(--bg-card)", borderRadius: 12 }}>
                  {[0,1,2].map(i => <div key={i} style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--text-muted)", animation: "tbounce 1.2s ease infinite", animationDelay: `${i * 0.2}s` }} />)}
                </div>
                <div style={{ fontSize: 10, color: "var(--text-disabled)", marginTop: 2, paddingLeft: 2 }}>
                  {typingUsers.join(", ")} {typingUsers.length === 1 ? "is" : "are"} typing…
                </div>
              </div>
            </div>
          )}

          {newMsgCount > 0 && (
            <div style={{ position: "sticky", bottom: 8, display: "flex", justifyContent: "center", pointerEvents: "none" }}>
              <button
                onClick={() => { scrollToBottom(); setNewMsgCount(0); }}
                style={{
                  pointerEvents: "auto", padding: "6px 14px", borderRadius: 99,
                  background: "linear-gradient(135deg,#D4A820,#F0C93A)",
                  color: "#050D18", border: "none", cursor: "pointer",
                  fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 12,
                  boxShadow: "0 4px 16px rgba(212,168,32,0.4)",
                  display: "flex", alignItems: "center", gap: 6,
                }}
              >
                ↓ {newMsgCount} new message{newMsgCount !== 1 ? "s" : ""}
              </button>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Reply preview strip */}
        {replyTo && (
          <div style={{ padding: "6px 16px", background: "rgba(212,168,32,0.06)", borderTop: "1px solid rgba(212,168,32,0.15)", display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
            <Reply size={12} color="#D4A820" />
            <span style={{ fontSize: 12, color: "#D4A820", fontWeight: 700 }}>{replyTo.author_name}</span>
            <span style={{ fontSize: 12, color: "var(--text-muted)", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{replyTo.content.slice(0, 60)}</span>
            <button onClick={() => setReplyTo(null)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", display: "flex", padding: 2 }}><X size={13} /></button>
          </div>
        )}

        {/* Input — fixed on mobile so the keyboard never pushes the layout */}
        <div style={!isDesktop
          ? { position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 50 }
          : { flexShrink: 0 }
        }>
          {isAnnouncement ? (
            <div style={{ padding: "10px 16px" }}>
              <div style={{ padding: "12px 16px", background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 12, fontSize: 13, color: "var(--text-disabled)", display: "flex", alignItems: "center", gap: 8 }}>
                📢 Announcements — only admins can post here
              </div>
            </div>
          ) : (
            <ChatInputBar
              key={active?.id}
              autoFocus
              value={input}
              onChange={setInput}
              onSend={sendMessage}
              onTypingStart={handleTypingStart}
              onTypingStop={handleTypingStop}
              placeholder={`Message #${active?.name || "general"}`}
              disabled={sending}
            />
          )}
        </div>
      </div>

      {/* ════════════════════════════════════
          RIGHT PANEL — Members
      ════════════════════════════════════ */}
      <div className="comm-panel" style={{
        width: PANEL_R, flexShrink: 0, background: "var(--comm-panel-bg)",
        borderLeft: "1px solid var(--border-subtle)",
        display: "flex", flexDirection: "column", overflow: "hidden",
        ...(isWide
          ? { position: "relative" }
          : { position: "absolute", top: 0, bottom: 0, right: 0, zIndex: 20, transform: `translateX(${rightOpen ? "0" : "100%"})`, transition: "transform 0.25s ease" }),
      }}>

        <div style={{ padding: "0 12px", height: 48, display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid var(--border-subtle)", flexShrink: 0 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
            Members — {totalMembers}
          </span>
          {!isWide && (
            <button onClick={() => setRightOpen(false)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", display: "flex", padding: 4 }}>
              <X size={14} />
            </button>
          )}
        </div>

        <div className="scroll-container" style={{ flex: 1, overflowY: "auto", overscrollBehavior: "contain", padding: "6px 0" }}>
          {memberGroups.map(group => (
            <div key={group.role} style={{ marginBottom: 14, padding: "0 8px" }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: group.color, textTransform: "uppercase", letterSpacing: "0.08em", padding: "0 4px 6px" }}>
                {group.role} — {group.members.length}
              </div>
              {group.members.map(m => {
                const isOnline = online.has(m.id);
                const isYou    = m.id === me?.id;
                return (
                  <button key={m.id} className="mem-item"
                    onClick={() => router.push(`/dashboard/users/${m.id}`)}
                    style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 6px", borderRadius: 6, width: "100%", background: "transparent", border: "none", cursor: "pointer", marginBottom: 1, textAlign: "left", opacity: isOnline ? 1 : 0.45, transition: "opacity 0.15s" }}
                  >
                    <div style={{ position: "relative", flexShrink: 0 }}>
                      <MiniAvatar name={m.full_name} size={32} />
                      <div style={{ position: "absolute", bottom: -1, right: -1, width: 10, height: 10, borderRadius: "50%", background: isOnline ? "#22C55E" : "#555", border: "2px solid var(--comm-panel-bg)" }} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {m.full_name?.split(" ")[0]}
                        {isYou && <span style={{ color: "var(--text-disabled)", fontWeight: 400, fontSize: 11 }}> (you)</span>}
                      </div>
                      <span style={{ fontSize: 9, fontWeight: 700, padding: "1px 5px", borderRadius: 99, background: `${group.color}18`, color: group.color, border: `1px solid ${group.color}33`, textTransform: "capitalize" }}>
                        {m.role}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ))}

          {memberGroups.length === 0 && (
            <div style={{ padding: "24px 16px", textAlign: "center" }}>
              <div style={{ fontSize: 28, marginBottom: 8 }}>👥</div>
              <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Join a community to see members here.</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
