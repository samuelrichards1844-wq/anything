"use client";

// Announcements → Posts (screen 34, backend migration 021): pinned first, seen / attending / comment
// counts, "I'll attend" on events, comments for everyone, posting for admins and moderators.
import { useCallback, useEffect, useRef, useState } from "react";
import { MoreVertical, Pin } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { callMoney } from "@/lib/money/db";
import { Avatar, Empty, Sheet, Skeleton, SubHeader, toneFor, useToast } from "@/components/ui";
import RoomTabs from "@/components/community/RoomTabs";

type Comment = { id: string; body: string; created_at: string; user_id: string; username: string | null; full_name: string | null; avatar_url: string | null };
type Post = {
  id: string; title: string; body: string; is_event: boolean; event_at: string | null; pinned: boolean; created_at: string;
  author: { id: string; username: string | null; full_name: string | null; avatar_url: string | null; staff: "admin" | "moderator" | null };
  mine: boolean; seen: number; attending: number; i_attend: boolean; comment_count: number; comments: Comment[];
};
type Feed = { can_post: boolean; posts: Post[] };

const who = (u: { username: string | null; full_name: string | null }) => `@${u.username ?? (u.full_name ?? "member").split(" ")[0].toLowerCase()}`;
function when(iso: string) {
  const d = new Date(iso), now = new Date();
  const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  if (d.toDateString() === now.toDateString()) return `Today, ${time}`;
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return `Yesterday, ${time}`;
  return `${d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}, ${time}`;
}

