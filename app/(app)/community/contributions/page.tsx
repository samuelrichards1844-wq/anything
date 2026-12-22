import Link from "next/link";
import { ChevronRight, Eye, Info, Users } from "lucide-react";
import { getMe } from "@/lib/data/me";
import { Empty, ProgressBar, SubHeader } from "@/components/ui";
import { NotReady } from "@/components/money/useMoney";
import { NewCollection, PayCollection } from "@/components/money/CollectionActions";
import { handle, naira, shortTime } from "@/lib/format";
import { isMissing, KIND_LABEL, tally, type Collection, type Withdrawal } from "@/lib/money/db";
import { RequestWithdrawal } from "./WithdrawalActions";

type Payment = { collection_id: string; user_id: string; amount: number; paid_at: string };
type Person = { id: string; full_name: string | null; username: string | null };

export default async function ContributionsPage() {
  const { supabase, me, community } = await getMe();
  if (!me) return null;
  if (!community) {
    return (
      <main className="c-screen">
        <SubHeader title="Community wallet" backHref="/community" />
        <Empty icon={<Users size={20} />} title="Join a community first" body="Dues, levies and projects are shared with your community."
          action={<Link href="/search?tab=communities" className="c-btn">Find your community</Link>} />
      </main>
    );
  }

  const [collRes, wdRes, membersRes] = await Promise.all([
    supabase.from("community_collections").select("*").eq("community_id", community.id).is("beneficiary_id", null)
      .order("created_at", { ascending: false }).limit(40),
    supabase.from("community_withdrawals").select("*").eq("community_id", community.id).order("created_at", { ascending: false }).limit(20),
    supabase.from("profiles").select("id,full_name,username").eq("community_id", community.id).limit(2000),
  ]);

  const header = (
    <SubHeader title="Community wallet" subtitle={community.name} backHref="/community"
      action={community.isAdmin && !isMissing(collRes.error) ? <NewCollection mode="community" compact /> : undefined} />
  );
  if (isMissing(collRes.error)) {
    return <main className="c-screen">{header}<NotReady what="The community wallet" />
      <Link href="/community/celebrations?view=contributions" className="c-card c-row" style={{ gap: 12 }}>
        <div className="c-grow"><div className="c-strong">Birthday contributions</div><div className="c-small">What you give and receive on birthdays</div></div>
        <ChevronRight size={18} />
      </Link></main>;
  }

  const collections = (collRes.data || []) as Collection[];
  const withdrawals = (wdRes.data || []) as Withdrawal[];
  const members = (membersRes.data || []) as Person[];
  const nameOf = (id: string | null) => { const p = members.find(m => m.id === id); return p ? handle(p) : "A member"; };
  const memberCount = Math.max(members.length, community.member_count || 0);

  const ids = collections.map(c => c.id);
  const { data: payData } = ids.length
    ? await supabase.from("collection_payments").select("collection_id,user_id,amount,paid_at").in("collection_id", ids)
        .order("paid_at", { ascending: false }).limit(2000)
    : { data: [] as Payment[] };
  const payments = (payData || []) as Payment[];
  const t = tally(payments, me.id);

  const today = new Date().toISOString().slice(0, 10);
  const isOpen = (c: Collection) => c.status === "open" && (!c.closes_on || c.closes_on >= today);
  const open = collections.filter(isOpen);
  const closed = collections.filter(c => !isOpen(c)).slice(0, 5);
  const pending = withdrawals.find(w => w.status === "open" && new Date(w.open_until) > new Date());
  let pendingVotes = 0, pendingMod = false, myVote: boolean | null = null;
  if (pending) {
    const { data: votes } = await supabase.from("community_withdrawal_votes").select("user_id,support,as_moderator").eq("withdrawal_id", pending.id);
    pendingVotes = (votes || []).filter(v => v.support && !v.as_moderator).length;
    pendingMod = (votes || []).some(v => v.support && v.as_moderator);
    const mine = (votes || []).find(v => v.user_id === me.id);
    myVote = mine ? !!mine.support : null;
  }

  // Wallet activity: money in from collections, money out by approved withdrawals.
  const titleOf = (id: string) => collections.find(c => c.id === id)?.title || "Collection";
  const activity = [
    ...payments.slice(0, 15).map(p => ({ at: p.paid_at, title: `${titleOf(p.collection_id)} · ${nameOf(p.user_id)}`, sub: shortTime(p.paid_at), amount: Number(p.amount) })),
    ...withdrawals.filter(w => w.status === "approved").map(w => ({
      at: w.decided_at || w.created_at, title: `Withdrawal · ${w.purpose}`, amount: -Number(w.amount),
      sub: `${shortTime(w.decided_at || w.created_at)} · approved by ${w.votes_needed} member${w.votes_needed === 1 ? "" : "s"} + moderator`,
    })),
  ].sort((a, b) => (b.at > a.at ? 1 : -1)).slice(0, 12);

  return (
    <main className="c-screen">
      {header}

      <section className="c-card dark">
        <div className="c-row" style={{ gap: 8, fontSize: 13, color: "var(--c-on-dark-2)" }}><Eye size={17} /> Community wallet · visible to all members</div>
        <div className="c-money" style={{ fontSize: 32, margin: "10px 0 6px" }}>{naira(community.wallet_balance)}</div>
        <div className="c-small" style={{ fontSize: 13 }}>
          Withdrawals need members at Reliable tier or above, plus a moderator, to support them.
        </div>
        {community.isAdmin && !pending && (
          <div style={{ marginTop: 16 }}><RequestWithdrawal balance={community.wallet_balance} /></div>
        )}
      </section>

      {pending && (
        <Link href={`/community/contributions/withdrawals/${pending.id}`} className="c-card cream">
          <div className="c-spread">
            <span className="c-eyebrow c-brown-text">Withdrawal request · {myVote === null ? "needs your vote" : myVote ? "you supported" : "you objected"}</span>
            <span className="c-strong c-brown-text">{pendingVotes} of {pending.votes_needed}</span>
          </div>
          <div className="c-strong" style={{ fontSize: 16, margin: "6px 0 2px" }}>{naira(pending.amount)} · {pending.purpose}</div>
          <div className="c-small">Requested by {nameOf(pending.requested_by)} · {pendingMod ? "moderator signed" : "moderator not signed yet"}</div>
        </Link>
      )}

      <div className="c-section-label">Open collections</div>
      {open.length === 0 ? (
        <div className="c-card">
          <Empty title="Nothing to pay right now" body={community.isAdmin
            ? "Start a collection for dues, a levy, a project or anything your community needs."
            : "When your admins start a collection for dues, a levy or a project, it shows here."}
            action={community.isAdmin ? <NewCollection mode="community" /> : undefined} />
        </div>
      ) : open.map(c => {
        const raised = t.total[c.id] || 0;
        const mine = t.mine[c.id] || 0;
        const owed = c.amount ? Math.max(0, c.amount - mine) : null;
        const paidCount = t.payerCount(c.id);
        const pct = c.target ? (raised / c.target) * 100 : c.amount ? (paidCount / Math.max(1, memberCount)) * 100 : 0;
        return (
          <article key={c.id} className="c-card">
            <Link href={`/community/contributions/${c.id}`} style={{ display: "block" }}>
              <div className="c-spread" style={{ alignItems: "flex-start" }}>
                <div className="c-h3" style={{ fontSize: 16 }}>{c.title}</div>
                {c.amount
                  ? owed === 0 ? <span className="c-pill">You paid</span>
                    : mine > 0 ? <span className="c-pill cream">You owe {naira(owed || 0)}</span>
                    : <span className="c-pill cream">{naira(c.amount)} due</span>
                  : mine > 0 ? <span className="c-pill">You gave {naira(mine)}</span> : <span className="c-pill grey">{KIND_LABEL[c.kind]}</span>}
              </div>
              <div className="c-small" style={{ margin: "2px 0 12px" }}>
                {c.amount ? `${naira(c.amount)} each · ${c.allow_partial ? "part payments allowed" : "full payment only"}` : "Any amount"}
              </div>
              {(c.target || c.amount) && <ProgressBar pct={pct} />}
              <div className="c-spread c-small" style={{ marginTop: 8 }}>
                <span>{c.target ? `${naira(raised)} of ${naira(c.target)}` : c.amount ? `${paidCount} of ${memberCount} members paid` : `${naira(raised)} from ${paidCount} member${paidCount === 1 ? "" : "s"}`}</span>
                {c.closes_on && <span>Closes {new Date(c.closes_on).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>}
              </div>
            </Link>
            {(owed === null || owed > 0) && (
              <div style={{ marginTop: 14 }}>
                <PayCollection id={c.id} title={c.title} owed={owed} allowPartial={c.allow_partial} open={c.amount === null}
                  walletBalance={me.wallet_balance}
                  label={owed === null ? "Give" : mine > 0 ? `Pay the rest · ${naira(owed)}` : c.allow_partial ? "Pay" : `Pay ${naira(owed)}`} />
              </div>
            )}
          </article>
        );
      })}

      <div className="c-section-label">Wallet activity</div>
      <section className="c-list">
        {activity.length === 0
          ? <div className="c-item"><div className="c-grow c-small">Payments and withdrawals show here for everyone to see.</div></div>
          : activity.map((a, i) => (
            <div key={i} className="c-item">
              <div className="c-grow"><div className="title c-ellipsis">{a.title}</div><div className="sub">{a.sub}</div></div>
              <div className={`c-strong ${a.amount >= 0 ? "c-green-text" : ""}`}>{a.amount >= 0 ? "+" : "−"}{naira(Math.abs(a.amount))}</div>
            </div>
          ))}
      </section>

      {closed.length > 0 && (
        <>
          <div className="c-section-label">Closed</div>
          <nav className="c-list">
            {closed.map(c => (
              <Link key={c.id} href={`/community/contributions/${c.id}`} className="c-item">
                <div className="c-grow"><div className="title">{c.title}</div><div className="sub">{naira(t.total[c.id] || 0)} raised</div></div>
                <ChevronRight size={18} color="var(--c-text-3)" />
              </Link>
            ))}
          </nav>
        </>
      )}

      <Link href="/community/celebrations?view=contributions" className="c-card c-row" style={{ gap: 12 }}>
        <span className="c-icon-tile"><Info size={18} /></span>
        <div className="c-grow"><div className="c-strong">Looking for birthday contributions?</div><div className="c-small">They live on the Birthdays page now</div></div>
        <ChevronRight size={18} />
      </Link>
    </main>
  );
}
