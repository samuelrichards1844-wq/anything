"use client";

import { useEffect, useRef, useState, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Skeleton } from "@/components/loading/Skeleton";
import ChatInputBar from "@/components/chat/ChatInputBar";
import PollMessage from "@/components/chat/PollMessage";
import { ArrowLeft, Users, CornerUpLeft, Copy, Pencil, Share2, Trash2, Check, Play, Pause, CheckSquare, Square, X, FileText } from "lucide-react";
import RoleBadge from "@/components/RoleBadge";
import { useNavVisibility } from "@/lib/context/NavVisibilityContext";

// ── Types ──────────────────────────────────────────────────────────────────

type Profile = {
  id: string; full_name: string; role: string; tier: string; community_id?: string;
};

type Channel = {
  id: string; community_id: string; name: string;
  type: "text" | "birthday" | "announcement";
  description?: string;
};

type Msg = {
  id: string; community_id: string; channel: string;
  user_id: string; author_name: string; author_role: string; author_tier?: string;
  content: string; cely_earned: number; created_at: string;
  reply_to_id?: string; edited_at?: string;
  type?: string; audio_url?: string;
};
type ReactionsMap = Record<string, Record<string, { count: number; reacted_by_me: boolean }>>;

// ── Constants ──────────────────────────────────────────────────────────────

const ROLE_COLORS: Record<string, string> = {
  newcomer: "#888888", contributor: "#1A8FBF",
  reliable: "#22C55E", champion: "#D4A820", odogwu: "#8B5CF6",
};

const AVATAR_PALETTE = [
  "#D4A820", "#1A8FBF", "#22C55E", "#8B5CF6",
  "#EF4444", "#F97316", "#EC4899", "#14B8A6",
];

// ── Audio Bubble ───────────────────────────────────────────────────────────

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
    <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 200, maxWidth: 260 }}>
      <button onClick={toggle} style={{ width: 30, height: 30, borderRadius: "50%", flexShrink: 0, border: "none", cursor: "pointer", background: isMe ? "rgba(5,13,24,0.18)" : "rgba(212,168,32,0.2)", display: "flex", alignItems: "center", justifyContent: "center", color: accent }}>
        {playing ? <Pause size={13} strokeWidth={2.5} /> : <Play size={13} strokeWidth={2.5} />}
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

// ── Helpers ────────────────────────────────────────────────────────────────

function avatarColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h << 5) - h + name.charCodeAt(i);
  return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length];
}

function MiniAvatar({ name, size = 36, avatarUrl }: { name: string; size?: number; avatarUrl?: string | null }) {
  const bg = avatarColor(name || "?");
  const [imgError, setImgError] = useState(false);
  return (
    <div style={{
      width: size, height: size, borderRadius: "50%", flexShrink: 0,
      background: `linear-gradient(135deg,${bg},${bg}bb)`,
      display: "flex", alignItems: "center", justifyContent: "center",
      fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800,
      fontSize: Math.round(size * 0.38), color: "white",
      overflow: "hidden",
    }}>
      {avatarUrl && !imgError
        ? <img src={avatarUrl} onError={() => setImgError(true)} style={{ width: "100%", height: "100%", objectFit: "cover" }} alt={name} />
        : (name || "?")[0].toUpperCase()
      }
    </div>
  );
}

