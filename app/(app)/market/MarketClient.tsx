"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { ChevronDown, ClipboardList, Info, LineChart } from "lucide-react";
import { Avatar, Chips, Empty, Segmented } from "@/components/ui";
import { naira, nairaShort } from "@/lib/format";
import { quote } from "./market";

export type Offer = {
  id: string;
  lender: string;               // @username
  avatar: string | null;
  loans: number;
  completedPct: number | null;
  rating: number | null;
  replyMins: number | null;
  minAmount: number;
  maxAmount: number;
  available: number;
  rates: Partial<Record<number, number>>; // flat % per length in days
  minRole: string;
  minHealth: number;
};

type Length = "any" | "7" | "14" | "30" | "60" | "90";
type Sort = "total" | "rate" | "fastest" | "rating";

const RANK: Record<string, number> = { newcomer: 0, contributor: 1, reliable: 2, champion: 3, odogwu: 4, legend: 5 };

export default function MarketClient({ offers, limitLabel, role, myTier, myHealth, initialSide = "borrow", lendPanel, requestCard }: {
  offers: Offer[]; limitLabel: string; role: string | null; myTier: string; myHealth: number;
  initialSide?: "borrow" | "lend"; lendPanel: ReactNode; requestCard?: ReactNode;
}) {
  const [side, setSide] = useState<"borrow" | "lend">(initialSide);
  const [amountText, setAmountText] = useState("50,000");
  const [length, setLength] = useState<Length>("30");
  const [sort, setSort] = useState<Sort>("total");

  const amount = Number(amountText.replace(/[^\d]/g, "")) || 0;

  const matches = useMemo(() => {
    const days = length === "any" ? null : Number(length);
    return offers
      .map(o => {
        const entries = Object.entries(o.rates).map(([d, r]) => ({ days: Number(d), rate: r as number }));
        const pick = days ? entries.find(e => e.days === days)
          : entries.map(e => ({ ...e, total: quote(amount, e.rate, e.days, 0).total })).sort((a, b) => a.total - b.total)[0];
        if (!pick) return null;
        const q = quote(amount, pick.rate, pick.days, 0);
        const eligible = (RANK[myTier] ?? 0) >= (RANK[o.minRole] ?? 0) && myHealth >= o.minHealth;
        return { o, days: pick.days, rate: pick.rate, total: q.total, eligible };
      })
      .filter((m): m is NonNullable<typeof m> => !!m && amount >= m.o.minAmount && amount <= m.o.maxAmount && amount <= m.o.available)
      .sort((a, b) =>
        Number(b.eligible) - Number(a.eligible) ||
        (sort === "rate" ? a.rate - b.rate :
         sort === "fastest" ? (a.o.replyMins ?? 999) - (b.o.replyMins ?? 999) :
         sort === "rating" ? (b.o.rating ?? 0) - (a.o.rating ?? 0) :
         a.total - b.total));
  }, [offers, amount, length, sort, myTier, myHealth]);

  return (
    <>
      <Segmented value={side} onChange={setSide}
        options={[{ value: "borrow", label: "Borrow" }, { value: "lend", label: "Lend" }]} />

      {side === "borrow" ? (
        <>
          {(role === "lender" || role === "business_lender") && (
            <div className="c-note">Your account is set up for lending, so you can browse but not borrow. Changing it goes through support.</div>
          )}
          <section className="c-card">
            <label htmlFor="amt" className="c-label" style={{ fontWeight: 400, color: "var(--c-text-2)", fontSize: 14 }}>How much do you need?</label>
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
            <Chips value={length} onChange={setLength} scroll options={[
              { value: "any", label: "Any length" }, { value: "7", label: "7 days" }, { value: "14", label: "14 days" },
              { value: "30", label: "30 days" }, { value: "60", label: "60 days" }, { value: "90", label: "90 days" },
            ]} />
          </section>

          {requestCard}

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
                  : "Loan offers from verified Celeray lenders will show here. You'll see the total you repay before you agree to anything."} />
            </div>
          ) : matches.map(({ o, days, rate, total, eligible }) => (
            <article key={o.id} className="c-card" style={eligible ? undefined : { opacity: 0.7 }}>
              <div className="c-row" style={{ alignItems: "flex-start" }}>
                <Avatar name={o.lender} src={o.avatar} />
                <div className="c-grow">
                  <div className="c-strong" style={{ fontSize: 15 }}>{o.lender}</div>
                  <div className="c-small" style={{ fontSize: 13.5 }}>
                    {o.loans.toLocaleString()} loan{o.loans === 1 ? "" : "s"}
                    {o.completedPct !== null ? ` · ${o.completedPct}% completed` : ""}
                    {o.replyMins !== null ? ` · replies in ~${Math.max(1, o.replyMins)} min` : ""}
                  </div>
                </div>
                <span className={`c-pill${o.rating === null ? " grey" : ""}`}>{o.rating === null ? "New" : `Rated ${o.rating.toFixed(1)}`}</span>
              </div>
              <div className="c-grid3" style={{ margin: "16px 0 14px" }}>
                <div><div className="c-label">Rate</div><div className="c-strong" style={{ fontSize: 14.5 }}>{rate}% / {days}d</div></div>
                <div><div className="c-label">Range</div><div className="c-strong" style={{ fontSize: 14.5 }}>{nairaShort(o.minAmount)}–{nairaShort(o.maxAmount)}</div></div>
                <div><div className="c-label">Available</div><div className="c-strong" style={{ fontSize: 14.5 }}>{nairaShort(o.available)}</div></div>
              </div>
              <hr className="c-divider" />
              <div className="c-spread" style={{ marginTop: 10 }}>
                <div>
                  <div className="c-label">{eligible ? "You repay in total" : `Needs ${o.minRole[0].toUpperCase() + o.minRole.slice(1)} tier${o.minHealth ? `, health ${o.minHealth}+` : ""}`}</div>
                  <div className="c-money" style={{ fontSize: 20 }}>{naira(total)}</div>
                </div>
                <Link href={`/market/offer/${o.id}?amount=${amount}&days=${days}`} className="c-btn">View offer</Link>
              </div>
            </article>
          ))}
        </>
      ) : lendPanel}
    </>
  );
}

export function MarketHeaderActions({ waiting = 0 }: { waiting?: number }) {
  return (
    <>
      <Link href="/market/how-it-works" className="c-icon-btn" aria-label="How Market works"><Info size={19} /></Link>
      <Link href="/market/loans" className="c-icon-btn" aria-label={waiting ? `My loans, ${waiting} need you` : "My loans"} style={{ position: "relative" }}>
        <ClipboardList size={19} />
        {waiting > 0 && <span className="c-dot-badge" style={{ top: 2, right: 2, width: 9, height: 9, padding: 0 }} />}
      </Link>
    </>
  );
}
