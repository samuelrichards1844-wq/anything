import { notFound } from "next/navigation";
import { getMe } from "@/lib/data/me";
import { Avatar, SubHeader } from "@/components/ui";
import { toneFor } from "@/lib/tone";
import { NotReady } from "@/components/money/useMoney";
import { handle, naira } from "@/lib/format";
import { isMissing, type Withdrawal } from "@/lib/money/db";
import { asTier, tierName } from "@/lib/money/tiers";
import { VoteBar } from "../../WithdrawalActions";

const RANK: Record<string, number> = { contributor: 1, reliable: 2, champion: 3, odogwu: 4, legend: 5 };

export default async function WithdrawalPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, me, community } = await getMe();
  if (!me) return null;

  const { data, error } = await supabase.from("community_withdrawals").select("*").eq("id", id).maybeSingle();
  if (isMissing(error)) return <main className="c-screen"><SubHeader title="Withdrawal request" backHref="/community/contributions" /><NotReady what="The community wallet" /></main>;
  if (!data) notFound();
  const w = data as Withdrawal;

  const { data: votes } = await supabase.from("community_withdrawal_votes")
    .select("user_id,support,as_moderator,created_at,voter:user_id(full_name,username,role,avatar_url)").eq("withdrawal_id", id)
    .order("created_at");
  type Vote = { user_id: string; support: boolean; as_moderator: boolean; voter: { full_name: string | null; username: string | null; role: string | null; avatar_url: string | null } | null };
  const list = (votes || []) as unknown as Vote[];
  const memberYes = list.filter(v => v.support && !v.as_moderator).length;
  const modYes = list.filter(v => v.support && v.as_moderator).length;
  const objections = list.filter(v => !v.support);
  const mine = list.find(v => v.user_id === me.id);

  const { data: requester } = w.requested_by
    ? await supabase.from("profiles").select("full_name,username").eq("id", w.requested_by).maybeSingle()
    : { data: null };

  const open = w.status === "open" && new Date(w.open_until) > new Date();
  const isRequester = w.requested_by === me.id;
  const isMod = !!community && community.mod_id === me.id;
  const reliable = (RANK[asTier(me.role)] || 0) >= 2;
  const canVote = open && !isRequester && (isMod || reliable || me.is_admin);
  const why = !open ? "Voting has closed."
    : isMod || (me.is_admin && !isMod) ? "You can sign as moderator."
    : reliable ? `You can vote: you're at ${tierName(asTier(me.role))} tier.`
    : "Voting needs Reliable tier or above. You can still see every vote.";

  const statusPill = {
    open: open ? <span className="c-pill cream">Open until {new Date(w.open_until).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span> : <span className="c-pill grey">Closed</span>,
    approved: <span className="c-pill">Approved</span>,
    rejected: <span className="c-pill red">Rejected</span>,
    expired: <span className="c-pill grey">Expired</span>,
    cancelled: <span className="c-pill grey">Cancelled</span>,
  }[w.status];

  return (
    <main className="c-screen" style={{ paddingBottom: open ? 120 : undefined }}>
      <SubHeader title="Withdrawal request" backHref="/community/contributions" action={statusPill} />

      <section className="c-card">
        <div className="c-label">From the community wallet</div>
        <div className="c-money" style={{ fontSize: 30, margin: "4px 0 8px" }}>{naira(w.amount)}</div>
        <div className="c-strong" style={{ fontSize: 16 }}>{w.purpose}</div>
        <div className="c-small" style={{ marginTop: 2 }}>
          Requested by {requester ? handle(requester) : "an admin"} (admin) · {new Date(w.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
        </div>
        {w.payee && <div className="c-small" style={{ marginTop: 10 }}>Paid to: {w.payee}</div>}
      </section>

      <section className="c-card">
        <div className="c-h3" style={{ marginBottom: 12 }}>Approvals</div>
        <div className="c-grid2">
          <div className="c-card tight" style={{ background: "var(--c-bg)" }}>
            <div className="c-small">Members, Reliable tier or above</div>
            <div className="c-money" style={{ fontSize: 24 }}>{memberYes} of {w.votes_needed}</div>
          </div>
          <div className={`c-card tight ${modYes ? "mint" : "cream"}`}>
            <div className={`c-small ${modYes ? "" : "c-brown-text"}`}>Moderator</div>
            <div className="c-money" style={{ fontSize: 24 }}>{modYes} of 1</div>
          </div>
        </div>
        <div className="c-list" style={{ marginTop: 10, background: "transparent" }}>
          {list.length === 0 && <div className="c-small" style={{ padding: "10px 0" }}>No votes yet.</div>}
          {list.map(v => (
            <div key={v.user_id} className="c-item" style={{ paddingLeft: 0, paddingRight: 0 }}>
              <Avatar name={v.voter?.username || v.voter?.full_name} src={v.voter?.avatar_url} size="sm" tone={toneFor(v.user_id)} />
              <div className="c-grow">
                <span className="c-strong">{v.voter ? handle(v.voter) : "Member"}</span>
                <span className="c-small"> · {v.as_moderator ? "Moderator" : tierName(asTier(v.voter?.role))}</span>
              </div>
              <span className={`c-strong ${v.support ? "c-green-text" : "c-red-text"}`} style={{ fontSize: 13.5 }}>{v.support ? "Supported" : "Objected"}</span>
            </div>
          ))}
        </div>
        <div className="c-small" style={{ marginTop: 10 }}>
          The money is released only when {w.votes_needed} eligible member{w.votes_needed === 1 ? "" : "s"} and a moderator have supported it.
          {objections.length > 0 ? ` ${objections.length} objection${objections.length === 1 ? " has" : "s have"} been shown to the whole community.` : " Any objection is shown to the whole community."}
          {w.status === "approved" && " Approved: the money went to the requester's wallet to pay for this."}
        </div>
      </section>

      {open && <VoteBar id={w.id} canVote={canVote} why={why} myVote={mine ? mine.support : null} isRequester={isRequester} />}
    </main>
  );
}
