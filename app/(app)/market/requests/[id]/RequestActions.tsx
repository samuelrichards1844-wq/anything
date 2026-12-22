"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BottomBar } from "@/components/ui";
import { useMoney } from "@/components/money/useMoney";
import { naira } from "@/lib/format";
import { everyLabel, PLATFORM_FEE_PCT, quote, rateCap } from "../../market";

const toNum = (s: string) => Number(s.replace(/[^\d]/g, "")) || 0;
const money = (s: string) => { const n = toNum(s); return n ? n.toLocaleString("en-NG") : ""; };

export function CancelAsk({ id }: { id: string }) {
  const { run, busy, toast } = useMoney();
  const [sure, setSure] = useState(false);
  return (
    <>
      <button type="button" className="c-btn block outline danger" disabled={busy !== null}
        onClick={() => sure ? run("loan_ask_cancel", { p_ask_id: id }, { success: "Request withdrawn. Lenders' money has been released." }) : setSure(true)}>
        {sure ? "Tap again to withdraw the request" : "Withdraw request"}
      </button>
      {toast}
    </>
  );
}

export function AcceptOffer({ id, label }: { id: string; label: string }) {
  const router = useRouter();
  const { run, busy, toast } = useMoney();
  const [sure, setSure] = useState(false);
  async function accept() {
    const res = await run<{ loan_id: string }>("loan_bid_accept", { p_bid_id: id }, { refresh: false });
    if (res.ok) router.replace(`/market/loans/${res.loan_id}`);
  }
  return (
    <>
      <button type="button" className="c-btn block" disabled={busy !== null} onClick={() => sure ? accept() : setSure(true)}>
        {busy ? "Accepting…" : sure ? "Tap again to accept" : label}
      </button>
      {sure && !busy && <div className="c-tiny" style={{ textAlign: "center", marginTop: 6 }}>The other offers close. You sign the agreement next.</div>}
      {toast}
    </>
  );
}

export function WithdrawOffer({ id }: { id: string }) {
  const { run, busy, toast } = useMoney();
  return (
    <>
      <button type="button" className="c-btn sm outline" disabled={busy !== null}
        onClick={() => run("loan_bid_withdraw", { p_bid_id: id }, { success: "Offer withdrawn. The money is back in your wallet." })}>
        Withdraw offer
      </button>
      {toast}
    </>
  );
}

/** Lender's offer on a request: amount, rate and late fees, with what it means for both sides. */
export function MakeOffer({ askId, amount, days, every, maxRate, wallet }: {
  askId: string; amount: number; days: number; every: number; maxRate: number | null; wallet: number;
}) {
  const { run, busy, toast } = useMoney();
  const ceiling = Math.min(maxRate ?? Infinity, rateCap(days));
  const [amt, setAmt] = useState((wallet >= 1000 ? Math.min(amount, Math.floor(wallet)) : amount).toLocaleString("en-NG"));
  const [rate, setRate] = useState(String(maxRate ?? Math.min(5, ceiling)));
  const [note, setNote] = useState("");
  const [lateDay, setLateDay] = useState("0.5");
  const [lateCap, setLateCap] = useState("10");
  const [more, setMore] = useState(false);

  const a = toNum(amt), r = Number(rate) || 0;
  const q = quote(a, r, days, every);
  const earn = q.interest - Math.round(q.interest * PLATFORM_FEE_PCT / 2) / 100;
  const errors = [
    a < 1000 && "Offer at least ₦1,000",
    a > amount && `They asked for ${naira(amount)}`,
    a > wallet && `Your wallet has ${naira(wallet)}`,
    r <= 0 && "Set a rate above 0%",
    r > ceiling && (maxRate !== null && maxRate <= rateCap(days) ? `They take offers up to ${maxRate}%` : `For ${days} days the rate can be at most ${ceiling}%`),
    (Number(lateDay) > 1 || Number(lateCap) > 10) && "Late fees: up to 1% a day and 10% in all",
  ].filter(Boolean) as string[];

  return (
    <>
      <section className="c-card">
        <div className="c-h3" style={{ marginBottom: 12 }}>Your offer</div>
        <div className="c-grid2">
          <div><label className="c-label" htmlFor="oa">Amount</label><input id="oa" className="c-input" inputMode="numeric" value={amt} onChange={e => setAmt(money(e.target.value))} /></div>
          <div><label className="c-label" htmlFor="or">Flat rate (%)</label><input id="or" className="c-input" inputMode="decimal" value={rate} onChange={e => setRate(e.target.value.replace(/[^\d.]/g, "").slice(0, 5))} /></div>
        </div>
        <div className="c-small" style={{ marginTop: 8 }}>
          {maxRate !== null ? `They take offers up to ${maxRate}%.` : "They're open to offers."} You can offer part of the amount.
        </div>
        {a >= 1000 && r > 0 && (
          <div className="c-grid2" style={{ marginTop: 14 }}>
            <div><div className="c-label">They repay</div><div className="c-money" style={{ fontSize: 18 }}>{naira(q.total)}</div>
              <div className="c-tiny">{q.schedule.length > 1 ? `${q.schedule.length} payments, ${everyLabel(every, days).toLowerCase()}` : "One payment"}</div></div>
            <div><div className="c-label">You earn</div><div className="c-money" style={{ fontSize: 18 }}>{naira(earn)}</div>
              <div className="c-tiny">after the platform fee</div></div>
          </div>
        )}
        <textarea className="c-input" rows={2} maxLength={140} placeholder="A note to the borrower (optional)"
          value={note} onChange={e => setNote(e.target.value)} style={{ marginTop: 14, resize: "none" }} />
        <button type="button" className="c-btn link" style={{ fontSize: 14, padding: 0, marginTop: 6 }} onClick={() => setMore(m => !m)}>
          {more ? "Hide late fees" : "Late fees: " + lateDay + "% a day, max " + lateCap + "%"}
        </button>
        {more && (
          <div className="c-grid2" style={{ marginTop: 10 }}>
            <div><label className="c-label" htmlFor="ld">Late fee per day (%)</label><input id="ld" className="c-input" inputMode="decimal" value={lateDay} onChange={e => setLateDay(e.target.value.replace(/[^\d.]/g, "").slice(0, 4))} /></div>
            <div><label className="c-label" htmlFor="lc">Late fee cap (%)</label><input id="lc" className="c-input" inputMode="decimal" value={lateCap} onChange={e => setLateCap(e.target.value.replace(/[^\d.]/g, "").slice(0, 4))} /></div>
          </div>
        )}
      </section>
      <BottomBar note={errors[0] || `${naira(a)} is set aside from your wallet while the offer is open. You get it back if it isn't picked.`}>
        <button type="button" className="c-btn block lg" disabled={errors.length > 0 || busy !== null}
          onClick={() => run("loan_bid_create", {
            p_ask_id: askId, p_amount: a, p_rate: r, p_note: note || null,
            p_late_fee_pct_day: Number(lateDay) || 0, p_late_fee_cap_pct: Number(lateCap) || 0,
          }, { success: "Offer sent. We'll tell you if it's picked." })}>
          {busy ? "Sending…" : "Send offer"}
        </button>
      </BottomBar>
      {toast}
    </>
  );
}
