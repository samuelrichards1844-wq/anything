"use client";

import Link from "next/link";
import { useState } from "react";
import { Flag, MessageSquare } from "lucide-react";
import type { ReactNode } from "react";
import { Avatar, BottomBar, SubHeader } from "@/components/ui";
import { naira } from "@/lib/format";
import { tierName } from "@/lib/money/tiers";
import { everyLabel, quote, type OfferRow } from "../../market";

const RANK: Record<string, number> = { newcomer: 0, contributor: 1, reliable: 2, champion: 3, odogwu: 4, legend: 5 };

export default function OfferClient({ offer: o, initialAmount, initialDays, myTier, myHealth, marketRole }: {
  offer: OfferRow; initialAmount: number; initialDays: number; myTier: string; myHealth: number; marketRole: string | null;
}) {
  const terms = [...o.terms].sort((a, b) => a.days - b.days);
  const [amountText, setAmountText] = useState(initialAmount ? initialAmount.toLocaleString("en-NG") : "");
  const [days, setDays] = useState(terms.some(t => t.days === initialDays) ? initialDays : terms[0]?.days);
  const amount = Number(amountText.replace(/[^\d]/g, "")) || 0;
  const rate = Number(terms.find(t => t.days === days)?.rate ?? 0);
  const q = quote(amount, rate, days, o.repayment_every);
  const n = q.schedule.length;
  const inRange = amount >= Number(o.min_amount) && amount <= Math.min(Number(o.max_amount), Number(o.available_amount));
  const eligible = (RANK[myTier] ?? 0) >= (RANK[o.min_role] ?? 0) && myHealth >= o.min_health;
  const lender = marketRole === "lender" || marketRole === "business_lender";
  const canRequest = inRange && eligible && !lender;
  const handleName = o.lender_handle ? `@${o.lender_handle}` : "Lender";

  return (
    <main className="c-screen" style={{ paddingBottom: 120 }}>
      <SubHeader title="Loan offer" backHref="/market"
        action={!o.is_mine ? <Link href={`/community/tickets?topic=report-lender&about=${o.lender_handle ?? ""}`} className="c-icon-btn plain" aria-label="Report this lender"><Flag size={19} /></Link> : undefined} />

      <section className="c-card c-row" style={{ gap: 12 }}>
        <Avatar name={o.lender_handle} src={o.lender_avatar} size="lg" />
        <div className="c-grow">
          <div className="c-row" style={{ gap: 8 }}>
            <span className="c-h3">{handleName}</span>
            <span className="c-pill">{o.lender_is_business ? "Business" : tierName(o.lender_tier || "newcomer")}</span>
          </div>
          <div className="c-small">
            {o.lender_loans} loan{o.lender_loans === 1 ? "" : "s"}{o.lender_rating !== null ? ` · rated ${Number(o.lender_rating).toFixed(1)}` : " · new lender"}
            {o.lender_reply_mins !== null ? ` · replies in ~${Math.max(1, o.lender_reply_mins)} min` : ""}
          </div>
        </div>
        <div style={{ textAlign: "center" }}>
          <div className="c-money c-green-text" style={{ fontSize: 24 }}>{o.lender_health ?? "–"}</div>
          <div className="c-tiny">health</div>
        </div>
      </section>

      <section className="c-card">
        <div className="c-h3" style={{ marginBottom: 12 }}>Lender&apos;s terms</div>
        <div className="c-grid2" style={{ rowGap: 14 }}>
          <Term k="Amount" v={`${naira(Number(o.min_amount))}–${naira(Number(o.max_amount))}`} />
          <Term k="Money available" v={naira(Number(o.available_amount))} />
          <Term k="Rates (flat)" v={<>{terms.map(t => <div key={t.days}>{Number(t.rate)}% · {t.days} days</div>)}</>} />
          <Term k="Repayment" v={everyLabel(o.repayment_every)} />
          <Term k="Late fee" v={`${Number(o.late_fee_pct_day)}% a day, max ${Number(o.late_fee_cap_pct)}%`} />
          <Term k="Early repayment" v="Pay only days used" />
        </div>
        <div className="c-card tight" style={{ background: "var(--c-bg)", marginTop: 14 }}>
          <strong>Who can request:</strong> {tierName(o.min_role)} tier or above{o.min_health ? `, account health ${o.min_health}+` : ""}{o.no_overdue ? ", no overdue loans" : ""}
        </div>
      </section>

      <section className="c-card">
        <div className="c-h3" style={{ marginBottom: 12 }}>Work it out</div>
        <div className="c-grid2">
          <div>
            <label className="c-label" htmlFor="b-amt">You borrow</label>
            <input id="b-amt" className={`c-input${inRange ? " ok" : ""}`} inputMode="numeric" value={amountText}
              onChange={e => { const v = Number(e.target.value.replace(/[^\d]/g, "")); setAmountText(v ? v.toLocaleString("en-NG") : ""); }} />
          </div>
          <div>
            <label className="c-label" htmlFor="b-days">For</label>
            <select id="b-days" className="c-input" value={days} onChange={e => setDays(Number(e.target.value))}>
              {terms.map(t => <option key={t.days} value={t.days}>{t.days} days</option>)}
            </select>
          </div>
        </div>
        {!inRange && amount > 0 && (
          <div className="c-small c-red-text" style={{ marginTop: 8 }}>
            This lender lends {naira(Number(o.min_amount))}–{naira(Math.min(Number(o.max_amount), Number(o.available_amount)))}.
          </div>
        )}
        <div className="c-card dark" style={{ marginTop: 14 }}>
          <div className="c-spread c-small"><span>You repay in total</span><span>{n === 1 ? "1 payment" : `${n} payments of ${naira(q.schedule[0].amount)}`}</span></div>
          <div className="c-money" style={{ fontSize: 30, margin: "4px 0" }}>{naira(q.total)}</div>
          <div className="c-small">Interest {naira(q.interest)} · your half of the platform fee {naira(q.fee)}</div>
        </div>
      </section>

      {!o.is_mine && (
        <BottomBar note={lender ? "Your account is set up for lending, so you can't borrow from ads. Changing it goes through support." : !eligible ? `This offer needs ${tierName(o.min_role)} tier${o.min_health ? ` and health ${o.min_health}+` : ""}. You're ${tierName(myTier)} with health ${myHealth}.` : undefined}>
          <Link href={`/chats/${o.lender_id}`} className="c-btn outline"><MessageSquare size={18} /> Chat</Link>
          <Link href={`/market/offer/${o.id}/request?amount=${amount}&days=${days}`} className="c-btn" style={{ flex: 1.6 }}
            aria-disabled={!canRequest} onClick={e => { if (!canRequest) e.preventDefault(); }}>
            Request {naira(amount)}
          </Link>
        </BottomBar>
      )}
    </main>
  );
}

function Term({ k, v }: { k: string; v: ReactNode }) {
  return <div><div className="c-label">{k}</div><div className="c-strong" style={{ fontSize: 14.5 }}>{v}</div></div>;
}
