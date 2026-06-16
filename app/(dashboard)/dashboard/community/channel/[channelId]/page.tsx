"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Skeleton } from "@/components/loading/Skeleton";
import ChatInputBar from "@/components/chat/ChatInputBar";
import { ArrowLeft, Users } from "lucide-react";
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
};

// ── Constants ──────────────────────────────────────────────────────────────

const ROLE_COLORS: Record<string, string> = {
  newcomer: "#888888", contributor: "#1A8FBF",
  reliable: "#22C55E", champion: "#D4A820", odogwu: "#8B5CF6",
};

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

function MiniAvatar({ name, size = 36 }: { name: string; size?: number }) {
  const bg = avatarColor(name || "?");
  return (
    <div style={{
      width: size, height: size, borderRadius: "50%", flexShrink: 0,
      background: `linear-gradient(135deg,${bg},${bg}bb)`,
      display: "flex", alignItems: "center", justifyContent: "center",
      fontFamily: "Syne, sans-serif", fontWeight: 800,
      fontSize: Math.round(size * 0.38), color: "white",
    }}>
      {(name || "?")[0].toUpperCase()}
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

  const [loading,     setLoading]     = useState(true);
  const [me,          setMe]          = useState<Profile | null>(null);
  const [channel,     setChannel]     = useState<Channel | null>(null);
  const [messages,    setMessages]    = useState<Msg[]>([]);
  const [input,       setInput]       = useState("");
  const [sending,     setSending]     = useState(false);
  const [onlineCount, setOnlineCount] = useState(1);
  const [typingNames, setTypingNames] = useState<string[]>([]);

  const msgEndRef   = useRef<HTMLDivElement>(null);
  const presRef     = useRef<ReturnType<typeof sb.channel> | null>(null);
  const typingRef   = useRef<ReturnType<typeof sb.channel> | null>(null);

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
        .select("id,community_id,channel,user_id,author_name,author_role,author_tier,content,cely_earned,created_at")
        .eq("channel_id", channelId)
        .order("created_at", { ascending: true })
        .limit(100);

      setMessages(msgs && msgs.length > 0 ? (msgs as Msg[]) : seedMessages(ch, profile));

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

  // ── Typing channel ────────────────────────────────────────────────────

  useEffect(() => {
    if (!me?.id || !channelId) return;
    const ch = sb.channel(`typing-ch-${channelId}`, {
      config: { presence: { key: me.id } },
    });
    ch.on("presence", { event: "sync" }, () => {
      const state = ch.presenceState<{ user_id: string; name: string; typing: boolean }>();
      const names = Object.values(state)
        .flat()
        .filter(p => p.user_id !== me.id && p.typing)
        .map(p => p.name.split(" ")[0]);
      setTypingNames(names);
    });
    ch.subscribe(async (status) => {
      if (status === "SUBSCRIBED") {
        await ch.track({ user_id: me.id, name: me.full_name, typing: false });
      }
    });
    typingRef.current = ch;
    return () => { ch.unsubscribe(); };
  }, [me?.id, channelId]);

  // ── Auto-scroll ───────────────────────────────────────────────────────

  useEffect(() => {
    if (!loading) msgEndRef.current?.scrollIntoView({ behavior: "smooth" });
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

  async function sendMessage() {
    if (!input.trim() || !me || !channel || sending) return;
    setSending(true);
    const content = input.trim();
    setInput("");

    const optimistic: Msg = {
      id: `opt-${Date.now()}`, community_id: channel.community_id,
      channel: channel.name, user_id: me.id, author_name: me.full_name,
      author_role: me.role, content, cely_earned: 25,
      created_at: new Date().toISOString(),
    };
    setMessages(prev => [...prev, optimistic]);

    try {
      await sb.from("community_messages").insert({
        community_id: channel.community_id, channel: channel.name,
        channel_id: channelId, user_id: me.id, author_name: me.full_name,
        author_role: me.role, author_tier: me.tier || "starter",
        content, cely_earned: 25,
      });
      // Fire-and-forget push to all other community members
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
    } catch {}

    setSending(false);
  }

  // ── Render ────────────────────────────────────────────────────────────

  return (
    <div className="ch-outer" style={{
      height: "calc(var(--visual-viewport-height, 100dvh) - 60px)",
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
        .mobile-bottom-nav { display: none !important; }
        .ch-back:hover { opacity: 0.7; }
        ::-webkit-scrollbar { width: 3px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.08); border-radius: 3px; }
        [data-theme="light"] ::-webkit-scrollbar-thumb { background: rgba(0,0,0,0.12); }
        @keyframes ch-in {
          from { opacity: 0; transform: translateY(5px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes typing-dot {
          0%, 80%, 100% { transform: scale(0.75); opacity: 0.35; }
          40%            { transform: scale(1);    opacity: 1; }
        }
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
            fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 16,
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
      <div style={{
        flex: 1, overflowY: "auto", overscrollBehavior: "contain",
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
              const isMe      = msg.user_id === me?.id;
              const prev      = idx > 0 ? messages[idx - 1] : null;
              const next      = idx < messages.length - 1 ? messages[idx + 1] : null;
              const groupStart = !prev || !sameGroup(prev, msg);
              const groupEnd   = !next  || !sameGroup(msg, next);

              return (
                <div
                  key={msg.id}
                  style={{
                    display: "flex",
                    flexDirection: isMe ? "row-reverse" : "row",
                    alignItems: "flex-end",
                    gap: 8,
                    marginBottom: groupEnd ? 14 : 3,
                    animation: "ch-in 0.18s ease",
                  }}
                >
                  {/* Avatar slot (left side only) */}
                  {!isMe && (
                    <div style={{ width: 34, flexShrink: 0, alignSelf: "flex-end" }}>
                      {groupEnd ? <MiniAvatar name={msg.author_name} size={34} /> : null}
                    </div>
                  )}

                  <div style={{
                    maxWidth: "74%", display: "flex", flexDirection: "column",
                    alignItems: isMe ? "flex-end" : "flex-start",
                  }}>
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
                      <div style={{
                        fontSize: 14, lineHeight: 1.52,
                        color: isMe ? "#050D18" : "var(--text-primary)",
                      }}>
                        {msg.content}
                      </div>
                    </div>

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
                        <span>{timeLabel(msg.created_at)}</span>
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

      {/* ── Input ── */}
      <ChatInputBar
        value={input}
        onChange={setInput}
        onSend={sendMessage}
        onTypingStart={handleTypingStart}
        onTypingStop={handleTypingStop}
        placeholder={`Message #${channel?.name || "channel"}`}
        disabled={sending || loading}
      />
    </div>
  );
}
