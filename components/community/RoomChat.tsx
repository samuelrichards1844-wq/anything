"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Pin, Search, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Avatar, BackButton, Sheet, toneFor, useToast } from "@/components/ui";
import Composer from "@/components/chat2/Composer";
import MessageActions from "@/components/chat2/ActionSheet";
import RoomTabs, { roomName, roomTabsFor } from "@/components/community/RoomTabs";
import {
  clock, dayLabel, DocumentContent, EventCard, ImageContent, PollCard,
  ReactionRow, SYSTEM_TYPES, SystemCard, VoicePlayer, type Reactions,
} from "@/components/chat2/parts";

type Me = { id: string; full_name: string; username: string | null; role: string; tier?: string; community_id: string | null };
type Channel = { id: string; community_id: string; name: string; type: string; description?: string | null; collection_id?: string | null };
type Msg = {
  id: string; community_id: string; channel: string; channel_id?: string;
  user_id: string; author_name: string; author_role: string; author_tier?: string;
  content: string; cely_earned: number; created_at: string;
  reply_to_id?: string | null; edited_at?: string | null; type?: string | null; audio_url?: string | null;
};
type Author = { username: string | null; avatar_url: string | null };


/**
 * A community room: messages, reactions, replies and the composer.
 * Full screen on /community/room/[id]; embedded (no header or tabs) inside
 * screens that show a room as a tab, like Birthdays.
 */
