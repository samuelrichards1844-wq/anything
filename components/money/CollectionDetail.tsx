import Link from "next/link";
import { notFound } from "next/navigation";
import { getMe } from "@/lib/data/me";
import { Avatar, ProgressBar, SubHeader } from "@/components/ui";
import { toneFor } from "@/lib/tone";
import { handle, naira, shortTime } from "@/lib/format";
import { isMissing, KIND_LABEL, type Collection } from "@/lib/money/db";
import { NotReady } from "./useMoney";
import { CloseCollection, PayCollection } from "./CollectionActions";
import RoomTabs from "@/components/community/RoomTabs";

type Payment = { id: string; user_id: string; amount: number; note: string | null; receipt_no: string; paid_at: string;
  payer: { full_name: string | null; username: string | null; avatar_url: string | null } | null };

/** One collection: progress, your part, and the open record of who paid. */
export default async function CollectionDetail({ id, backHref }: { id: string; backHref: string }) {
  const { supabase, me, community } = await getMe();
  if (!me) return null;

  const { data, error } = await supabase.from("community_collections").select("*").eq("id", id).maybeSingle();
  if (isMissing(error)) return <main className="c-screen"><SubHeader title="Collection" backHref={backHref} /><NotReady what="Collections" /></main>;
  if (!data) notFound();
  const c = data as Collection;

  const [payRes, benRes, membersRes, roomRes] = await Promise.all([
    supabase.from("collection_payments").select("id,user_id,amount,note,receipt_no,paid_at,payer:user_id(full_name,username,avatar_url)")
      .eq("collection_id", id).order("paid_at", { ascending: false }).limit(500),
    c.beneficiary_id
      ? supabase.from("profiles").select("id,full_name,username,avatar_url").eq("id", c.beneficiary_id).maybeSingle()
      : Promise.resolve({ data: null }),
    community?.isAdmin && c.amount
      ? supabase.from("profiles").select("id,full_name,username").eq("community_id", c.community_id).limit(2000)
      : Promise.resolve({ data: [] as { id: string; full_name: string | null; username: string | null }[] }),
    // A celebration has its own chat room (migration 006). Before that runs, there is none.
    c.beneficiary_id
      ? supabase.from("community_channels").select("id").eq("collection_id", id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const roomId = (roomRes.data as { id: string } | null)?.id;
  const payments = (payRes.data || []) as unknown as Payment[];
  const ben = benRes.data as { id: string; full_name: string | null; username: string | null; avatar_url: string | null } | null;
  const raised = payments.reduce((s, p) => s + Number(p.amount), 0);
  const mine = payments.filter(p => p.user_id === me.id).reduce((s, p) => s + Number(p.amount), 0);
  const owed = c.amount ? Math.max(0, c.amount - mine) : null;
  const payers = new Set(payments.map(p => p.user_id));
  const memberCount = Math.max(community?.member_count || 0, (membersRes.data || []).length);
  const unpaid = (membersRes.data || []).filter(m => !payers.has(m.id) && m.id !== c.beneficiary_id);
  const today = new Date().toISOString().slice(0, 10);
  const open = c.status === "open" && (!c.closes_on || c.closes_on >= today);
  const forMe = c.beneficiary_id === me.id;
  const person = ben ? handle(ben) : null;
  const pct = c.target ? (raised / c.target) * 100 : c.amount ? (payers.size / Math.max(1, memberCount)) * 100 : 0;

  return (
    <main className="c-screen">
      <SubHeader title={c.title} subtitle={`${KIND_LABEL[c.kind]} · ${open ? "open" : "closed"}`} backHref={backHref} />
      {roomId && (
        <RoomTabs tabs={[
          { label: "Celebration", href: `/community/celebrations/c/${id}`, active: true },
          { label: "Chat", href: `/community/room/${roomId}` },
        ]} />
      )}

      {ben && (
        <section className="c-card cream c-row" style={{ gap: 12 }}>
          <Avatar name={ben.username || ben.full_name} src={ben.avatar_url} size="lg" tone="warm" />
          <div className="c-grow">
            <div className="c-strong" style={{ fontSize: 16 }}>{forMe ? "Your community is celebrating you" : `Celebrating ${person}`}</div>
            <div className="c-small">Gifts go straight to {forMe ? "your" : `${person}'s`} wallet</div>
          </div>
        </section>
      )}

      <section className="c-card">
        {c.description && <p style={{ margin: "0 0 12px", fontSize: 14.5 }}>{c.description}</p>}
        <div className="c-grid2">
          <div><div className="c-label">{ben ? "Gifts so far" : "Raised"}</div><div className="c-money" style={{ fontSize: 22 }}>{naira(raised)}</div></div>
          <div><div className="c-label">{c.amount ? "Each member" : "Give"}</div><div className="c-strong" style={{ fontSize: 16 }}>{c.amount ? naira(c.amount) : "Any amount"}</div></div>
        </div>
        {(c.target || c.amount) && <div style={{ marginTop: 14 }}><ProgressBar pct={pct} /></div>}
        <div className="c-spread c-small" style={{ marginTop: 8 }}>
          <span>{c.target ? `${naira(raised)} of ${naira(c.target)}` : `${payers.size} of ${memberCount} members`}</span>
          {c.closes_on && <span>Closes {new Date(c.closes_on).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>}
        </div>
        {open && !forMe && (owed === null || owed > 0) && (
          <div style={{ marginTop: 16 }}>
            <PayCollection id={c.id} title={c.title} owed={owed} allowPartial={c.allow_partial} open={c.amount === null}
              person={person} walletBalance={me.wallet_balance}
              label={person ? "Send a gift" : owed === null ? "Give" : mine > 0 ? `Pay the rest · ${naira(owed)}` : undefined} />
          </div>
        )}
        {mine > 0 && <div className="c-small c-green-text" style={{ marginTop: 10 }}>You {ben ? "gave" : "paid"} {naira(mine)}{owed === 0 ? " · all paid" : ""}</div>}
      </section>

      <div className="c-section-label">{ben ? "Gifts" : "Who paid"} · {payments.length}</div>
      <section className="c-list">
        {payments.length === 0 && <div className="c-item"><div className="c-small">No payments yet. Every payment shows here with its receipt number.</div></div>}
        {payments.map(p => (
          <div key={p.id} className="c-item" style={{ alignItems: "flex-start" }}>
            <Avatar name={p.payer?.username || p.payer?.full_name} src={p.payer?.avatar_url} size="sm" tone={toneFor(p.user_id)} />
            <div className="c-grow">
              <div className="title">{p.payer ? handle(p.payer) : "Member"}{p.user_id === me.id ? " (you)" : ""}</div>
              {p.note && <div style={{ fontSize: 14, margin: "2px 0" }}>&ldquo;{p.note}&rdquo;</div>}
              <div className="sub">{shortTime(p.paid_at)} · {p.receipt_no}</div>
            </div>
            <div className="c-strong c-green-text">{naira(Number(p.amount))}</div>
          </div>
        ))}
      </section>

      {community?.isAdmin && unpaid.length > 0 && open && (
        <details className="c-card">
          <summary className="c-strong" style={{ cursor: "pointer" }}>Not paid yet · {unpaid.length} (only admins see this)</summary>
          <div style={{ marginTop: 10 }}>
            {unpaid.slice(0, 200).map(m => (
              <Link key={m.id} href={`/u/${m.id}`} className="c-small" style={{ display: "block", padding: "6px 0" }}>{handle(m)}</Link>
            ))}
          </div>
        </details>
      )}

      {community?.isAdmin && open && <CloseCollection id={c.id} />}
    </main>
  );
}
