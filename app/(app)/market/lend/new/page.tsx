"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { BottomBar, Switch } from "@/components/ui";
import { useMoney } from "@/components/money/useMoney";
import { createClient } from "@/lib/supabase/client";
import { naira } from "@/lib/format";
import { TIERS, tierName } from "@/lib/money/tiers";
import { LENGTHS } from "../../market";

const toNum = (s: string) => Number(s.replace(/[^\d]/g, "")) || 0;
const money = (s: string) => { const n = toNum(s); return n ? n.toLocaleString("en-NG") : ""; };
const DEFAULT_RATE: Record<number, string> = { 7: "2", 14: "3", 30: "5", 60: "9", 90: "12" };
const CAP_30 = 10; // platform_settings.loan_rate_cap_pct_30d

export default function NewAdPage() {
  const router = useRouter();
  const { run, busy, toast } = useMoney();
  const [wallet, setWallet] = useState<number | null>(null);
  const [min, setMin] = useState("5,000");
  const [max, setMax] = useState("100,000");
  const [lock, setLock] = useState("500,000");
  const [on, setOn] = useState<Record<number, boolean>>({ 7: false, 14: true, 30: true, 60: true, 90: false });
  const [rate, setRate] = useState<Record<number, string>>(DEFAULT_RATE);
  const [every, setEvery] = useState<0 | 15 | 30>(15);
  const [lateDay, setLateDay] = useState("0.5");
  const [lateCap, setLateCap] = useState("10");
  const [minRole, setMinRole] = useState("contributor");
  const [minHealth, setMinHealth] = useState("60");
  const [noOverdue, setNoOverdue] = useState(true);

  useEffect(() => {
    const sb = createClient();
    sb.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return;
      const { data } = await sb.from("profiles").select("wallet_balance").eq("id", user.id).single();
      setWallet(Number(data?.wallet_balance ?? 0));
    });
  }, []);

  const terms = LENGTHS.filter(d => on[d]).map(d => ({ days: d, rate: Number(rate[d]) || 0 }));
  const tooHigh = terms.find(t => t.rate > CAP_30 * Math.max(1, t.days / 30));
  const errors = [
    toNum(min) < 1000 && "Smallest loan is ₦1,000 or more",
    toNum(max) < toNum(min) && "Largest must be at least the smallest",
    toNum(lock) < toNum(max) && "Money to lock must cover the largest loan",
    wallet !== null && toNum(lock) > wallet && "That's more than your wallet holds",
    terms.length === 0 && "Offer at least one loan length",
    terms.some(t => t.rate <= 0) && "Every rate must be above 0%",
    tooHigh && `${tooHigh.days} days can be at most ${CAP_30 * Math.max(1, tooHigh.days / 30)}%`,
  ].filter(Boolean) as string[];

  async function post() {
    const res = await run("loan_offer_create", {
      p_min: toNum(min), p_max: toNum(max), p_terms: terms, p_total: toNum(lock), p_repayment_every: every,
      p_late_fee_pct_day: Number(lateDay) || 0, p_late_fee_cap_pct: Number(lateCap) || 0,
      p_min_role: minRole, p_min_health: Number(minHealth) || 0, p_no_overdue: noOverdue,
    }, { success: "Your ad is live", refresh: false });
    if (res.ok) router.replace("/market?side=lend");
  }

  return (
    <main className="c-screen" style={{ paddingBottom: 140 }}>
      <header className="c-subheader">
        <button type="button" className="c-icon-btn plain" aria-label="Close" onClick={() => router.back()}><X size={22} /></button>
        <div className="titles"><h1 className="c-h2">New loan ad</h1></div>
      </header>

      <section className="c-card">
        <div className="c-h3" style={{ marginBottom: 12 }}>Amounts</div>
        <div className="c-grid3">
          <div><label className="c-label" htmlFor="mn">Smallest</label><input id="mn" className="c-input" inputMode="numeric" value={min} onChange={e => setMin(money(e.target.value))} /></div>
          <div><label className="c-label" htmlFor="mx">Largest</label><input id="mx" className="c-input" inputMode="numeric" value={max} onChange={e => setMax(money(e.target.value))} /></div>
          <div><label className="c-label" htmlFor="lk">Money to lock</label><input id="lk" className="c-input ok" inputMode="numeric" value={lock} onChange={e => setLock(money(e.target.value))} /></div>
        </div>
        <div className="c-small" style={{ marginTop: 8 }}>Wallet available to lock: {wallet === null ? "…" : naira(wallet)}</div>
      </section>

      <section className="c-card">
        <div className="c-h3">Loan lengths and flat rates</div>
        <div className="c-small" style={{ marginBottom: 6 }}>Tap a length to offer it · at most {CAP_30}% per 30 days</div>
        {LENGTHS.map(d => (
          <div key={d} className="c-spread" style={{ padding: "10px 0", borderTop: "1px solid var(--c-line)" }}>
            <div className="c-row" style={{ gap: 12 }}>
              <Switch checked={on[d]} label={`Offer ${d} days`} onChange={v => setOn(o => ({ ...o, [d]: v }))} />
              <span className="c-strong">{d} days</span>
            </div>
            <div className="c-row" style={{ gap: 4 }}>
              <input className="c-input" style={{ width: 80, textAlign: "right" }} inputMode="decimal" disabled={!on[d]} aria-label={`Rate for ${d} days`}
                value={rate[d]} onChange={e => setRate(r => ({ ...r, [d]: e.target.value.replace(/[^\d.]/g, "").slice(0, 5) }))} />
              <span className="c-small">%</span>
            </div>
          </div>
        ))}
      </section>

      <section className="c-card">
        <div className="c-h3" style={{ marginBottom: 12 }}>Repayment and late fees</div>
        <div className="c-grid3">
          {([[0, "One payment"], [15, "Every 15 days"], [30, "Monthly"]] as const).map(([v, label]) => (
            <button key={v} type="button" className={`c-btn sm ${every === v ? "outline-green" : "outline"}`} style={every === v ? { background: "var(--c-mint)" } : undefined}
              onClick={() => setEvery(v)}>{label}</button>
          ))}
        </div>
        <div className="c-grid2" style={{ marginTop: 14 }}>
          <div><label className="c-label" htmlFor="ld">Late fee per day (%)</label><input id="ld" className="c-input" inputMode="decimal" value={lateDay} onChange={e => setLateDay(e.target.value.replace(/[^\d.]/g, "").slice(0, 4))} /></div>
          <div><label className="c-label" htmlFor="lc">Late fee cap (%)</label><input id="lc" className="c-input" inputMode="decimal" value={lateCap} onChange={e => setLateCap(e.target.value.replace(/[^\d.]/g, "").slice(0, 4))} /></div>
        </div>
        <div className="c-small" style={{ marginTop: 8 }}>Late fees start after the 3-day grace period, up to 1% a day and 10% in all. Early repayers pay interest only for days used.</div>
      </section>

      <section className="c-card">
        <div className="c-h3" style={{ marginBottom: 12 }}>Who can request</div>
        <div className="c-grid2">
          <div>
            <label className="c-label" htmlFor="mr">Lowest tier</label>
            <select id="mr" className="c-input" value={minRole} onChange={e => setMinRole(e.target.value)}>
              {TIERS.map(t => <option key={t} value={t}>{tierName(t)}</option>)}
            </select>
          </div>
          <div><label className="c-label" htmlFor="mh">Lowest account health</label><input id="mh" className="c-input" inputMode="numeric" value={minHealth} onChange={e => setMinHealth(e.target.value.replace(/\D/g, "").slice(0, 3))} /></div>
        </div>
        <label className="c-row" style={{ gap: 10, marginTop: 12, fontSize: 14 }}>
          <input type="checkbox" checked={noOverdue} onChange={e => setNoOverdue(e.target.checked)} /> No overdue loans anywhere on Celeray
        </label>
      </section>

      <BottomBar note={errors[0] || `${naira(toNum(lock))} will be locked from your wallet. Each request waits 10 minutes for your approval.`}>
        <button type="button" className="c-btn block lg" disabled={errors.length > 0 || busy !== null} onClick={post}>
          {busy ? "Posting…" : "Post ad"}
        </button>
      </BottomBar>
      {toast}
    </main>
  );
}
