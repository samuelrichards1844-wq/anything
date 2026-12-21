"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { BottomBar, Chips, SubHeader } from "@/components/ui";
import { useMoney } from "@/components/money/useMoney";
import { naira } from "@/lib/format";
import { longDate, quote, type OfferRow } from "../../../market";

const PURPOSES = ["Business stock", "School fees", "Rent", "Medical", "Other"] as const;
const ORD = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th"];

export default function RequestClient({ offer: o, amount, days, rate, verified }: {
  offer: OfferRow; amount: number; days: number; rate: number; verified: boolean;
}) {
  const router = useRouter();
  const { run, busy, toast, show } = useMoney();
  const [purpose, setPurpose] = useState<(typeof PURPOSES)[number] | null>(null);
  const q = quote(amount, rate, days, o.repayment_every);

  async function send() {
    const res = await run<{ loan_id: string }>("loan_request",
      { p_offer_id: o.id, p_amount: amount, p_days: days, p_purpose: purpose },
      { refresh: false });
    if (res.ok) { router.replace(`/market/loans/${res.loan_id}`); return; }
    if (res.error === "choose_role") {
      show("First, choose how you use Market");
      router.push(`/market/role?next=${encodeURIComponent(`/market/offer/${o.id}/request?amount=${amount}&days=${days}`)}`);
    }
  }

  return (
    <main className="c-screen" style={{ paddingBottom: 120 }}>
      <SubHeader title="Your loan request" backHref={`/market/offer/${o.id}?amount=${amount}&days=${days}`} />

      {!verified && (
        <Link href="/profile/verification" className="c-note" style={{ display: "block" }}>
          Verify your identity (NIN) before you borrow. It takes a minute. <strong>Verify now</strong>
        </Link>
      )}

      <section className="c-card">
        <div className="c-small">To @{o.lender_handle} · terms from their ad</div>
        <div className="c-money" style={{ fontSize: 32, margin: "4px 0" }}>{naira(amount)}</div>
        <div className="c-small">for {days} days · {rate}% flat</div>

        <div className="c-strong" style={{ margin: "16px 0 8px" }}>Repayment schedule</div>
        {q.schedule.map(s => (
          <div key={s.n} className="c-spread c-card tight" style={{ background: "var(--c-bg)", marginBottom: 8 }}>
            <span>{q.schedule.length === 1 ? "One payment" : `${ORD[s.n - 1] || `${s.n}th`} payment`} · {longDate(s.due)}</span>
            <strong>{naira(s.amount)}</strong>
          </div>
        ))}
        <hr className="c-divider" style={{ margin: "12px 0" }} />
        <div className="c-spread"><span className="c-strong">Total you repay</span><strong style={{ fontSize: 17 }}>{naira(q.total)}</strong></div>
        <div className="c-spread c-small" style={{ marginTop: 4 }}><span>Your half of the platform fee</span><span>{naira(q.fee)}</span></div>
        <div className="c-spread c-small" style={{ marginTop: 4 }}><span>Late fee</span><span>{Number(o.late_fee_pct_day)}% a day, max {Number(o.late_fee_cap_pct)}%</span></div>
      </section>

      <section className="c-card">
        <div className="c-strong" style={{ marginBottom: 10 }}>What&apos;s it for? <span className="c-small" style={{ fontWeight: 400 }}>(optional)</span></div>
        <Chips value={purpose} onChange={v => setPurpose(p => (p === v ? null : v))} options={PURPOSES.map(p => ({ value: p, label: p }))} />
        <div className="c-card tight" style={{ background: "var(--c-bg)", marginTop: 14 }}>
          <strong>The lender will see:</strong> your username, tier, account health, repayment history, ajo record, community standing and the purpose above. Never your real name.
        </div>
      </section>

      <BottomBar note="The lender has 10 minutes to respond. Nothing is taken until you sign.">
        <button type="button" className="c-btn block lg" disabled={busy !== null || !verified} onClick={send}>
          {busy ? "Sending…" : "Send request"}
        </button>
      </BottomBar>
      {toast}
    </main>
  );
}
