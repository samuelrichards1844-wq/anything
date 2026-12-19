"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import s from "@/components/money/money.module.css";
import { createClient } from "@/lib/db/client";
import { initials, money, naira, shortDate, type Offer } from "@/lib/money";

const PURPOSES = ["Business stock", "School fees", "Rent", "Medical", "Other"];
type Quote = { success: boolean; error?: string; interest: number; borrower_fee: number; total: number; instalments: number; every_days: number; schedule: { n: number; due_date: string; amount: number }[]; late_fee_pct_day: number; late_fee_cap_pct: number };

function OfferInner() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const [offer, setOffer] = useState<Offer | null | undefined>(undefined);
  const [amount, setAmount] = useState(Number(params.get("amount")) || 0);
  const [days, setDays] = useState(Number(params.get("days")) || 0);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [purpose, setPurpose] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    createClient().from("market_offers").select("*").eq("id", id).maybeSingle().then(({ data }) => {
      const o = data as Offer | null;
      setOffer(o);
      if (o) {
        setAmount((a) => a || o.min_amount);
        setDays((d) => d || o.terms[0]?.days || 30);
      }
    });
  }, [id]);

  useEffect(() => {
    if (!offer || !amount || !days) return;
    const t = setTimeout(() => {
      money("loan_quote", { p_offer_id: id, p_amount: amount, p_days: days }).then((q) => setQuote(q as Quote));
    }, 250);
    return () => clearTimeout(t);
  }, [offer, amount, days, id]);

  async function request() {
    setBusy(true);
    setError("");
    const r = await money("loan_request", { p_offer_id: id, p_amount: amount, p_days: days, p_purpose: purpose });
    setBusy(false);
    if (!r.success) return setError(r.error ?? "Could not send the request");
    router.push(`/market/loans/${r.loan_id}`);
  }

  if (offer === undefined) return <div className={s.page}><div className={s.empty}>Loading…</div></div>;
  if (!offer) return <div className={s.page}><div className={s.empty}>This offer is no longer available. <Link href="/market" className={s.link}>Back to Market</Link></div></div>;

  return (
    <div className={s.page}>
      <Link href="/market" className={s.link}>← Market</Link>
      <h1 className={s.title}>Loan offer</h1>
      <div className={s.card}>
        <div className={s.row} style={{ justifyContent: "flex-start" }}>
          <div className={s.avatar}>{initials(offer.lender_handle)}</div>
          <div className={s.stack}>
            <span className={s.handle}>@{offer.lender_handle} · {offer.lender_role}</span>
            <span className={s.small}>{offer.lender_loans_funded} loans · health {offer.lender_health} · {offer.mode === "instant" ? "pays out instantly" : "approves requests"}</span>
          </div>
        </div>
      </div>

      <div className={s.card}>
        <span className={s.label}>Lender's terms</span>
        <div className={s.list}>
          <div className={s.listItem}><span>Amount</span><b>{naira(offer.min_amount)}–{naira(offer.max_amount)}</b></div>
          <div className={s.listItem}><span>Rates (flat)</span><b>{offer.terms.map((t) => `${t.rate}% · ${t.days} days`).join(" · ")}</b></div>
          <div className={s.listItem}><span>Repayment</span><b>Every {offer.repayment_every} days</b></div>
          <div className={s.listItem}><span>Money available</span><b>{naira(offer.available_amount)}</b></div>
          <div className={s.listItem}><span>Who can request</span><b>{offer.min_role !== "newcomer" ? `${offer.min_role} tier+, ` : ""}level {offer.min_kyc_level}+{offer.min_health ? `, health ${offer.min_health}+` : ""}</b></div>
        </div>
      </div>

      <div className={s.card}>
        <span className={s.label}>Work it out</span>
        <div className={s.field} style={{ marginTop: 8 }}>
          <input className={s.input} inputMode="numeric" value={amount ? amount.toLocaleString("en-NG") : ""}
            onChange={(e) => setAmount(Number(e.target.value.replace(/[^\d]/g, "")) || 0)} aria-label="Amount" />
        </div>
        <div className={s.chips}>
          {offer.terms.map((t) => (
            <button key={t.days} className={`${s.chip} ${days === t.days ? s.chipOn : ""}`} onClick={() => setDays(t.days)}>{t.days} days</button>
          ))}
        </div>
        {quote && !quote.success && <div className={s.error}>{quote.error}</div>}
        {quote?.success && (
          <>
            <div className={s.row} style={{ marginTop: 8 }}>
              <div className={s.stack}><span className={s.label}>You repay in total</span><span className={s.big}>{naira(quote.total)}</span></div>
              <span className={s.small}>{quote.instalments} payment{quote.instalments > 1 ? "s" : ""} of about {naira(quote.schedule[0]?.amount)}</span>
            </div>
            <p className={s.small}>Interest {naira(quote.interest)} · your half of the platform fee {naira(quote.borrower_fee)}</p>
            <div className={s.list}>
              {quote.schedule.map((p) => (
                <div key={p.n} className={s.listItem}><span>Payment {p.n} · {shortDate(p.due_date)}</span><b>{naira(p.amount)}</b></div>
              ))}
            </div>
            <p className={s.note}>Late fee {quote.late_fee_pct_day}% a day on the missed payment, at most {quote.late_fee_cap_pct}%. Early repayment is allowed.</p>
          </>
        )}
        <span className={s.label}>What's it for? (optional)</span>
        <div className={s.chips}>
          {PURPOSES.map((p) => (
            <button key={p} className={`${s.chip} ${purpose === p ? s.chipOn : ""}`} onClick={() => setPurpose(purpose === p ? null : p)}>{p}</button>
          ))}
        </div>
        <p className={s.note}>The lender will see your username, tier, account health, repayment history, ajo record and the purpose above. Never your real name.</p>
        {error && <div className={s.error}>{error}</div>}
        <button className={s.btn} disabled={busy || !quote?.success} onClick={request}>
          {busy ? "Sending…" : `Request ${naira(amount)}`}
        </button>
      </div>
    </div>
  );
}

export default function OfferPage() {
  return <Suspense><OfferInner /></Suspense>;
}
