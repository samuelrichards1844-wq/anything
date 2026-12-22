"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { BottomBar, Chips, Switch } from "@/components/ui";
import { useMoney } from "@/components/money/useMoney";
import { naira } from "@/lib/format";
import { ASK_PURPOSES, everyLabel, LENGTHS, quote, rateCap } from "../../market";

const toNum = (s: string) => Number(s.replace(/[^\d]/g, "")) || 0;
const money = (s: string) => { const n = toNum(s); return n ? n.toLocaleString("en-NG") : ""; };
const DEFAULT_MAX: Record<number, string> = { 7: "3", 14: "4", 30: "6", 60: "10", 90: "14" };

/** Borrower posts what they need; lenders answer with offers. */
export default function AskForm({ left, limitLabel, communityName }: { left: number; limitLabel: string; communityName: string | null }) {
  const router = useRouter();
  const { run, busy, toast } = useMoney();
  const [amountText, setAmountText] = useState("50,000");
  const [days, setDays] = useState<string>("30");
  const [every, setEvery] = useState<0 | 15 | 30>(0);
  const [capOn, setCapOn] = useState(true);
  const [maxRate, setMaxRate] = useState(DEFAULT_MAX[30]);
  const [category, setCategory] = useState<string>("");
  const [note, setNote] = useState("");
  const [who, setWho] = useState<"everyone" | "community">("everyone");

  const amount = toNum(amountText);
  const d = Number(days);
  const cap = rateCap(d);
  const rate = Number(maxRate) || 0;
  const worst = capOn && rate > 0 ? quote(amount, rate, d, every) : null;
  const errors = [
    amount < 1000 && "The smallest loan is ₦1,000",
    amount > left && `That's more than your limit allows (${naira(left)} left)`,
    capOn && rate <= 0 && "Set your highest rate, or choose open to offers",
    capOn && rate > cap && `For ${d} days the rate can be at most ${cap}%`,
    !category && "Say what the loan is for",
  ].filter(Boolean) as string[];

  async function post() {
    const res = await run<{ ask_id: string }>("loan_ask_create", {
      p_amount: amount, p_days: d, p_repayment_every: every, p_max_rate: capOn ? rate : null,
      p_category: category, p_purpose: note || null, p_visibility: who,
    }, { success: "Your request is live. We'll tell you when offers come in.", refresh: false });
    if (res.ok) router.replace(`/market/requests/${res.ask_id}`);
  }

  return (
    <main className="c-screen" style={{ paddingBottom: 150 }}>
      <header className="c-subheader">
        <button type="button" className="c-icon-btn plain" aria-label="Close" onClick={() => router.back()}><X size={22} /></button>
        <div className="titles"><h1 className="c-h2">Post a loan request</h1></div>
      </header>

      <section className="c-card">
        <label htmlFor="amt" className="c-label" style={{ fontWeight: 400, color: "var(--c-text-2)", fontSize: 14 }}>How much do you need?</label>
        <div className="c-row" style={{ gap: 10, borderBottom: "2px solid var(--c-green)", padding: "6px 0 8px" }}>
          <span className="c-money" style={{ fontSize: 30, color: "var(--c-text-3)" }}>{"\u20A6"}</span>
          <input id="amt" inputMode="numeric" value={amountText} onChange={e => setAmountText(money(e.target.value))}
            className="c-money" style={{ fontSize: 30, border: 0, outline: "none", background: "transparent", width: "100%" }} />
        </div>
        <div className="c-small" style={{ margin: "10px 0 14px", fontSize: 13 }}>{limitLabel}: {naira(left)} left</div>
        <div className="c-label">For how long?</div>
        <Chips value={days} onChange={v => { setDays(v); setMaxRate(DEFAULT_MAX[Number(v)]); }} scroll
          options={LENGTHS.map(l => ({ value: String(l), label: `${l} days` }))} />
      </section>

      <section className="c-card">
        <div className="c-h3" style={{ marginBottom: 12 }}>How you'll repay</div>
        <div className="c-grid3">
          {([[0, "One payment"], [15, "Every 15 days"], [30, "Monthly"]] as const).map(([v, label]) => (
            <button key={v} type="button" className={`c-btn sm ${every === v ? "outline-green" : "outline"}`} style={every === v ? { background: "var(--c-mint)" } : undefined}
              disabled={v !== 0 && v >= d} onClick={() => setEvery(v)}>{label}</button>
          ))}
        </div>
      </section>

      <section className="c-card">
        <div className="c-spread">
          <div>
            <div className="c-h3">Highest rate you'll pay</div>
            <div className="c-small">{capOn ? "Lenders can't offer above this" : "Open to offers: lenders set the rate, up to the platform cap"}</div>
          </div>
          <Switch checked={capOn} label="Set a highest rate" onChange={setCapOn} />
        </div>
        {capOn && (
          <div className="c-row" style={{ gap: 6, marginTop: 12 }}>
            <input className="c-input" style={{ width: 90, textAlign: "right" }} inputMode="decimal" aria-label="Highest flat rate"
              value={maxRate} onChange={e => setMaxRate(e.target.value.replace(/[^\d.]/g, "").slice(0, 5))} />
            <span className="c-small">% flat for {d} days · at most {cap}%</span>
          </div>
        )}
        {worst && amount >= 1000 && (
          <div className="c-note" style={{ marginTop: 12 }}><span>
            At {rate}% you'd repay at most <strong>{naira(worst.total)}</strong>
            {worst.schedule.length > 1 ? `, as ${worst.schedule.length} payments ${everyLabel(every, d).toLowerCase()}` : " in one payment"}. Lower offers cost you less.
          </span></div>
        )}
      </section>

      <section className="c-card">
        <div className="c-h3" style={{ marginBottom: 10 }}>What it's for</div>
        <Chips value={category} onChange={setCategory} scroll options={ASK_PURPOSES.map(p => ({ value: p, label: p }))} />
        <textarea className="c-input" rows={3} maxLength={140} placeholder="A line for lenders (optional), e.g. restocking before December"
          value={note} onChange={e => setNote(e.target.value)} style={{ marginTop: 12, resize: "none" }} />
        <div className="c-tiny" style={{ textAlign: "right" }}>{note.length}/140</div>
      </section>

      <section className="c-card">
        <div className="c-h3" style={{ marginBottom: 10 }}>Who can see it</div>
        <Chips value={who} onChange={setWho} options={[
          { value: "everyone", label: "All lenders" },
          ...(communityName ? [{ value: "community" as const, label: `Lenders in ${communityName}` }] : []),
        ]} />
        <div className="c-small" style={{ marginTop: 8 }}>
          Lenders see your account health, tier and repayment record, never your phone number or wallet.
        </div>
      </section>

      <BottomBar note={errors[0] || "Open for 7 days. Nothing is agreed until you accept an offer and sign."}>
        <button type="button" className="c-btn block lg" disabled={errors.length > 0 || busy !== null} onClick={post}>
          {busy ? "Posting…" : "Post request"}
        </button>
      </BottomBar>
      {toast}
    </main>
  );
}
