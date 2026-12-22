import Link from "next/link";
import { notFound } from "next/navigation";
import { Clock, Users } from "lucide-react";
import { getMe } from "@/lib/data/me";
import { Avatar, Empty, SubHeader } from "@/components/ui";
import { NotReady } from "@/components/money/useMoney";
import { naira } from "@/lib/format";
import { callMoney, isMissing } from "@/lib/money/db";
import { tierName } from "@/lib/money/tiers";
import HealthBreakdown, { type BorrowerRecordData } from "../../BorrowerRecord";
import { everyLabel, OFFER_PILL, quote, timeLeft, type AskOfferRow, type AskRow } from "../../market";
import { AcceptOffer, CancelAsk, MakeOffer, WithdrawOffer } from "./RequestActions";

const ASK_PILL: Record<AskRow["status"], { label: string; cls: string }> = {
  open: { label: "Open", cls: "" }, funded: { label: "Funded", cls: "" },
  cancelled: { label: "Withdrawn", cls: "grey" }, expired: { label: "Expired", cls: "grey" },
};

export default async function AskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, me } = await getMe();
  if (!me) return null;

  const [askRes, offersRes] = await Promise.all([
    supabase.from("market_asks").select("*").eq("id", id).maybeSingle(),
    supabase.from("loan_ask_offers").select("*").eq("ask_id", id).order("created_at", { ascending: true }),
  ]);
  if (isMissing(askRes.error)) return <main className="c-screen"><SubHeader title="Loan request" backHref="/market" /><NotReady what="Loan requests" /></main>;
  if (!askRes.data) notFound();
  const a = askRes.data as AskRow;
  const offers = (offersRes.data || []) as AskOfferRow[];
  const open = a.status === "open";
  const pill = ASK_PILL[a.status];
  const status = (
    <span className={`c-pill ${pill.cls}`}>{open ? <><Clock size={14} /> {timeLeft(a.expires_at)}</> : pill.label}</span>
  );

  const terms = (
    <div className="c-grid2" style={{ rowGap: 14 }}>
      <div><div className="c-label">Amount</div><div className="c-money" style={{ fontSize: 22 }}>{naira(Number(a.amount))}</div></div>
      <div><div className="c-label">Length</div><div className="c-money" style={{ fontSize: 22 }}>{a.days} days</div></div>
      <div><div className="c-label">Repayment</div><div className="c-strong">{everyLabel(a.repayment_every, a.days)}</div></div>
      <div><div className="c-label">Highest rate</div><div className="c-strong">{a.max_rate === null ? "Open to offers" : `${Number(a.max_rate)}% flat`}</div></div>
      <div style={{ gridColumn: "1 / -1" }}><div className="c-label">For</div><div className="c-strong">{a.purpose_category}</div>
        {a.purpose && <div className="c-small" style={{ marginTop: 2 }}>“{a.purpose}”</div>}</div>
    </div>
  );

  // ── Borrower: compare offers and accept one ─────────────────────
  if (a.is_mine) {
    const live = offers.filter(o => o.status === "pending")
      .map(o => ({ o, q: quote(Number(o.amount), Number(o.rate), a.days, a.repayment_every) }))
      .sort((x, y) => (x.q.total - Number(x.o.amount)) - (y.q.total - Number(y.o.amount)) || Number(y.o.amount) - Number(x.o.amount));
    const past = offers.filter(o => o.status !== "pending");
    return (
      <main className="c-screen">
        <SubHeader title={`Your request #${a.number}`} backHref="/market" action={status} />
        <section className="c-card">
          {terms}
          <hr className="c-divider" style={{ margin: "14px 0 10px" }} />
          <div className="c-small c-row" style={{ gap: 6 }}><Users size={15} />
            {a.visibility === "community" ? `Only lenders in ${a.borrower_community ?? "your community"} can see it` : "All lenders on Celeray can see it"}
          </div>
        </section>

        {a.status === "funded" && a.loan_id && (
          <Link href={`/market/loans/${a.loan_id}`} className="c-card green c-spread">
            <div><div className="c-strong" style={{ color: "#fff" }}>You accepted an offer</div><div className="c-small">Open the loan to sign or see your schedule</div></div>
            <span className="c-btn light sm">Open loan</span>
          </Link>
        )}

        {open && (
          <div className="c-spread" style={{ margin: "8px 4px -4px" }}>
            <span className="c-section-label" style={{ margin: 0 }}>Offers</span>
            {live.length > 0 && <span className="c-small">Cheapest first</span>}
          </div>
        )}
        {open && live.length === 0 && (
          <div className="c-card">
            <Empty icon={<Clock size={20} />} title="No offers yet"
              body={`Lenders${a.visibility === "community" ? ` in ${a.borrower_community ?? "your community"}` : ""} can see your request. We'll tell you as soon as an offer comes in.`} />
          </div>
        )}
        {open && live.map(({ o, q }, i) => (
          <article key={o.id} className="c-card">
            <div className="c-row" style={{ alignItems: "flex-start" }}>
              <Avatar name={o.lender_handle} src={o.lender_avatar} />
              <div className="c-grow">
                <div className="c-strong" style={{ fontSize: 15 }}>@{o.lender_handle ?? "lender"}{o.lender_is_business ? " · business" : ""}</div>
                <div className="c-small" style={{ fontSize: 13.5 }}>
                  {o.lender_loans} loan{o.lender_loans === 1 ? "" : "s"}{o.lender_completed_pct !== null ? ` · ${o.lender_completed_pct}% completed` : ""}
                </div>
              </div>
              {i === 0 && live.length > 1 ? <span className="c-pill">Lowest cost</span>
                : <span className={`c-pill${o.lender_rating === null ? " grey" : ""}`}>{o.lender_rating === null ? "New" : `Rated ${Number(o.lender_rating).toFixed(1)}`}</span>}
            </div>
            <div className="c-grid3" style={{ margin: "16px 0 12px" }}>
              <div><div className="c-label">Amount</div><div className="c-strong">{naira(Number(o.amount))}</div></div>
              <div><div className="c-label">Rate</div><div className="c-strong">{Number(o.rate)}% / {a.days}d</div></div>
              <div><div className="c-label">Late fee</div><div className="c-strong">{Number(o.late_fee_pct_day)}%/day</div></div>
            </div>
            {Number(o.amount) < Number(a.amount) && <div className="c-note" style={{ marginBottom: 10 }}>Part of what you asked for ({naira(Number(a.amount))}).</div>}
            {o.note && <div className="c-small" style={{ marginBottom: 10 }}>“{o.note}”</div>}
            <hr className="c-divider" />
            <div className="c-spread" style={{ margin: "10px 0 12px" }}>
              <div>
                <div className="c-label">You repay in total</div>
                <div className="c-money" style={{ fontSize: 20 }}>{naira(q.total)}</div>
              </div>
              <div className="c-small" style={{ textAlign: "right" }}>
                {q.schedule.length > 1 ? `${q.schedule.length} × ${naira(q.schedule[0].amount)}` : "One payment"}<br />
                Cost {naira(q.total - Number(o.amount))}
              </div>
            </div>
            <AcceptOffer id={o.id} label={`Accept ${naira(Number(o.amount))}`} />
          </article>
        ))}

        {past.length > 0 && (
          <section className="c-card">
            <div className="c-h3" style={{ marginBottom: 6 }}>Earlier offers</div>
            {past.map((o, i) => (
              <div key={o.id} className="c-spread" style={{ padding: "10px 0", borderTop: i ? "1px solid var(--c-line)" : undefined }}>
                <span style={{ fontSize: 14 }}>@{o.lender_handle ?? "lender"} · {naira(Number(o.amount))} at {Number(o.rate)}%</span>
                <span className={`c-pill ${OFFER_PILL[o.status].cls}`}>{OFFER_PILL[o.status].label}</span>
              </div>
            ))}
          </section>
        )}

        {open && <CancelAsk id={a.id} />}
        {!open && a.status !== "funded" && <Link href="/market/request/new" className="c-btn block">Post a new request</Link>}
      </main>
    );
  }

  // ── Lender: review the borrower and make an offer ───────────────
  const [rec, walletRes] = await Promise.all([
    callMoney<BorrowerRecordData & { community: string | null }>(supabase, "loan_ask_borrower", { p_ask_id: id }),
    supabase.from("profiles").select("wallet_balance").eq("id", me.id).single(),
  ]);
  const r = rec.ok ? rec : null;
  const mine = offers.find(o => o.is_mine && o.status === "pending") || offers.find(o => o.is_mine);
  const handle = `@${a.borrower_handle ?? "member"}`;

  return (
    <main className="c-screen" style={{ paddingBottom: open && !mine ? 150 : undefined }}>
      <SubHeader title={`Loan request #${a.number}`} backHref="/market?side=lend" action={status} />
      <section className="c-card">
        <div className="c-row" style={{ gap: 12 }}>
          <Avatar name={a.borrower_handle} src={a.borrower_avatar} size="lg" tone="dark" />
          <div className="c-grow">
            <div className="c-row" style={{ gap: 8 }}><span className="c-h3">{handle}</span><span className="c-pill">{tierName(a.borrower_tier || "newcomer")}</span></div>
            <div className="c-small">
              {a.borrower_community ? `${a.same_community ? "Your community · " : ""}${a.borrower_community}` : "Not in a community"}
              {r?.verified ? " · identity verified" : ""}
            </div>
          </div>
        </div>
        <hr className="c-divider" style={{ margin: "14px 0" }} />
        {terms}
        {open && <div className="c-small" style={{ marginTop: 12 }}>{a.offers === 0 ? "No offers yet. Yours would be the first." : `${a.offers} offer${a.offers === 1 ? "" : "s"} so far${a.best_rate !== null ? `, lowest ${Number(a.best_rate)}%` : ""}.`}</div>}
      </section>

      {r && <HealthBreakdown r={r} />}

      {mine && (
        <section className="c-card">
          <div className="c-spread">
            <div className="c-h3">Your offer</div>
            <span className={`c-pill ${OFFER_PILL[mine.status].cls}`}>{OFFER_PILL[mine.status].label}</span>
          </div>
          <div className="c-small" style={{ margin: "6px 0 12px" }}>
            {naira(Number(mine.amount))} at {Number(mine.rate)}% for {a.days} days
            {mine.status === "pending" ? " · the money is set aside until they decide" : ""}
          </div>
          {mine.status === "pending" && <WithdrawOffer id={mine.id} />}
          {mine.status === "accepted" && a.loan_id && <Link href={`/market/loans/${a.loan_id}`} className="c-btn sm">Open the loan</Link>}
        </section>
      )}

      {open && (!mine || mine.status !== "pending") && (
        <MakeOffer askId={a.id} amount={Number(a.amount)} days={a.days} every={a.repayment_every}
          maxRate={a.max_rate === null ? null : Number(a.max_rate)} wallet={Number(walletRes.data?.wallet_balance ?? 0)} />
      )}
      {!open && !mine && <div className="c-card c-small">This request is closed.</div>}
    </main>
  );
}