export default function AnnouncementPosts({ communityName, chatHref }: { communityName: string; chatHref: string | null }) {
  const toast = useToast();
  const [feed, setFeed] = useState<Feed | null>(null);
  const [composing, setComposing] = useState(false);
  const [menuFor, setMenuFor] = useState<Post | null>(null);
  const seenSent = useRef(new Set<string>());

  const load = useCallback(async () => {
    const r = await callMoney<Feed>(createClient(), "announcement_feed", { p_limit: 30 });
    if (!r.ok) { toast.show(r.error); setFeed({ can_post: false, posts: [] }); return; }
    setFeed({ can_post: r.can_post, posts: r.posts });
    const fresh = r.posts.map(p => p.id).filter(id => !seenSent.current.has(id));
    if (fresh.length) {
      fresh.forEach(id => seenSent.current.add(id));
      void createClient().rpc("announcement_seen", { p_posts: fresh });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void load();
    const sb = createClient();
    const ch = sb.channel("announcement-posts")
      .on("postgres_changes", { event: "*", schema: "public", table: "announcement_posts" }, () => { void load(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "announcement_comments" }, () => { void load(); })
      .subscribe();
    return () => { void sb.removeChannel(ch); };
  }, [load]);

  async function act(fn: string, args: Record<string, unknown>, ok?: string) {
    const r = await callMoney(createClient(), fn, args);
    if (!r.ok) { toast.show(r.error); return false; }
    if (ok) toast.show(ok);
    await load();
    return true;
  }

  return (
    <main className="c-screen no-nav">
      <SubHeader title="# Announcements" subtitle={communityName}
        action={feed?.can_post ? <button type="button" className="c-btn sm" onClick={() => setComposing(true)}>New post</button> : undefined} />
      {chatHref && <RoomTabs tabs={[{ label: "Posts", href: "/community/announcements", active: true }, { label: "Chat", href: chatHref }]} />}

      {!feed ? <><Skeleton h={220} /><Skeleton h={160} /></> : feed.posts.length === 0 ? (
        <div className="c-card"><Empty icon={<Pin size={20} />} title="No announcements yet"
          body={feed.can_post ? "Post meetings, levies and news for everyone in your community." : "Your community admin's posts will show here."} /></div>
      ) : feed.posts.map(p => (
        <PostCard key={p.id} p={p} canManage={feed.can_post} onMenu={() => setMenuFor(p)} act={act} />
      ))}

      <div className="c-tiny" style={{ textAlign: "center" }}>Only admins and moderators can post here. Everyone can comment.</div>

      <Composer open={composing} onClose={() => setComposing(false)}
        onPost={async (v) => { if (await act("announcement_post", v, "Posted")) setComposing(false); }} />

      <Sheet open={menuFor !== null} onClose={() => setMenuFor(null)}>
        {menuFor && (
          <div className="c-col">
            <div className="c-h3">{menuFor.title}</div>
            <button type="button" className="c-btn block outline" onClick={async () => {
              await act("announcement_manage", { p_post: menuFor.id, p_action: menuFor.pinned ? "unpin" : "pin" }, menuFor.pinned ? "Unpinned" : "Pinned");
              setMenuFor(null);
            }}>{menuFor.pinned ? "Unpin" : "Pin to the top"}</button>
            <button type="button" className="c-btn block outline" style={{ color: "var(--c-red)" }} onClick={async () => {
              await act("announcement_manage", { p_post: menuFor.id, p_action: "delete" }, "Post removed");
              setMenuFor(null);
            }}>Remove post</button>
          </div>
        )}
      </Sheet>
      {toast.node}
    </main>
  );
}

function PostCard({ p, canManage, onMenu, act }: {
  p: Post; canManage: boolean; onMenu: () => void;
  act: (fn: string, args: Record<string, unknown>, ok?: string) => Promise<boolean>;
}) {
  const [comment, setComment] = useState("");
  const [all, setAll] = useState<Comment[] | null>(null);
  const [busy, setBusy] = useState(false);
  const comments = all ?? p.comments;

  async function showAll() {
    const r = await callMoney<{ comments: Comment[] }>(createClient(), "announcement_comments_for", { p_post: p.id });
    if (r.ok) setAll(r.comments);
  }
  async function send() {
    if (!comment.trim()) return;
    setBusy(true);
    const ok = await act("announcement_comment", { p_post: p.id, p_body: comment.trim() });
    setBusy(false);
    if (ok) { setComment(""); if (all) void showAll(); }
  }

  return (
    <section className="c-card">
      <div className="c-row" style={{ gap: 10, alignItems: "flex-start" }}>
        <Avatar name={p.author.full_name} src={p.author.avatar_url} tone={p.author.staff === "admin" ? "dark" : toneFor(p.author.id)} />
        <div className="c-grow" style={{ minWidth: 0 }}>
          <div className="c-row" style={{ gap: 6 }}>
            <span className="c-strong">{who(p.author)}</span>
            {p.author.staff && <span className="c-pill" style={{ fontSize: 11 }}>{p.author.staff === "admin" ? "Admin" : "Moderator"}</span>}
          </div>
          <div className="c-tiny">{when(p.created_at)}{p.pinned ? " · pinned" : ""}</div>
        </div>
        {p.pinned && <Pin size={16} color="var(--c-green)" />}
        {canManage && <button type="button" className="c-icon-btn plain" aria-label="Post options" onClick={onMenu}><MoreVertical size={18} /></button>}
      </div>
      <div className="c-h3" style={{ marginTop: 12 }}>{p.title}</div>
      {p.is_event && p.event_at && (
        <div className="c-small c-green-text" style={{ marginTop: 2 }}>
          {new Date(p.event_at).toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })}
        </div>
      )}
      {p.body && <div style={{ marginTop: 6, fontSize: 15, lineHeight: 1.5, whiteSpace: "pre-wrap" }}>{p.body}</div>}
      <hr className="c-divider" style={{ margin: "14px 0 10px" }} />
      <div className="c-row c-small" style={{ gap: 14 }}>
        <span><b style={{ color: "var(--c-text)" }}>{p.seen}</b> seen</span>
        {p.is_event && <span><b style={{ color: "var(--c-text)" }}>{p.attending}</b> will attend</span>}
        <span><b style={{ color: "var(--c-text)" }}>{p.comment_count}</b> {p.comment_count === 1 ? "comment" : "comments"}</span>
      </div>
      {comments.length > 0 && (
        <div className="c-col" style={{ gap: 8, marginTop: 10 }}>
          {comments.map(c => (
            <div key={c.id} className="c-row" style={{ gap: 8, alignItems: "flex-start" }}>
              <Avatar size="sm" name={c.full_name} src={c.avatar_url} tone={toneFor(c.user_id)} />
              <div className="c-grow" style={{ background: "var(--c-bg)", borderRadius: 14, padding: "8px 12px", fontSize: 14 }}>
                <b>{who(c)}</b> {c.body}
              </div>
            </div>
          ))}
          {!all && p.comment_count > comments.length && (
            <button type="button" className="c-btn link" style={{ alignSelf: "flex-start", fontSize: 13.5 }} onClick={showAll}>
              See all {p.comment_count} comments
            </button>
          )}
        </div>
      )}
      <div className="c-row" style={{ gap: 8, marginTop: 12 }}>
        {p.is_event && (
          <button type="button" className={`c-btn ${p.i_attend ? "outline" : ""}`} style={{ flexShrink: 0 }}
            onClick={() => act("announcement_attend", { p_post: p.id, p_going: !p.i_attend }, p.i_attend ? "Marked as not going" : "See you there")}>
            {p.i_attend ? "Attending ✓" : "I'll attend"}
          </button>
        )}
        <input className="c-input c-grow" style={{ borderRadius: 999, height: 44 }} maxLength={500} value={comment}
          onChange={e => setComment(e.target.value)} placeholder="Write a comment"
          onKeyDown={e => { if (e.key === "Enter" && !busy) void send(); }} />
        {comment.trim() && <button type="button" className="c-btn sm" disabled={busy} onClick={send}>Send</button>}
      </div>
    </section>
  );
}

