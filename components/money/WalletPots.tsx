"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import s from "./money.module.css";
import { createClient } from "@/lib/db/client";
import { money, naira, newKey } from "@/lib/money";

type Pots = { available: number; locked: number; ajo: number; owe: number; owed: number; kyc: number };

/** 2.0 wallet overview: balance pots (Available · Locked in ads · Ajo · You owe · Owed to you) and Send. */
export default function WalletPots() {
  const [pots, setPots] = useState<Pots | null>(null);
  const [hide, setHide] = useState(false);
  const [send, setSend] = useState<{ to: string; amount: string; note: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({});

  const load = useCallback(async () => {
    const db = createClient();
    const { data: { user } } = await db.auth.getUser();
    if (!user) return;
    const [p, l] = await Promise.all([
      db.from("profiles").select("wallet_balance, balance_locked, ajo_savings, kyc_level").eq("id", user.id).single(),
      db.from("my_loans").select("my_side, total_due, late_fees, repaid, status").in("status", ["active", "overdue"]),
    ]);
    const loans = (l.data ?? []) as { my_side: string; total_due: number; late_fees: number; repaid: number }[];
    const left = (x: (typeof loans)[number]) => x.total_due + x.late_fees - x.repaid;
    setPots({
      available: Number(p.data?.wallet_balance ?? 0), locked: Number(p.data?.balance_locked ?? 0), ajo: Number(p.data?.ajo_savings ?? 0),
      owe: loans.filter((x) => x.my_side === "borrower").reduce((a, x) => a + left(x), 0),
      owed: loans.filter((x) => x.my_side === "lender").reduce((a, x) => a + left(x), 0),
      kyc: Number(p.data?.kyc_level ?? 0),
    });
  }, []);
  useEffect(() => { load(); setHide(localStorage.getItem("celeray_hide_balance") === "1"); }, [load]);

  const show = (n: number) => (hide ? "₦ ••••" : naira(n));
  async function doSend() {
    if (!send) return;
    setBusy(true);
    setMsg({});
    const r = await money("wallet_send", { p_to_username: send.to, p_amount: Number(send.amount), p_note: send.note || null, p_key: newKey() });
    setBusy(false);
    if (!r.success) return setMsg({ err: r.error });
    setMsg({ ok: `Sent ${naira(send.amount)} to @${send.to.replace(/^@/, "")}` });
    setSend(null);
    load();
  }

  if (!pots) return null;
  const total = pots.available + pots.locked + pots.ajo;
  return (
    <div className={s.page} style={{ padding: "8px 0 0" }}>
      <div className={s.card}>
        <div className={s.row}>
          <span className={s.label}>Total balance</span>
          <button className={`${s.btn} ${s.btnGhost} ${s.btnSmall}`} onClick={() => { setHide(!hide); localStorage.setItem("celeray_hide_balance", hide ? "0" : "1"); }}>{hide ? "Show" : "Hide"}</button>
        </div>
        <div className={s.big}>{show(total)}</div>
        <div className={s.pots} style={{ marginTop: 12 }}>
          <div className={s.pot}><span className={s.label}>Available</span><div className={s.mid}>{show(pots.available)}</div></div>
          <div className={s.pot}><span className={s.label}>Locked in ads</span><div className={s.mid}>{show(pots.locked)}</div></div>
          <div className={s.pot}><span className={s.label}>Ajo savings</span><div className={s.mid}>{show(pots.ajo)}</div></div>
          <Link href="/market/loans" className={s.pot} style={{ color: "inherit", textDecoration: "none" }}><span className={s.label}>You owe</span><div className={s.mid}>{show(pots.owe)}</div></Link>
          <Link href="/market/loans" className={s.pot} style={{ color: "inherit", textDecoration: "none" }}><span className={s.label}>Owed to you</span><div className={s.mid}>{show(pots.owed)}</div></Link>
        </div>
        {msg.err && <div className={s.error}>{msg.err}</div>}
        {msg.ok && <div className={s.ok}>{msg.ok}</div>}
        {send ? (
          <>
            <div className={s.field}><span className={s.small}>To a username</span><input className={s.input} value={send.to} placeholder="@kunle99" onChange={(e) => setSend({ ...send, to: e.target.value.trim() })} /></div>
            <div className={s.field}><span className={s.small}>Amount (Available: {naira(pots.available)})</span><input className={s.input} inputMode="numeric" value={send.amount} onChange={(e) => setSend({ ...send, amount: e.target.value.replace(/\D/g, "") })} /></div>
            <div className={s.field}><span className={s.small}>Note (optional)</span><input className={s.input} value={send.note} onChange={(e) => setSend({ ...send, note: e.target.value })} /></div>
            <div className={s.btnRow}>
              <button className={`${s.btn} ${s.btnGhost}`} onClick={() => setSend(null)}>Cancel</button>
              <button className={s.btn} disabled={busy || !send.to || !send.amount} onClick={doSend}>Send {send.amount ? naira(send.amount) : ""}</button>
            </div>
          </>
        ) : (
          <div className={s.btnRow}>
            <button className={`${s.btn} ${s.btnGhost}`} onClick={() => setSend({ to: "", amount: "", note: "" })} disabled={pots.kyc < 1} title={pots.kyc < 1 ? "Verify your identity to send money" : undefined}>Send</button>
            <Link href="/market" className={`${s.btn} ${s.btnGhost}`} style={{ textAlign: "center", textDecoration: "none" }}>Borrow</Link>
          </div>
        )}
        {pots.kyc < 1 && <p className={s.note}>Sending money, ajo and loans need verification level 1 (identity check).</p>}
      </div>
    </div>
  );
}
