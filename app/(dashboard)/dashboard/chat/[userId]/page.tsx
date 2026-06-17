"use client";

import { useEffect, useRef, useState, useLayoutEffect, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import ChatInputBar from "@/components/chat/ChatInputBar";
import RoleBadge from "@/components/RoleBadge";
import { ArrowLeft, Phone } from "lucide-react";
import { useNavVisibility } from "@/lib/context/NavVisibilityContext";
import { HERO_CSS } from "@/components/layout/TwoTonePage";

// ─── TYPES ───────────────────────────────────────────────────────────────────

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
  avatar_url?: string;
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
  reply_to_id?: string;
  edited_at?: string;
};

type GiftTier = { label: string; range: string; color: string; cely: number };

// ─── CONSTANTS ───────────────────────────────────────────────────────────────

const ROLE_COLORS: Record<string, string> = {
  newcomer: "#888888", contributor: "#1A8FBF",
  reliable: "#22C55E", champion: "#D4A820", odogwu: "#8B5CF6",
};
const AVATAR_PALETTE = [
  "#D4A820","#1A8FBF","#22C55E","#8B5CF6","#EF4444",
  "#F97316","#EC4899","#14B8A6","#6366F1","#F59E0B",
];
const GIFT_TIERS: GiftTier[] = [
  { label: "Low",        range: "₦500–₦999",       color: "#888888", cely: 50  },
  { label: "Fair",       range: "₦1,000–₦2,499",   color: "#1A8FBF", cely: 100 },
  { label: "Good",       range: "₦2,500–₦4,999",   color: "#22C55E", cely: 150 },
  { label: "Impressive", range: "₦5,000–₦9,999",   color: "#D4A820", cely: 250 },
  { label: "High",       range: "₦10,000–₦24,999", color: "#F97316", cely: 400 },
  { label: "Expensive",  range: "₦25,000+",         color: "#8B5CF6", cely: 600 },
];

function avatarColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h << 5) - h + name.charCodeAt(i);
  return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length];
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

// ─── DEMO DATA ───────────────────────────────────────────────────────────────

