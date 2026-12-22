import Link from "next/link";
import { CalendarClock, ChevronRight, Repeat } from "lucide-react";
import { getMe } from "@/lib/data/me";
import { Avatar, Empty, SubHeader } from "@/components/ui";
import { toneFor } from "@/lib/tone";
import { dateTile, handle, naira } from "@/lib/format";

type Row = {
  id: string; amount: number; due_date: string; paid_at: string | null; status: string; recipient_id: string;
  recipient: { full_name: string | null; username: string | null; avatar_url: string | null } | null;
};

export default async function ContributionsPage() {
  const { supabase, me, community } = await getMe();
  if (!me) return null;
  if (!community) {
    return (
      <main className="c-screen">
        <SubHeader title="Birthday contributions" backHref="/community/celebrations" />
        <Empty title="Join a community first" body="Contributions are shared with your community."
          action={<Link href="/search?tab=communities" className="c-btn">Find your community</Link>} />
      </main>
    );
  }

  const year = new Date().getFullYear();
  const today = new Date().toISOString().slice(0, 10);
  const sel = "id,amount,due_date,paid_at,status,recipient_id,recipient:recipient_id(full_name,username,avatar_url)";
  const [dueRes, missedRes, paidRes, poolRes, prefRes] = await Promise.all([
    supabase.from("scheduled_contributions").select(sel).eq("contributor_id", me.id).eq("status", "pending")
      .order("due_date", { ascending: true }).limit(20),
    supabase.from("scheduled_contributions").select(sel).eq("contributor_id", me.id).eq("status", "defaulted")
      .gte("due_date", `${year}-01-01`).order("due_date", { ascending: false }).limit(10),
    supabase.from("scheduled_contributions").select(sel).eq("contributor_id", me.id).eq("status", "paid")
      .order("paid_at", { ascending: false }).limit(15),
    supabase.from("scheduled_contributions").select("amount").eq("community_id", community.id).eq("status", "paid").gte("paid_at", `${year}-01-01`),
    supabase.from("profiles").select("automate_contributions,contribution_amount").eq("id", me.id).single(),
  ]);
  const due = (dueRes.data || []) as unknown as Row[];
  const missed = (missedRes.data || []) as unknown as Row[];
  const paid = (paidRes.data || []) as unknown as Row[];
  const pool = (poolRes.data || []).reduce((s, r) => s + Number(r.amount || 0), 0);
  const givenThisYear = paid.filter(p => (p.paid_at || "") >= `${year}-01-01`).reduce((s, r) => s + Number(r.amount || 0), 0);
  const dueTotal = due.reduce((s, r) => s + Number(r.amount || 0), 0);
  const auto = !!prefRes.data?.automate_contributions;

  const item = (r: Row, right: React.ReactNode, sub: string) => {
    const t = dateTile(r.due_date);
    return (
      <Link key={r.id} href={`/community/celebrations/${r.recipient_id}#gift`} className="c-item">
        <div style={{ width: 38, textAlign: "center", flexShrink: 0 }}>
          <div className="c-h3" style={{ fontSize: 18 }}>{t.day}</div><div className="c-tiny">{t.month}</div>
        </div>
        <Avatar size="sm" name={r.recipient?.full_name} src={r.recipient?.avatar_url} tone={toneFor(r.recipient_id)} />
        <div className="c-grow">
          <div className="title c-ellipsis">{handle(r.recipient)}</div>
          <div className="sub">{sub}</div>
        </div>
        {right}
      </Link>
    );
  };

  return (
    <main className="c-screen">
      <SubHeader title="Birthday contributions" subtitle={community.name} backHref="/community/celebrations" />

      <section className="c-card green">
        <div className="c-small">Birthday pool this year · visible to all members</div>
        <div className="c-display" style={{ fontSize: 32, color: "#fff" }}>{naira(pool)}</div>
        <div className="c-row c-small" style={{ gap: 16, marginTop: 6 }}>
          <span>You gave {naira(givenThisYear)}</span>
          {dueTotal > 0 && <span>{naira(dueTotal)} due from you</span>}
        </div>
      </section>

      <Link href="/settings" className="c-card c-row" style={{ gap: 12 }}>
        <span className="c-icon-tile"><Repeat size={18} /></span>
        <div className="c-grow">
          <div className="c-h3">Auto-contribute {auto ? "is on" : "is off"}</div>
          <div className="c-small">{auto
            ? `We pay ${prefRes.data?.contribution_amount ? naira(Number(prefRes.data.contribution_amount)) : "the community amount"} from your wallet on each birthday.`
            : "Turn it on so you never miss a birthday."}</div>
        </div>
        <ChevronRight size={18} />
      </Link>

      {missed.length > 0 && <>
        <div className="c-section-label">Missed this year</div>
        <section className="c-list">
          {missed.map(r => item(r, <span className="c-pill red">Pay now</span>, `Missed · ${naira(Number(r.amount))}`))}
        </section>
      </>}

      <div className="c-section-label">Coming up</div>
      {due.length === 0 ? (
        <div className="c-card c-row c-small" style={{ gap: 10 }}><CalendarClock size={18} color="var(--c-green)" /> Nothing due right now.</div>
      ) : (
        <section className="c-list">
          {due.map(r => item(r, <b>{naira(Number(r.amount))}</b>, r.due_date <= today ? "Due today" : `Due ${new Date(r.due_date).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`))}
        </section>
      )}

      {paid.length > 0 && <>
        <div className="c-section-label">Paid</div>
        <section className="c-list">
          {paid.map(r => item(r, <span className="c-green-text">{naira(Number(r.amount))}</span>,
            `Paid ${r.paid_at ? new Date(r.paid_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : ""}`))}
        </section>
      </>}
    </main>
  );
}
