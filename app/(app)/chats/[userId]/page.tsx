"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { Banknote, Gift, MoreVertical } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Avatar, BackButton, Sheet, toneFor, useToast } from "@/components/ui";
import Composer from "@/components/chat2/Composer";
import { useChatMeter } from "@/components/chat2/ChatMeter";
import MessageActions from "@/components/chat2/ActionSheet";
import { LoanChatBanner } from "@/components/market/LoanTermsChat";
import {
  clock, dayLabel, DocumentContent, EventCard, ImageContent, PollCard,
  ReactionRow, VoicePlayer, type Reactions,
} from "@/components/chat2/parts";

type Person = { id: string; full_name: string; username: string | null; avatar_url: string | null; role?: string };
type DM = {
  id: string; sender_id: string; receiver_id: string; content: string; type: string;
  gift_amount: number; gift_label?: string | null; gift_cely: number; is_read: boolean;
  created_at: string; reply_to_id?: string | null; edited_at?: string | null; audio_url?: string | null;
};

export default function DirectChatPage() {
  const { userId } = useParams<{ userId: string }>();
  const sb = useMemo(() => createClient(), []);
  const toast = useToast();

  const [me, setMe] = useState<Person | null>(null);
  const meter = useChatMeter();
  const [them, setThem] = useState<Person | null>(null);
  const [messages, setMessages] = useState<DM[]>([]);
  const [reactions, setReactions] = useState<Record<string, Reactions>>({});
  const [loading, setLoading] = useState(true);
  const [online, setOnline] = useState(false);
  const [theyType, setTheyType] = useState(false);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<DM | null>(null);
  const [editing, setEditing] = useState<DM | null>(null);
  const [actionFor, setActionFor] = useState<DM | null>(null);
  const [menu, setMenu] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const presence = useRef<ReturnType<typeof sb.channel> | null>(null);
  const press = useRef<ReturnType<typeof setTimeout> | null>(null);
  const first = useRef(true);

  /* ── Load ──────────────────────────────────────────────────────── */
  useEffect(() => {
    (async () => {
      const { data: { user } } = await sb.auth.getUser();
      if (!user) return;
      const [a, b] = await Promise.all([
        sb.from("profiles").select("id,full_name,username,avatar_url,role").eq("id", user.id).single(),
        sb.from("profiles").select("id,full_name,username,avatar_url,role").eq("id", userId).single(),
      ]);
      if (!a.data || !b.data) { setLoading(false); return; }
      setMe(a.data as Person); setThem(b.data as Person);
      const { data } = await sb.from("direct_messages").select("*")
        .or(`and(sender_id.eq.${user.id},receiver_id.eq.${userId}),and(sender_id.eq.${userId},receiver_id.eq.${user.id})`)
        .order("created_at", { ascending: true }).limit(300);
      const msgs = (data || []) as DM[];
      setMessages(msgs);
      setLoading(false);
      sb.from("direct_messages").update({ is_read: true }).eq("sender_id", userId).eq("receiver_id", user.id).eq("is_read", false).then(() => {});
      const ids = msgs.map(m => m.id);
      if (ids.length) {
        const { data: rx } = await sb.from("message_reactions").select("message_id,emoji,user_id").in("message_id", ids);
        const map: Record<string, Reactions> = {};
        for (const r of rx || []) {
          map[r.message_id] ??= {};
          map[r.message_id][r.emoji] ??= { count: 0, mine: false };
          map[r.message_id][r.emoji].count++;
          if (r.user_id === user.id) map[r.message_id][r.emoji].mine = true;
        }
        setReactions(map);
      }
    })();
  }, [userId, sb]);

  /* ── Realtime ──────────────────────────────────────────────────── */
  useEffect(() => {
    if (!me || !them) return;
    const key = [me.id, them.id].sort().join("-");
    const ch = sb.channel(`dm2-${key}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "direct_messages" }, payload => {
        const m = payload.new as DM;
        const mine = m.sender_id === me.id && m.receiver_id === them.id;
        const theirs = m.sender_id === them.id && m.receiver_id === me.id;
        if (!mine && !theirs) return;
        if (theirs) sb.from("direct_messages").update({ is_read: true }).eq("id", m.id).then(() => {});
        setMessages(prev => prev.some(x => x.id === m.id) ? prev
          : [...prev.filter(x => !(x.id.startsWith("opt-") && x.sender_id === m.sender_id && x.type === m.type && x.content === m.content)), m]);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "direct_messages" }, payload => {
        const m = payload.new as DM;
        setMessages(prev => prev.map(x => x.id === m.id ? { ...x, ...m } : x));
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "direct_messages" }, payload => {
        const id = (payload.old as { id: string }).id;
        setMessages(prev => prev.filter(x => x.id !== id));
      })
      .subscribe();

    const pres = sb.channel(`dm2-pres-${key}`, { config: { presence: { key: me.id } } });
    pres.on("presence", { event: "sync" }, () => {
      const st = pres.presenceState<{ user_id: string; typing: boolean }>();
      const theirsP = Object.values(st).flat().filter(p => p.user_id === them.id);
      setOnline(theirsP.length > 0);
      setTheyType(theirsP.some(p => p.typing));
    });
    pres.subscribe(async s => { if (s === "SUBSCRIBED") await pres.track({ user_id: me.id, typing: false }); });
    presence.current = pres;
    return () => { ch.unsubscribe(); pres.unsubscribe(); presence.current = null; };
  }, [me, them, sb]);

  useEffect(() => {
    if (loading) return;
    bottomRef.current?.scrollIntoView({ behavior: first.current ? "auto" : "smooth" });
    first.current = false;
  }, [messages.length, loading]);

  /* ── Sending ───────────────────────────────────────────────────── */
  async function insert(content: string, type: string, extra: Partial<DM> = {}) {
    if (!me || !them) return;
    const opt: DM = {
      id: `opt-${Date.now()}`, sender_id: me.id, receiver_id: them.id, content, type,
      gift_amount: 0, gift_cely: 0, is_read: false, created_at: new Date().toISOString(), ...extra,
    };
    setMessages(prev => [...prev, opt]);
    const { data, error } = await sb.from("direct_messages").insert({
      sender_id: me.id, receiver_id: them.id, content, type, gift_amount: 0, gift_cely: 0,
      reply_to_id: extra.reply_to_id ?? null, audio_url: extra.audio_url ?? null,
    }).select().single();
    if (error) {
      setMessages(prev => prev.filter(m => m.id !== opt.id));
      // Refused by the "Who can message me" setting (backend migration 018).
      toast.show(/row-level security|42501/i.test(`${error.message} ${error.code ?? ""}`)
        ? `${them.full_name?.split(" ")[0] || "This member"} isn't taking messages from you right now.`
        : "Message not sent. Check your connection.");
      return;
    }
    setMessages(prev => prev.some(x => x.id === data.id) ? prev.filter(x => x.id !== opt.id) : prev.map(x => x.id === opt.id ? (data as DM) : x));
    fetch("/api/chat/notify", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipientId: them.id, senderName: me.full_name, content, type }),
    }).catch(() => {});
    meter.bump(0.05);
  }

  async function send() {
    const content = text.trim();
    if (!content) return;
    setText("");
    if (editing) {
      const id = editing.id;
      setEditing(null);
      setMessages(prev => prev.map(m => m.id === id ? { ...m, content, edited_at: new Date().toISOString() } : m));
      await sb.from("direct_messages").update({ content, edited_at: new Date().toISOString() }).eq("id", id);
      return;
    }
    const reply = replyTo?.id ?? null;
    setReplyTo(null);
    await insert(content, "text", reply ? { reply_to_id: reply } : {});
  }

  function toggleReaction(id: string, emoji: string) {
    if (id.startsWith("opt-")) return;
    setReactions(prev => {
      const cur = { ...(prev[id] || {}) };
      const mineNow = Object.entries(cur).find(([, v]) => v.mine)?.[0];
      if (mineNow) { cur[mineNow] = { count: cur[mineNow].count - 1, mine: false }; if (cur[mineNow].count <= 0) delete cur[mineNow]; }
      if (mineNow !== emoji) cur[emoji] = { count: (cur[emoji]?.count || 0) + 1, mine: true };
      return { ...prev, [id]: cur };
    });
    fetch("/api/messages/react", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message_id: id, emoji }) }).catch(() => {});
  }

  async function clearChat() {
    if (!me || !them || !confirm(`Delete your whole chat with ${handleOf(them)}? This can't be undone.`)) return;
    await sb.from("direct_messages").delete()
      .or(`and(sender_id.eq.${me.id},receiver_id.eq.${them.id}),and(sender_id.eq.${them.id},receiver_id.eq.${me.id})`);
    setMessages([]); setMenu(false);
  }

  /* ── Render ────────────────────────────────────────────────────── */
  const handleOf = (p: Person) => p.username ? `@${p.username}` : p.full_name;
  const byId = useMemo(() => Object.fromEntries(messages.map(m => [m.id, m])), [messages]);

  function preview(m: DM) {
    return ({ voice: "Voice note", image: "Photo", document: "Document", poll: "Poll", event: "Event", gift: "Gift" } as Record<string, string>)[m.type] || m.content;
  }

  function body(m: DM, mine: boolean) {
    if (m.type === "voice" && m.audio_url) return <VoicePlayer url={m.audio_url} mine={mine} />;
    if (m.type === "image") return <ImageContent url={m.content} />;
    if (m.type === "document") return <DocumentContent content={m.content} mine={mine} />;
    if (m.type === "poll") return <PollCard messageId={m.id} content={m.content} meId={me!.id} />;
    if (m.type === "event") return <EventCard content={m.content} />;
    if (m.type === "gift") return (
      <div className="c-row" style={{ gap: 8 }}>
        <Gift size={18} />
        <span><strong>{mine ? "You sent a gift" : "Sent you a gift"}</strong>{m.gift_label ? ` · ${m.gift_label}` : ""}{m.content ? <><br />{m.content}</> : null}</span>
      </div>
    );
    return <>{m.content}</>;
  }

  let lastDay = "";
  return (
    <div className="c-chat">
      <header className="c-chat-head">
        <BackButton href="/chats" />
        {them && (
          <Link href={`/u/${them.id}`} className="c-row c-grow" style={{ gap: 10 }}>
            <Avatar name={them.username || them.full_name} src={them.avatar_url} tone={toneFor(them.id)} />
            <div className="c-grow">
              <div className="c-h3 c-ellipsis" style={{ fontSize: 17 }}>{handleOf(them)}</div>
              <div className="c-tiny" style={{ color: theyType || online ? "var(--c-green)" : undefined, fontWeight: theyType || online ? 600 : 400 }}>
                {theyType ? "typing…" : online ? "Online" : "Offline"}
              </div>
            </div>
          </Link>
        )}
        <button type="button" className="c-icon-btn plain" onClick={() => setMenu(true)} aria-label="More"><MoreVertical size={20} /></button>
      </header>

      <main className="c-chat-body">
        <LoanChatBanner otherId={userId} />
        {loading ? (
          <div className="c-col">{[0, 1, 2].map(i => <div key={i} className="c-skel" style={{ height: 50, width: "65%", alignSelf: i % 2 ? "flex-end" : "flex-start" }} />)}</div>
        ) : messages.length === 0 ? (
          <div className="c-empty">Say hello to {them ? handleOf(them) : "them"}.</div>
        ) : messages.map(m => {
          const day = dayLabel(m.created_at);
          const sep = day !== lastDay ? (lastDay = day, <div className="c-day">{day}</div>) : null;
          const mine = m.sender_id === me?.id;
          const quoted = m.reply_to_id ? byId[m.reply_to_id] : null;
          return (
            <div key={m.id} style={{ display: "contents" }}>
              {sep}
              <div className={`c-bubble${mine ? " mine" : ""}`}
                style={{ padding: m.type === "image" ? 6 : undefined, opacity: m.id.startsWith("opt-") ? 0.7 : 1 }}
                onContextMenu={e => { e.preventDefault(); setActionFor(m); }}
                onTouchStart={() => { press.current = setTimeout(() => setActionFor(m), 450); }}
                onTouchEnd={() => press.current && clearTimeout(press.current)}
                onTouchMove={() => press.current && clearTimeout(press.current)}>
                {quoted && (
                  <div className="quote" style={mine ? undefined : { borderLeftColor: "var(--c-green)", background: "#F0F1EC" }}>
                    <div style={{ fontWeight: 700 }}>{quoted.sender_id === me?.id ? "You" : them && handleOf(them)}</div>
                    <div className="c-ellipsis">{preview(quoted)}</div>
                  </div>
                )}
                {body(m, mine)}
                <div className="time">{m.edited_at ? "edited · " : ""}{clock(m.created_at)}{mine ? (m.is_read ? " \u2713\u2713" : " \u2713") : ""}</div>
              </div>
              <ReactionRow reactions={reactions[m.id]} mine={mine} onToggle={e => toggleReaction(m.id, e)} />
            </div>
          );
        })}
        <div ref={bottomRef} />
      </main>

      {me && them && (
        <Composer
          placeholder={`Message ${handleOf(them)}`}
          meter={meter.node}
          value={text} onChange={setText} onSend={send}
          onTyping={on => presence.current?.track({ user_id: me.id, typing: on })}
          onVoice={url => insert("", "voice", { audio_url: url })}
          onMedia={(url, kind, name) => insert(kind === "document" ? JSON.stringify({ url, name: name ?? "Document" }) : url, kind)}
          onPoll={(q, o) => insert(JSON.stringify({ question: q, options: o }), "poll")}
          onEvent={e => insert(JSON.stringify(e), "event")}
          quote={editing ? { label: "Editing message", text: editing.content } : replyTo ? { label: `Replying to ${replyTo.sender_id === me.id ? "yourself" : handleOf(them)}`, text: preview(replyTo) } : null}
          onClearQuote={() => { if (editing) setText(""); setEditing(null); setReplyTo(null); }}
        />
      )}

      {actionFor && me && (
        <MessageActions open onClose={() => setActionFor(null)}
          canCopy={actionFor.type === "text"}
          canEdit={actionFor.sender_id === me.id && actionFor.type === "text" && !actionFor.id.startsWith("opt-")}
          canDelete={actionFor.sender_id === me.id && !actionFor.id.startsWith("opt-")}
          onReact={e => toggleReaction(actionFor.id, e)}
          onReply={() => { setEditing(null); setReplyTo(actionFor); }}
          onCopy={() => { navigator.clipboard?.writeText(actionFor.content); toast.show("Copied"); }}
          onEdit={() => { setReplyTo(null); setEditing(actionFor); setText(actionFor.content); }}
          onDelete={async () => { const id = actionFor.id; setMessages(p => p.filter(x => x.id !== id)); await sb.from("direct_messages").delete().eq("id", id); }}
        />
      )}

      <Sheet open={menu} onClose={() => setMenu(false)}>
        <div className="c-list">
          {them && <Link href={`/wallet/send?to=${encodeURIComponent(them.username || "")}`} className="c-item"><Banknote size={20} /><span className="title">Send money to {handleOf(them)}</span></Link>}
          {them && <Link href={`/u/${them.id}`} className="c-item"><Avatar name={them.username || them.full_name} size="sm" /><span className="title">View profile</span></Link>}
          <button type="button" className="c-item" onClick={clearChat} style={{ color: "var(--c-red)" }}><span className="title">Delete this chat</span></button>
        </div>
      </Sheet>
      {toast.node}
    </div>
  );
}
