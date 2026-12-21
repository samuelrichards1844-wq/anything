"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { MessageSquareText, Pencil, Search } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Avatar, Empty, Sheet, SubHeader, toneFor } from "@/components/ui";
import { shortTime } from "@/lib/format";

type DM = { id: string; sender_id: string; receiver_id: string; content: string; type: string; is_read: boolean; created_at: string };
type Person = { id: string; full_name: string; username: string | null; avatar_url: string | null };
type Convo = { person: Person; last: DM; unread: number };

function previewOf(m: DM, mine: boolean): string {
  const you = mine ? "You: " : "";
  switch (m.type) {
    case "voice": return `${you}Voice note`;
    case "image": return `${you}Photo`;
    case "document": return `${you}Document`;
    case "poll": return `${you}Poll`;
    case "event": return `${you}Event`;
    case "gift": return mine ? "You sent a gift" : "Sent you a gift";
    default: return `${you}${m.content}`;
  }
}

export default function ChatsPage() {
  const sb = useMemo(() => createClient(), []);
  const router = useRouter();
  const [meId, setMeId] = useState<string | null>(null);
  const [convos, setConvos] = useState<Convo[] | null>(null);
  const [q, setQ] = useState("");
  const [newOpen, setNewOpen] = useState(false);

  async function load(uid: string) {
    const { data } = await sb.from("direct_messages").select("id,sender_id,receiver_id,content,type,is_read,created_at")
      .or(`sender_id.eq.${uid},receiver_id.eq.${uid}`).order("created_at", { ascending: false }).limit(500);
    const msgs = (data || []) as DM[];
    const map = new Map<string, { last: DM; unread: number }>();
    for (const m of msgs) {
      const other = m.sender_id === uid ? m.receiver_id : m.sender_id;
      const cur = map.get(other);
      if (!cur) map.set(other, { last: m, unread: 0 });
      const entry = map.get(other)!;
      if (m.receiver_id === uid && !m.is_read) entry.unread++;
    }
    const ids = [...map.keys()];
    const { data: people } = ids.length
      ? await sb.from("profiles").select("id,full_name,username,avatar_url").in("id", ids)
      : { data: [] as Person[] };
    const byId = Object.fromEntries((people || []).map(p => [p.id, p as Person]));
    setConvos(ids.filter(id => byId[id]).map(id => ({ person: byId[id], ...map.get(id)! })));
  }

  useEffect(() => {
    let sub: ReturnType<typeof sb.channel> | null = null;
    (async () => {
      const { data: { user } } = await sb.auth.getUser();
      if (!user) return;
      setMeId(user.id);
      await load(user.id);
      sub = sb.channel(`dm-list-${user.id}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "direct_messages" }, payload => {
          const m = (payload.new || payload.old) as DM;
          if (m && (m.sender_id === user.id || m.receiver_id === user.id)) load(user.id);
        })
        .subscribe();
    })();
    return () => { sub?.unsubscribe(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sb]);

  const unreadTotal = (convos || []).reduce((s, c) => s + c.unread, 0);
  const list = (convos || []).filter(c => `${c.person.username ?? ""} ${c.person.full_name}`.toLowerCase().includes(q.trim().toLowerCase().replace(/^@/, "")));

  return (
    <main className="c-screen no-nav">
      <SubHeader title="Personal chats" subtitle={unreadTotal ? `${unreadTotal} unread` : "All caught up"}
        action={<button type="button" className="c-icon-btn" style={{ background: "var(--c-green)", color: "#fff" }} onClick={() => setNewOpen(true)} aria-label="New chat"><Pencil size={18} /></button>} />

      <div className="c-search"><Search size={18} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search by username" /></div>

      {convos === null ? (
        <div className="c-col">{[0, 1, 2, 3].map(i => <div key={i} className="c-skel" style={{ height: 60 }} />)}</div>
      ) : list.length === 0 ? (
        <div className="c-card">
          <Empty icon={<MessageSquareText size={22} />} title={q ? "No chats match" : "No chats yet"}
            body="Message anyone on Celeray by their username. Loan chats also show here."
            action={<button type="button" className="c-btn" onClick={() => setNewOpen(true)}>Start a chat</button>} />
        </div>
      ) : (
        <nav className="c-list">
          {list.map(c => (
            <Link key={c.person.id} href={`/chats/${c.person.id}`} className="c-item">
              <Avatar name={c.person.username || c.person.full_name} src={c.person.avatar_url} tone={toneFor(c.person.id)} />
              <div className="c-grow">
                <div className="title">{c.person.username ? `@${c.person.username}` : c.person.full_name}</div>
                <div className="sub c-ellipsis" style={c.unread ? { color: "var(--c-text)", fontWeight: 600 } : undefined}>
                  {previewOf(c.last, c.last.sender_id === meId)}
                </div>
              </div>
              <div className="meta">
                <span>{shortTime(c.last.created_at)}</span>
                {c.unread > 0 && <span className="c-count">{c.unread}</span>}
              </div>
            </Link>
          ))}
        </nav>
      )}

      <p className="c-small" style={{ textAlign: "center" }}>Chats are one-to-one. You can message anyone on Celeray by username.</p>

      <NewChatSheet open={newOpen} onClose={() => setNewOpen(false)} onPick={id => router.push(`/chats/${id}`)} />
    </main>
  );
}

function NewChatSheet({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (id: string) => void }) {
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function find() {
    const u = name.trim().replace(/^@/, "");
    if (!u) return;
    setBusy(true); setErr("");
    const r = await fetch(`/api/search/user?username=${encodeURIComponent(u)}`);
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok || !j?.profile?.id) { setErr(j?.error || `No one found with @${u}`); return; }
    onPick(j.profile.id);
  }
  return (
    <Sheet open={open} onClose={onClose}>
      <div className="c-h3">New chat</div>
      <div className="c-field">
        <label htmlFor="nc">Username</label>
        <div className="c-input-wrap"><span className="prefix">@</span>
          <input id="nc" className="c-input" value={name} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === "Enter" && find()} autoFocus />
        </div>
        {err && <span className="c-hint err">{err}</span>}
      </div>
      <button type="button" className="c-btn block" onClick={find} disabled={busy || !name.trim()}>{busy ? "Finding…" : "Start chat"}</button>
    </Sheet>
  );
}