const DEMO_USERS: UserProfile[] = [
  {
    id: "demo-1", full_name: "Kingsley Eze", username: "kingsley_e",
    role: "champion", tier: "elite", cely_balance: 42800, wallet_balance: 95000,
    account_health: 94, engagement_score: 87, is_verified: true,
    bio: "Crypto investor and community builder. Web3 since 2019. 👑",
    date_of_birth: "1993-11-14",
  },
  {
    id: "demo-2", full_name: "Emeka Nwosu", username: "emeka_n",
    role: "reliable", tier: "premium", cely_balance: 28400, wallet_balance: 62000,
    account_health: 88, engagement_score: 72, is_verified: true,
    bio: "Software engineer at a Lagos fintech. Dad. Lover of fried plantain 🌍",
    date_of_birth: "1990-06-22",
  },
  {
    id: "demo-3", full_name: "Adaeze Okonkwo", username: "adaeze_o",
    role: "contributor", tier: "standard", cely_balance: 15600, wallet_balance: 28000,
    account_health: 81, engagement_score: 55, is_verified: true,
    bio: "HR professional. Abuja. Told my whole office about Celeray 😂",
    date_of_birth: "1996-03-08",
  },
  {
    id: "demo-4", full_name: "Fatima Bello", username: "fatima_b",
    role: "newcomer", tier: "starter", cely_balance: 5200, wallet_balance: 8000,
    account_health: 72, engagement_score: 22, is_verified: false,
    bio: "Student at UniAbuja. Starting small but building up 🌱",
    date_of_birth: "2001-09-30",
  },
  {
    id: "demo-5", full_name: "Tolu Adeyemi", username: "tolu_a",
    role: "newcomer", tier: "standard", cely_balance: 7100, wallet_balance: 19000,
    account_health: 78, engagement_score: 35, is_verified: true,
    bio: "Full-stack dev. Lagos. I audit tokenomics for fun 🚀",
    date_of_birth: "1995-07-04",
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

// ─── AVATAR ──────────────────────────────────────────────────────────────────

function Avatar({ user, size = 40, onClick, showOnline = false }: {
  user: UserProfile; size?: number; onClick?: () => void; showOnline?: boolean;
}) {
  const ac      = avatarColor(user.full_name || "");
  const minTap  = onClick ? Math.max(size, 44) : size;
  const [imgErr, setImgErr] = useState(false);
  return (
    <div
      onClick={onClick}
      style={{ position: "relative", flexShrink: 0, cursor: onClick ? "pointer" : "default", width: minTap, height: minTap, display: "flex", alignItems: "center", justifyContent: "center" }}
    >
      <div style={{
        width: size, height: size, borderRadius: "50%",
        background: `linear-gradient(135deg, ${ac}, ${ac}bb)`,
        display: "flex", alignItems: "center", justifyContent: "center",
        fontFamily: "Syne, sans-serif", fontWeight: 800,
        fontSize: size * 0.38, color: "white", border: `2px solid ${ac}55`,
        flexShrink: 0, overflow: "hidden", position: "relative",
      }}>
        {user.full_name?.[0]?.toUpperCase() || "?"}
        {user.avatar_url && !imgErr && (
          <img
            src={user.avatar_url}
            alt={user.full_name}
            onError={() => setImgErr(true)}
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }}
          />
        )}
      </div>
      {showOnline && (
        <div style={{ position: "absolute", bottom: (minTap - size) / 2 + 1, right: (minTap - size) / 2 + 1, width: size * 0.28, height: size * 0.28, borderRadius: "50%", background: "#22C55E", border: "2px solid var(--bg-primary)", pointerEvents: "none" }} />
      )}
      {user.is_verified && (
        <div style={{ position: "absolute", top: (minTap - size) / 2 - 2, right: (minTap - size) / 2 - 2, width: size * 0.32, height: size * 0.32, borderRadius: "50%", background: "#D4A820", border: "1.5px solid var(--bg-primary)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: size * 0.14, color: "#050D18", fontWeight: 800, pointerEvents: "none" }}>✓</div>
      )}
    </div>
  );
}

// ─── GIFT MODAL ──────────────────────────────────────────────────────────────

function GiftModal({ recipient, onClose, onSend }: {
  recipient: UserProfile; onClose: () => void; onSend: (label: string, cely: number) => void;
}) {
  const [selected, setSelected] = useState<GiftTier | null>(null);
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }} onClick={onClose}>
      <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.82)" }} />
      <div style={{ position: "relative", zIndex: 1, width: "100%", maxWidth: 480, maxHeight: "80vh", overflowY: "auto", background: "var(--bg-secondary)", border: "1px solid var(--border-default)", borderRadius: 20, padding: 28, boxShadow: "var(--shadow-modal)" }} onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
          <div style={{ fontSize: 28 }}>🎁</div>
          <div style={{ flex: 1 }}>
            <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 18, color: "var(--text-primary)" }}>Send a Gift</div>
            <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>to {recipient.full_name}</div>
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", color: "var(--text-muted)", fontSize: 20, cursor: "pointer", width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center" }}>✕</button>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 20 }}>
          {GIFT_TIERS.map(g => (
            <button key={g.label} onClick={() => setSelected(g)} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 14px", minHeight: 44, borderRadius: 12, border: "none", cursor: "pointer", textAlign: "left", background: selected?.label === g.label ? `${g.color}18` : "var(--bg-card)", outline: `2px solid ${selected?.label === g.label ? g.color : "var(--border-default)"}` }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ width: 10, height: 10, borderRadius: "50%", background: g.color, flexShrink: 0 }} />
                <span style={{ fontFamily: "Syne, sans-serif", fontWeight: 700, fontSize: 14, color: selected?.label === g.label ? g.color : "var(--text-primary)" }}>{g.label}</span>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>{g.range}</div>
                <div style={{ fontSize: 11, color: "#F0C93A" }}>+{g.cely} $CELY earned</div>
              </div>
            </button>
          ))}
        </div>
        <button onClick={() => { if (selected) onSend(selected.label, selected.cely); }} disabled={!selected} style={{ width: "100%", padding: "13px", borderRadius: 12, border: "none", background: selected ? "linear-gradient(135deg,#D4A820,#F0C93A)" : "var(--bg-card-hover)", color: selected ? "#050D18" : "var(--text-muted)", fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 15, minHeight: 48, cursor: selected ? "pointer" : "not-allowed" }}>
          {selected ? `Send ${selected.label} Gift → +${selected.cely} $CELY` : "Select a gift level"}
        </button>
      </div>
    </div>
  );
}

