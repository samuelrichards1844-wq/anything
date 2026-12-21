import { notFound } from "next/navigation";
import { getMe } from "@/lib/data/me";
import { ProgressBar, SubHeader } from "@/components/ui";
import { NotReady } from "@/components/money/useMoney";
import { handle, naira } from "@/lib/format";
import { isMissing } from "@/lib/money/db";
import { AJO_UNIT, type AjoGroup } from "../ajo";
import { AutoDebit, FormingActions, PayRound } from "./AjoActions";

type P = { full_name: string | null; username: string | null; avatar_url: string | null };

export default async function AjoGroupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, me } = await getMe();
  if (!me) return null;

  const { data, error } = await supabase.from("ajo_groups").select("*").eq("id", id).maybeSingle();
  if (isMissing(error)) return <main className="c-screen"><SubHeader title="Ajo" backHref="/community/ajo" /><NotReady what="Ajo" /></main>;
  if (!data) notFound();
  const g = data as AjoGroup;

  const [memRes, cycRes, conRes, creatorRes] = await Promise.all([
    supabase.from("ajo_members").select("user_id,slot,auto_debit,paid_count,late_count,joined_at,p:user_id(full_name,username,avatar_url)").eq("group_id", id),
    supabase.from("ajo_cycles").select("cycle,due_date,recipient_id,status,payout,paid_out_at").eq("group_id", id).order("cycle"),
    supabase.from("ajo_contributions").select("cycle,user_id,amount,late_fee").eq("group_id", id),
    supabase.from("profiles").select("full_name,username").eq("id", g.created_by).maybeSingle(),
  ]);
  const members = ((memRes.data || []) as unknown as { user_id: string; slot: number | null; auto_debit: boolean; paid_count: number; late_count: number; joined_at: string; p: P | null }[])
    .sort((a, b) => (a.slot ?? 99) - (b.slot ?? 99) || (a.joined_at > b.joined_at ? 1 : -1));
  const cycles = (cycRes.data || []) as { cycle: number; due_date: string; recipient_id: string; status: string; payout: number | null; paid_out_at: string | null }[];
  const contribs = (conRes.data || []) as { cycle: number; user_id: string; amount: number; late_fee: number }[];
  const me_m = members.find(m => m.user_id === me.id);
  const isCreator = g.created_by === me.id;
  const current = cycles.find(c => c.cycle === g.current_cycle);
  const paidThis = contribs.filter(c => c.cycle === g.current_cycle);
  const iPaid = paidThis.some(c => c.user_id === me.id);
  const nameOf = (uid: string) => { const m = members.find(x => x.user_id === uid); return m?.p ? handle(m.p) : "Member"; };
  const fmtDay = (d: string) => new Date(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  const fmtMonth = (d: string) => new Date(d).toLocaleDateString("en-GB", { month: "short" });
  const started = new Date(g.created_at).toLocaleDateString("en-GB", { month: "short", year: "numeric" });

  return (
    <main className="c-screen">
      <SubHeader title={g.name} subtitle={`Created by ${creatorRes.data ? handle(creatorRes.data) : "an admin"} · started ${started}`} backHref="/community/ajo" />

      <section className="c-card">
        <div className="c-grid3">
          <div><div className="c-label">Each member pays</div><div className="c-strong" style={{ fontSize: 16 }}>{naira(g.amount)} / {AJO_UNIT[g.frequency][0]}</div></div>
          <div><div className="c-label">Each payout</div><div className="c-strong" style={{ fontSize: 16 }}>{naira(g.amount * (g.status === "forming" ? g.slots : members.length || g.slots))}</div></div>
          <div><div className="c-label">Payout fee</div><div className="c-strong" style={{ fontSize: 16 }}>1%</div></div>
        </div>

        {g.status === "running" && current && (
          <>
            <div className="c-card tight" style={{ background: "var(--c-bg)", marginTop: 14 }}>
              <div className="c-spread"><span className="c-strong">Round {g.current_cycle} of {g.slots}</span><span className="c-small">Due {fmtDay(current.due_date)}</span></div>
              <div style={{ margin: "10px 0 8px" }}><ProgressBar pct={(paidThis.length / g.slots) * 100} /></div>
              <div className="c-small">{paidThis.length} of {g.slots} paid · <strong>{current.recipient_id === me.id ? "you" : nameOf(current.recipient_id)}</strong> receive{current.recipient_id === me.id ? "" : "s"} this payout</div>
            </div>
            {me_m && (
              <div style={{ marginTop: 14 }}>
                {iPaid ? <div className="c-btn block outline" aria-disabled="true">You&apos;ve paid this round</div>
                  : <PayRound id={g.id} amount={g.amount} walletBalance={me.wallet_balance} />}
                <AutoDebit id={g.id} on={me_m.auto_debit} />
              </div>
            )}
          </>
        )}
        {g.status === "completed" && <div className="c-small" style={{ marginTop: 14 }}>Every round has been paid out. This group is complete.</div>}
      </section>

      {g.status === "forming" ? (
        <FormingActions
          id={g.id} isCreator={isCreator} inGroup={!!me_m} full={members.length >= g.slots} slots={g.slots} inviteOnly={g.join_mode === "invite"}
          firstDue={g.first_due} members={members.map(m => ({ id: m.user_id, name: m.p ? handle(m.p) : "Member", avatar: m.p?.avatar_url ?? null }))} />
      ) : (
        <section className="c-card">
          <div className="c-h3">Payout order</div>
          <div className="c-small" style={{ marginBottom: 8 }}>Set by the group&apos;s creator</div>
          {cycles.map(c => {
            const you = c.recipient_id === me.id;
            const paid = paidThis.some(p => p.user_id === c.recipient_id);
            const state = c.status === "paid_out" ? "Paid out" : c.cycle === g.current_cycle && g.status === "running" ? "Receiving" : you ? "Your turn" : "Upcoming";
            return (
              <div key={c.cycle} className="c-item" style={{
                margin: "2px -10px", padding: "10px", borderRadius: 14,
                background: you ? "var(--c-mint)" : c.cycle === g.current_cycle && g.status === "running" ? "var(--c-bg)" : undefined,
              }}>
                <div className="c-h3" style={{ width: 26, color: "var(--c-text-2)" }}>{c.cycle}</div>
                <div className="c-grow">
                  <div className="title">{you ? "You" : nameOf(c.recipient_id)}</div>
                  <div className="sub">{fmtMonth(c.due_date)}{g.status === "running" ? ` · ${paid ? "paid this round" : "not paid yet"}` : ""}</div>
                </div>
                <span className={`c-pill ${state === "Receiving" ? "dark" : state === "Paid out" ? "grey" : state === "Your turn" ? "" : "outline"}`}
                  style={state === "Receiving" ? { background: "var(--c-green)" } : undefined}>{state}</span>
              </div>
            );
          })}
        </section>
      )}

      <section className="c-card">
        <div className="c-strong">Group rules</div>
        <div className="c-small" style={{ marginTop: 4 }}>
          A missed contribution is retried for {g.late_fee_days} days. After that a {Number(g.late_fee_pct)}% late fee is added and it shows on the member&apos;s record. The payout goes out when everyone has paid the round. Members can&apos;t leave once the group starts, until they&apos;ve settled.
        </div>
      </section>
    </main>
  );
}
