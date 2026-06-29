"use client";

import { useEffect, useState, useRef, useCallback, Suspense } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Spinner } from "@/components/loading/Spinner";
import { ArrowLeft, Send, Hash, Megaphone, Cake } from "lucide-react";
import { HERO_CSS } from "@/components/layout/TwoTonePage";

// ─── TYPES ───────────────────────────────────────────────────────────────────

type Channel = {
  id: string;
  community_id: string;
  name: string;
  type: "text" | "birthday" | "announcement";
  description?: string;
};

type Message = {
  id: string;
  channel_id: string;
  user_id: string;
  author_name: string;
  author_role: string;
  content: string;
  created_at: string;
};

// ─── CONSTANTS ───────────────────────────────────────────────────────────────

const ROLE_COLORS: Record<string, string> = {
  newcomer: "#888888", contributor: "#1A8FBF",
  reliable: "#22C55E", champion: "#D4A820", odogwu: "#8B5CF6",
};

const CHANNEL_ICONS: Record<string, React.ElementType> = {
  text: Hash,
  birthday: Cake,
  announcement: Megaphone,
};

// ─── HELPERS ─────────────────────────────────────────────────────────────────

function timeLabel(d: string): string {
  const diff  = Date.now() - new Date(d).getTime();
  const mins  = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days  = Math.floor(diff / 86400000);
  if (mins < 1)   return "now";
  if (mins < 60)  return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  return `${days}d ago`;
}

// ─── MAIN PAGE ───────────────────────────────────────────────────────────────

export default function ChannelPage() {
  return (
    <Suspense fallback={
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "calc(100dvh - 60px)", flexDirection: "column", gap: 10 }}>
        <Spinner size={24} />
      </div>
    }>
      <ChannelContent />
    </Suspense>
  );
}

