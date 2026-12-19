"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import s from "@/components/money/money.module.css";
import { createClient } from "@/lib/db/client";
import { initials, naira, type Offer, tierName } from "@/lib/money";

const LENGTHS = [7, 14, 30, 60, 90];
type Sort = "total" | "rate" | "completion";

/** Market · Borrow: type an amount, see matching offers sorted by what you repay in total. */
export default function MarketPage() {
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const [amount, setAmount] = useState("50000");
  const [days, setDays] = useState<number | null>(null);
  const [sort, setSort] = useState<Sort>("total");
  const [instantOnly, setInstantOnly] = useState(false);
  const [tier, setTier] = useState<{ tier: string; limit: number } | null>(null);

  useEffect(() => {
    const db = createClient();
    db.from("market_offers").select("*").eq("status", "active").then(({ data }) => setOffers((data ?? []) as Offer[]));
    db.rpc("get_tier_progress", {}).then(({ data }) => setTier(data as { tier: string; limit: number } | null));
  }, []);

  const amt = Number(amount.replace(/[^\d]/g, "")) || 0;
  const matches = useMemo(() => {
    if (!offers) return [];
    return offers
      .filter((o) => !o.is_mine && amt >= o.min_amount && amt <= o.max_amount && amt <= o.available_amount)
      .filter((o) => !instantOnly || o.mode === "instant")
      .flatMap((o) => {
        const terms = o.terms.filter((t) => days == null || t.days === days);
        if (!terms.length) return [];
        const best = terms.reduce((a, b) => (a.rate <= b.rate ? a : b));
        return [{ o, best, total: amt + (amt * best.rate) / 100 }];
      })
      .sort((a, b) =>
        sort === "total" ? a.total - b.total : sort === "rate" ? a.best.rate - b.best.rate : (b.o.lender_completion_pct ?? 0) - (a.o.lender_completion_pct ?? 0));
  }, [offers, amt, days, sort, instantOnly]);

  return (
    <div className={s.page}>
      <div className={s.row}>
        <h1 className={s.title}>Market</h1>
        <div className={s.row} style={{ gap: 14 }}>
          <Link href="/market/loans" className={s.link}>My loans</Link>
          <Link href="/market/lend" className={s.link}>Lend</Link>
        </div>
      </div>
      <p className={s.sub}>Borrow from lenders in the market. You both stay anonymous: only usernames and stats are shown.</p>

      <div className={s.card}>
        <div className={s.field}>
          <span className={s.label}>I want to borrow</span>
          <input className={s.input} inputMode="numeric" value={amt ? amt.toLocaleString("en-NG") : ""} placeholder="₦50,000"
            onChange={(e) => setAmount(e.target.value)} aria-label="Amount to borrow" />
          {tier && <span className={s.small}>Your limit as {tierName(tier.tier)}: {naira(tier.limit)}. It grows as your tier goes up.</span>}
        </div>
        <span className={s.label}>For</span>
        <div className={s.chips}>
          <button className={`${s.chip} ${days == null ? s.chipOn : ""}`} onClick={() => setDays(null)}>Any length</button>
          {LENGTHS.map((d) => (
            <button key={d} className={`${s.chip} ${days === d ? s.chipOn : ""}`} onClick={() => setDays(d)}>{d} days</button>
          ))}
        </div>
        <div className={s.chips}>
          {([["total", "Lowest total"], ["rate", "Lowest rate"], ["completion", "Top lenders"]] as const).map(([k, l]) => (
            <button key={k} className={`${s.chip} ${sort === k ? s.chipOn : ""}`} onClick={() => setSort(k)}>{l}</button>
          ))}
          <button className={`${s.chip} ${instantOnly ? s.chipOn : ""}`} onClick={() => setInstantOnly((v) => !v)}>Instant payout</button>
        </div>
      </div>

      {offers == null ? (
        <div className={s.empty}>Loading offers…</div>
      ) : matches.length === 0 ? (
        <div className={s.empty}>No offers match {amt ? naira(amt) : "that amount"}{days ? ` for ${days} days` : ""} yet. Try another amount or length.</div>
      ) : (
        matches.map(({ o, best, total }) => (
          <Link key={o.id} href={`/market/offer/${o.id}?amount=${amt}&days=${best.days}`} className={s.card}>
            <div className={s.row}>
              <div className={s.row} style={{ justifyContent: "flex-start" }}>
                <div className={s.avatar}>{initials(o.lender_handle)}</div>
                <div className={s.stack}>
                  <span className={s.handle}>@{o.lender_handle}</span>
                  <span className={s.small}>
                    {o.lender_loans_funded} loans{o.lender_completion_pct != null ? ` · ${o.lender_completion_pct}% completed` : ""} · {o.lender_role}
                  </span>
                </div>
              </div>
              <span className={`${s.badge} ${o.mode === "instant" ? "" : s.badgeMuted}`}>{o.mode === "instant" ? "Instant" : "Approval"}</span>
            </div>
            <div className={s.row} style={{ marginTop: 12 }}>
              <div className={s.stack}>
                <span className={s.label}>Rate (flat)</span>
                <span className={s.mid}>{best.rate}% · {best.days} days</span>
              </div>
              <div className={s.stack} style={{ textAlign: "right" }}>
                <span className={s.label}>You repay about</span>
                <span className={s.mid}>{naira(Math.round(total))}</span>
              </div>
            </div>
            <p className={s.small} style={{ marginTop: 8 }}>
              {naira(o.min_amount)}–{naira(o.max_amount)} · {naira(o.available_amount)} available · lengths {o.terms.map((t) => t.days).join(", ")} days
            </p>
          </Link>
        ))
      )}
      <p className={s.note}>Rates are capped by Celeray. Late fees are capped. There is no chat between lenders and borrowers; Celeray handles reminders and collection.</p>
    </div>
  );
}