// ─── MAIN PAGE ────────────────────────────────────────────────────────────────

export default function DMChatPage() {
  const params    = useParams();
  const userId    = params?.userId as string;
  const router    = useRouter();
  const sb        = createClient();
  const { setNavVisible } = useNavVisibility();

  const [me,          setMe]          = useState<UserProfile | null>(null);
  const [activeUser,  setActiveUser]  = useState<UserProfile | null>(null);
  const [messages,    setMessages]    = useState<DM[]>([]);
  const [input,       setInput]       = useState("");
  const [sending,     setSending]     = useState(false);
  const [typingUsers, setTypingUsers] = useState<string[]>([]);
  const [showGift,     setShowGift]     = useState(false);
  const [contextMsg,   setContextMsg]   = useState<DM | null>(null);
  const [replyTo,      setReplyTo]      = useState<DM | null>(null);
  const [editingMsg,   setEditingMsg]   = useState<DM | null>(null);
  const [forwardMsg,   setForwardMsg]   = useState<DM | null>(null);
  const [forwardUsers, setForwardUsers] = useState<{id:string;full_name:string;avatar_url?:string;role:string}[]>([]);
  const [confirmDelete,setConfirmDelete]= useState(false);
  const [msgCopied,    setMsgCopied]    = useState(false);

  const msgContainerRef  = useRef<HTMLDivElement>(null);
  const typingChannelRef = useRef<ReturnType<typeof sb.channel> | null>(null);
  const inputRef         = useRef<HTMLTextAreaElement>(null);
  const bottomRef        = useRef<HTMLDivElement>(null);
  const longPressRef     = useRef<ReturnType<typeof setTimeout> | null>(null);

  const days = activeUser ? daysUntil(activeUser.date_of_birth) : null;

  useEffect(() => { setNavVisible(false); return () => setNavVisible(true); }, []);

  // Load me + target user
  useEffect(() => {
    async function load() {
      const { data: { user } } = await sb.auth.getUser();
      if (!user) return;

      const { data: prof } = await sb
        .from("profiles")
        .select("*, sub_communities!community_id(name, community_code)")
        .eq("id", user.id)
        .single();
      if (prof) {
        const comm = (prof as any).sub_communities;
        setMe({ ...prof, community_name: comm?.name, community_code: comm?.community_code } as UserProfile);
      }

      if (userId?.startsWith("demo")) {
        const demo = DEMO_USERS.find(u => u.id === userId);
        if (demo) setActiveUser(demo);
      } else {
        const { data: target } = await sb
          .from("profiles")
          .select("*, sub_communities!community_id(name, community_code)")
          .eq("id", userId)
          .single();
        if (target) {
          const comm = (target as any).sub_communities;
          setActiveUser({ ...target, community_name: comm?.name, community_code: comm?.community_code } as UserProfile);
        }
      }
    }
    load();
  }, [userId]);

  // Load messages
  useEffect(() => {
    if (!me || !activeUser) return;

    if (activeUser.id.startsWith("demo")) {
      setMessages((DEMO_DMS[activeUser.id] || []).map(m => ({ ...m, is_read: true })));
      return;
    }

    sb.from("direct_messages")
      .update({ is_read: true })
      .eq("sender_id", activeUser.id)
      .eq("receiver_id", me.id)
      .eq("is_read", false)
      .then(() => null);

    sb.from("direct_messages")
      .select("*")
      .or(
        `and(sender_id.eq.${me.id},receiver_id.eq.${activeUser.id}),` +
        `and(sender_id.eq.${activeUser.id},receiver_id.eq.${me.id})`
      )
      .order("created_at", { ascending: true })
      .then(({ data }) => { if (data) setMessages(data as DM[]); });
  }, [me?.id, activeUser?.id]);

  // Real-time new messages
  useEffect(() => {
    if (!me || !activeUser || activeUser.id.startsWith("demo")) return;
    const key = [me.id, activeUser.id].sort().join("-");
    const ch  = sb.channel(`dm-msgs-${key}`);
    ch.on("postgres_changes", {
      event: "INSERT", schema: "public", table: "direct_messages",
    }, (payload) => {
      const msg = payload.new as DM;
      const mine  = msg.sender_id === me.id && msg.receiver_id === activeUser.id;
      const theirs = msg.sender_id === activeUser.id && msg.receiver_id === me.id;
      if (!mine && !theirs) return;
      setMessages(prev => prev.find(m => m.id === msg.id) ? prev : [...prev, msg]);
    }).on("postgres_changes", {
      event: "UPDATE", schema: "public", table: "direct_messages",
    }, (payload) => {
      setMessages(prev => prev.map(m => m.id === (payload.new as DM).id ? (payload.new as DM) : m));
    }).on("postgres_changes", {
      event: "DELETE", schema: "public", table: "direct_messages",
    }, (payload) => {
      setMessages(prev => prev.filter(m => m.id !== (payload.old as any).id));
    }).subscribe();
    return () => { ch.unsubscribe(); };
  }, [me?.id, activeUser?.id]);

  // Scroll to bottom on new messages
  useEffect(() => {
    if (!msgContainerRef.current || messages.length === 0) return;
    const container = msgContainerRef.current;
    container.scrollTop = container.scrollHeight;
    const ro = new ResizeObserver(() => { container.scrollTop = container.scrollHeight; });
    ro.observe(container);
    const tid = setTimeout(() => ro.disconnect(), 1500);
    return () => { ro.disconnect(); clearTimeout(tid); };
  }, [messages, activeUser?.id]);

  // Typing presence
  useEffect(() => {
    if (!me || !activeUser || activeUser.id.startsWith("demo")) return;
    if (typingChannelRef.current) typingChannelRef.current.unsubscribe();
    const key = [me.id, activeUser.id].sort().join("-");
    const ch  = sb.channel(`dm-typing-${key}`, { config: { presence: { key: me.id } } });
    ch.on("presence", { event: "sync" }, () => {
      const state = ch.presenceState<{ user_id: string; user_name: string; typing: boolean }>();
      const names = Object.values(state).flat().filter(p => p.user_id !== me.id && p.typing).map(p => p.user_name.split(" ")[0]);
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

  async function sendMessage(content: string, type = "text", giftLabel?: string, giftCely = 0) {
    if (!me || !activeUser || sending || !content.trim()) return;
    setSending(true);
    const replyToId = replyTo?.id ?? null;
    setReplyTo(null);
    const newMsg: DM = {
      id: `local_${Date.now()}`,
      sender_id: me.id, receiver_id: activeUser.id,
      content, type, gift_amount: 0,
      gift_label: giftLabel, gift_cely: giftCely,
      is_read: false, created_at: new Date().toISOString(),
      reply_to_id: replyToId ?? undefined,
    };
    if (activeUser.id.startsWith("demo")) {
      setMessages(prev => [...prev, newMsg]);
      setSending(false);
      return;
    }
    const { data } = await sb.from("direct_messages").insert({
      sender_id: me.id, receiver_id: activeUser.id,
      content, type, gift_amount: 0,
      gift_label: giftLabel, gift_cely: giftCely,
      reply_to_id: replyToId,
    }).select().single();
    if (data) setMessages(prev => [...prev, data as DM]);
    // Fire-and-forget push to recipient
    fetch("/api/chat/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipientId: activeUser.id, senderName: me.full_name, content, type }),
    });
    if (type === "gift" && giftCely > 0) {
      await sb.from("profiles").update({ cely_balance: (me.cely_balance || 0) + giftCely }).eq("id", me.id);
      setMe(p => p ? { ...p, cely_balance: (p.cely_balance || 0) + giftCely } : p);
    }
    setSending(false);
  }

  async function handleSend() {
    const content = input.trim();
    if (!content || !me || !activeUser) return;
    if (editingMsg) {
      const isDemoOrLocal = activeUser.id.startsWith("demo") || editingMsg.id.startsWith("local_");
      if (!isDemoOrLocal) {
        await sb.from("direct_messages")
          .update({ content, edited_at: new Date().toISOString() })
          .eq("id", editingMsg.id);
      }
      setMessages(prev => prev.map(m =>
        m.id === editingMsg.id ? { ...m, content, edited_at: new Date().toISOString() } : m
      ));
      setEditingMsg(null);
      setInput("");
      return;
    }
    sendMessage(content);
    setInput("");
  }

  async function handleDelete(msg: DM) {
    if (!me || msg.sender_id !== me.id) return;
    setMessages(prev => prev.filter(m => m.id !== msg.id));
    if (!activeUser?.id.startsWith("demo") && !msg.id.startsWith("local_")) {
      await sb.from("direct_messages").delete().eq("id", msg.id);
    }
  }

  async function openForward(msg: DM) {
    setForwardMsg(msg);
    setContextMsg(null);
    const { data } = await sb.from("profiles")
      .select("id, full_name, avatar_url, role")
      .neq("id", me?.id || "")
      .limit(40);
    setForwardUsers((data || []) as {id:string;full_name:string;avatar_url?:string;role:string}[]);
  }

  async function handleForward(toUserId: string) {
    if (!forwardMsg || !me || toUserId.startsWith("demo")) return;
    await sb.from("direct_messages").insert({
      sender_id: me.id, receiver_id: toUserId,
      content: forwardMsg.content, type: "text", gift_amount: 0, gift_cely: 0,
    });
    setForwardMsg(null);
    setForwardUsers([]);
  }

  const replyMap = useMemo(() =>
    Object.fromEntries(messages.map(m => [m.id, m])),
    [messages]
  );

  function handleGift(label: string, cely: number) {
    setShowGift(false);
    sendMessage(`🎁 Sent a ${label} gift`, "gift", label, cely);
  }

  return (
    <div style={{
      height: "calc(var(--visual-viewport-height, 100dvh) - 60px)",
      display: "flex", flexDirection: "column",
      overflow: "hidden",
      background: "var(--hero-bg)",
      transform: "translateY(var(--viewport-offset-top, 0px))",
    }}>
      <style>{HERO_CSS + `
        .mobile-bottom-nav { display: none !important; }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.08); border-radius: 2px; }
        textarea { outline: none; }
        [data-theme="light"] .chat-bubble-sent { background: linear-gradient(135deg,#D4A820,#F0C93A) !important; color: #050D18 !important; }
        [data-theme="light"] .chat-bubble-recv { background: var(--bg-card-hover) !important; color: var(--text-primary) !important; }
        [data-theme="light"] .chat-bubble-recv * { color: var(--text-primary) !important; }
        @keyframes dm-bounce {
          0%, 80%, 100% { transform: translateY(0); }
          40%           { transform: translateY(-5px); }
        }
      `}</style>

      {showGift && activeUser && (
        <GiftModal recipient={activeUser} onClose={() => setShowGift(false)} onSend={handleGift} />
      )}

      {/* Dark header */}
      <div style={{
        padding: "12px 8px 14px", flexShrink: 0,
        display: "flex", alignItems: "center", justifyContent: "space-between",
        background: "var(--hero-bg)",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <button
            onClick={() => router.back()}
            aria-label="Back"
            style={{ background: "none", border: "none", cursor: "pointer", color: "var(--hero-muted)", width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}
          >
            <ArrowLeft size={22} />
          </button>
          {activeUser && (
            <>
              <Avatar user={activeUser} size={36} showOnline onClick={() => router.push(`/dashboard/users/${activeUser.id}`)} />
              <div style={{ marginLeft: 6 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span style={{ fontWeight: 700, fontSize: 15, color: "var(--hero-text)", cursor: "pointer" }} onClick={() => router.push(`/dashboard/users/${activeUser.id}`)}>
                    {activeUser.full_name}
                  </span>
                  {activeUser.is_verified && <span style={{ fontSize: 11, color: "#F0C93A" }}>✓</span>}
                </div>
                <div style={{ fontSize: 11, color: "#22C55E" }}>● Online</div>
              </div>
            </>
          )}
        </div>
        <button
          aria-label="Voice call"
          style={{ background: "none", border: "none", cursor: "pointer", color: "var(--hero-muted)", width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center" }}
        >
          <Phone size={18} strokeWidth={1.8} />
        </button>
      </div>

      {/* Card surface: messages + input */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", background: "var(--bg-secondary)", borderRadius: "24px 24px 0 0", overflow: "hidden" }}>

        {/* Messages */}
        <div
          ref={msgContainerRef}
          style={{ flex: 1, overflowY: "auto", overscrollBehavior: "contain", minHeight: 0, padding: "16px" }}
        >
          {messages.length === 0 && activeUser && (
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
                  <span style={{ fontSize: 12, color: "#F0C93A" }}>Birthday in {days} days — send them a gift!</span>
                </div>
              )}
            </div>
          )}

          {messages.map((msg, i) => {
            const isMe    = msg.sender_id === me?.id || msg.sender_id === "me";
            const isGift  = msg.type === "gift";
            const prevMsg = messages[i - 1];
            const showAv  = !isMe && (!prevMsg || prevMsg.sender_id !== msg.sender_id ||
              new Date(msg.created_at).getTime() - new Date(prevMsg.created_at).getTime() > 300000);
            const showTime = i === messages.length - 1 || messages[i + 1]?.sender_id !== msg.sender_id;

            return (
              <div
                key={msg.id}
                style={{ display: "flex", flexDirection: isMe ? "row-reverse" : "row", alignItems: "flex-end", gap: 8, marginBottom: 2, WebkitTouchCallout: "none", WebkitUserSelect: "none", userSelect: "none" }}
                onContextMenu={e => e.preventDefault()}
                onTouchStart={() => {
                  longPressRef.current = setTimeout(() => {
                    setContextMsg(msg); setConfirmDelete(false);
                    if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(50);
                  }, 500);
                }}
                onTouchEnd={() => { if (longPressRef.current) { clearTimeout(longPressRef.current); longPressRef.current = null; } }}
                onTouchMove={() => { if (longPressRef.current) { clearTimeout(longPressRef.current); longPressRef.current = null; } }}
              >
                {!isMe && (
                  <div style={{ width: 32, flexShrink: 0 }}>
                    {showAv && activeUser && <Avatar user={activeUser} size={32} onClick={() => router.push(`/dashboard/users/${activeUser.id}`)} />}
                  </div>
                )}
                <div style={{ maxWidth: "72%", display: "flex", flexDirection: "column", alignItems: isMe ? "flex-end" : "flex-start" }}>
                  {!isMe && showAv && activeUser && (
                    <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 3, paddingLeft: 4 }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-secondary)" }}>
                        {activeUser.full_name?.split(" ")[0]}
                      </span>
                      <RoleBadge size="sm" showName={false} role={activeUser.role} />
                    </div>
                  )}
                  {isGift ? (
                    <div style={{ padding: "12px 16px", background: "rgba(212,168,32,0.1)", border: "1px solid rgba(212,168,32,0.25)", borderRadius: isMe ? "18px 18px 4px 18px" : "18px 18px 18px 4px" }}>
                      <div style={{ fontSize: 20, marginBottom: 4 }}>🎁</div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "#F0C93A" }}>{msg.content}</div>
                      {msg.gift_cely > 0 && <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 2 }}>+{msg.gift_cely} $CELY earned</div>}
                    </div>
                  ) : (
                    <div className={isMe ? "chat-bubble-sent" : "chat-bubble-recv"} style={{ padding: "10px 14px", background: isMe ? "linear-gradient(135deg,#D4A820,#F0C93A)" : "rgba(255,255,255,0.08)", borderRadius: isMe ? "18px 18px 4px 18px" : "18px 18px 18px 4px" }}>
                      {msg.reply_to_id && replyMap[msg.reply_to_id] && (
                        <div style={{
                          marginBottom: 6, padding: "5px 9px",
                          background: isMe ? "rgba(5,13,24,0.18)" : "rgba(255,255,255,0.1)",
                          borderLeft: `3px solid ${isMe ? "rgba(5,13,24,0.4)" : "rgba(255,255,255,0.3)"}`,
                          borderRadius: 6, fontSize: 11,
                          color: isMe ? "rgba(5,13,24,0.6)" : "rgba(255,255,255,0.55)",
                          overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                        }}>
                          {replyMap[msg.reply_to_id].content}
                        </div>
                      )}
                      <div style={{ fontSize: 14, color: isMe ? "#050D18" : "white", lineHeight: 1.55, wordBreak: "break-word" }}>
                        {msg.content}
                      </div>
                    </div>
                  )}
                  {showTime && (
                    <div style={{ fontSize: 10, color: "var(--text-disabled)", marginTop: 3, paddingLeft: 4, paddingRight: 4 }}>
                      {fullTime(msg.created_at)}{isMe && " · Sent"}{msg.edited_at && " · Edited"}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {typingUsers.length > 0 && activeUser && (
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

          <div ref={bottomRef} />
        </div>

        {/* Reply / Editing bars */}
        {replyTo && (
          <div style={{ padding: "8px 14px", background: "var(--bg-card)", borderTop: "1px solid var(--border-subtle)", display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#D4A820", marginBottom: 1 }}>
                Replying to {replyTo.sender_id === me?.id ? "yourself" : activeUser?.full_name?.split(" ")[0]}
              </div>
              <div style={{ fontSize: 12, color: "var(--text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {replyTo.content}
              </div>
            </div>
            <button onClick={() => setReplyTo(null)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", fontSize: 18, lineHeight: 1, padding: "0 4px", flexShrink: 0 }}>✕</button>
          </div>
        )}
        {editingMsg && (
          <div style={{ padding: "8px 14px", background: "rgba(212,168,32,0.06)", borderTop: "1px solid rgba(212,168,32,0.2)", display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#D4A820", marginBottom: 1 }}>Editing message</div>
              <div style={{ fontSize: 12, color: "var(--text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {editingMsg.content}
              </div>
            </div>
            <button onClick={() => { setEditingMsg(null); setInput(""); }} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", fontSize: 18, lineHeight: 1, padding: "0 4px", flexShrink: 0 }}>✕</button>
          </div>
        )}

        {/* Input */}
        <ChatInputBar
          autoFocus
          value={input}
          onChange={setInput}
          onSend={handleSend}
          onTypingStart={handleTypingStart}
          onTypingStop={handleTypingStop}
          placeholder={activeUser ? `Message ${activeUser.full_name?.split(" ")[0]}…` : "Loading…"}
          disabled={sending || !activeUser}
          giftButton={
            <button
              onClick={() => setShowGift(true)}
              style={{ flexShrink: 0, height: 44, padding: "0 14px", background: "rgba(212,168,32,0.1)", border: "1px solid rgba(212,168,32,0.25)", borderRadius: 22, cursor: "pointer", fontSize: 12, color: "#F0C93A", fontWeight: 700, whiteSpace: "nowrap" }}
            >
              🎁 Gift
            </button>
          }
        />
      </div>

      {/* ── Context menu ── */}
      {contextMsg && (
        <div
          onClick={() => { setContextMsg(null); setConfirmDelete(false); }}
          style={{ position: "fixed", inset: 0, zIndex: 300, background: "rgba(0,0,0,0.55)", backdropFilter: "blur(4px)", WebkitBackdropFilter: "blur(4px)" }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{ position: "absolute", bottom: 0, left: 0, right: 0, background: "var(--bg-secondary)", borderRadius: "20px 20px 0 0", paddingBottom: "calc(20px + env(safe-area-inset-bottom))" }}
          >
            <div style={{ display: "flex", justifyContent: "center", padding: "10px 0 8px" }}>
              <div style={{ width: 36, height: 4, background: "var(--border-strong)", borderRadius: 2 }} />
            </div>
            <div style={{ padding: "0 18px 12px", borderBottom: "1px solid var(--border-subtle)" }}>
              <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 3 }}>
                {contextMsg.sender_id === me?.id ? "Your message" : `From ${activeUser?.full_name?.split(" ")[0]}`}
              </div>
              <div style={{ fontSize: 13, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {contextMsg.content}
              </div>
            </div>
            {confirmDelete ? (
              <div style={{ padding: "16px 18px" }}>
                <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 700, fontSize: 15, color: "var(--text-primary)", marginBottom: 5 }}>Delete this message?</div>
                <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 16 }}>This cannot be undone.</div>
                <div style={{ display: "flex", gap: 10 }}>
                  <button onClick={() => setConfirmDelete(false)} style={{ flex: 1, padding: "12px", borderRadius: 10, background: "var(--bg-card)", border: "1px solid var(--border-default)", color: "var(--text-primary)", fontSize: 14, fontWeight: 600, cursor: "pointer" }}>Cancel</button>
                  <button onClick={async () => { await handleDelete(contextMsg); setContextMsg(null); setConfirmDelete(false); }} style={{ flex: 1, padding: "12px", borderRadius: 10, background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.3)", color: "#EF4444", fontSize: 14, fontWeight: 700, cursor: "pointer" }}>Delete</button>
                </div>
              </div>
            ) : (
              <div>
                {([
                  { label: "Reply",   icon: "↩",  show: true,                              action: () => { setReplyTo(contextMsg); setContextMsg(null); } },
                  { label: "Copy",    icon: "⎘",  show: true,                              action: () => { navigator.clipboard.writeText(contextMsg.content).catch(() => {}); setMsgCopied(true); setTimeout(() => setMsgCopied(false), 1500); setContextMsg(null); } },
                  { label: "Edit",    icon: "✎",  show: contextMsg.sender_id === me?.id,   action: () => { setEditingMsg(contextMsg); setInput(contextMsg.content); setContextMsg(null); } },
                  { label: "Forward", icon: "↗",  show: true,                              action: () => openForward(contextMsg) },
                  { label: "Delete",  icon: "🗑", show: contextMsg.sender_id === me?.id,   action: () => setConfirmDelete(true) },
                ] as { label: string; icon: string; show: boolean; action: () => void }[])
                  .filter(a => a.show)
                  .map(a => (
                    <button
                      key={a.label}
                      onClick={a.action}
                      style={{
                        display: "flex", alignItems: "center", gap: 16,
                        width: "100%", padding: "15px 18px",
                        background: "none", border: "none", cursor: "pointer",
                        borderBottom: "1px solid var(--border-subtle)", textAlign: "left",
                        color: a.label === "Delete" ? "#EF4444" : "var(--text-primary)",
                      }}
                    >
                      <span style={{ fontSize: 18, width: 24, textAlign: "center" }}>{a.icon}</span>
                      <span style={{ fontSize: 15, fontWeight: 600 }}>{a.label === "Copy" && msgCopied ? "Copied!" : a.label}</span>
                    </button>
                  ))
                }
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Forward sheet ── */}
      {forwardMsg && (
        <div
          onClick={() => { setForwardMsg(null); setForwardUsers([]); }}
          style={{ position: "fixed", inset: 0, zIndex: 301, background: "rgba(0,0,0,0.6)", backdropFilter: "blur(4px)", WebkitBackdropFilter: "blur(4px)" }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{ position: "absolute", bottom: 0, left: 0, right: 0, background: "var(--bg-secondary)", borderRadius: "20px 20px 0 0", maxHeight: "65vh", display: "flex", flexDirection: "column", paddingBottom: "calc(20px + env(safe-area-inset-bottom))" }}
          >
            <div style={{ display: "flex", justifyContent: "center", padding: "10px 0 8px", flexShrink: 0 }}>
              <div style={{ width: 36, height: 4, background: "var(--border-strong)", borderRadius: 2 }} />
            </div>
            <div style={{ padding: "0 18px 14px", flexShrink: 0 }}>
              <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 700, fontSize: 16, color: "var(--text-primary)" }}>Forward to…</div>
            </div>
            <div style={{ flex: 1, overflowY: "auto", overscrollBehavior: "contain" }}>
              {forwardUsers.length === 0 ? (
                <div style={{ padding: "20px", textAlign: "center", fontSize: 13, color: "var(--text-muted)" }}>Loading contacts…</div>
              ) : forwardUsers.map(u => (
                <button
                  key={u.id}
                  onClick={() => handleForward(u.id)}
                  style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", padding: "12px 18px", background: "none", border: "none", cursor: "pointer", borderBottom: "1px solid var(--border-subtle)", textAlign: "left" }}
                >
                  <div style={{ width: 36, height: 36, borderRadius: "50%", background: "linear-gradient(135deg,#D4A820,#F0C93A)", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 14, color: "#050D18", flexShrink: 0 }}>
                    {u.full_name?.[0]?.toUpperCase() || "?"}
                  </div>
                  <span style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)" }}>{u.full_name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
