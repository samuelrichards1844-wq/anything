"use client";

import Link from "next/link";
import { useState } from "react";
import { Chips, HealthRing } from "@/components/ui";
import { naira } from "@/lib/format";
import { tierName } from "@/lib/money/tiers";
import { everyLabel, timeLeft, type AskRow } from "./market";

type Filter = "all" | "community" | "healthy" | "wallet";

/** Open loan requests for lenders, with quick filters. */
export default function AskList({ asks, wallet }: { asks: AskRow[]; wallet: number }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [shown, setShown] = useState(10);
  const list = asks.filter(a =>
    filter === "community" ? a.same_community :
    filter === "healthy" ? (a.borrower_health ?? 0) >= 60 :
    filter === "wallet" ? Number(a.amount) <= wallet : true);

  if (asks.length === 0) {
    return <div className="c-card c-small">When borrowers post what they need, it shows here. You choose who to make an offer to, and at what rate.</div>;
  }
  return (
    <>
      <Chips value={filter} onChange={v => { setFilter(v); setShown(10); }} scroll options={[
        { value: "all", label: `All · ${asks.length}` }, { value: "community", label: "My community" },
        { value: "healthy", label: "Health 60+" }, { value: "wallet", label: "Fits my wallet" },
      ]} />
      {list.length === 0 && <div className="c-card c-small">No requests match this filter.</div>}
      {list.slice(0, shown).map(a => (
        <Link key={a.id} href={`/market/requests/${a.id}`} className="c-card c-row" style={{ gap: 12, alignItems: "flex-start" }}>
          <HealthRing value={a.borrower_health ?? 50} size={50} stroke={5} />
          <div className="c-grow" style={{ minWidth: 0 }}>
            <div className="c-spread" style={{ gap: 8 }}>
              <span className="c-strong c-ellipsis">@{a.borrower_handle ?? "member"} · {naira(Number(a.amount))}</span>
              {a.my_bid_status === "pending"
                ? <span className="c-pill cream">You offered {Number(a.my_bid_rate)}%</span>
                : <span className="c-pill">{a.max_rate === null ? "Open rate" : `Up to ${Number(a.max_rate)}%`}</span>}
            </div>
            <div className="c-small" style={{ marginTop: 2 }}>
              {a.days} days · {everyLabel(a.repayment_every, a.days).toLowerCase()} · {a.purpose_category.toLowerCase()}
            </div>
            <div className="c-tiny" style={{ marginTop: 4 }}>
              {tierName(a.borrower_tier || "newcomer")}
              {a.borrower_repaid ? ` · ${a.borrower_repaid} repaid${a.borrower_on_time_pct !== null ? ` (${a.borrower_on_time_pct}% on time)` : ""}` : " · no loans yet"}
              {a.same_community ? " · your community" : ""}
              {` · ${a.offers ? `${a.offers} offer${a.offers === 1 ? "" : "s"}` : "no offers yet"} · ${timeLeft(a.expires_at)}`}
            </div>
          </div>
        </Link>
      ))}
      {list.length > shown && <button type="button" className="c-btn block outline" onClick={() => setShown(s => s + 10)}>Show more requests</button>}
    </>
  );
}
