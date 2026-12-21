"use client";

// Message content blocks shared by room chat and personal chats.

import { useEffect, useRef, useState } from "react";
import { CalendarDays, FileText, MapPin, Pause, PartyPopper, Play } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

/* ── Voice note ─────────────────────────────────────────────────── */
export function VoicePlayer({ url, mine }: { url: string; mine: boolean }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [dur, setDur] = useState(0);
  const [rate, setRate] = useState(1);

  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const bars = [6, 12, 18, 9, 14, 20, 11, 16, 8, 18, 12, 6, 15, 10, 19, 7, 13, 17];
  const pct = dur ? pos / dur : 0;

  function toggle() {
    const a = ref.current;
    if (!a) return;
    if (playing) { a.pause(); } else { a.playbackRate = rate; a.play().catch(() => {}); }
  }

  return (
    <div className="c-row" style={{ gap: 10, minWidth: 200 }}>
      <audio ref={ref} src={url} preload="metadata"
        onLoadedMetadata={e => setDur(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
        onTimeUpdate={e => setPos(e.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onEnded={() => { setPlaying(false); setPos(0); }} />
      <button type="button" onClick={toggle} aria-label={playing ? "Pause" : "Play"}
        style={{
          width: 38, height: 38, borderRadius: "50%", flexShrink: 0,
          display: "flex", alignItems: "center", justifyContent: "center",
          background: mine ? "#fff" : "var(--c-green)", color: mine ? "var(--c-green)" : "#fff",
        }}>
        {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" style={{ marginLeft: 2 }} />}
      </button>
      <div style={{ display: "flex", alignItems: "center", gap: 2, flex: 1, height: 22 }}
        onClick={e => {
          const a = ref.current; if (!a || !dur) return;
          const r = e.currentTarget.getBoundingClientRect();
          a.currentTime = ((e.clientX - r.left) / r.width) * dur;
        }}>
        {bars.map((h, i) => (
          <span key={i} style={{
            width: 3, height: h, borderRadius: 2,
            background: i / bars.length <= pct
              ? (mine ? "#fff" : "var(--c-green)")
              : (mine ? "rgba(255,255,255,.45)" : "#B8C2BC"),
          }} />
        ))}
      </div>
      <button type="button" className="c-tiny" style={{ color: "inherit", opacity: .8, minWidth: 30 }}
        onClick={() => { const n = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1; setRate(n); if (ref.current) ref.current.playbackRate = n; }}>
        {playing || pos > 0 ? fmt(pos) : fmt(dur)}{rate !== 1 ? ` ${rate}×` : ""}
      </button>
    </div>
  );
}

/* ── Poll ───────────────────────────────────────────────────────── */
export function PollCard({ messageId, content, meId }: { messageId: string; content: string; meId: string }) {
  const [votes, setVotes] = useState<{ user_id: string; option_index: number }[]>([]);
  let poll: { question: string; options: string[] } = { question: "", options: [] };
  try { poll = JSON.parse(content); } catch {}
  const sb = createClient();
  const real = !messageId.startsWith("opt-");

  useEffect(() => {
    if (!real) return;
    sb.from("poll_votes").select("user_id, option_index").eq("message_id", messageId)
      .then(({ data }) => setVotes(data || []));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messageId]);

  const mine = votes.find(v => v.user_id === meId)?.option_index ?? null;
  const total = votes.length;

  async function vote(i: number) {
    if (!real) return;
    if (mine === i) {
      setVotes(v => v.filter(x => x.user_id !== meId));
      await sb.from("poll_votes").delete().eq("message_id", messageId).eq("user_id", meId);
    } else {
      setVotes(v => [...v.filter(x => x.user_id !== meId), { user_id: meId, option_index: i }]);
      await sb.from("poll_votes").upsert({ message_id: messageId, user_id: meId, option_index: i }, { onConflict: "message_id,user_id" });
    }
  }

  return (
    <div style={{ minWidth: 230 }}>
      <div className="c-strong" style={{ fontSize: 15, marginBottom: 8 }}>Poll: {poll.question}</div>
      <div className="c-col" style={{ gap: 6 }}>
        {poll.options.map((o, i) => {
          const n = votes.filter(v => v.option_index === i).length;
          const p = total ? Math.round((n / total) * 100) : 0;
          return (
            <button key={i} type="button" onClick={() => vote(i)}
              style={{
                position: "relative", overflow: "hidden", borderRadius: 10, padding: "9px 12px",
                background: "#F0F1EC", textAlign: "left", display: "flex", justifyContent: "space-between",
                outline: mine === i ? "2px solid var(--c-green)" : "none", color: "var(--c-text)",
              }}>
              <span style={{ position: "absolute", inset: 0, width: `${p}%`, background: i === 0 ? "var(--c-mint-strong)" : "#DCDED8" }} />
              <span style={{ position: "relative" }}>{o}</span>
              <span style={{ position: "relative", fontWeight: 700 }}>{total ? `${p}%` : ""}</span>
            </button>
          );
        })}
      </div>
      <div className="c-tiny" style={{ marginTop: 6 }}>{total} vote{total === 1 ? "" : "s"}{mine !== null ? " · tap again to remove yours" : ""}</div>
    </div>
  );
}

/* ── Event ──────────────────────────────────────────────────────── */
export function EventCard({ content }: { content: string }) {
  let e: { title?: string; date?: string; time?: string; location?: string; description?: string } = {};
  try { e = JSON.parse(content); } catch {}
  const when = [e.date && new Date(e.date).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }), e.time].filter(Boolean).join(" · ");
  return (
    <div style={{ minWidth: 220 }}>
      <div className="c-eyebrow" style={{ color: "var(--c-green)" }}>Event</div>
      <div className="c-strong" style={{ fontSize: 15, margin: "2px 0 6px" }}>{e.title}</div>
      {when && <div className="c-row c-small" style={{ gap: 6 }}><CalendarDays size={14} />{when}</div>}
      {e.location && <div className="c-row c-small" style={{ gap: 6, marginTop: 2 }}><MapPin size={14} />{e.location}</div>}
      {e.description && <div style={{ marginTop: 6, fontSize: 14 }}>{e.description}</div>}
    </div>
  );
}

/* ── Photo / document ───────────────────────────────────────────── */
export function ImageContent({ url }: { url: string }) {
  return (
    <a href={url} target="_blank" rel="noreferrer" style={{ display: "block", margin: "-4px -8px 4px" }}>
      <img src={url} alt="Shared photo" style={{ width: "100%", maxWidth: 280, borderRadius: 12, display: "block" }} />
    </a>
  );
}

export function DocumentContent({ content, mine }: { content: string; mine: boolean }) {
  let d: { url?: string; name?: string } = {};
  try { d = JSON.parse(content); } catch { d = { url: content, name: "Document" }; }
  return (
    <a href={d.url} target="_blank" rel="noreferrer" className="c-row"
      style={{ gap: 10, padding: "6px 4px", color: "inherit" }}>
      <span className="c-icon-tile sm" style={mine ? { background: "rgba(255,255,255,.2)", color: "#fff" } : undefined}><FileText size={18} /></span>
      <span className="c-strong c-ellipsis" style={{ maxWidth: 200 }}>{d.name || "Document"}</span>
    </a>
  );
}

/* ── System cards (birthday contributions, payouts) ─────────────── */
export function SystemCard({ type, content }: { type: string; content: string }) {
  let d: { contributor_name?: string; recipient_name?: string; amount?: string } = {};
  try { d = JSON.parse(content); } catch {}
  const first = (n?: string) => (n || "").split(" ")[0] || "someone";
  const text = type === "birthday_payout_unlocked"
    ? `${first(d.recipient_name)}'s birthday payout of ${d.amount ?? ""} is unlocked`
    : `${first(d.contributor_name)} contributed ${d.amount ? d.amount + " " : ""}to ${first(d.recipient_name)}'s birthday`;
  return (
    <div className="c-row" style={{ alignSelf: "center", gap: 8, background: "var(--c-cream)", color: "var(--c-brown)", padding: "7px 14px", borderRadius: 999, fontSize: 13, fontWeight: 600, maxWidth: "92%" }}>
      <PartyPopper size={15} /> {text}
    </div>
  );
}

export const SYSTEM_TYPES = new Set(["birthday_contribution", "birthday_payout_unlocked"]);

/* ── Reactions ──────────────────────────────────────────────────── */
export type Reactions = Record<string, { count: number; mine: boolean }>;
export const QUICK_REACTIONS = ["\u2764\uFE0F", "\uD83D\uDE02", "\uD83D\uDC4F", "\uD83D\uDE4F", "\uD83D\uDD25", "\uD83D\uDE2E"];

export function ReactionRow({ reactions, onToggle, mine }: {
  reactions?: Reactions; onToggle: (emoji: string) => void; mine: boolean;
}) {
  const list = Object.entries(reactions || {}).filter(([, v]) => v.count > 0);
  if (!list.length) return null;
  return (
    <div style={{ display: "flex", gap: 4, flexWrap: "wrap", alignSelf: mine ? "flex-end" : "flex-start", marginTop: -6, padding: "0 8px" }}>
      {list.map(([e, v]) => (
        <button key={e} type="button" onClick={() => onToggle(e)}
          style={{
            background: "#fff", borderRadius: 999, padding: "2px 8px", fontSize: 13, fontWeight: 600,
            boxShadow: "0 1px 2px rgba(0,0,0,.1)", border: v.mine ? "1.5px solid var(--c-green)" : "1.5px solid transparent",
          }}>
          {e} {v.count}
        </button>
      ))}
    </div>
  );
}

/** "Today", "Yesterday", "Mon 15 Dec" day separators. */
export function dayLabel(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return "Today";
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

export function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}
