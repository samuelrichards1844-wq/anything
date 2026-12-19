"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import s from "@/components/money/money.module.css";
import { createClient } from "@/lib/db/client";
import { money, naira, newKey, tierName, type MyLoan, type Offer } from "@/lib/money";

const LENGTHS = [7, 14, 30, 60, 90];
type Demand = { amount_band: string; days: number; requests: number };

/** Market · Lend: my ads, approval queue, demand board and the new-ad form (lender accounts). */
export default function LendPage() {
  const [ads, setAds] = useState<Offer[]>([]);
  const [queue, setQueue] = useState<MyLoan[]>([]);
  const [lent, setLent] = useState<MyLoan[]>([]);
  const [demand, setDemand] = useState<Demand[]>([]);
  const [me, setMe] = useState<{ wallet_balance: number; balance_locked: number; role: string; market_role: string | null } | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ min: "10000", max: "100000", total: "200000", every: 15, mode: "approval", minHealth: "60", rates: { 30: "5" } as Record<number, string> });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({});

  const load = useCallback(async () => {
    const db = createClient();
    const { data: { user } } = await db.auth.getUser();
    const [a, l, d, p] = await Promise.all([
      db.from("market_offers").select("*").eq("is_mine", true).order("created_at", { ascending: false }),
      db.from("my_loans").select("*").eq("my_side", "lender").order("created_at", { ascending: false }),
      db.from("market_demand").select("*"),
      user ? db.from("profiles").select("wallet_balance, balance_locked, role, market_role").eq("id", user.id).single() : Promise.resolve({ data: null }),
    ]);
    setAds((a.data ?? []) as Offer[]);
    const loans = (l.data ?? []) as MyLoan[];
    setQueue(loans.filter((x) => x.status === "requested"));
    setLent(loans.filter((x) => ["active", "overdue", "repaid", "defaulted"].includes(x.status)));
    setDemand((d.data ?? []) as Demand[]);
    setMe(p.data as typeof me);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function act(fn: string, args: Record<string, unknown>, ok: string) {
    setBusy(true);
    setMsg({});
    const r = await money(fn, args);
    setBusy(false);
    if (!r.success) setMsg({ err: r.error });
    else { setMsg({ ok }); setShowForm(false); load(); }
  }

  const terms = Object.entries(form.rates).filter(([, r]) => r !== "").map(([d, r]) => ({ days: Number(d), rate: Number(r) }));
  const isLender = me?.market_role === "lender" || me?.market_role === "business_lender";
  const earned = lent.reduce((sum, l) => sum + Math.max(0, l.repaid - l.principal), 0);
  const inUse = lent.filter((l) => ["active", "overdue"].includes(l.status)).reduce((sum, l) => sum + l.principal, 0);

  return (
    <div className={s.page}>
      <Link href="/market" className={s.link}>← Market</Link>
      <h1 className={s.title}>Lend</h1>
      <p className={s.sub}>Post an ad; the money is locked while it's live so payouts are instant. Borrowers only see your username and stats.</p>
      {msg.err && <div className={s.error}>{msg.err}</div>}
      {msg.ok && <div className={s.ok}>{msg.ok}</div>}

      {me && !isLender && (me.market_role ? (
        <div className={s.card}><p className={s.note}>Your account is set up as a borrower. One account holds one role; switching to lending goes through support.</p></div>
      ) : (
        <div className={s.card}>
          <p className={s.note}>You haven&apos;t picked a Market role yet. Become a lender to post loan ads with your own terms. One account holds one role; changing it later goes through support.</p>
          <button className={s.btn} disabled={busy} onClick={async () => {
            setBusy(true);
            const r = await fetch("/backend/me/market-role", { method: "PUT", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ role: "lender" }) });
            setBusy(false);
            if (!r.ok) setMsg({ err: ((await r.json().catch(() => ({}))) as { error?: { message?: string } }).error?.message ?? "Could not set your role" });
            else { setMsg({ ok: "You're set up as a lender." }); load(); }
          }}>Become a lender</button>
        </div>
      ))}

      <div className={s.pots}>
        <div className={s.pot}><span className={s.label}>Locked in ads</span><div className={s.mid}>{naira(me?.balance_locked)}</div></div>
        <div className={s.pot}><span className={s.label}>Money in use</span><div className={s.mid}>{naira(inUse)}</div></div>
        <div className={s.pot}><span className={s.label}>Earned</span><div className={s.mid}>{naira(earned)}</div></div>
      </div>

      {queue.length > 0 && <div className={s.sectionTitle}>Approval queue</div>}
      {queue.map((l) => (
        <Link key={l.id} href={`/market/loans/${l.id}`} className={s.card}>
          <div className={s.row}><b>@{l.other_handle} · {naira(l.principal)} for {l.days} days</b><span className={`${s.badge} ${s.badgeWarn}`}>Respond</span></div>
          <p className={s.small}>{tierName(l.other_role)} · {l.borrower_loans_repaid} loans repaid · health {l.other_health}{l.purpose ? ` · ${l.purpose}` : ""}</p>
        </Link>
      ))}

      <div className={s.row}>
        <div className={s.sectionTitle}>My ads</div>
        {isLender && !showForm && <button className={`${s.btn} ${s.btnSmall}`} onClick={() => setShowForm(true)}>New ad</button>}
      </div>

      {showForm && (
        <div className={s.card}>
          <span className={s.label}>New loan ad</span>
          <div className={s.row} style={{ marginTop: 10 }}>
            <div className={s.field} style={{ flex: 1 }}><span className={s.small}>Smallest</span><input className={s.input} inputMode="numeric" value={form.min} onChange={(e) => setForm({ ...form, min: e.target.value.replace(/\D/g, "") })} /></div>
            <div className={s.field} style={{ flex: 1 }}><span className={s.small}>Largest</span><input className={s.input} inputMode="numeric" value={form.max} onChange={(e) => setForm({ ...form, max: e.target.value.replace(/\D/g, "") })} /></div>
          </div>
          <div className={s.field}><span className={s.small}>Money to lock (Available: {naira(me?.wallet_balance)})</span><input className={s.input} inputMode="numeric" value={form.total} onChange={(e) => setForm({ ...form, total: e.target.value.replace(/\D/g, "") })} /></div>
          <span className={s.small}>Flat rate (%) for each length you offer. Leave blank to skip a length.</span>
          <div className={s.chips}>
            {LENGTHS.map((d) => (
              <label key={d} className={s.chip} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                {d}d
                <input style={{ width: 44, border: 0, background: "transparent", fontSize: 14 }} inputMode="decimal" placeholder="—" value={form.rates[d] ?? ""}
                  onChange={(e) => setForm({ ...form, rates: { ...form.rates, [d]: e.target.value.replace(/[^\d.]/g, "") } })} aria-label={`Rate for ${d} days`} />%
              </label>
            ))}
          </div>
          <span className={s.small}>Repayment every</span>
          <div className={s.chips}>
            {[7, 15, 30].map((e) => <button key={e} className={`${s.chip} ${form.every === e ? s.chipOn : ""}`} onClick={() => setForm({ ...form, every: e })}>{e} days</button>)}
          </div>
          <div className={s.chips}>
            {(["approval", "instant"] as const).map((m) => <button key={m} className={`${s.chip} ${form.mode === m ? s.chipOn : ""}`} onClick={() => setForm({ ...form, mode: m })}>{m === "instant" ? "Instant payout" : "I approve each request"}</button>)}
          </div>
          <div className={s.field}><span className={s.small}>Minimum account health</span><input className={s.input} inputMode="numeric" value={form.minHealth} onChange={(e) => setForm({ ...form, minHealth: e.target.value.replace(/\D/g, "") })} /></div>
          <div className={s.btnRow}>
            <button className={`${s.btn} ${s.btnGhost}`} onClick={() => setShowForm(false)}>Cancel</button>
            <button className={s.btn} disabled={busy || !terms.length} onClick={() => act("loan_offer_create", {
              p_min: Number(form.min), p_max: Number(form.max), p_terms: terms, p_total: Number(form.total), p_repayment_every: form.every,
              p_mode: form.mode, p_min_health: Number(form.minHealth) || 0, p_key: newKey(),
            }, "Ad is live. The money is locked.")}>Lock {naira(form.total)} and post</button>
          </div>
        </div>
      )}

      {ads.length === 0 && !showForm ? <div className={s.empty}>No ads yet.</div> : ads.map((o) => (
        <div key={o.id} className={s.card}>
          <div className={s.row}>
            <b>{naira(o.min_amount)}–{naira(o.max_amount)}</b>
            <span className={`${s.badge} ${o.status === "active" ? "" : s.badgeMuted}`}>{o.status}</span>
          </div>
          <p className={s.small}>{o.terms.map((t) => `${t.rate}% · ${t.days}d`).join(" · ")} · {naira(o.available_amount)} left · {o.mode}</p>
          {o.status !== "ended" && (
            <div className={s.btnRow} style={{ marginTop: 10 }}>
              <button className={`${s.btn} ${s.btnGhost} ${s.btnSmall}`} disabled={busy}
                onClick={() => act("loan_offer_set_status", { p_offer_id: o.id, p_status: o.status === "active" ? "paused" : "active" }, "Updated")}>{o.status === "active" ? "Pause" : "Resume"}</button>
              <button className={`${s.btn} ${s.btnGhost} ${s.btnSmall}`} disabled={busy}
                onClick={() => act("loan_offer_set_status", { p_offer_id: o.id, p_status: "ended" }, "Ad ended. Unused money is back in Available.")}>End ad</button>
            </div>
          )}
        </div>
      ))}

      <div className={s.sectionTitle}>Demand board · last 30 days</div>
      <div className={s.card}>
        {demand.length === 0 ? <span className={s.small}>No requests yet.</span> : (
          <div className={s.list}>
            {demand.sort((a, b) => b.requests - a.requests).map((d) => (
              <div key={`${d.amount_band}-${d.days}`} className={s.listItem}><span>{d.amount_band} · {d.days} days</span><b>{d.requests} requests</b></div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
