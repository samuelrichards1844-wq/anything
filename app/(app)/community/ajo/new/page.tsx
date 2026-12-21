"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ListOrdered, X } from "lucide-react";
import { Segmented } from "@/components/ui";
import { useMoney } from "@/components/money/useMoney";
import { naira } from "@/lib/format";
import { AJO_UNIT, type AjoGroup } from "../ajo";

const toNum = (s: string) => Number(s.replace(/[^\d]/g, "")) || 0;

export default function NewAjoPage() {
  const router = useRouter();
  const { run, busy, toast } = useMoney();
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("5,000");
  const [slots, setSlots] = useState("12");
  const [freq, setFreq] = useState<AjoGroup["frequency"]>("weekly");
  const [first, setFirst] = useState(() => new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
  const [lateFee, setLateFee] = useState("2");
  const [mode, setMode] = useState<"any_member" | "invite">("any_member");
  const [join, setJoin] = useState(true);

  const each = toNum(amount);
  const n = Math.min(50, toNum(slots));
  const payout = each * n;
  const [one, many] = AJO_UNIT[freq];
  const ready = name.trim().length >= 2 && each >= 500 && n >= 2 && n <= 50 && !!first;

  async function create() {
    const res = await run<{ group_id: string }>("ajo_create", {
      p_name: name.trim(), p_amount: each, p_frequency: freq, p_slots: n, p_first_due: first,
      p_join_mode: mode, p_late_fee_pct: Number(lateFee) || 0, p_join: join,
    }, { success: "Group created. Members have been told.", refresh: false });
    if (res.ok) router.replace(`/community/ajo/${res.group_id}`);
  }

  return (
    <main className="c-screen">
      <header className="c-subheader">
        <button type="button" className="c-icon-btn plain" aria-label="Close" onClick={() => router.back()}><X size={22} /></button>
        <div className="titles"><h1 className="c-h2">New ajo group</h1></div>
        <span className="c-pill">Admin</span>
      </header>

      <section className="c-card">
        <label className="c-label" htmlFor="nm">Group name</label>
        <input id="nm" className="c-input" maxLength={60} value={name} onChange={e => setName(e.target.value)} placeholder="Youth Weekly 2" />

        <div className="c-grid2" style={{ marginTop: 14 }}>
          <div>
            <label className="c-label" htmlFor="amt">Each member pays</label>
            <input id="amt" className="c-input" inputMode="numeric" value={amount}
              onChange={e => { const v = toNum(e.target.value); setAmount(v ? v.toLocaleString("en-NG") : ""); }} />
          </div>
          <div>
            <label className="c-label" htmlFor="sl">Members</label>
            <input id="sl" className="c-input" inputMode="numeric" value={slots} onChange={e => setSlots(e.target.value.replace(/\D/g, "").slice(0, 2))} />
          </div>
        </div>

        <label className="c-label" style={{ marginTop: 14 }}>How often</label>
        <Segmented value={freq} onChange={setFreq} options={[
          { value: "daily", label: "Daily" }, { value: "weekly", label: "Weekly" }, { value: "monthly", label: "Monthly" },
        ]} />

        <div className="c-grid2" style={{ marginTop: 14 }}>
          <div>
            <label className="c-label" htmlFor="fd">First due date</label>
            <input id="fd" className="c-input" type="date" value={first} min={new Date().toISOString().slice(0, 10)} onChange={e => setFirst(e.target.value)} />
          </div>
          <div>
            <label className="c-label" htmlFor="lf">Late fee after 3 days</label>
            <input id="lf" className="c-input" inputMode="decimal" value={lateFee} onChange={e => setLateFee(e.target.value.replace(/[^\d.]/g, "").slice(0, 4))} />
          </div>
        </div>

        <label className="c-label" style={{ marginTop: 14 }}>Who can join</label>
        <div className="c-grid2">
          {(["any_member", "invite"] as const).map(m => (
            <button key={m} type="button" className={`c-btn ${mode === m ? "outline-green" : "outline"}`}
              style={mode === m ? { background: "var(--c-mint)" } : undefined} onClick={() => setMode(m)}>
              {m === "any_member" ? "Any member" : "By invite"}
            </button>
          ))}
        </div>
        <label className="c-row" style={{ gap: 10, marginTop: 14, fontSize: 14 }}>
          <input type="checkbox" checked={join} onChange={e => setJoin(e.target.checked)} /> I&apos;m taking a slot myself
        </label>
      </section>

      <section className="c-card c-row" style={{ alignItems: "flex-start", gap: 12 }}>
        <span className="c-icon-tile"><ListOrdered size={18} /></span>
        <div>
          <div className="c-strong">Payout order</div>
          <div className="c-small">You&apos;ll arrange members in order once the group fills. Members see it before the first contribution.</div>
        </div>
      </section>

      <section className="c-card dark">
        <div className="c-spread c-small"><span>Each payout</span><span>Runs {n} {n === 1 ? one : many}</span></div>
        <div className="c-money" style={{ fontSize: 30, margin: "6px 0 4px" }}>{naira(payout)}</div>
        <div className="c-small">Less the 1% payout fee · {n} payouts in total · late fee {Number(lateFee) || 0}%</div>
      </section>

      <button type="button" className="c-btn block lg" disabled={!ready || busy !== null} onClick={create}>
        {busy ? "Creating…" : "Create group"}
      </button>
      {toast}
    </main>
  );
}
