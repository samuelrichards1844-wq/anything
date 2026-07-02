"use client";

import { useEffect, useRef, useState, useLayoutEffect, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import ChatInputBar from "@/components/chat/ChatInputBar";
import PollMessage from "@/components/chat/PollMessage";
import RoleBadge from "@/components/RoleBadge";
import { ArrowLeft, Phone, CornerUpLeft, Copy, Pencil, Share2, Trash2, Check, Play, Pause, CheckSquare, Square, X, FileText } from "lucide-react";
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
  audio_url?: string;
};

type GiftTier = { label: string; range: string; color: string; cely: number };
type ReactionsMap = Record<string, Record<string, { count: number; reacted_by_me: boolean }>>;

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

// ─── AUDIO BUBBLE ────────────────────────────────────────────────────────────

function AudioBubble({ url, isMe }: { url: string; isMe: boolean }) {
  const [playing, setPlaying]   = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed,    setSpeed]    = useState<1 | 1.5 | 2>(1);
  const [dragging, setDragging] = useState(false);
  const audioRef   = useRef<HTMLAudioElement>(null);
  const seekBarRef = useRef<HTMLDivElement>(null);
  const accent = isMe ? "#050D18" : "#D4A820";

  function toggle() {
    const a = audioRef.current;
    if (!a) return;
    if (playing) { a.pause(); setPlaying(false); }
    else { a.play(); setPlaying(true); }
  }

  function cycleSpeed() {
    const next: 1 | 1.5 | 2 = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
    setSpeed(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  }

  function seekFromPointer(clientX: number) {
    const el = seekBarRef.current;
    const audio = audioRef.current;
    if (!el || !audio) return;
    const dur = isFinite(audio.duration) ? audio.duration : duration;
    if (!dur) return;
    const rect = el.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    audio.currentTime = pct * dur;
    setProgress(pct * 100);
  }

  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const cur = audioRef.current?.currentTime || 0;
  const displayDur = isFinite(duration) && duration > 0 ? duration : 0;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 200, maxWidth: 260, padding: "10px 14px", background: isMe ? "linear-gradient(135deg,#D4A820,#F0C93A)" : "rgba(255,255,255,0.08)", borderRadius: isMe ? "18px 18px 4px 18px" : "18px 18px 18px 4px" }}>
      <button onClick={toggle} style={{ width: 32, height: 32, borderRadius: "50%", flexShrink: 0, border: "none", cursor: "pointer", background: isMe ? "rgba(5,13,24,0.18)" : "rgba(212,168,32,0.2)", display: "flex", alignItems: "center", justifyContent: "center", color: accent }}>
        {playing ? <Pause size={14} strokeWidth={2.5} /> : <Play size={14} strokeWidth={2.5} />}
      </button>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 4 }}>
        {/* Seek bar — drag to seek */}
        <div
          ref={seekBarRef}
          style={{ position: "relative", height: 24, display: "flex", alignItems: "center", cursor: "pointer", touchAction: "none" }}
          onPointerDown={e => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setDragging(true);
            seekFromPointer(e.clientX);
          }}
          onPointerMove={e => { if (dragging) seekFromPointer(e.clientX); }}
          onPointerUp={() => setDragging(false)}
          onPointerCancel={() => setDragging(false)}
        >
          <div style={{ position: "absolute", left: 0, right: 0, height: 4, background: isMe ? "rgba(5,13,24,0.2)" : "rgba(255,255,255,0.15)", borderRadius: 2, overflow: "hidden" }}>
            <div style={{ position: "absolute", left: 0, top: 0, height: "100%", width: `${progress}%`, background: accent, borderRadius: 2, transition: dragging ? "none" : "width 0.1s linear" }} />
          </div>
          <div style={{ position: "absolute", left: `${progress}%`, top: "50%", transform: "translate(-50%,-50%)", width: dragging ? 14 : 10, height: dragging ? 14 : 10, borderRadius: "50%", background: accent, pointerEvents: "none", transition: dragging ? "none" : "width 0.1s, height 0.1s" }} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 10, color: accent, opacity: 0.7 }}>
            {displayDur > 0 ? `${fmt(cur)} / ${fmt(displayDur)}` : "Voice note"}
          </span>
          <button onClick={cycleSpeed} style={{ background: "none", border: `1px solid ${accent}55`, borderRadius: 4, padding: "1px 5px", fontSize: 10, color: accent, cursor: "pointer", fontWeight: 700 }}>
            {speed}×
          </button>
        </div>
      </div>
      <audio
        ref={audioRef}
        src={url}
        preload="metadata"
        onTimeUpdate={e => {
          const d = e.currentTarget.duration;
          const t = e.currentTarget.currentTime;
          if (isFinite(d) && d > 0) { setDuration(d); setProgress((t / d) * 100); }
        }}
        onLoadedMetadata={e => {
          const d = e.currentTarget.duration;
          if (isFinite(d) && d > 0) setDuration(d);
        }}
        onEnded={() => { setPlaying(false); setProgress(0); if (audioRef.current) audioRef.current.currentTime = 0; }}
      />
    </div>
  );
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
    { id: "dm3", sender_id: "demo-1", receiver_id: "me", content: "Elite tier is incredible honestly. Once you reach Champion level the community returns are real. The math works.", type: "text", gift_amount: 0, gift_cely: 0, is_read: true, created_at: new Date(Date.now() - 3600000 * 24).toISOString() },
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
        fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800,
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
            <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 18, color: "var(--text-primary)" }}>Send a Gift</div>
            <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>to {recipient.full_name}</div>
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", color: "var(--text-muted)", fontSize: 20, cursor: "pointer", width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center" }}>✕</button>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 20 }}>
          {GIFT_TIERS.map(g => (
            <button key={g.label} onClick={() => setSelected(g)} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 14px", minHeight: 44, borderRadius: 12, border: "none", cursor: "pointer", textAlign: "left", background: selected?.label === g.label ? `${g.color}18` : "var(--bg-card)", outline: `2px solid ${selected?.label === g.label ? g.color : "var(--border-default)"}` }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ width: 10, height: 10, borderRadius: "50%", background: g.color, flexShrink: 0 }} />
                <span style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 14, color: selected?.label === g.label ? g.color : "var(--text-primary)" }}>{g.label}</span>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>{g.range}</div>
                <div style={{ fontSize: 11, color: "#F0C93A" }}>+{g.cely} $CELY earned</div>
              </div>
            </button>
          ))}
        </div>
        <button onClick={() => { if (selected) onSend(selected.label, selected.cely); }} disabled={!selected} style={{ width: "100%", padding: "13px", borderRadius: 12, border: "none", background: selected ? "linear-gradient(135deg,#D4A820,#F0C93A)" : "var(--bg-card-hover)", color: selected ? "#050D18" : "var(--text-muted)", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 15, minHeight: 48, cursor: selected ? "pointer" : "not-allowed" }}>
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
  const [chatMeter,    setChatMeter]    = useState(0);
  const [meterFlushing, setMeterFlushing] = useState(false);
  const [contextMsg,   setContextMsg]   = useState<DM | null>(null);
  const [replyTo,      setReplyTo]      = useState<DM | null>(null);
  const [editingMsg,   setEditingMsg]   = useState<DM | null>(null);
  const [forwardMsg,   setForwardMsg]   = useState<DM | null>(null);
  const [forwardUsers, setForwardUsers] = useState<{id:string;full_name:string;avatar_url?:string;role:string}[]>([]);
  const [confirmDelete,setConfirmDelete]= useState(false);
  const [showGift,     setShowGift]     = useState(false);
  const [msgCopied,    setMsgCopied]    = useState(false);
  const [swipingMsg,   setSwipingMsg]   = useState<{ id: string; x: number } | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [selectMode,       setSelectMode]       = useState(false);
  const [selectedIds,      setSelectedIds]      = useState<Set<string>>(new Set());
  const [bulkForwardOpen,  setBulkForwardOpen]  = useState(false);

  function scrollToMessage(msgId: string) {
    const el = document.getElementById(msgId);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedMsgId(msgId);
    setTimeout(() => setHighlightedMsgId(null), 1400);
  }
  const swipeGesture = useRef<{ msgId: string; startX: number; startY: number; direction: "h"|"v"|null; crossed: boolean }>({ msgId: "", startX: 0, startY: 0, direction: null, crossed: false });
  const [reactions, setReactions] = useState<ReactionsMap>({});
  const reactionsInitRef = useRef(false);

  const msgContainerRef  = useRef<HTMLDivElement>(null);
  const typingChannelRef = useRef<ReturnType<typeof sb.channel> | null>(null);
  const typingTimers     = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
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

  // Load chat meter from localStorage when user is known
  useEffect(() => {
    if (!me) return;
    try {
      const stored = localStorage.getItem(`celeray_chat_meter_${me.id}`);
      if (stored) setChatMeter(Math.min(parseFloat(stored) || 0, 4));
    } catch {}
  }, [me?.id]);

  // Flush meter when it hits 4
  useEffect(() => {
    if (chatMeter < 4 || meterFlushing || !me) return;
    setMeterFlushing(true);
    setTimeout(async () => {
      try { await fetch("/api/engagement/chat-flush", { method: "POST" }); } catch {}
      setChatMeter(0);
      try { localStorage.setItem(`celeray_chat_meter_${me.id}`, "0"); } catch {}
      setMeterFlushing(false);
    }, 700);
  }, [chatMeter, meterFlushing, me?.id]);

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
      // Chat is open — mark incoming messages as read immediately so the chat
      // list's realtime handler doesn't count them as unread
      if (theirs) {
        sb.from("direct_messages").update({ is_read: true }).eq("id", msg.id).then(() => null);
      }
      setMessages(prev => {
        // Remove optimistic voice note placeholder when the real message arrives
        const cleaned = (mine && msg.type === "voice")
          ? prev.filter(m => !(m.id.startsWith("local_") && m.type === "voice" && m.sender_id === me.id))
          : prev;
        return cleaned.find(m => m.id === msg.id) ? cleaned : [...cleaned, msg];
      });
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

  // Load initial reactions after messages first populate
  useEffect(() => {
    if (!me?.id || !activeUser || activeUser.id.startsWith("demo") || reactionsInitRef.current || messages.length === 0) return;
    reactionsInitRef.current = true;
    const ids = messages.filter(m => !m.id.startsWith("local_")).map(m => m.id);
    if (ids.length === 0) return;
    sb.from("message_reactions")
      .select("id, message_id, emoji, user_id")
      .in("message_id", ids)
      .then(({ data }) => {
        const map: ReactionsMap = {};
        for (const r of data ?? []) {
          if (!map[r.message_id]) map[r.message_id] = {};
          if (!map[r.message_id][r.emoji]) map[r.message_id][r.emoji] = { count: 0, reacted_by_me: false };
          map[r.message_id][r.emoji].count++;
          if (r.user_id === me.id) map[r.message_id][r.emoji].reacted_by_me = true;
        }
        setReactions(map);
      });
  }, [messages, me?.id, activeUser?.id]);

  // Realtime reactions subscription
  useEffect(() => {
    if (!me?.id || !activeUser || activeUser.id.startsWith("demo")) return;
    const ch = sb.channel(`dm-reactions-${[me.id, activeUser.id].sort().join("-")}`);
    ch.on("postgres_changes", { event: "INSERT", schema: "public", table: "message_reactions" }, (payload) => {
      const r = payload.new as { id: string; message_id: string; emoji: string; user_id: string };
      if (r.user_id === me.id) return;
      setReactions(prev => {
        const msgR = { ...(prev[r.message_id] || {}) };
        if (!msgR[r.emoji]) msgR[r.emoji] = { count: 0, reacted_by_me: false };
        msgR[r.emoji] = { count: msgR[r.emoji].count + 1, reacted_by_me: false };
        return { ...prev, [r.message_id]: msgR };
      });
    }).on("postgres_changes", { event: "DELETE", schema: "public", table: "message_reactions" }, (payload) => {
      const r = payload.old as { id: string; message_id: string; emoji: string; user_id: string };
      if (r.user_id === me.id) return;
      setReactions(prev => {
        const msgR = { ...(prev[r.message_id] || {}) };
        if (!msgR[r.emoji]) return prev;
        const nc = msgR[r.emoji].count - 1;
        if (nc <= 0) {
          const updated = { ...msgR };
          delete updated[r.emoji];
          return { ...prev, [r.message_id]: updated };
        }
        return { ...prev, [r.message_id]: { ...msgR, [r.emoji]: { count: nc, reacted_by_me: false } } };
      });
    }).on("postgres_changes", { event: "UPDATE", schema: "public", table: "message_reactions" }, (payload) => {
      const old = payload.old as { message_id: string; emoji: string; user_id: string };
      const updated = payload.new as { message_id: string; emoji: string; user_id: string };
      if (updated.user_id === me.id) return;
      setReactions(prev => {
        const msgR = { ...(prev[updated.message_id] || {}) };
        if (msgR[old.emoji]) {
          const nc = msgR[old.emoji].count - 1;
          if (nc <= 0) { delete msgR[old.emoji]; } else { msgR[old.emoji] = { ...msgR[old.emoji], count: nc }; }
        }
        if (!msgR[updated.emoji]) msgR[updated.emoji] = { count: 0, reacted_by_me: false };
        msgR[updated.emoji] = { count: msgR[updated.emoji].count + 1, reacted_by_me: false };
        return { ...prev, [updated.message_id]: msgR };
      });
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
      const typingNow: string[] = [];
      for (const p of Object.values(state).flat()) {
        if (p.user_id === me.id) continue;
        const firstName = p.user_name.split(" ")[0];
        if (p.typing) {
          typingNow.push(firstName);
          // Auto-clear after 4 s in case the stop event is missed (navigation, disconnect)
          clearTimeout(typingTimers.current[p.user_id]);
          typingTimers.current[p.user_id] = setTimeout(() => {
            setTypingUsers(u => u.filter(n => n !== firstName));
            delete typingTimers.current[p.user_id];
          }, 4000);
        } else {
          clearTimeout(typingTimers.current[p.user_id]);
          delete typingTimers.current[p.user_id];
        }
      }
      setTypingUsers(typingNow);
    });
    ch.subscribe(async status => {
      if (status === "SUBSCRIBED")
        await ch.track({ user_id: me.id, user_name: me.full_name, typing: false });
    });
    typingChannelRef.current = ch;
    return () => {
      ch.unsubscribe();
      Object.values(typingTimers.current).forEach(clearTimeout);
      typingTimers.current = {};
    };
  }, [activeUser?.id, me?.id]);

  async function handleTypingStart() {
    if (!typingChannelRef.current || !me) return;
    await typingChannelRef.current.track({ user_id: me.id, user_name: me.full_name, typing: true });
  }
  async function handleTypingStop() {
    if (!typingChannelRef.current || !me) return;
    await typingChannelRef.current.track({ user_id: me.id, user_name: me.full_name, typing: false });
  }

  function toggleReaction(msgId: string, emoji: string) {
    if (!me || activeUser?.id.startsWith("demo") || msgId.startsWith("local_")) return;
    setReactions(prev => {
      const msgR = { ...(prev[msgId] || {}) };
      const myCurrentEmoji = Object.entries(msgR).find(([, v]) => v.reacted_by_me)?.[0];
      if (myCurrentEmoji === emoji) {
        const nc = msgR[emoji].count - 1;
        const next = { ...msgR };
        if (nc <= 0) { delete next[emoji]; } else { next[emoji] = { count: nc, reacted_by_me: false }; }
        return { ...prev, [msgId]: next };
      }
      const next = { ...msgR };
      if (myCurrentEmoji) {
        const nc = next[myCurrentEmoji].count - 1;
        if (nc <= 0) { delete next[myCurrentEmoji]; } else { next[myCurrentEmoji] = { count: nc, reacted_by_me: false }; }
      }
      next[emoji] = { count: (next[emoji]?.count || 0) + 1, reacted_by_me: true };
      return { ...prev, [msgId]: next };
    });
    fetch("/api/messages/react", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message_id: msgId, emoji }),
    }).catch(() => {});
  }

  function sendMedia(url: string, mediaType: "image" | "document", fileName?: string) {
    const content = mediaType === "document" ? JSON.stringify({ url, name: fileName ?? "Document" }) : url;
    sendMessage(content, mediaType);
  }

  function sendPollMsg(question: string, options: string[]) {
    sendMessage(JSON.stringify({ question, options }), "poll");
  }

  function sendEventMsg(evt: { title: string; date: string; time: string; location: string; description: string }) {
    sendMessage(JSON.stringify(evt), "event");
  }

  async function sendMessage(content: string, type = "text", giftLabel?: string, giftCely = 0, audioUrl?: string) {
    if (!me || !activeUser || sending) return;
    if (type !== "voice" && !content.trim()) return;
    setSending(true);
    const replyToId = replyTo?.id ?? null;
    setReplyTo(null);
    const localId = `local_${Date.now()}`;
    const newMsg: DM = {
      id: localId,
      sender_id: me.id, receiver_id: activeUser.id,
      content, type, gift_amount: 0,
      gift_label: giftLabel, gift_cely: giftCely,
      is_read: false, created_at: new Date().toISOString(),
      reply_to_id: replyToId ?? undefined,
      audio_url: audioUrl,
    };
    if (activeUser.id.startsWith("demo")) {
      setMessages(prev => [...prev, newMsg]);
      setSending(false);
      return;
    }
    // Voice notes: show immediately; realtime INSERT will deliver the real message and dedup
    if (type === "voice") setMessages(prev => [...prev, newMsg]);
    try {
      if (type === "voice") {
        const { error } = await sb.from("direct_messages").insert({
          sender_id: me.id, receiver_id: activeUser.id,
          content, type, gift_amount: 0,
          gift_label: giftLabel, gift_cely: giftCely,
          reply_to_id: replyToId,
          audio_url: audioUrl ?? null,
        });
        // On true insert failure, remove the optimistic message.
        // On success, the realtime INSERT handler replaces local_ with the real row.
        if (error) setMessages(prev => prev.filter(m => m.id !== localId));
      } else {
        const { data } = await sb.from("direct_messages").insert({
          sender_id: me.id, receiver_id: activeUser.id,
          content, type, gift_amount: 0,
          gift_label: giftLabel, gift_cely: giftCely,
          reply_to_id: replyToId,
          audio_url: null,
        }).select().single();
        if (data) setMessages(prev => [...prev, data as DM]);
      }
      fetch("/api/chat/notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipientId: activeUser.id, senderName: me.full_name, content, type }),
      });
      if (type === "gift" && giftCely > 0) {
        await sb.from("profiles").update({ cely_balance: (me.cely_balance || 0) + giftCely }).eq("id", me.id);
        setMe(p => p ? { ...p, cely_balance: (p.cely_balance || 0) + giftCely } : p);
      }
      if (type !== "gift") {
        setChatMeter(prev => {
          const next = Math.min(+(prev + 0.05).toFixed(2), 4);
          try { localStorage.setItem(`celeray_chat_meter_${me.id}`, String(next)); } catch {}
          return next;
        });
      }
    } catch {
      if (type === "voice") setMessages(prev => prev.filter(m => m.id !== localId));
    } finally {
      setSending(false);
    }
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

  async function handleBulkDelete() {
    const toDelete = messages.filter(m =>
      selectedIds.has(m.id) && m.sender_id === me?.id && !m.id.startsWith("local_")
    );
    setMessages(prev => prev.filter(m => !selectedIds.has(m.id)));
    setSelectMode(false);
    setSelectedIds(new Set());
    for (const m of toDelete) {
      if (!activeUser?.id.startsWith("demo")) {
        await sb.from("direct_messages").delete().eq("id", m.id);
      }
    }
  }

  async function openForward(msg?: DM) {
    if (msg) setForwardMsg(msg);
    setContextMsg(null);
    const { data } = await sb.from("profiles")
      .select("id, full_name, avatar_url, role")
      .neq("id", me?.id || "")
      .limit(40);
    setForwardUsers((data || []) as {id:string;full_name:string;avatar_url?:string;role:string}[]);
  }

  async function openBulkForward() {
    setBulkForwardOpen(true);
    const { data } = await sb.from("profiles")
      .select("id, full_name, avatar_url, role")
      .neq("id", me?.id || "")
      .limit(40);
    setForwardUsers((data || []) as {id:string;full_name:string;avatar_url?:string;role:string}[]);
  }

  async function handleForward(toUserId: string) {
    if (!me || toUserId.startsWith("demo")) return;
    if (bulkForwardOpen && selectedIds.size > 0) {
      const msgsToFwd = messages.filter(m => selectedIds.has(m.id));
      for (const m of msgsToFwd) {
        await sb.from("direct_messages").insert({
          sender_id: me.id, receiver_id: toUserId,
          content: m.content, type: "text", gift_amount: 0, gift_cely: 0,
        });
      }
      setBulkForwardOpen(false);
      setSelectMode(false);
      setSelectedIds(new Set());
    } else if (forwardMsg) {
      await sb.from("direct_messages").insert({
        sender_id: me.id, receiver_id: toUserId,
        content: forwardMsg.content, type: "text", gift_amount: 0, gift_cely: 0,
      });
    }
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
      height: "var(--visual-viewport-height, 100dvh)",
      display: "flex", flexDirection: "column",
      overflow: "hidden",
      background: "var(--hero-bg)",
      transform: "translateY(var(--viewport-offset-top, 0px))",
    }}>
      <style>{HERO_CSS + `
        .topbar { display: none !important; }
        .mobile-bottom-nav { display: none !important; }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.08); border-radius: 2px; }
        textarea { outline: none; }
        [data-theme="light"] .chat-bubble-sent { background: linear-gradient(135deg,#D4A820,#F0C93A) !important; color: #050D18 !important; }
        [data-theme="light"] .chat-bubble-recv { background: var(--bg-card-hover) !important; color: var(--text-primary) !important; }
        [data-theme="light"] .chat-bubble-recv * { color: var(--text-primary) !important; }
        @keyframes chat-es-w1 { 0%,100% { transform: translateX(-25%) scaleY(1); } 50% { transform: translateX(25%) scaleY(0.85); } }
        @keyframes chat-es-bubble { 0% { transform: translateY(0) scale(1); opacity: 0.7; } 80% { opacity: 0.6; } 100% { transform: translateY(-40px) scale(3); opacity: 0; } }
        @keyframes msg-flash { 0%,100% { background: transparent; } 30%,70% { background: rgba(212,168,32,0.18); } }
        .msg-flash { animation: msg-flash 1.4s ease; border-radius: 18px; }
        @keyframes dm-bounce {
          0%, 80%, 100% { transform: translateY(0); }
          40%           { transform: translateY(-5px); }
        }
        @keyframes ctx-up {
          from { transform: translateY(100%); opacity: 0; }
          to   { transform: translateY(0);    opacity: 1; }
        }
        .ctx-action:active { background: var(--bg-card-hover) !important; }
      `}</style>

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
              <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 18, color: "var(--text-primary)", marginBottom: 4 }}>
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
                id={msg.id}
                className={highlightedMsgId === msg.id ? "msg-flash" : undefined}
                style={{ display: "flex", flexDirection: isMe ? "row-reverse" : "row", alignItems: "flex-end", gap: 8, marginBottom: 2, WebkitTouchCallout: "none", WebkitUserSelect: "none", userSelect: "none", touchAction: "pan-y" }}
                onContextMenu={e => e.preventDefault()}
                onTouchStart={(e) => {
                  const t = e.touches[0];
                  swipeGesture.current = { msgId: msg.id, startX: t.clientX, startY: t.clientY, direction: null, crossed: false };
                  if (!selectMode) {
                    longPressRef.current = setTimeout(() => {
                      setContextMsg(msg); setConfirmDelete(false);
                      if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(50);
                    }, 500);
                  }
                }}
                onTouchMove={(e) => {
                  const g = swipeGesture.current;
                  if (g.msgId !== msg.id) return;
                  const t = e.touches[0];
                  const dx = t.clientX - g.startX;
                  const dy = t.clientY - g.startY;
                  // Cancel long press immediately on any vertical movement (Bug 5 fix)
                  if (Math.abs(dy) > 2 && longPressRef.current) { clearTimeout(longPressRef.current); longPressRef.current = null; }
                  if (!g.direction) {
                    if (Math.abs(dx) < 5 && Math.abs(dy) < 5) return;
                    g.direction = Math.abs(dx) >= Math.abs(dy) ? "h" : "v";
                  }
                  if (g.direction === "v") return;
                  if (longPressRef.current) { clearTimeout(longPressRef.current); longPressRef.current = null; }
                  if (selectMode) return;
                  if (dx <= 0) { if (swipingMsg?.id === msg.id) setSwipingMsg(null); return; }
                  const x = Math.min(dx * 0.55, 80);
                  if (!g.crossed && x >= 60) { g.crossed = true; if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(35); }
                  setSwipingMsg({ id: msg.id, x });
                }}
                onTouchEnd={() => {
                  if (longPressRef.current) { clearTimeout(longPressRef.current); longPressRef.current = null; }
                  const g = swipeGesture.current;
                  if (selectMode && g.direction === null) {
                    setSelectedIds(prev => {
                      const next = new Set(prev);
                      if (next.has(msg.id)) next.delete(msg.id); else next.add(msg.id);
                      return next;
                    });
                    setSwipingMsg(null);
                    swipeGesture.current = { ...g, direction: null, crossed: false, msgId: "" };
                    return;
                  }
                  if (!selectMode && g.direction === "h" && g.crossed) setReplyTo(msg);
                  setSwipingMsg(null);
                  swipeGesture.current = { ...g, direction: null, crossed: false, msgId: "" };
                }}
              >
                {selectMode && (
                  <div style={{ width: 28, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", alignSelf: "center" }}>
                    {selectedIds.has(msg.id)
                      ? <CheckSquare size={22} color="#D4A820" strokeWidth={2} />
                      : <Square size={22} color="var(--text-muted)" strokeWidth={2} />
                    }
                  </div>
                )}
                {!isMe && (
                  <div style={{ width: 32, flexShrink: 0 }}>
                    {showAv && activeUser && <Avatar user={activeUser} size={32} onClick={() => router.push(`/dashboard/users/${activeUser.id}`)} />}
                  </div>
                )}
                <div style={{ maxWidth: "72%", display: "flex", flexDirection: "column", alignItems: isMe ? "flex-end" : "flex-start", position: "relative", transform: swipingMsg?.id === msg.id ? `translateX(${swipingMsg.x}px)` : "translateX(0)", transition: swipingMsg?.id === msg.id ? "none" : "transform 0.35s cubic-bezier(0.34,1.56,0.64,1)", willChange: "transform" }}>
                  {/* Swipe-to-reply indicator */}
                  <div aria-hidden style={{ position: "absolute", left: -38, top: "50%", transform: `translateY(-50%) scale(${0.5 + 0.5 * Math.min((swipingMsg?.id === msg.id ? (swipingMsg?.x ?? 0) : 0) / 60, 1)})`, opacity: swipingMsg?.id === msg.id ? Math.min((swipingMsg?.x ?? 0) / 60, 1) : 0, transition: swipingMsg?.id === msg.id ? "none" : "opacity 0.2s, transform 0.2s", pointerEvents: "none", width: 28, height: 28, borderRadius: "50%", background: "rgba(212,168,32,0.15)", border: "1px solid rgba(212,168,32,0.3)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <CornerUpLeft size={13} color="#D4A820" strokeWidth={2.5} />
                  </div>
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
                  ) : msg.type === "image" ? (
                    <img
                      src={msg.content} alt="shared image"
                      onClick={() => window.open(msg.content, "_blank")}
                      style={{ maxWidth: 240, maxHeight: 200, borderRadius: isMe ? "14px 14px 4px 14px" : "14px 14px 14px 4px", display: "block", objectFit: "cover", cursor: "pointer" }}
                    />
                  ) : msg.type === "document" ? (() => {
                    let doc = { url: "", name: "Document" };
                    try { doc = JSON.parse(msg.content); } catch {}
                    return (
                      <a href={doc.url} target="_blank" rel="noopener noreferrer" style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", background: isMe ? "rgba(5,13,24,0.15)" : "rgba(255,255,255,0.06)", borderRadius: isMe ? "14px 14px 4px 14px" : "14px 14px 14px 4px", textDecoration: "none", minWidth: 180, border: `1px solid ${isMe ? "rgba(5,13,24,0.2)" : "rgba(255,255,255,0.1)"}` }}>
                        <FileText size={22} color={isMe ? "#050D18" : "#D4A820"} strokeWidth={1.5} />
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 600, color: isMe ? "#050D18" : "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 160 }}>{doc.name}</div>
                          <div style={{ fontSize: 10, color: isMe ? "rgba(5,13,24,0.55)" : "var(--text-muted)" }}>Tap to open</div>
                        </div>
                      </a>
                    );
                  })() : msg.type === "poll" ? (
                    <div style={{ padding: "12px 14px", background: isMe ? "linear-gradient(135deg,#D4A820,#F0C93A)" : "rgba(255,255,255,0.08)", borderRadius: isMe ? "18px 18px 4px 18px" : "18px 18px 18px 4px" }}>
                      {me && <PollMessage messageId={msg.id} content={msg.content} currentUserId={me.id} isMe={isMe} />}
                    </div>
                  ) : msg.type === "event" ? (() => {
                    let evt = { title: "", date: "", time: "", location: "", description: "" };
                    try { evt = JSON.parse(msg.content); } catch {}
                    return (
                      <div style={{ padding: "12px 14px", background: isMe ? "linear-gradient(135deg,#D4A820,#F0C93A)" : "rgba(255,255,255,0.08)", borderRadius: isMe ? "18px 18px 4px 18px" : "18px 18px 18px 4px", minWidth: 200 }}>
                        <div style={{ fontSize: 10, fontWeight: 700, color: isMe ? "rgba(5,13,24,0.55)" : "#D4A820", opacity: 0.8, marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.06em" }}>📅 Event</div>
                        <div style={{ fontSize: 14, fontWeight: 700, color: isMe ? "#050D18" : "var(--text-primary)", marginBottom: 8 }}>{evt.title}</div>
                        <div style={{ fontSize: 12, color: isMe ? "rgba(5,13,24,0.7)" : "var(--text-secondary)", display: "flex", flexDirection: "column", gap: 3 }}>
                          {evt.date && <span>📅 {new Date(evt.date).toLocaleDateString("en-NG", { weekday: "short", month: "short", day: "numeric" })}</span>}
                          {evt.time && <span>🕐 {evt.time}</span>}
                          {evt.location && <span>📍 {evt.location}</span>}
                          {evt.description && <span style={{ marginTop: 3, opacity: 0.8 }}>{evt.description}</span>}
                        </div>
                      </div>
                    );
                  })() : msg.type === "voice" && msg.audio_url ? (
                    <AudioBubble url={msg.audio_url} isMe={isMe} />
                  ) : (
                    <div className={isMe ? "chat-bubble-sent" : "chat-bubble-recv"} style={{ padding: "10px 14px", background: isMe ? "linear-gradient(135deg,#D4A820,#F0C93A)" : "rgba(255,255,255,0.08)", borderRadius: isMe ? "18px 18px 4px 18px" : "18px 18px 18px 4px" }}>
                      {msg.reply_to_id && replyMap[msg.reply_to_id] && (
                        <div
                          onClick={() => scrollToMessage(msg.reply_to_id!)}
                          style={{
                            marginBottom: 6, padding: "5px 9px",
                            background: isMe ? "rgba(5,13,24,0.18)" : "rgba(255,255,255,0.1)",
                            borderLeft: `3px solid ${isMe ? "rgba(5,13,24,0.4)" : "rgba(255,255,255,0.3)"}`,
                            borderRadius: 6, fontSize: 11,
                            color: isMe ? "rgba(5,13,24,0.6)" : "rgba(255,255,255,0.55)",
                            cursor: "pointer",
                            display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" as const,
                            overflow: "hidden",
                          }}>
                          {replyMap[msg.reply_to_id].content}
                        </div>
                      )}
                      <div style={{ fontSize: 14, color: isMe ? "#050D18" : "white", lineHeight: 1.55, wordBreak: "break-word" }}>
                        {msg.content}
                      </div>
                    </div>
                  )}
                  {Object.keys(reactions[msg.id] || {}).length > 0 && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 4, justifyContent: isMe ? "flex-end" : "flex-start" }}>
                      {Object.entries(reactions[msg.id] || {}).map(([emoji, data]) => (
                        <button
                          key={emoji}
                          onClick={() => toggleReaction(msg.id, emoji)}
                          style={{
                            display: "flex", alignItems: "center", gap: 3,
                            padding: "3px 8px", borderRadius: 99, border: "1px solid",
                            background: data.reacted_by_me ? "rgba(212,168,32,0.15)" : "rgba(255,255,255,0.06)",
                            borderColor: data.reacted_by_me ? "rgba(212,168,32,0.4)" : "rgba(255,255,255,0.1)",
                            cursor: "pointer", fontSize: 13, lineHeight: 1, transition: "background 0.15s",
                          }}
                        >
                          <span>{emoji}</span>
                          <span style={{ fontSize: 11, color: data.reacted_by_me ? "#F0C93A" : "var(--text-secondary)", fontWeight: 600 }}>{data.count}</span>
                        </button>
                      ))}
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

        {/* Input / Bulk action bar */}
        {selectMode ? (
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", paddingBottom: "max(10px, calc(10px + env(safe-area-inset-bottom, 0px)))", background: "var(--bg-card)", borderTop: "1px solid var(--border-subtle)" }}>
            <button onClick={() => { setSelectMode(false); setSelectedIds(new Set()); }} style={{ flexShrink: 0, width: 40, height: 40, borderRadius: "50%", border: "none", cursor: "pointer", background: "var(--bg-card-hover)", color: "var(--text-muted)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <X size={18} strokeWidth={2.5} />
            </button>
            <span style={{ flex: 1, fontSize: 14, fontWeight: 700, color: "var(--text-primary)", fontFamily: "system-ui, -apple-system, sans-serif" }}>
              {selectedIds.size} selected
            </span>
            <button onClick={openBulkForward} disabled={selectedIds.size === 0} style={{ height: 40, padding: "0 16px", borderRadius: 20, border: "none", cursor: selectedIds.size > 0 ? "pointer" : "not-allowed", background: selectedIds.size > 0 ? "var(--bg-card-hover)" : "transparent", color: selectedIds.size > 0 ? "var(--text-primary)" : "var(--text-disabled)", fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", gap: 6, fontFamily: "system-ui, -apple-system, sans-serif" }}>
              <Share2 size={15} strokeWidth={2} /> Forward
            </button>
            <button onClick={handleBulkDelete} disabled={selectedIds.size === 0} style={{ height: 40, padding: "0 16px", borderRadius: 20, border: "none", cursor: selectedIds.size > 0 ? "pointer" : "not-allowed", background: selectedIds.size > 0 ? "rgba(239,68,68,0.1)" : "transparent", color: selectedIds.size > 0 ? "#EF4444" : "var(--text-disabled)", fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", gap: 6, fontFamily: "system-ui, -apple-system, sans-serif" }}>
              <Trash2 size={15} strokeWidth={2} /> Delete
            </button>
          </div>
        ) : (
        <ChatInputBar
          autoFocus
          value={input}
          onChange={setInput}
          onSend={handleSend}
          onVoiceNote={url => sendMessage("", "voice", undefined, 0, url)}
          onTypingStart={handleTypingStart}
          onTypingStop={handleTypingStop}
          placeholder={activeUser ? `Message ${activeUser.full_name?.split(" ")[0]}…` : "Loading…"}
          disabled={sending || !activeUser}
          isMod={["champion", "odogwu"].includes(me?.role ?? "")}
          onMediaSend={sendMedia}
          onPollCreate={sendPollMsg}
          onEventCreate={sendEventMsg}
          giftButton={
            <div style={{ position: "relative", width: 44, height: 44, flexShrink: 0 }}>
              <div style={{
                width: 44, height: 44, borderRadius: "50%",
                border: `1.5px solid ${meterFlushing ? "rgba(34,197,94,0.45)" : chatMeter >= 3 ? "rgba(26,143,191,0.55)" : "rgba(26,143,191,0.25)"}`,
                overflow: "hidden",
                background: meterFlushing ? "rgba(34,197,94,0.06)" : "rgba(26,143,191,0.06)",
                position: "relative",
                transition: "border-color 0.3s, background 0.3s",
              }}>
                {/* Liquid fill */}
                <div style={{
                  position: "absolute", bottom: 0, left: 0, right: 0,
                  height: `${Math.min((chatMeter / 4) * 100, 100)}%`,
                  background: meterFlushing
                    ? "linear-gradient(180deg,rgba(34,197,94,0.45) 0%,rgba(34,197,94,0.75) 100%)"
                    : "linear-gradient(180deg,rgba(26,143,191,0.45) 0%,rgba(26,143,191,0.75) 100%)",
                  transition: meterFlushing ? "height 0.15s" : "height 0.4s ease",
                }}>
                  {/* Wave */}
                  <div style={{
                    position: "absolute", top: -8, left: "-50%", width: "200%", height: 16,
                    background: meterFlushing ? "rgba(34,197,94,0.55)" : "rgba(26,143,191,0.55)",
                    borderRadius: "50%",
                    animation: "chat-es-w1 1.5s ease-in-out infinite",
                  }} />
                  {/* Bubbles */}
                  {[{ left: "22%", delay: "0s", dur: "2.1s" }, { left: "55%", delay: "0.8s", dur: "1.7s" }, { left: "74%", delay: "1.5s", dur: "2.4s" }].map((b, i) => (
                    <div key={i} style={{
                      position: "absolute", bottom: 3, left: b.left,
                      width: 4, height: 4, borderRadius: "50%",
                      background: meterFlushing ? "rgba(34,197,94,0.7)" : "rgba(26,143,191,0.7)",
                      animation: `chat-es-bubble ${b.dur} ${b.delay} ease-in infinite`,
                    }} />
                  ))}
                </div>
                {/* Score overlay */}
                <div style={{
                  position: "absolute", inset: 0, zIndex: 1,
                  display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                }}>
                  {meterFlushing ? (
                    <span style={{ fontSize: 9, fontWeight: 800, color: "#22C55E", lineHeight: 1 }}>⚡+4</span>
                  ) : (
                    <>
                      <span style={{ fontSize: 10, fontWeight: 700, color: "#1A8FBF", lineHeight: 1 }}>{chatMeter.toFixed(1)}</span>
                      <span style={{ fontSize: 7, color: "rgba(26,143,191,0.6)", lineHeight: 1.2 }}>/4</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          }
        />
        )}
      </div>

      {/* ── Context menu ── */}
      {contextMsg && (
        <div
          onClick={() => { setContextMsg(null); setConfirmDelete(false); }}
          style={{ position: "fixed", inset: 0, zIndex: 300, background: "rgba(0,0,0,0.62)", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)" }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              position: "absolute", bottom: 0, left: 0, right: 0,
              background: "var(--bg-secondary)",
              borderRadius: "24px 24px 0 0",
              paddingBottom: "calc(24px + env(safe-area-inset-bottom))",
              boxShadow: "0 -8px 40px rgba(0,0,0,0.32)",
              animation: "ctx-up 0.24s cubic-bezier(0.32,0.72,0,1)",
            }}
          >
            {/* Drag handle */}
            <div style={{ display: "flex", justifyContent: "center", padding: "12px 0 6px" }}>
              <div style={{ width: 40, height: 4, background: "var(--border-strong)", borderRadius: 2 }} />
            </div>

            {/* Message preview card */}
            <div style={{ margin: "6px 16px 14px", padding: "12px 14px", background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 14 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 5 }}>
                {contextMsg.sender_id === me?.id ? "Your message" : `From ${activeUser?.full_name?.split(" ")[0]}`}
              </div>
              <div style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.55, display: "-webkit-box", WebkitLineClamp: "3", WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                {contextMsg.content}
              </div>
            </div>

            {!confirmDelete && (
              <div style={{ display: "flex", justifyContent: "space-around", padding: "8px 16px", borderBottom: "1px solid var(--border-subtle)", marginBottom: 4 }}>
                {["👍", "❤️", "😂", "😮", "😢", "🙏"].map(emoji => (
                  <button
                    key={emoji}
                    onClick={() => { toggleReaction(contextMsg.id, emoji); setContextMsg(null); setConfirmDelete(false); }}
                    style={{
                      background: reactions[contextMsg.id]?.[emoji]?.reacted_by_me ? "rgba(212,168,32,0.15)" : "none",
                      border: "none", borderRadius: 99, padding: "5px 8px",
                      fontSize: 22, cursor: "pointer", lineHeight: 1,
                      outline: reactions[contextMsg.id]?.[emoji]?.reacted_by_me ? "2px solid rgba(212,168,32,0.35)" : "none",
                      transition: "background 0.15s",
                    }}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}

            {confirmDelete ? (
              <div style={{ padding: "4px 16px" }}>
                <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 15, color: "var(--text-primary)", marginBottom: 4 }}>Delete this message?</div>
                <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 16 }}>This cannot be undone.</div>
                <div style={{ display: "flex", gap: 10 }}>
                  <button onClick={() => setConfirmDelete(false)} style={{ flex: 1, padding: "13px", borderRadius: 12, background: "var(--bg-card)", border: "1px solid var(--border-default)", color: "var(--text-primary)", fontSize: 14, fontWeight: 600, cursor: "pointer", fontFamily: "system-ui, -apple-system, sans-serif" }}>Cancel</button>
                  <button onClick={() => { const m = contextMsg; setContextMsg(null); setConfirmDelete(false); if (m) handleDelete(m); }} style={{ flex: 1, padding: "13px", borderRadius: 12, background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.25)", color: "#EF4444", fontSize: 14, fontWeight: 700, cursor: "pointer", fontFamily: "system-ui, -apple-system, sans-serif" }}>Delete</button>
                </div>
              </div>
            ) : (
              <div style={{ padding: "0 10px" }}>
                {([
                  { label: "Select",                        Icon: CheckSquare,  isRed: false, show: true,                            action: () => { setSelectMode(true); setSelectedIds(new Set([contextMsg.id])); setContextMsg(null); setConfirmDelete(false); } },
                  { label: "Reply",                        Icon: CornerUpLeft, isRed: false, show: true,                            action: () => { setReplyTo(contextMsg); setContextMsg(null); } },
                  { label: msgCopied ? "Copied!" : "Copy", Icon: msgCopied ? Check : Copy,  isRed: false, show: true,               action: () => { navigator.clipboard.writeText(contextMsg.content).catch(() => {}); setMsgCopied(true); setTimeout(() => setMsgCopied(false), 1500); setContextMsg(null); } },
                  { label: "Edit",                         Icon: Pencil,       isRed: false, show: contextMsg.sender_id === me?.id,  action: () => { setEditingMsg(contextMsg); setInput(contextMsg.content); setContextMsg(null); } },
                  { label: "Forward",                      Icon: Share2,       isRed: false, show: true,                            action: () => openForward(contextMsg) },
                  { label: "Delete",                       Icon: Trash2,       isRed: true,  show: contextMsg.sender_id === me?.id,  action: () => setConfirmDelete(true) },
                ] as { label: string; Icon: React.ElementType; isRed: boolean; show: boolean; action: () => void }[])
                  .filter(a => a.show)
                  .map((a, i, arr) => (
                    <button
                      key={a.label}
                      className="ctx-action"
                      onClick={a.action}
                      style={{
                        display: "flex", alignItems: "center", gap: 14,
                        width: "100%", padding: "11px 10px",
                        background: "none", border: "none", cursor: "pointer", textAlign: "left",
                        borderRadius: 14,
                        borderBottom: i < arr.length - 1 ? "1px solid var(--border-subtle)" : "none",
                        transition: "background 0.12s",
                      }}
                    >
                      <div style={{
                        width: 42, height: 42, borderRadius: 12, flexShrink: 0,
                        background: a.isRed ? "rgba(239,68,68,0.09)" : "var(--bg-card)",
                        border: `1px solid ${a.isRed ? "rgba(239,68,68,0.2)" : "var(--border-default)"}`,
                        display: "flex", alignItems: "center", justifyContent: "center",
                      }}>
                        <a.Icon size={18} color={a.isRed ? "#EF4444" : (a.label === "Copied!" ? "#22C55E" : "var(--text-primary)")} strokeWidth={2} />
                      </div>
                      <span style={{ fontSize: 15, fontWeight: 600, color: a.isRed ? "#EF4444" : "var(--text-primary)" }}>{a.label}</span>
                    </button>
                  ))
                }
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Forward sheet (individual + bulk) ── */}
      {(forwardMsg || bulkForwardOpen) && (
        <div
          onClick={() => { setForwardMsg(null); setBulkForwardOpen(false); setForwardUsers([]); }}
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
              <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 16, color: "var(--text-primary)" }}>
                {bulkForwardOpen ? `Forward ${selectedIds.size} message${selectedIds.size !== 1 ? "s" : ""} to…` : "Forward to…"}
              </div>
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
                  <div style={{ width: 36, height: 36, borderRadius: "50%", background: "linear-gradient(135deg,#D4A820,#F0C93A)", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 14, color: "#050D18", flexShrink: 0 }}>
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
