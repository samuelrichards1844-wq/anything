"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronDown, ClipboardList, Info, LineChart } from "lucide-react";
import { Avatar, Chips, Empty, Segmented } from "@/components/ui";
import { naira, nairaShort } from "@/lib/format";

export type Offer = {
  id: string;
  lender: string;               // @username
  loans: number;
  completedPct: number;
  rating: number;
  replyMins: number;
  minAmount: number;
  maxAmount: number;
  available: number;
  rates: Partial<Record<7 | 14 | 30 | 60 | 90, number>>; // flat % per length
};

type Length = "any" | "7" | "14" | "30";
type Sort = "total" | "rate" | "fastest" | "rating";

/** Total a borrower repays at a flat rate. */
function totalRepay(amount: number, ratePct: number) {
  return Math.round(amount * (1 + ratePct / 100));
}

export default function MarketClient({ offers, limitLabel, roleChosen, initialSide = "borrow" }: {
  offers: Offer[]; limitLabel: string; roleChosen: boolean; initialSide?: "borrow" | "lend";
}) {
  const [side, setSide] = useState<"borrow" | "lend">(initialSide);
  const [amountText, setAmountText] = useState("50,000");
  const [length, setLength] = useState<Length>("30");
  const [sort, setSort] = useState<Sort>("total");

  const amount = Number(amountText.replace(/[^\d]/g, "")) || 0;

  const matches = useMemo(() => {
    const days = length === "any" ? null : (Number(length) as 7 | 14 | 30);
    return offers
      .map(o => {
        const rateEntries = Object.entries(o.rates).map(([d, r]) => ({ days: Number(d), rate: r as number }));
        const pick = days ? rateEntries.find(e => e.days === days) : rateEntries.sort((a, b) => a.rate - b.rate)[0];
        return pick ? { o, days: pick.days, rate: pick.rate, total: totalRepay(amount, pick.rate) } : null;
      })
      .filter((m): m is NonNullable<typeof m> => !!m && amount >= m.o.minAmount && amount <= m.o.maxAmount && amount <= m.o.available)
      .sort((a, b) =>
        sort === "rate" ? a.rate - b.rate :
        sort === "fastest" ? a.o.replyMins - b.o.replyMins :
        sort === "rating" ? b.o.rating - a.o.rating :
        a.total - b.total);
  }, [offers, amount, length, sort]);

  return (
    <>
      <Segmented value={side} onChange={setSide}
        options={[{ value: "borrow", label: "Borrow" }, { value: "lend", label: "Lend" }]} />

      {side === "borrow" ? (
        <>
          <section className="c-card">
            <label htmlFor="amt" className="c-label" style={{ fontSize: 14 }}>How much do you need?</label>
            <div className="c-row" style={{ gap: 10, borderBottom: "2px solid var(--c-green)", padding: "6px 0 8px" }}>
              <span className="c-money" style={{ fontSize: 30, color: "var(--c-text-3)" }}>{"\u20A6"}</span>
              <input id="amt" inputMode="numeric" value={amountText}
                onChange={e => {
                  const n = Number(e.target.value.replace(/[^\d]/g, ""));
                  setAmountText(n ? n.toLocaleString("en-NG") : "");
                }}
                className="c-money" style={{ fontSize: 30, border: 0, outline: "none", background: "transparent", width: "100%" }} />
            </div>
            <div className="c-small" style={{ margin: "10px 0 14px", fontSize: 13 }}>{limitLabel}</div>
            <Chips value={length} onChange={setLength} options={[
              { value: "any", label: "Any length" }, { value: "7", label: "7 days" },
              { value: "14", label: "14 days" }, { value: "30", label: "30 days" },
            ]} />
          </section>

          <div className="c-spread">
            <span style={{ fontSize: 14 }}><strong>{matches.length} offer{matches.length === 1 ? "" : "s"}</strong> <span className="c-small" style={{ fontSize: 14 }}>match {naira(amount)}</span></span>
            <label className="c-btn outline sm" style={{ position: "relative", border: 0 }}>
              {({ total: "Total repayment", rate: "Lowest rate", fastest: "Fastest", rating: "Top rated" })[sort]}
              <ChevronDown size={18} />
              <select value={sort} onChange={e => setSort(e.target.value as Sort)} aria-label="Sort offers"
                style={{ position: "absolute", inset: 0, opacity: 0 }}>
                <option value="total">Total repayment</option>
                <option value="rate">Lowest rate</option>
                <option value="fastest">Fastest</option>
                <option value="rating">Top rated</option>
              </select>
            </label>
          </div>

          {matches.length === 0 ? (
            <div className="c-card">
              <Empty icon={<LineChart size={20} />}
                title={offers.length ? "No offers match yet" : "Lenders are joining"}
                body={offers.length
                  ? "Try another amount or loan length."
                  : "Loan offers from verified lenders in the Celeray community will show here. You'll be able to compare the total you repay before you agree."} />
            </div>
          ) : matches.map(({ o, days, rate, total }) => (
            <article key={o.id} className="c-card">
              <div className="c-row" style={{ alignItems: "flex-start" }}>
                <Avatar name={o.lender} />
                <div className="c-grow">
                  <div className="c-strong" style={{ fontSize: 15 }}>{o.lender}</div>
                  <div className="c-small" style={{ fontSize: 14 }}>
                    {o.loans.toLocaleString()} loans · {o.completedPct}% completed · replies in ~{o.replyMins} min
                  </div>
                </div>
                <span className="c-pill">Rated {o.rating.toFixed(1)}</span>
              </div>
              <div className="c-grid3" style={{ margin: "16px 0 14px" }}>
                <div><div className="c-label">Rate</div><div className="c-strong" style={{ fontSize: 14.5 }}>{rate}% / {days}d</div></div>
                <div><div className="c-label">Range</div><div className="c-strong" style={{ fontSize: 14.5 }}>{nairaShort(o.minAmount)}–{nairaShort(o.maxAmount)}</div></div>
                <div><div className="c-label">Available</div><div className="c-strong" style={{ fontSize: 14.5 }}>{nairaShort(o.available)}</div></div>
              </div>
              <hr className="c-divider" />
              <div className="c-spread" style={{ marginTop: 10 }}>
                <div>
                  <div className="c-label">You repay in total</div>
                  <div className="c-money" style={{ fontSize: 20 }}>{naira(total)}</div>
                </div>
                <Link href={`/market/offer/${o.id}?amount=${amount}&days=${days}`} className="c-btn">View offer</Link>
              </div>
            </article>
          ))}
        </>
      ) : (
        <section className="c-card">
          <Empty icon={<LineChart size={20} />} title="Lend to people you can check"
            body="Post a loan ad with your own amounts, rates and rules. Borrowers' account health, repayment history and community record are shown before you approve."
            action={roleChosen
              ? <Link href="/market/lend/new" className="c-btn">Post a loan ad</Link>
              : <Link href="/market/role" className="c-btn">Choose how you use Market</Link>} />
        </section>
      )}
    </>
  );
}

export function MarketHeaderActions() {
  return (
    <>
      <Link href="/market/how-it-works" className="c-icon-btn" aria-label="How Market works"><Info size={19} /></Link>
      <Link href="/market/loans" className="c-icon-btn" aria-label="My loans"><ClipboardList size={19} /></Link>
    </>
  );
}