function timeLabel(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(diff / 3600000);
  if (hrs < 24) return `${hrs}h ago`;
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

function sameGroup(a: Msg, b: Msg): boolean {
  if (a.user_id !== b.user_id) return false;
  return new Date(b.created_at).getTime() - new Date(a.created_at).getTime() < 300_000;
}

function seedMessages(ch: Channel, me: Profile): Msg[] {
  const ts = (minsAgo: number) =>
    new Date(Date.now() - minsAgo * 60_000).toISOString();
  return [
    { id: "s1", community_id: ch.community_id, channel: ch.name, user_id: "s-u1", author_name: "Adaeze Okafor",    author_role: "champion",    content: `Welcome to #${ch.name}! 👋`,                               cely_earned: 10, created_at: ts(75) },
    { id: "s2", community_id: ch.community_id, channel: ch.name, user_id: "s-u2", author_name: "Chukwudi Eze",      author_role: "reliable",    content: "Great to have a channel just for this.",                     cely_earned: 10, created_at: ts(70) },
    { id: "s3", community_id: ch.community_id, channel: ch.name, user_id: "s-u1", author_name: "Adaeze Okafor",    author_role: "champion",    content: "Let's keep the energy positive and focused 🙌",              cely_earned: 10, created_at: ts(68) },
    { id: "s4", community_id: ch.community_id, channel: ch.name, user_id: "s-u3", author_name: "Oluwaseun Adeyemi", author_role: "contributor", content: "Agreed! Looking forward to the discussions.",                 cely_earned: 10, created_at: ts(30) },
    { id: "s5", community_id: ch.community_id, channel: ch.name, user_id: me.id,   author_name: me.full_name,       author_role: me.role,       content: "Just checked in — excited to be part of this community! 🎉", cely_earned: 25, created_at: ts(5)  },
    { id: "s6", community_id: ch.community_id, channel: ch.name, user_id: "s-u2", author_name: "Chukwudi Eze",     author_role: "reliable",    content: "Welcome! You'll love it here.",                               cely_earned: 10, created_at: ts(4)  },
  ];
}

// ── Main component ─────────────────────────────────────────────────────────

export default function ChannelChatPage() {
  const params      = useParams();
  const channelId   = params?.channelId as string;
  const router      = useRouter();
  const sb          = createClient();

  const [loading,      setLoading]      = useState(true);
  const [me,           setMe]           = useState<Profile | null>(null);
  const [channel,      setChannel]      = useState<Channel | null>(null);
  const [messages,     setMessages]     = useState<Msg[]>([]);
  const [input,        setInput]        = useState("");
  const [sending,      setSending]      = useState(false);
  const [onlineCount,  setOnlineCount]  = useState(1);
  const [typingNames,  setTypingNames]  = useState<string[]>([]);
  const [contextMsg,   setContextMsg]   = useState<Msg | null>(null);
  const [replyTo,      setReplyTo]      = useState<Msg | null>(null);
  const [editingMsg,   setEditingMsg]   = useState<Msg | null>(null);
  const [forwardMsg,   setForwardMsg]   = useState<Msg | null>(null);
  const [forwardUsers, setForwardUsers] = useState<{id:string;full_name:string;avatar_url?:string;role:string}[]>([]);
  const [confirmDelete,setConfirmDelete]= useState(false);
  const [msgCopied,    setMsgCopied]    = useState(false);
  const [chatMeter,    setChatMeter]    = useState(0);
  const [meterFlushing,setMeterFlushing]= useState(false);
  const [swipingMsg,   setSwipingMsg]   = useState<{ id: string; x: number } | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [avatarMap,        setAvatarMap]        = useState<Record<string, string | null>>({});
  const [selectMode,       setSelectMode]       = useState(false);
  const [selectedIds,      setSelectedIds]      = useState<Set<string>>(new Set());
  const [bulkForwardOpen,  setBulkForwardOpen]  = useState(false);
  const fetchedAvatarIds = useRef<Set<string>>(new Set());

  function scrollToMessage(msgId: string) {
    const el = document.getElementById(msgId);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedMsgId(msgId);
    setTimeout(() => setHighlightedMsgId(null), 1400);
  }
  const swipeGesture = useRef<{ msgId: string; startX: number; startY: number; direction: "h"|"v"|null; crossed: boolean }>({ msgId: "", startX: 0, startY: 0, direction: null, crossed: false });
  const [reactions, setReactions] = useState<ReactionsMap>({});

  const msgEndRef      = useRef<HTMLDivElement>(null);
  const msgContainerRef = useRef<HTMLDivElement>(null);
  const presRef      = useRef<ReturnType<typeof sb.channel> | null>(null);
  const typingRef    = useRef<ReturnType<typeof sb.channel> | null>(null);
  const typingTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const longPressRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { setNavVisible } = useNavVisibility();
  useEffect(() => { setNavVisible(false); return () => setNavVisible(true); }, []);

  // ── Initial load ──────────────────────────────────────────────────────

  useEffect(() => {
    async function load() {
      const { data: { user } } = await sb.auth.getUser();
      if (!user) { setLoading(false); return; }

      const [profRes, chanRes] = await Promise.all([
        sb.from("profiles").select("id,full_name,role,tier,community_id").eq("id", user.id).single(),
        sb.from("community_channels").select("*").eq("id", channelId).single(),
      ]);

      if (!profRes.data) { setLoading(false); return; }
      const profile = profRes.data as Profile;
      setMe(profile);

      if (!chanRes.data) { setLoading(false); return; }
      const ch = chanRes.data as Channel;
      setChannel(ch);

      const { data: msgs } = await sb.from("community_messages")
        .select("id,community_id,channel,user_id,author_name,author_role,author_tier,content,cely_earned,created_at,reply_to_id,edited_at,type,audio_url")
        .eq("channel_id", channelId)
        .order("created_at", { ascending: true })
        .limit(100);

      const finalMsgs = msgs && msgs.length > 0 ? (msgs as Msg[]) : seedMessages(ch, profile);
      setMessages(finalMsgs);

      const realIds = finalMsgs.filter(m => !m.id.startsWith("s")).map(m => m.id);
      if (realIds.length > 0) {
        sb.from("message_reactions")
          .select("id, message_id, emoji, user_id")
          .in("message_id", realIds)
          .then(({ data: rxData }) => {
            const map: ReactionsMap = {};
            for (const r of rxData ?? []) {
              if (!map[r.message_id]) map[r.message_id] = {};
              if (!map[r.message_id][r.emoji]) map[r.message_id][r.emoji] = { count: 0, reacted_by_me: false };
              map[r.message_id][r.emoji].count++;
              if (r.user_id === profile.id) map[r.message_id][r.emoji].reacted_by_me = true;
            }
            setReactions(map);
          });
      }

      // Mark this channel as read
      try {
        await sb.from("community_channel_reads").upsert(
          { user_id: profile.id, channel_id: channelId, last_read_at: new Date().toISOString() },
          { onConflict: "user_id,channel_id" }
        );
      } catch {}

      setLoading(false);
    }
    load();
  }, [channelId]);

  // ── Realtime messages ─────────────────────────────────────────────────

  useEffect(() => {
    if (!channelId) return;
    const sub = sb.channel(`msgs-ch-${channelId}`)
      .on("postgres_changes", {
        event: "INSERT", schema: "public", table: "community_messages",
        filter: `channel_id=eq.${channelId}`,
      }, (payload) => {
        const newMsg = payload.new as Msg;
        setMessages(prev => {
          const cleaned = prev.filter(m =>
            !(m.id.startsWith("opt-") && m.user_id === newMsg.user_id && m.content === newMsg.content)
          );
          return [...cleaned, newMsg];
        });
      })
      .on("postgres_changes", {
        event: "UPDATE", schema: "public", table: "community_messages",
        filter: `channel_id=eq.${channelId}`,
      }, (payload) => {
        setMessages(prev => prev.map(m => m.id === (payload.new as Msg).id ? (payload.new as Msg) : m));
      })
      .on("postgres_changes", {
        event: "DELETE", schema: "public", table: "community_messages",
        filter: `channel_id=eq.${channelId}`,
      }, (payload) => {
        setMessages(prev => prev.filter(m => m.id !== (payload.old as any).id));
      })
      .subscribe();
    return () => { sub.unsubscribe(); };
  }, [channelId]);

  // ── Presence ──────────────────────────────────────────────────────────

  useEffect(() => {
    if (!me?.id || !channelId) return;
    const ch = sb.channel(`pres-ch-${channelId}`, {
      config: { presence: { key: me.id } },
    });
    ch.on("presence", { event: "sync" }, () => {
      setOnlineCount(Math.max(1, Object.keys(ch.presenceState()).length));
    });
    ch.subscribe(async (status) => {
      if (status === "SUBSCRIBED") await ch.track({ user_id: me.id });
    });
    presRef.current = ch;
    return () => { ch.unsubscribe(); };
  }, [me?.id, channelId]);

  // Chat meter — restore from localStorage and flush when full
  useEffect(() => {
    if (!me) return;
    try {
      const stored = localStorage.getItem(`celeray_chat_meter_${me.id}`);
      if (stored) setChatMeter(Math.min(parseFloat(stored) || 0, 4));
    } catch {}
  }, [me?.id]);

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

  // ── Typing channel ────────────────────────────────────────────────────

  useEffect(() => {
    if (!me?.id || !channelId) return;
    const ch = sb.channel(`typing-ch-${channelId}`, {
      config: { presence: { key: me.id } },
    });
    ch.on("presence", { event: "sync" }, () => {
      const state = ch.presenceState<{ user_id: string; name: string; typing: boolean }>();
      const typingNow: string[] = [];
      for (const p of Object.values(state).flat()) {
        if (p.user_id === me.id) continue;
        const firstName = p.name.split(" ")[0];
        if (p.typing) {
          typingNow.push(firstName);
          // Auto-clear after 4 s in case the stop event is missed
          clearTimeout(typingTimers.current[p.user_id]);
          typingTimers.current[p.user_id] = setTimeout(() => {
            setTypingNames(u => u.filter(n => n !== firstName));
            delete typingTimers.current[p.user_id];
          }, 4000);
        } else {
          clearTimeout(typingTimers.current[p.user_id]);
          delete typingTimers.current[p.user_id];
        }
      }
      setTypingNames(typingNow);
    });
    ch.subscribe(async (status) => {
      if (status === "SUBSCRIBED") {
        await ch.track({ user_id: me.id, name: me.full_name, typing: false });
      }
    });
    typingRef.current = ch;
    return () => {
      ch.unsubscribe();
      Object.values(typingTimers.current).forEach(clearTimeout);
      typingTimers.current = {};
    };
  }, [me?.id, channelId]);

  // Realtime reactions
  useEffect(() => {
    if (!me?.id || !channelId) return;
    const ch = sb.channel(`ch-reactions-${channelId}`);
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
          const next = { ...msgR };
          delete next[r.emoji];
          return { ...prev, [r.message_id]: next };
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
  }, [me?.id, channelId]);

  // ── Avatar fetch ──────────────────────────────────────────────────────

  useEffect(() => {
    const missingIds = [...new Set(
      messages.filter(m => !m.id.startsWith("s") && !fetchedAvatarIds.current.has(m.user_id)).map(m => m.user_id)
    )];
    if (missingIds.length === 0) return;
    missingIds.forEach(id => fetchedAvatarIds.current.add(id));
    sb.from("profiles").select("id, avatar_url").in("id", missingIds)
      .then(({ data }) => {
        if (!data) return;
        const entries: Record<string, string | null> = {};
        for (const p of data) entries[p.id] = (p as any).avatar_url ?? null;
        setAvatarMap(prev => ({ ...prev, ...entries }));
      });
  }, [messages]);

  // ── Auto-scroll ───────────────────────────────────────────────────────

  useEffect(() => {
    if (!loading) {
      const c = msgContainerRef.current;
      if (c) c.scrollTop = c.scrollHeight;
    }
  }, [messages, loading]);

  // ── Actions ───────────────────────────────────────────────────────────

  async function handleTypingStart() {
    if (!typingRef.current || !me) return;
    await typingRef.current.track({ user_id: me.id, name: me.full_name, typing: true });
  }

  async function handleTypingStop() {
    if (!typingRef.current || !me) return;
    await typingRef.current.track({ user_id: me.id, name: me.full_name, typing: false });
  }

  function toggleReaction(msgId: string, emoji: string) {
    if (!me || msgId.startsWith("s") || msgId.startsWith("opt-")) return;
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

  async function sendMessage() {
    const content = input.trim();
    if (!content || !me || !channel || sending) return;
    setSending(true);

    if (editingMsg && !editingMsg.id.startsWith("opt-") && !editingMsg.id.startsWith("s")) {
      await sb.from("community_messages")
        .update({ content, edited_at: new Date().toISOString() })
        .eq("id", editingMsg.id);
      setMessages(prev => prev.map(m =>
        m.id === editingMsg.id ? { ...m, content, edited_at: new Date().toISOString() } : m
      ));
      setEditingMsg(null);
      setInput("");
      setSending(false);
      return;
    }
    if (editingMsg) { setEditingMsg(null); setInput(""); setSending(false); return; }

    const replyToId = replyTo?.id ?? null;
    setInput("");
    setReplyTo(null);

    const optimistic: Msg = {
      id: `opt-${Date.now()}`, community_id: channel.community_id,
      channel: channel.name, user_id: me.id, author_name: me.full_name,
      author_role: me.role, content, cely_earned: 25,
      created_at: new Date().toISOString(),
      reply_to_id: replyToId ?? undefined,
    };
    setMessages(prev => [...prev, optimistic]);

    try {
      await sb.from("community_messages").insert({
        community_id: channel.community_id, channel: channel.name,
        channel_id: channelId, user_id: me.id, author_name: me.full_name,
        author_role: me.role, author_tier: me.tier || "starter",
        content, cely_earned: 25,
        reply_to_id: replyToId,
      });
      fetch("/api/chat/channel-notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          communityId: channel.community_id,
          channelId,
          channelName: channel.name,
          senderName: me.full_name,
          content,
        }),
      });
      setChatMeter(prev => {
        const next = Math.min(+(prev + 0.04).toFixed(2), 4);
        try { localStorage.setItem(`celeray_chat_meter_${me.id}`, String(next)); } catch {}
        return next;
      });
    } catch {}

    setSending(false);
  }

  async function sendVoiceNote(audioUrl: string) {
    if (!me || !channel) return;
    const optimistic: Msg = {
      id: `opt-${Date.now()}`, community_id: channel.community_id,
      channel: channel.name, user_id: me.id, author_name: me.full_name,
      author_role: me.role, content: "", cely_earned: 0,
      created_at: new Date().toISOString(),
      type: "voice", audio_url: audioUrl,
    };
    setMessages(prev => [...prev, optimistic]);
    await sb.from("community_messages").insert({
      community_id: channel.community_id, channel: channel.name,
      channel_id: channelId, user_id: me.id, author_name: me.full_name,
      author_role: me.role, author_tier: me.tier || "starter",
      content: "", cely_earned: 0, type: "voice", audio_url: audioUrl,
    });
  }

  async function sendTypedMessage(content: string, type: string) {
    if (!me || !channel) return;
    const optimistic: Msg = {
      id: `opt-${Date.now()}`, community_id: channel.community_id,
      channel: channel.name, user_id: me.id, author_name: me.full_name,
      author_role: me.role, content, cely_earned: 0,
      created_at: new Date().toISOString(), type,
    };
    setMessages(prev => [...prev, optimistic]);
    await sb.from("community_messages").insert({
      community_id: channel.community_id, channel: channel.name,
      channel_id: channelId, user_id: me.id, author_name: me.full_name,
      author_role: me.role, author_tier: me.tier || "starter",
      content, cely_earned: 0, type,
    });
  }

  function sendMediaMsg(url: string, mediaType: "image" | "document", fileName?: string) {
    const content = mediaType === "document" ? JSON.stringify({ url, name: fileName ?? "Document" }) : url;
    sendTypedMessage(content, mediaType);
  }

  function sendPollMsg(question: string, options: string[]) {
    sendTypedMessage(JSON.stringify({ question, options }), "poll");
  }

  function sendEventMsg(evt: { title: string; date: string; time: string; location: string; description: string }) {
    sendTypedMessage(JSON.stringify(evt), "event");
  }

  async function handleDelete(msg: Msg) {
    if (!me || msg.user_id !== me.id || msg.id.startsWith("opt-") || msg.id.startsWith("s")) return;
    setMessages(prev => prev.filter(m => m.id !== msg.id));
    await sb.from("community_messages").delete().eq("id", msg.id);
  }

  async function handleBulkDelete() {
    const toDelete = messages.filter(m =>
      selectedIds.has(m.id) && m.user_id === me?.id &&
      !m.id.startsWith("opt-") && !m.id.startsWith("s")
    );
    setMessages(prev => prev.filter(m => !selectedIds.has(m.id)));
    setSelectMode(false);
    setSelectedIds(new Set());
    for (const m of toDelete) {
      await sb.from("community_messages").delete().eq("id", m.id);
    }
  }

  async function openForward(msg?: Msg) {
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
    if (!me) return;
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

  const latestBdayContribId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].type === "birthday_contribution") return messages[i].id;
    }
    return null;
  }, [messages]);

  // ── Render ────────────────────────────────────────────────────────────

  return (
    <div className="ch-outer" style={{
      height: "var(--visual-viewport-height, 100dvh)",
      display: "flex", flexDirection: "column", overflow: "hidden",
      background: "var(--comm-hero-bg)",
      transform: "translateY(var(--viewport-offset-top, 0px))",
    }}>
      <style>{`
        :root {
          --comm-hero-bg: #050D18;
          --comm-hero-text: #ffffff;
          --comm-hero-muted: rgba(255,255,255,0.42);
          --comm-hero-glass: rgba(255,255,255,0.09);
          --comm-hero-glass-border: rgba(255,255,255,0.13);
        }
        [data-theme="light"] {
          --comm-hero-bg: var(--bg-primary);
          --comm-hero-text: var(--text-primary);
          --comm-hero-muted: var(--text-muted);
          --comm-hero-glass: rgba(0,0,0,0.05);
          --comm-hero-glass-border: rgba(0,0,0,0.1);
        }
        .topbar { display: none !important; }
        .mobile-bottom-nav { display: none !important; }
        .ch-back:hover { opacity: 0.7; }
        ::-webkit-scrollbar { width: 3px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.08); border-radius: 3px; }
        [data-theme="light"] ::-webkit-scrollbar-thumb { background: rgba(0,0,0,0.12); }
        @keyframes chat-es-w1 { 0%,100% { transform: translateX(-25%) scaleY(1); } 50% { transform: translateX(25%) scaleY(0.85); } }
        @keyframes chat-es-bubble { 0% { transform: translateY(0) scale(1); opacity: 0.7; } 80% { opacity: 0.6; } 100% { transform: translateY(-40px) scale(3); opacity: 0; } }
        @keyframes msg-flash { 0%,100% { background: transparent; } 30%,70% { background: rgba(212,168,32,0.18); } }
        .msg-flash { animation: msg-flash 1.4s ease !important; border-radius: 18px; }
        .ch-msg { animation: ch-in 0.18s ease; }
        @keyframes ch-in {
          from { opacity: 0; transform: translateY(5px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes typing-dot {
          0%, 80%, 100% { transform: scale(0.75); opacity: 0.35; }
          40%            { transform: scale(1);    opacity: 1; }
        }
        @keyframes ctx-up {
          from { transform: translateY(100%); opacity: 0; }
          to   { transform: translateY(0);    opacity: 1; }
        }
        .ctx-action:active { background: var(--bg-card-hover) !important; }
        @keyframes bday-slam {
          0%   { transform: scale(1.28) translateY(-10px) rotate(-1.5deg); opacity: 0; }
          42%  { transform: scale(0.96) translateY(0px) rotate(0.4deg); opacity: 1; }
          62%  { transform: scale(1.03) translateY(0px) rotate(-0.2deg); }
          78%  { transform: scale(0.99) translateY(0px) rotate(0deg); }
          100% { transform: scale(1) translateY(0px) rotate(0deg); }
        }
        .bday-slam { animation: bday-slam 0.52s cubic-bezier(0.22,0.61,0.36,1) both; }
      `}</style>

      {/* ── Header ── */}
      <div style={{
        background: "var(--comm-hero-bg)", padding: "12px 16px 14px",
        flexShrink: 0, display: "flex", alignItems: "center", gap: 12,
      }}>
        <button
          className="ch-back"
          onClick={() => router.back()}
          style={{
            flexShrink: 0, width: 36, height: 36, borderRadius: 10,
            background: "var(--comm-hero-glass)",
            border: "1px solid var(--comm-hero-glass-border)",
            cursor: "pointer", display: "flex", alignItems: "center",
            justifyContent: "center", transition: "opacity 0.14s",
          }}
        >
          <ArrowLeft size={18} color="var(--comm-hero-text)" strokeWidth={2.5} />
        </button>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{
            fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 16,
            color: "var(--comm-hero-text)",
            overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
          }}>
            {loading ? "Loading…" : `# ${channel?.name || "channel"}`}
          </div>
          {!loading && channel?.description && (
            <div style={{
              fontSize: 11, color: "var(--comm-hero-muted)", marginTop: 1,
              overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
            }}>
              {channel.description}
            </div>
          )}
        </div>

        <div style={{
          display: "flex", alignItems: "center", gap: 5, flexShrink: 0,
          fontSize: 12, fontWeight: 600, color: "var(--comm-hero-muted)",
        }}>
          <div style={{ width: 7, height: 7, borderRadius: "50%", background: "#22C55E" }} />
          <Users size={13} color="var(--comm-hero-muted)" strokeWidth={2} />
          <span>{onlineCount}</span>
        </div>
      </div>

      {/* ── Messages ── */}
      <div ref={msgContainerRef} style={{
        flex: 1, minHeight: 0, overflowY: "auto", overscrollBehavior: "contain",
        background: "var(--bg-secondary)", borderRadius: "24px 24px 0 0",
        padding: "20px 16px 8px",
      }}>
        {loading ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            {[false, false, true, false, true].map((isRight, i) => (
              <div key={i} style={{ display: "flex", gap: 10, flexDirection: isRight ? "row-reverse" : "row", alignItems: "flex-end" }}>
                {!isRight && <Skeleton width={32} height={32} borderRadius={99} />}
                <div style={{ maxWidth: "65%", display: "flex", flexDirection: "column", alignItems: isRight ? "flex-end" : "flex-start", gap: 4 }}>
                  {!isRight && <Skeleton width={70} height={9} />}
                  <Skeleton width={100 + i * 28} height={40} borderRadius={16} />
                </div>
              </div>
            ))}
          </div>
        ) : messages.length === 0 ? (
          <div style={{ textAlign: "center", padding: "60px 20px" }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>💬</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", marginBottom: 6 }}>
              Start the conversation
            </div>
            <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
              Be the first to message in #{channel?.name}
            </div>
          </div>
        ) : (
          <>
            {messages.map((msg, idx) => {
              // Birthday contribution celebration bubble — chat bubble format, slam animation on latest
              if (msg.type === "birthday_contribution") {
                let bdata: { contributor_name?: string; recipient_name?: string; amount?: string } = {};
                try { bdata = JSON.parse(msg.content); } catch {}
                const isLatest = msg.id === latestBdayContribId;
                const firstName = (bdata.recipient_name ?? "").split(" ")[0] || "them";
                return (
                  <div
                    key={msg.id}
                    id={msg.id}
                    className={isLatest ? "bday-slam" : undefined}
                    style={{ display: "flex", flexDirection: "row", alignItems: "flex-end", gap: 8, marginBottom: 14, marginTop: 8 }}
                  >
                    {/* Avatar slot */}
                    <div style={{ width: 34, flexShrink: 0, alignSelf: "flex-end" }}>
                      <div style={{ width: 34, height: 34, borderRadius: "50%", background: "linear-gradient(135deg,#D4A820,#F0C93A)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>
                        🎂
                      </div>
                    </div>
                    {/* Bubble column */}
                    <div style={{ maxWidth: "74%", display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
                      {/* Sender label */}
                      <div style={{ fontSize: 11, fontWeight: 700, color: "#D4A820", marginBottom: 4, paddingLeft: 2 }}>
                        Birthday Pool 🎉
                      </div>
                      {/* Bubble */}
                      <div style={{
                        background: "linear-gradient(135deg,rgba(212,168,32,0.18),rgba(212,168,32,0.08))",
                        border: "1.5px solid rgba(212,168,32,0.35)",
                        borderRadius: "18px 18px 18px 4px",
                        padding: "12px 16px 10px",
                        position: "relative", overflow: "hidden",
                      }}>
                        <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 2, background: "linear-gradient(90deg,#D4A820,#F0C93A,#D4A820)" }} />
                        <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", lineHeight: 1.5 }}>
                          <span style={{ color: "#F0C93A" }}>{bdata.contributor_name ?? "Someone"}</span>
                          {" just dropped "}
                          <span style={{ color: "#F0C93A" }}>{bdata.amount ?? ""}</span>
                          {" into "}
                          <span style={{ color: "#F0C93A" }}>{firstName}&apos;s</span>
                          {" birthday pool! 🎁"}
                        </div>
                        <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 6 }}>
                          💛 Don&apos;t miss out — add your contribution before the big day!
                        </div>
                      </div>
                      {/* Timestamp */}
                      <div style={{ fontSize: 10, color: "var(--text-disabled)", marginTop: 4, paddingLeft: 2 }}>
                        {timeLabel(msg.created_at)}
                      </div>
                    </div>
                  </div>
                );
              }

              // Birthday payout unlocked announcement
              if (msg.type === "birthday_payout_unlocked") {
                let pdata: { recipient_name?: string; amount?: string } = {};
                try { pdata = JSON.parse(msg.content); } catch {}
                const firstName = (pdata.recipient_name ?? "").split(" ")[0] || "Someone";
                return (
                  <div key={msg.id} id={msg.id} style={{ display: "flex", flexDirection: "row", alignItems: "flex-end", gap: 8, marginBottom: 14, marginTop: 8 }}>
                    <div style={{ width: 34, flexShrink: 0, alignSelf: "flex-end" }}>
                      <div style={{ width: 34, height: 34, borderRadius: "50%", background: "linear-gradient(135deg,#22C55E,#16A34A)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>
                        🎉
                      </div>
                    </div>
                    <div style={{ maxWidth: "74%", display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: "#22C55E", marginBottom: 4, paddingLeft: 2 }}>
                        Birthday Payout 🔓
                      </div>
                      <div style={{ background: "linear-gradient(135deg,rgba(34,197,94,0.15),rgba(34,197,94,0.06))", border: "1.5px solid rgba(34,197,94,0.3)", borderRadius: "18px 18px 18px 4px", padding: "12px 16px 10px", position: "relative", overflow: "hidden" }}>
                        <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 2, background: "linear-gradient(90deg,#22C55E,#86EFAC,#22C55E)" }} />
                        <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", lineHeight: 1.5 }}>
                          <span style={{ color: "#86EFAC" }}>{firstName}&apos;s</span>{" birthday payout of "}
                          <span style={{ color: "#86EFAC" }}>{pdata.amount ?? "their fund"}</span>{" has been unlocked! 🎂"}
                        </div>
                        <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 6 }}>
                          💚 Funds are now available in their wallet.
                        </div>
                      </div>
                      <div style={{ fontSize: 10, color: "var(--text-disabled)", marginTop: 4, paddingLeft: 2 }}>
                        {timeLabel(msg.created_at)}
                      </div>
                    </div>
                  </div>
                );
              }

              const isMe      = msg.user_id === me?.id;
              const prev      = idx > 0 ? messages[idx - 1] : null;
              const next      = idx < messages.length - 1 ? messages[idx + 1] : null;
              const groupStart = !prev || !sameGroup(prev, msg);
              const groupEnd   = !next  || !sameGroup(msg, next);

              return (
                <div
                  key={msg.id}
                  id={msg.id}
                  className={highlightedMsgId === msg.id ? "msg-flash" : "ch-msg"}
                  style={{
                    display: "flex",
                    flexDirection: isMe ? "row-reverse" : "row",
                    alignItems: "flex-end",
                    gap: 8,
                    marginBottom: groupEnd ? 14 : 3,
                    WebkitTouchCallout: "none", WebkitUserSelect: "none", userSelect: "none", touchAction: "pan-y",
                  }}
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
                  {/* Selection checkbox in select mode */}
                  {selectMode && (
                    <div style={{ width: 28, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", alignSelf: "center" }}>
                      {selectedIds.has(msg.id)
                        ? <CheckSquare size={22} color="#D4A820" strokeWidth={2} />
                        : <Square size={22} color="var(--text-muted)" strokeWidth={2} />
                      }
                    </div>
                  )}
                  {/* Avatar slot (left side only) */}
                  {!isMe && (
                    <div style={{ width: 34, flexShrink: 0, alignSelf: "flex-end" }}>
                      {groupEnd ? <MiniAvatar name={msg.author_name} size={34} avatarUrl={avatarMap[msg.user_id]} /> : null}
                    </div>
                  )}

                  <div style={{
                    maxWidth: "74%", display: "flex", flexDirection: "column",
                    alignItems: isMe ? "flex-end" : "flex-start",
                    position: "relative",
                    transform: swipingMsg?.id === msg.id ? `translateX(${swipingMsg.x}px)` : "translateX(0)",
                    transition: swipingMsg?.id === msg.id ? "none" : "transform 0.35s cubic-bezier(0.34,1.56,0.64,1)",
                    willChange: "transform",
                  }}>
                    {/* Swipe-to-reply indicator */}
                    <div aria-hidden style={{ position: "absolute", left: -38, top: "50%", transform: `translateY(-50%) scale(${0.5 + 0.5 * Math.min((swipingMsg?.id === msg.id ? (swipingMsg?.x ?? 0) : 0) / 60, 1)})`, opacity: swipingMsg?.id === msg.id ? Math.min((swipingMsg?.x ?? 0) / 60, 1) : 0, transition: swipingMsg?.id === msg.id ? "none" : "opacity 0.2s, transform 0.2s", pointerEvents: "none", width: 28, height: 28, borderRadius: "50%", background: "rgba(212,168,32,0.15)", border: "1px solid rgba(212,168,32,0.3)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <CornerUpLeft size={13} color="#D4A820" strokeWidth={2.5} />
                    </div>
                    {/* Sender name (top of group, others only) */}
                    {!isMe && groupStart && (
                      <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 4, paddingLeft: 2 }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-secondary)" }}>
                          {msg.author_name.split(" ")[0]}
                        </span>
                        <RoleBadge size="sm" showName={false} role={msg.author_role} />
                      </div>
                    )}

                    {/* Bubble */}
                    {msg.type === "image" ? (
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
                      <div style={{ padding: "12px 14px", background: isMe ? "linear-gradient(135deg,#D4A820,#F0C93A)" : "var(--bg-card)", borderRadius: isMe ? "18px 18px 4px 18px" : "18px 18px 18px 4px", border: isMe ? "none" : "1px solid var(--border-subtle)" }}>
                        {me && <PollMessage messageId={msg.id} content={msg.content} currentUserId={me.id} isMe={isMe} />}
                      </div>
                    ) : msg.type === "event" ? (() => {
                      let evt = { title: "", date: "", time: "", location: "", description: "" };
                      try { evt = JSON.parse(msg.content); } catch {}
                      return (
                        <div style={{ padding: "12px 14px", background: isMe ? "linear-gradient(135deg,#D4A820,#F0C93A)" : "var(--bg-card)", borderRadius: isMe ? "18px 18px 4px 18px" : "18px 18px 18px 4px", border: isMe ? "none" : "1px solid var(--border-subtle)", minWidth: 200 }}>
                          <div style={{ fontSize: 10, fontWeight: 700, color: isMe ? "rgba(5,13,24,0.55)" : "#D4A820", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.06em" }}>📅 Event</div>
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
                      <div style={{
                        padding: "10px 14px",
                        background: isMe ? "linear-gradient(135deg,#D4A820,#F0C93A)" : "var(--bg-card)",
                        borderRadius: isMe ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
                        border: isMe ? "none" : "1px solid var(--border-subtle)",
                        boxShadow: isMe ? "0 2px 10px rgba(212,168,32,0.22)" : "0 1px 3px rgba(0,0,0,0.06)",
                      }}>
                        <AudioBubble url={msg.audio_url} isMe={isMe} />
                      </div>
                    ) : (
                    <div style={{
                      padding: "10px 14px",
                      background: isMe
                        ? "linear-gradient(135deg,#D4A820,#F0C93A)"
                        : "var(--bg-card)",
                      borderRadius: isMe
                        ? (groupStart && groupEnd ? "18px 18px 4px 18px" : groupEnd ? "18px 4px 4px 18px" : "18px 18px 4px 18px")
                        : (groupStart && groupEnd ? "18px 18px 18px 4px" : groupStart ? "18px 18px 18px 4px" : groupEnd ? "4px 18px 18px 4px" : "4px 18px 18px 4px"),
                      border: isMe ? "none" : "1px solid var(--border-subtle)",
                      boxShadow: isMe
                        ? "0 2px 10px rgba(212,168,32,0.22)"
                        : "0 1px 3px rgba(0,0,0,0.06)",
                      wordBreak: "break-word",
                    }}>
                      {msg.reply_to_id && replyMap[msg.reply_to_id] && (
                        <div
                          onClick={() => scrollToMessage(msg.reply_to_id!)}
                          style={{
                            marginBottom: 6, padding: "5px 9px",
                            background: isMe ? "rgba(5,13,24,0.18)" : "rgba(0,0,0,0.06)",
                            borderLeft: `3px solid ${isMe ? "rgba(5,13,24,0.4)" : "var(--border-strong)"}`,
                            borderRadius: 6, fontSize: 11,
                            color: isMe ? "rgba(5,13,24,0.6)" : "var(--text-muted)",
                            cursor: "pointer",
                            display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" as const,
                            overflow: "hidden",
                          }}>
                          {replyMap[msg.reply_to_id].content}
                        </div>
                      )}
                      <div style={{
                        fontSize: 14, lineHeight: 1.52,
                        color: isMe ? "#050D18" : "var(--text-primary)",
                      }}>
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
                              background: data.reacted_by_me ? "rgba(212,168,32,0.15)" : "var(--bg-card)",
                              borderColor: data.reacted_by_me ? "rgba(212,168,32,0.4)" : "var(--border-subtle)",
                              cursor: "pointer", fontSize: 13, lineHeight: 1, transition: "background 0.15s",
                            }}
                          >
                            <span>{emoji}</span>
                            <span style={{ fontSize: 11, color: data.reacted_by_me ? "#D4A820" : "var(--text-secondary)", fontWeight: 600 }}>{data.count}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Timestamp */}
                    {groupEnd && (
                      <div style={{
                        display: "flex", alignItems: "center", gap: 5,
                        marginTop: 3, paddingLeft: isMe ? 0 : 2,
                        fontSize: 10, color: "var(--text-disabled)",
                      }}>
                        {!isMe && msg.cely_earned > 0 && (
                          <span style={{ color: "#D4A820", fontWeight: 600 }}>
                            +{msg.cely_earned} $CELY
                          </span>
                        )}
                        <span>{timeLabel(msg.created_at)}{msg.edited_at && " · Edited"}</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Typing indicator */}
            {typingNames.length > 0 && (
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4, paddingLeft: 42 }}>
                <div style={{ display: "flex", gap: 3 }}>
                  {[0, 1, 2].map(i => (
                    <div key={i} style={{
                      width: 6, height: 6, borderRadius: "50%",
                      background: "var(--text-muted)",
                      animation: `typing-dot 1.2s ease-in-out ${i * 0.2}s infinite`,
                    }} />
                  ))}
                </div>
                <span style={{ fontSize: 11, color: "var(--text-muted)", fontStyle: "italic" }}>
                  {typingNames.join(" & ")} {typingNames.length === 1 ? "is" : "are"} typing…
                </span>
              </div>
            )}

            <div ref={msgEndRef} />
          </>
        )}
      </div>

      {/* ── Reply / Editing bars ── */}
      {replyTo && (
        <div style={{ padding: "8px 14px", background: "var(--bg-secondary)", borderTop: "1px solid var(--border-subtle)", display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#D4A820", marginBottom: 1 }}>
              Replying to {replyTo.user_id === me?.id ? "yourself" : replyTo.author_name.split(" ")[0]}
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

      {/* ── Input / Bulk action bar ── */}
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
        value={input}
        onChange={setInput}
        onSend={sendMessage}
        onVoiceNote={sendVoiceNote}
        onTypingStart={handleTypingStart}
        onTypingStop={handleTypingStop}
        placeholder={`Message #${channel?.name || "channel"}`}
        disabled={sending || loading}
        isMod={["champion", "odogwu"].includes(me?.role ?? "")}
        onMediaSend={sendMediaMsg}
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
              <div style={{
                position: "absolute", bottom: 0, left: 0, right: 0,
                height: `${Math.min((chatMeter / 4) * 100, 100)}%`,
                background: meterFlushing
                  ? "linear-gradient(180deg,rgba(34,197,94,0.45) 0%,rgba(34,197,94,0.75) 100%)"
                  : "linear-gradient(180deg,rgba(26,143,191,0.45) 0%,rgba(26,143,191,0.75) 100%)",
                transition: meterFlushing ? "height 0.15s" : "height 0.4s ease",
              }}>
                <div style={{
                  position: "absolute", top: -8, left: "-50%", width: "200%", height: 16,
                  background: meterFlushing ? "rgba(34,197,94,0.55)" : "rgba(26,143,191,0.55)",
                  borderRadius: "50%",
                  animation: "chat-es-w1 1.5s ease-in-out infinite",
                }} />
                {[{ left: "22%", delay: "0s", dur: "2.1s" }, { left: "55%", delay: "0.8s", dur: "1.7s" }, { left: "74%", delay: "1.5s", dur: "2.4s" }].map((b, i) => (
                  <div key={i} style={{
                    position: "absolute", bottom: 3, left: b.left,
                    width: 4, height: 4, borderRadius: "50%",
                    background: meterFlushing ? "rgba(34,197,94,0.7)" : "rgba(26,143,191,0.7)",
                    animation: `chat-es-bubble ${b.dur} ${b.delay} ease-in infinite`,
                  }} />
                ))}
              </div>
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
                {contextMsg.user_id === me?.id ? "Your message" : `From ${contextMsg.author_name.split(" ")[0]}`}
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
                  { label: "Select",                        Icon: CheckSquare,  isRed: false, show: true,                          action: () => { setSelectMode(true); setSelectedIds(new Set([contextMsg.id])); setContextMsg(null); setConfirmDelete(false); } },
                  { label: "Reply",                        Icon: CornerUpLeft, isRed: false, show: true,                          action: () => { setReplyTo(contextMsg); setContextMsg(null); } },
                  { label: msgCopied ? "Copied!" : "Copy", Icon: msgCopied ? Check : Copy,  isRed: false, show: true,             action: () => { navigator.clipboard.writeText(contextMsg.content).catch(() => {}); setMsgCopied(true); setTimeout(() => setMsgCopied(false), 1500); setContextMsg(null); } },
                  { label: "Edit",                         Icon: Pencil,       isRed: false, show: contextMsg.user_id === me?.id,  action: () => { setEditingMsg(contextMsg); setInput(contextMsg.content); setContextMsg(null); } },
                  { label: "Forward",                      Icon: Share2,       isRed: false, show: true,                          action: () => openForward(contextMsg) },
                  { label: "Delete",                       Icon: Trash2,       isRed: true,  show: contextMsg.user_id === me?.id,  action: () => setConfirmDelete(true) },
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