function ChannelContent() {
  const params     = useParams();
  const router     = useRouter();
  const supabase   = createClient();
  const channelId  = params.channelId as string;

  const [channel,     setChannel]     = useState<Channel | null>(null);
  const [messages,    setMessages]    = useState<Message[]>([]);
  const [currentUser, setCurrentUser] = useState<{ id: string; full_name: string; role: string } | null>(null);
  const [text,        setText]        = useState("");
  const [sending,     setSending]     = useState(false);
  const [loading,     setLoading]     = useState(true);

  const bottomRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  // ── Load channel + messages ───────────────────────────────────────────────

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const [{ data: prof }, { data: ch }, { data: msgs }] = await Promise.all([
        supabase.from("profiles").select("id, full_name, role").eq("id", user.id).single(),
        supabase.from("community_channels").select("*").eq("id", channelId).single(),
        supabase.from("community_channel_messages")
          .select("*").eq("channel_id", channelId)
          .order("created_at", { ascending: true }).limit(100),
      ]);

      if (prof) setCurrentUser(prof as { id: string; full_name: string; role: string });
      if (ch)   setChannel(ch as Channel);
      if (msgs) setMessages(msgs as Message[]);
      setLoading(false);

      await supabase.from("community_channel_reads").upsert(
        { user_id: user.id, channel_id: channelId, last_read_at: new Date().toISOString() },
        { onConflict: "user_id,channel_id" }
      );
    }
    load();
  }, [channelId]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // ── Real-time new messages ────────────────────────────────────────────────

  useEffect(() => {
    const sub = supabase
      .channel(`ch-msgs-${channelId}`)
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "community_channel_messages",
        filter: `channel_id=eq.${channelId}`,
      }, (payload) => {
        setMessages(prev => [...prev, payload.new as Message]);
      })
      .subscribe();

    return () => { supabase.removeChannel(sub); };
  }, [channelId]);

  // ── Send message ──────────────────────────────────────────────────────────

  async function send() {
    if (!text.trim() || !currentUser || !channel || sending) return;
    setSending(true);
    const content = text.trim();
    setText("");

    await supabase.from("community_channel_messages").insert({
      channel_id:  channelId,
      user_id:     currentUser.id,
      author_name: currentUser.full_name,
      author_role: currentUser.role,
      channel:     channel.name,
      content,
    });
    setSending(false);
  }

  const ChannelIcon = channel ? (CHANNEL_ICONS[channel.type] || Hash) : Hash;
  const isAnnouncement = channel?.type === "announcement";

  // ── Loading state ─────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "calc(100dvh - 60px)" }}>
        <Spinner size={24} />
      </div>
    );
  }

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <>
      <style>{HERO_CSS + `
        .ch-input::placeholder { color: var(--hero-muted); }
        ::-webkit-scrollbar { width: 3px; }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.08); border-radius: 99px; }
      `}</style>

      <div style={{
        display: "flex", flexDirection: "column",
        height: "calc(var(--visual-viewport-height, 100dvh) - 60px)",
        background: "var(--bg-primary)",
        transform: "translateY(var(--viewport-offset-top, 0px))",
      }}>

        {/* ── Header ── */}
        <div style={{
          display: "flex", alignItems: "center", gap: 12,
          padding: "12px 16px",
          background: "var(--bg-secondary)",
          borderBottom: "1px solid var(--border-subtle)",
          flexShrink: 0,
        }}>
          <button
            onClick={() => router.back()}
            style={{ width: 36, height: 36, borderRadius: "50%", background: "var(--bg-card)", border: "1px solid var(--border-subtle)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}
          >
            <ArrowLeft size={16} color="var(--text-secondary)" />
          </button>

          <div style={{ width: 36, height: 36, borderRadius: 10, background: "rgba(212,168,32,0.12)", border: "1px solid rgba(212,168,32,0.2)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <ChannelIcon size={16} color="#D4A820" strokeWidth={1.8} />
          </div>

          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              #{channel?.name || "Channel"}
            </div>
            {channel?.description && (
              <div style={{ fontSize: 11, color: "var(--text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {channel.description}
              </div>
            )}
          </div>

          {isAnnouncement && (
            <div style={{ fontSize: 10, fontWeight: 700, padding: "3px 9px", borderRadius: 99, background: "rgba(249,115,22,0.12)", color: "#F97316", border: "1px solid rgba(249,115,22,0.2)", flexShrink: 0 }}>
              Announce only
            </div>
          )}
        </div>

        {/* ── Messages ── */}
        <div style={{ flex: 1, overflowY: "auto", overscrollBehavior: "contain", padding: "12px 16px" }}>
          {messages.length === 0 ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", gap: 10, color: "var(--text-muted)", textAlign: "center" }}>
              <ChannelIcon size={32} strokeWidth={1} />
              <div style={{ fontSize: 14 }}>No messages yet — be the first to say something!</div>
            </div>
          ) : (
            messages.map((msg, i) => {
              const isMe      = msg.user_id === currentUser?.id;
              const prevMsg   = i > 0 ? messages[i - 1] : null;
              const showMeta  = !prevMsg || prevMsg.user_id !== msg.user_id;
              const roleColor = ROLE_COLORS[msg.author_role] || "#888";

              return (
                <div key={msg.id} style={{ marginBottom: showMeta ? 14 : 4, display: "flex", flexDirection: "column", alignItems: isMe ? "flex-end" : "flex-start" }}>
                  {showMeta && !isMe && (
                    <div style={{ fontSize: 11, fontWeight: 700, color: roleColor, marginBottom: 3, paddingLeft: 2 }}>
                      {msg.author_name}
                    </div>
                  )}
                  <div style={{
                    maxWidth: "78%",
                    background: isMe ? "rgba(212,168,32,0.14)" : "rgba(255,255,255,0.06)",
                    border: `1px solid ${isMe ? "rgba(212,168,32,0.2)" : "rgba(255,255,255,0.08)"}`,
                    borderRadius: isMe ? "14px 14px 4px 14px" : "14px 14px 14px 4px",
                    padding: "8px 12px",
                    fontSize: 13,
                    color: "var(--text-primary)",
                    lineHeight: 1.5,
                    fontFamily: "DM Sans, sans-serif",
                    wordBreak: "break-word",
                  }}>
                    {msg.content}
                  </div>
                  {showMeta && (
                    <div style={{ fontSize: 9, color: "var(--text-disabled)", marginTop: 3, paddingLeft: 2 }}>
                      {timeLabel(msg.created_at)}
                    </div>
                  )}
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* ── Input ── */}
        {!isAnnouncement && (
          <div style={{
            padding: "10px 16px",
            background: "var(--bg-secondary)",
            borderTop: "1px solid var(--border-subtle)",
            display: "flex", gap: 10, alignItems: "flex-end",
            flexShrink: 0,
            paddingBottom: "calc(10px + env(safe-area-inset-bottom, 0px))",
          }}>
            <textarea
              className="ch-input"
              value={text}
              onChange={e => setText(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
              placeholder={`Message #${channel?.name || "channel"}…`}
              rows={1}
              style={{
                flex: 1,
                background: "var(--bg-input)",
                border: "1px solid var(--border-input)",
                borderRadius: 12,
                padding: "10px 14px",
                fontSize: 13,
                color: "var(--text-primary)",
                resize: "none",
                outline: "none",
                fontFamily: "DM Sans, sans-serif",
                lineHeight: 1.5,
                maxHeight: 120,
                overflowY: "auto",
              }}
            />
            <button
              onClick={send}
              disabled={!text.trim() || sending}
              style={{
                width: 40, height: 40,
                borderRadius: 12,
                background: text.trim() ? "linear-gradient(135deg,#D4A820,#F0C93A)" : "var(--bg-card)",
                border: "none",
                display: "flex", alignItems: "center", justifyContent: "center",
                cursor: text.trim() ? "pointer" : "default",
                flexShrink: 0,
                transition: "all 0.2s",
              }}
            >
              <Send size={16} color={text.trim() ? "#050D18" : "var(--text-disabled)"} strokeWidth={2} />
            </button>
          </div>
        )}

        {isAnnouncement && (
          <div style={{ padding: "10px 16px", paddingBottom: "calc(10px + env(safe-area-inset-bottom, 0px))", background: "var(--bg-secondary)", borderTop: "1px solid var(--border-subtle)", textAlign: "center", fontSize: 12, color: "var(--text-muted)" }}>
            Only admins can post in announcement channels
          </div>
        )}
      </div>
    </>
  );
}
