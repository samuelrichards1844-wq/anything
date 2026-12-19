"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import s from "@/components/money/money.module.css";
import { createClient } from "@/lib/db/client";
import { LOAN_STATUS, money, naira, newKey, shortDate, tierName, type MyLoan } from "@/lib/money";

type Instalment = { n: number; due_date: string; amount: number; paid: number; paid_at: string | null };
type Event = { id: number; kind: string; message: string; created_at: string };
const DISPUTE_REASONS = ["Payment not recorded", "Wrong amount taken", "Terms not as agreed", "Other"];

const minutesLeft = (iso: string | null) => (iso ? Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 60000)) : 0);

export default function LoanPage() {
  const { id } = useParams<{ id: string }>();
  const [loan, setLoan] = useState<MyLoan | null | undefined>(undefined);
  const [plan, setPlan] = useState<Instalment[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [payAmount, setPayAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({});
  const [dispute, setDispute] = useState<string | null>(null);

  const load = useCallback(async () => {
    const db = createClient();
    const [l, i, e] = await Promise.all([
      db.from("my_loans").select("*").eq("id", id).maybeSingle(),
      db.from("loan_instalments").select("*").eq("loan_id", id).order("n"),
      db.from("loan_events").select("*").eq("loan_id", id).order("id", { ascending: false }),
    ]);
    setLoan(l.data as MyLoan | null);
    setPlan((i.data ?? []) as Instalment[]);
    setEvents((e.data ?? []) as Event[]);
  }, [id]);

  useEffect(() => {
    load();
    const db = createClient();
    const ch = db.channel(`loan-${id}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "loan_events", filter: `loan_id=eq.${id}` }, load).subscribe();
    return () => { db.removeChannel(ch); };
  }, [id, load]);

  async function act(fn: string, args: Record<string, unknown>, done: string) {
    setBusy(true);
    setMsg({});
    const r = await money(fn, args);
    setBusy(false);
    if (!r.success) setMsg({ err: r.error });
    else { setMsg({ ok: done }); setPayAmount(""); load(); }
  }

  if (loan === undefined) return <div className={s.page}><div className={s.empty}>Loading…</div></div>;
  if (!loan) return <div className={s.page}><div className={s.empty}>Loan not found. <Link href="/market/loans" className={s.link}>My loans</Link></div></div>;

  const st = LOAN_STATUS[loan.status] ?? { label: loan.status, tone: "muted" };
  const left = loan.total_due + loan.late_fees - loan.repaid;
  const borrower = loan.my_side === "borrower";

  return (
    <div className={s.page}>
      <Link href="/market/loans" className={s.link}>← My loans</Link>
      <div className={s.row}>
        <h1 className={s.title}>Loan #{loan.number}</h1>
        <span className={`${s.badge} ${st.tone === "warn" ? s.badgeWarn : st.tone === "bad" ? s.badgeBad : st.tone === "muted" ? s.badgeMuted : ""}`}>{st.label}</span>
      </div>
      <p className={s.sub}>{naira(loan.principal)} {borrower ? "from" : "to"} @{loan.other_handle} ({tierName(loan.other_role)}, health {loan.other_health}) · {loan.days} days · {loan.rate}% flat</p>

      {msg.err && <div className={s.error}>{msg.err}</div>}
      {msg.ok && <div className={s.ok}>{msg.ok}</div>}

      {/* Borrower: sign the agreement */}
      {borrower && loan.status === "approved" && (
        <div className={s.card}>
          <span className={s.label}>Loan agreement</span>
          <p className={s.note}>@{loan.other_handle} approved your request. Sign within {minutesLeft(loan.sign_by)} minutes to receive {naira(loan.principal)} in your wallet. You agree to repay {naira(loan.total_due)} on the schedule below; late fees are capped.</p>
          <div className={s.btnRow}>
            <button className={`${s.btn} ${s.btnGhost}`} disabled={busy} onClick={() => act("loan_cancel", { p_loan_id: id }, "Request cancelled")}>Cancel</button>
            <button className={s.btn} disabled={busy} onClick={() => act("loan_sign", { p_loan_id: id }, "Signed. The money is in your wallet.")}>Sign and receive</button>
          </div>
        </div>
      )}
      {borrower && loan.status === "requested" && (
        <div className={s.card}>
          <p className={s.note}>Waiting for @{loan.other_handle} to respond (about {minutesLeft(loan.respond_by)} min left). If they don't, the request expires and nothing is charged.</p>
          <button className={`${s.btn} ${s.btnGhost}`} disabled={busy} onClick={() => act("loan_cancel", { p_loan_id: id }, "Request cancelled")}>Cancel request</button>
        </div>
      )}

      {/* Lender: approve or decline */}
      {!borrower && loan.status === "requested" && (
        <div className={s.card}>
          <span className={s.label}>Loan request · {minutesLeft(loan.respond_by)} min to respond</span>
          <div className={s.list}>
            <div className={s.listItem}><span>Tier</span><b>{tierName(loan.other_role)}</b></div>
            <div className={s.listItem}><span>Loans repaid</span><b>{loan.borrower_loans_repaid}</b></div>
            <div className={s.listItem}><span>Ajo payments made</span><b>{loan.borrower_ajo_payments}</b></div>
            <div className={s.listItem}><span>Purpose</span><b>{loan.purpose ?? "Not given"}</b></div>
          </div>
          <div className={s.btnRow} style={{ marginTop: 12 }}>
            <button className={`${s.btn} ${s.btnGhost}`} disabled={busy} onClick={() => act("loan_respond", { p_loan_id: id, p_accept: false }, "Declined")}>Decline</button>
            <button className={s.btn} disabled={busy} onClick={() => act("loan_respond", { p_loan_id: id, p_accept: true }, "Approved. The borrower has 30 minutes to sign.")}>Approve</button>
          </div>
        </div>
      )}

      <div className={s.card}>
        <div className={s.row}>
          <div className={s.stack}><span className={s.label}>Left to repay</span><span className={s.big}>{naira(left)}</span></div>
          <div className={s.stack} style={{ textAlign: "right" }}><span className={s.label}>Repaid</span><span className={s.mid}>{naira(loan.repaid)}</span></div>
        </div>
        <div className={s.bar}><div className={s.barFill} style={{ width: `${Math.min(100, (loan.repaid / (loan.total_due + loan.late_fees)) * 100)}%` }} /></div>
        <p className={s.small}>Total {naira(loan.total_due)} = {naira(loan.principal)} + interest {naira(loan.interest)} + fee {naira(loan.borrower_fee)}{loan.late_fees ? ` · late fees ${naira(loan.late_fees)}` : ""}</p>
        {borrower && ["active", "overdue"].includes(loan.status) && (
          <>
            <div className={s.field} style={{ marginTop: 12 }}>
              <input className={s.input} inputMode="numeric" placeholder={`Amount (up to ${naira(left)})`} value={payAmount}
                onChange={(e) => setPayAmount(e.target.value.replace(/[^\d.]/g, ""))} aria-label="Repayment amount" />
            </div>
            <div className={s.btnRow}>
              {loan.next_due_amount != null && (
                <button className={`${s.btn} ${s.btnGhost}`} disabled={busy}
                  onClick={() => act("loan_repay", { p_loan_id: id, p_amount: loan.next_due_amount, p_key: newKey() }, "Payment made")}>
                  Pay {naira(loan.next_due_amount)}
                </button>
              )}
              <button className={s.btn} disabled={busy}
                onClick={() => act("loan_repay", { p_loan_id: id, p_amount: payAmount ? Number(payAmount) : null, p_key: newKey() }, "Payment made")}>
                {payAmount ? `Pay ${naira(payAmount)}` : "Repay all"}
              </button>
            </div>
          </>
        )}
      </div>

      {plan.length > 0 && (
        <div className={s.card}>
          <span className={s.label}>Repayment schedule</span>
          <div className={s.list}>
            {plan.map((p) => (
              <div key={p.n} className={s.listItem}>
                <span>Payment {p.n} · {shortDate(p.due_date)}</span>
                <b>{p.paid >= p.amount ? `Paid ${naira(p.amount)}` : p.paid > 0 ? `${naira(p.paid)} of ${naira(p.amount)}` : naira(p.amount)}</b>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className={s.card}>
        <span className={s.label}>Timeline</span>
        <div className={s.list}>
          {events.map((e) => (
            <div key={e.id} className={s.listItem}><span>{e.message}</span><span className={s.small}>{shortDate(e.created_at)}</span></div>
          ))}
        </div>
      </div>

      {["active", "overdue", "repaid"].includes(loan.status) && (
        <div className={s.card}>
          <span className={s.label}>Something wrong?</span>
          <div className={s.chips}>
            {DISPUTE_REASONS.map((r) => (
              <button key={r} className={`${s.chip} ${dispute === r ? s.chipOn : ""}`} onClick={() => setDispute(r)}>{r}</button>
            ))}
          </div>
          <button className={`${s.btn} ${s.btnGhost}`} disabled={!dispute || busy}
            onClick={() => act("loan_dispute_open", { p_loan_id: id, p_reason: dispute }, "Dispute opened. Support will review it.")}>Open a dispute</button>
        </div>
      )}
    </div>
  );
}