export default function RoomChat({ channelId, embedded = false }: { channelId: string; embedded?: boolean }) {
  const sb = useMemo(() => createClient(), []);
  const toast = useToast();

  const [me, setMe] = useState<Me | null>(null);
  const [channel, setChannel] = useState<Channel | null>(null);
  const [communityName, setCommunityName] = useState("");
  const [memberCount, setMemberCount] = useState(0);
  const [isMod, setIsMod] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [authors, setAuthors] = useState<Record<string, Author>>({});
  const [reactions, setReactions] = useState<Record<string, Reactions>>({});
  const [loading, setLoading] = useState(true);
  const [online, setOnline] = useState(1);
  const [typing, setTyping] = useState<string[]>([]);

  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<Msg | null>(null);
  const [editing, setEditing] = useState<Msg | null>(null);
  const [actionFor, setActionFor] = useState<Msg | null>(null);
  const [forwardFor, setForwardFor] = useState<Msg | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");

  const bottomRef = useRef<HTMLDivElement>(null);
  const typingCh = useRef<ReturnType<typeof sb.channel> | null>(null);
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const firstScroll = useRef(true);

  /* ── Load ──────────────────────────────────────────────────────── */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: { user } } = await sb.auth.getUser();
      if (!user) return;
      const [profRes, chanRes] = await Promise.all([
        sb.from("profiles").select("id,full_name,username,role,tier,community_id").eq("id", user.id).single(),
        sb.from("community_channels").select("*").eq("id", channelId).single(),
      ]);
      if (cancelled || !profRes.data || !chanRes.data) { setLoading(false); return; }
      const prof = profRes.data as Me;
      const ch = chanRes.data as Channel;
      setMe(prof); setChannel(ch);

      const [commRes, msgRes] = await Promise.all([
        sb.from("sub_communities").select("name,member_count,mod_id").eq("id", ch.community_id).single(),
        sb.from("community_messages")
          .select("id,community_id,channel,channel_id,user_id,author_name,author_role,author_tier,content,cely_earned,created_at,reply_to_id,edited_at,type,audio_url")
          .eq("channel_id", channelId).order("created_at", { ascending: false }).limit(150),
      ]);
      if (cancelled) return;
      setCommunityName(commRes.data?.name || "");
      setMemberCount(Number(commRes.data?.member_count || 0));
      setIsMod(commRes.data?.mod_id === prof.id);
      setMessages(((msgRes.data || []) as Msg[]).reverse());
      setLoading(false);

      const ids = ((msgRes.data || []) as Msg[]).map(m => m.id);
      if (ids.length) {
        const { data: rx } = await sb.from("message_reactions").select("message_id,emoji,user_id").in("message_id", ids);
        const map: Record<string, Reactions> = {};
        for (const r of rx || []) {
          map[r.message_id] ??= {};
          map[r.message_id][r.emoji] ??= { count: 0, mine: false };
          map[r.message_id][r.emoji].count++;
          if (r.user_id === prof.id) map[r.message_id][r.emoji].mine = true;
        }
        setReactions(map);
      }
      sb.from("community_channel_reads").upsert(
        { user_id: prof.id, channel_id: channelId, last_read_at: new Date().toISOString() },
        { onConflict: "user_id,channel_id" },
      ).then(() => {});
    })();
    return () => { cancelled = true; };
  }, [channelId, sb]);

  /* ── Authors' usernames and photos ─────────────────────────────── */
  useEffect(() => {
    const missing = [...new Set(messages.map(m => m.user_id))].filter(id => !(id in authors));
    if (!missing.length) return;
    setAuthors(a => ({ ...a, ...Object.fromEntries(missing.map(id => [id, { username: null, avatar_url: null }])) }));
    sb.from("profiles").select("id,username,avatar_url").in("id", missing).then(({ data }) => {
      if (!data) return;
      setAuthors(a => ({ ...a, ...Object.fromEntries(data.map(p => [p.id, { username: p.username, avatar_url: p.avatar_url }])) }));
    });
  }, [messages, authors, sb]);

  /* ── Realtime ──────────────────────────────────────────────────── */
  useEffect(() => {
    if (!channelId) return;
    const sub = sb.channel(`room-${channelId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "community_messages", filter: `channel_id=eq.${channelId}` }, payload => {
        const m = payload.new as Msg;
        setMessages(prev => [...prev.filter(x => !(x.id.startsWith("opt-") && x.user_id === m.user_id && x.content === m.content && x.type === m.type)), m]);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "community_messages", filter: `channel_id=eq.${channelId}` }, payload => {
        const m = payload.new as Msg;
        setMessages(prev => prev.map(x => x.id === m.id ? m : x));
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "community_messages", filter: `channel_id=eq.${channelId}` }, payload => {
        const id = (payload.old as { id: string }).id;
        setMessages(prev => prev.filter(x => x.id !== id));
      })
      .subscribe();
    return () => { sub.unsubscribe(); };
  }, [channelId, sb]);

  /* ── Presence and typing ───────────────────────────────────────── */
  useEffect(() => {
    if (!me) return;
    const ch = sb.channel(`room-presence-${channelId}`, { config: { presence: { key: me.id } } });
    ch.on("presence", { event: "sync" }, () => {
      const state = ch.presenceState<{ user_id: string; name: string; typing: boolean }>();
      const all = Object.values(state).flat();
      setOnline(Math.max(1, Object.keys(state).length));
      setTyping(all.filter(p => p.user_id !== me.id && p.typing).map(p => p.name.split(" ")[0]));
    });
    ch.subscribe(async status => {
      if (status === "SUBSCRIBED") await ch.track({ user_id: me.id, name: me.username ? `@${me.username}` : me.full_name, typing: false });
    });
    typingCh.current = ch;
    return () => { ch.unsubscribe(); typingCh.current = null; };
  }, [me, channelId, sb]);

  /* ── Scroll to newest ──────────────────────────────────────────── */
  useEffect(() => {
    if (loading) return;
    bottomRef.current?.scrollIntoView({ behavior: firstScroll.current ? "auto" : "smooth" });
    firstScroll.current = false;
  }, [messages.length, loading]);

  /* ── Sending ───────────────────────────────────────────────────── */
  const canPost = !!channel && (channel.type !== "announcement" || isMod);

  function optimistic(content: string, type: string | null, extra: Partial<Msg> = {}): Msg {
    return {
      id: `opt-${Date.now()}`, community_id: channel!.community_id, channel: channel!.name, channel_id: channelId,
      user_id: me!.id, author_name: me!.full_name, author_role: me!.role, content,
      cely_earned: 0, created_at: new Date().toISOString(), type, ...extra,
    };
  }

  async function insert(content: string, type: string | null, extra: Partial<Msg> = {}) {
    if (!me || !channel) return;
    setMessages(prev => [...prev, optimistic(content, type, extra)]);
    const { error } = await sb.from("community_messages").insert({
      community_id: channel.community_id, channel: channel.name, channel_id: channelId,
      user_id: me.id, author_name: me.full_name, author_role: me.role, author_tier: me.tier || "starter",
      content, cely_earned: type ? 0 : 25, type: type ?? undefined, ...extra,
    });
    if (error) {
      toast.show("Message not sent. Check your connection.");
      setMessages(prev => prev.filter(m => !m.id.startsWith("opt-")));
      return;
    }
    fetch("/api/chat/channel-notify", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ communityId: channel.community_id, channelId, channelName: roomName(channel), senderName: me.full_name, content: type ? `Sent a ${type}` : content }),
    }).catch(() => {});
    bumpChatPoints();
  }

  // Chat activity earns points: same meter as before, flushed every 100 messages.
  function bumpChatPoints() {
    if (!me) return;
    const key = `celeray_chat_meter_${me.id}`;
    const next = Math.min(+((parseFloat(localStorage.getItem(key) || "0") || 0) + 0.04).toFixed(2), 4);
    if (next >= 4) {
      fetch("/api/engagement/chat-flush", { method: "POST" }).catch(() => {});
      localStorage.setItem(key, "0");
    } else {
      localStorage.setItem(key, String(next));
    }
  }

  async function send() {
    const content = text.trim();
    if (!content || !me) return;
    setText("");
    if (editing) {
      const id = editing.id;
      setEditing(null);
      setMessages(prev => prev.map(m => m.id === id ? { ...m, content, edited_at: new Date().toISOString() } : m));
      await sb.from("community_messages").update({ content, edited_at: new Date().toISOString() }).eq("id", id);
      return;
    }
    const reply = replyTo?.id ?? null;
    setReplyTo(null);
    await insert(content, null, reply ? { reply_to_id: reply } : {});
  }

  function setTypingState(on: boolean) {
    if (!me) return;
    typingCh.current?.track({ user_id: me.id, name: me.username ? `@${me.username}` : me.full_name, typing: on });
  }

  function toggleReaction(msgId: string, emoji: string) {
    if (msgId.startsWith("opt-")) return;
    setReactions(prev => {
      const cur = { ...(prev[msgId] || {}) };
      const mineNow = Object.entries(cur).find(([, v]) => v.mine)?.[0];
      if (mineNow) {
        cur[mineNow] = { count: cur[mineNow].count - 1, mine: false };
        if (cur[mineNow].count <= 0) delete cur[mineNow];
      }
      if (mineNow !== emoji) cur[emoji] = { count: (cur[emoji]?.count || 0) + 1, mine: true };
      return { ...prev, [msgId]: cur };
    });
    fetch("/api/messages/react", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message_id: msgId, emoji }),
    }).catch(() => {});
  }

  async function remove(m: Msg) {
    if (!me || m.user_id !== me.id || m.id.startsWith("opt-")) return;
    setMessages(prev => prev.filter(x => x.id !== m.id));
    await sb.from("community_messages").delete().eq("id", m.id);
  }

  /* ── Render helpers ────────────────────────────────────────────── */
  const byId = useMemo(() => Object.fromEntries(messages.map(m => [m.id, m])), [messages]);
  const nameOf = (m: Msg) => authors[m.user_id]?.username ? `@${authors[m.user_id].username}` : (m.author_name || "Member");
  const shown = query.trim()
    ? messages.filter(m => (m.content || "").toLowerCase().includes(query.trim().toLowerCase()))
    : messages;

  function preview(m: Msg): string {
    if (m.type === "voice") return "Voice note";
    if (m.type === "image") return "Photo";
    if (m.type === "document") return "Document";
    if (m.type === "poll") { try { return `Poll: ${JSON.parse(m.content).question}`; } catch { return "Poll"; } }
    if (m.type === "event") { try { return `Event: ${JSON.parse(m.content).title}`; } catch { return "Event"; } }
    return m.content;
  }

  function body(m: Msg, mine: boolean) {
    if (m.type === "voice" && m.audio_url) return <VoicePlayer url={m.audio_url} mine={mine} />;
    if (m.type === "image") return <ImageContent url={m.content} />;
    if (m.type === "document") return <DocumentContent content={m.content} mine={mine} />;
    if (m.type === "poll") return <PollCard messageId={m.id} content={m.content} meId={me!.id} />;
    if (m.type === "event") return <EventCard content={m.content} />;
    return <>{m.content}</>;
  }

  const pressHandlers = (m: Msg) => ({
    onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); setActionFor(m); },
    onTouchStart: () => { pressTimer.current = setTimeout(() => setActionFor(m), 450); },
    onTouchEnd: () => { if (pressTimer.current) clearTimeout(pressTimer.current); },
    onTouchMove: () => { if (pressTimer.current) clearTimeout(pressTimer.current); },
  });

  /* ── View ──────────────────────────────────────────────────────── */
  let lastDay = "";
  return (
    <div className={`c-chat${embedded ? " embedded" : ""}`}>
      {!embedded && <header className="c-chat-head">
        <BackButton href="/community" />
        {searchOpen ? (
          <div className="c-search c-grow" style={{ background: "var(--c-bg)" }}>
            <Search size={18} />
            <input autoFocus value={query} onChange={e => setQuery(e.target.value)} placeholder="Search this room" />
            <button type="button" onClick={() => { setSearchOpen(false); setQuery(""); }} aria-label="Close search"><X size={18} /></button>
          </div>
        ) : (
          <>
            <div className="c-grow">
              <div className="c-h3 c-ellipsis" style={{ fontSize: 18 }}># {roomName(channel)}</div>
              <div className="c-tiny c-ellipsis">
                {typing.length
                  ? <span className="c-green-text">{typing.slice(0, 2).join(", ")} {typing.length > 1 ? "are" : "is"} typing…</span>
                  : <>{communityName}{memberCount ? ` · ${memberCount.toLocaleString()} members` : ""}{online > 1 ? ` · ${online} online` : ""}</>}
              </div>
            </div>
            <button type="button" className="c-icon-btn plain" onClick={() => setSearchOpen(true)} aria-label="Search"><Search size={20} /></button>
          </>
        )}
      </header>}
      {embedded && typing.length > 0 && (
        <div className="c-tiny c-green-text" style={{ padding: "0 4px" }}>{typing.slice(0, 2).join(", ")} {typing.length > 1 ? "are" : "is"} typing…</div>
      )}

      {!embedded && channel && roomTabsFor(channel.type, channel.id, channel.collection_id) && (
        <div style={{ background: "#fff", padding: "0 12px 10px", borderBottom: "1px solid var(--c-line)" }}>
          <RoomTabs tabs={roomTabsFor(channel.type, channel.id, channel.collection_id)!} style={{ maxWidth: "var(--c-max)", margin: "0 auto" }} />
        </div>
      )}

      {channel?.description && (
        <div className="c-row" style={{ background: "#fff", padding: "8px 16px", borderBottom: "1px solid var(--c-line)", fontSize: 13 }}>
          <Pin size={16} color="var(--c-green)" />
          <span className="c-ellipsis"><strong>Pinned:</strong> {channel.description}</span>
        </div>
      )}

      <main className="c-chat-body">
        {loading ? (
          <div className="c-col">{[0, 1, 2, 3].map(i => <div key={i} className="c-skel" style={{ height: 54, width: i % 2 ? "60%" : "75%", alignSelf: i % 2 ? "flex-end" : "flex-start" }} />)}</div>
        ) : shown.length === 0 ? (
          <div className="c-empty">{query ? "No messages match your search." : `Be the first to say something in # ${roomName(channel)}.`}</div>
        ) : shown.map((m, i) => {
          const day = dayLabel(m.created_at);
          const sep = day !== lastDay ? (lastDay = day, <div key={`d-${m.id}`} className="c-day">{day}</div>) : null;
          if (m.type && SYSTEM_TYPES.has(m.type)) return <div key={m.id} style={{ display: "contents" }}>{sep}<SystemCard type={m.type} content={m.content} /></div>;

          const mine = m.user_id === me?.id;
          const prev = shown[i - 1];
          const grouped = prev && !sep && prev.user_id === m.user_id && !(prev.type && SYSTEM_TYPES.has(prev.type))
            && new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < 5 * 60_000;
          const quoted = m.reply_to_id ? byId[m.reply_to_id] : null;
          const a = authors[m.user_id];
          const isMedia = m.type === "image";
          return (
            <div key={m.id} style={{ display: "contents" }}>
              {sep}
              <div style={{ display: "flex", gap: 8, alignItems: "flex-end", justifyContent: mine ? "flex-end" : "flex-start", marginTop: grouped ? -4 : 2 }}>
                {!mine && (grouped ? <span style={{ width: 32, flexShrink: 0 }} /> : <Avatar name={a?.username || m.author_name} src={a?.avatar_url} size="sm" tone={toneFor(m.user_id)} />)}
                <div className={`c-bubble${mine ? " mine" : ""}`} {...pressHandlers(m)}
                  style={{ maxWidth: "78%", padding: isMedia ? 6 : undefined, opacity: m.id.startsWith("opt-") ? 0.7 : 1 }}>
                  {!mine && !grouped && <div className="who" style={{ color: toneFor(m.user_id) === "warm" ? "var(--c-brown)" : "var(--c-green)" }}>
                    {nameOf(m)}
                  </div>}
                  {quoted && (
                    <div className="quote" style={mine ? undefined : { borderLeftColor: "var(--c-green)", background: "#F0F1EC" }}>
                      <div style={{ fontWeight: 700 }}>{nameOf(quoted)}</div>
                      <div className="c-ellipsis">{preview(quoted)}</div>
                    </div>
                  )}
                  {body(m, mine)}
                  <div className="time">{m.edited_at ? "edited · " : ""}{clock(m.created_at)}{mine ? " \u2713\u2713" : ""}</div>
                </div>
              </div>
              <ReactionRow reactions={reactions[m.id]} mine={mine} onToggle={e => toggleReaction(m.id, e)} />
            </div>
          );
        })}
        <div ref={bottomRef} />
      </main>

      {me && channel && (
        <Composer
          placeholder={`Message # ${roomName(channel)}`}
          value={text}
          onChange={setText}
          onSend={send}
          onTyping={setTypingState}
          onVoice={url => insert("", "voice", { audio_url: url })}
          onMedia={(url, kind, name) => insert(kind === "document" ? JSON.stringify({ url, name: name ?? "Document" }) : url, kind)}
          onPoll={(q, o) => insert(JSON.stringify({ question: q, options: o }), "poll")}
          onEvent={isMod ? e => insert(JSON.stringify(e), "event") : undefined}
          quote={editing ? { label: "Editing message", text: editing.content } : replyTo ? { label: `Replying to ${nameOf(replyTo)}`, text: preview(replyTo) } : null}
          onClearQuote={() => { setEditing(null); setReplyTo(null); if (editing) setText(""); }}
          disabled={!canPost}
          disabledNote="Only admins and moderators can post here."
        />
      )}

      {actionFor && me && (
        <MessageActions
          open onClose={() => setActionFor(null)}
          canCopy={!actionFor.type}
          canEdit={actionFor.user_id === me.id && !actionFor.type && !actionFor.id.startsWith("opt-")}
          canDelete={actionFor.user_id === me.id && !actionFor.id.startsWith("opt-")}
          onReact={e => toggleReaction(actionFor.id, e)}
          onReply={() => { setEditing(null); setReplyTo(actionFor); }}
          onCopy={() => { navigator.clipboard?.writeText(actionFor.content); toast.show("Copied"); }}
          onEdit={() => { setReplyTo(null); setEditing(actionFor); setText(actionFor.content); }}
          onForward={!actionFor.type || actionFor.type === "image" ? () => setForwardFor(actionFor) : undefined}
          onDelete={() => remove(actionFor)}
        />
      )}

      {forwardFor && me && (
        <ForwardSheet me={me} msg={forwardFor} onClose={() => setForwardFor(null)} onDone={() => toast.show("Forwarded")} />
      )}
      {toast.node}
    </div>
  );
}