function Composer({ open, onClose, onPost }: {
  open: boolean; onClose: () => void; onPost: (v: Record<string, unknown>) => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [isEvent, setIsEvent] = useState(false);
  const [at, setAt] = useState("");
  const [pinned, setPinned] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setTitle(""); setBody(""); setIsEvent(false); setAt(""); setPinned(false); } }, [open]);
  return (
    <Sheet open={open} onClose={onClose}>
      <div className="c-h2" style={{ marginBottom: 12 }}>New announcement</div>
      <div className="c-col" style={{ gap: 12 }}>
        <div className="c-field"><label htmlFor="an-t">Title</label>
          <input id="an-t" className="c-input" maxLength={120} value={title} onChange={e => setTitle(e.target.value)} placeholder="End-of-year meeting: Saturday 4pm" /></div>
        <div className="c-field"><label htmlFor="an-b">Details</label>
          <textarea id="an-b" className="c-input" rows={4} maxLength={2000} value={body} onChange={e => setBody(e.target.value)} placeholder="Where, what to bring, what we'll decide" /></div>
        <label className="c-row" style={{ gap: 10, fontSize: 14 }}>
          <input type="checkbox" checked={isEvent} onChange={e => setIsEvent(e.target.checked)} style={{ width: 18, height: 18, accentColor: "var(--c-green)" }} />
          It&apos;s an event (members can say they&apos;ll attend)
        </label>
        {isEvent && (
          <div className="c-field"><label htmlFor="an-at">When</label>
            <input id="an-at" className="c-input" type="datetime-local" value={at} onChange={e => setAt(e.target.value)} /></div>
        )}
        <label className="c-row" style={{ gap: 10, fontSize: 14 }}>
          <input type="checkbox" checked={pinned} onChange={e => setPinned(e.target.checked)} style={{ width: 18, height: 18, accentColor: "var(--c-green)" }} />
          Pin to the top
        </label>
        <button type="button" className="c-btn block lg" disabled={busy || !title.trim()} onClick={async () => {
          setBusy(true);
          await onPost({ p_title: title.trim(), p_body: body.trim(), p_is_event: isEvent,
            p_event_at: isEvent && at ? new Date(at).toISOString() : null, p_pinned: pinned });
          setBusy(false);
        }}>{busy ? "Posting…" : "Post"}</button>
      </div>
    </Sheet>
  );
}