/** Pick a community member and send them this message privately. */
function ForwardSheet({ me, msg, onClose, onDone }: { me: Me; msg: Msg; onClose: () => void; onDone: () => void }) {
  const sb = useMemo(() => createClient(), []);
  const [people, setPeople] = useState<{ id: string; full_name: string; username: string | null; avatar_url: string | null }[]>([]);
  const [q, setQ] = useState("");
  useEffect(() => {
    if (!me.community_id) return;
    sb.from("profiles").select("id,full_name,username,avatar_url").eq("community_id", me.community_id).neq("id", me.id).limit(200)
      .then(({ data }) => setPeople(data || []));
  }, [me, sb]);
  const list = people.filter(p => `${p.username ?? ""} ${p.full_name}`.toLowerCase().includes(q.toLowerCase()));
  async function forward(to: string) {
    await sb.from("direct_messages").insert({
      sender_id: me.id, receiver_id: to, content: msg.content,
      type: msg.type === "image" ? "image" : "text", gift_amount: 0, gift_cely: 0,
    });
    onDone(); onClose();
  }
  return (
    <Sheet open onClose={onClose}>
      <div className="c-h3">Forward to</div>
      <div className="c-search" style={{ background: "#fff" }}><Search size={18} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search by username" /></div>
      <div className="c-list">
        {list.slice(0, 40).map(p => (
          <button key={p.id} type="button" className="c-item" onClick={() => forward(p.id)}>
            <Avatar name={p.username || p.full_name} src={p.avatar_url} size="sm" tone={toneFor(p.id)} />
            <span className="title">{p.username ? `@${p.username}` : p.full_name}</span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}
