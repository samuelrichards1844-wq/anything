"use client";

// Loan terms in chat (screen 24, backend migration 019). While a request waits, the lender suggests a
// different repayment plan with the same total; the borrower accepts (which approves it) or declines.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { FileText, Info } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Sheet } from "@/components/ui";
import { useMoney } from "@/components/money/useMoney";
import { naira } from "@/lib/format";
import { everyLabel, schedule } from "@/app/(app)/market/market";

export type Proposal = {
  id: string; loan_id: string; lender_id: string; borrower_id: string;
  old_every: number; repayment_every: number; note: string | null; status: string; created_at: string;
};
type LoanBits = {
  id: string; number?: number; principal: number | string; days: number; total_due: number | string;
  late_fee_pct_day: number | string; late_fee_cap_pct: number | string; repayment_every: number;
  status: string; my_side: "borrower" | "lender"; other_handle: string | null;
};

const plan = (total: number, days: number, every: number) => {
  const s = schedule(total, days, every);
  return s.length === 1 ? `1 × ${naira(s[0].amount)}` : `${s.length} × ${naira(s[0].amount)}, ${everyLabel(every, days).toLowerCase()}`;
};
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

/** The proposal card, for both sides. */
export function ProposalCard({ p, loan, onDone }: { p: Proposal; loan: LoanBits; onDone?: () => void }) {
  const { run, busy, toast } = useMoney();
  const total = Number(loan.total_due);
  const borrower = loan.my_side === "borrower";
  const from = borrower ? `@${loan.other_handle ?? "your lender"}` : "you";
  async function respond(accept: boolean) {
    const r = await run("loan_terms_respond", { p_proposal_id: p.id, p_accept: accept },
      { key: accept ? "yes" : "no", success: accept ? "Accepted. Sign with your PIN to get the money." : "You kept the original plan" });
    if (r.ok) onDone?.();
  }
  return (
    <section className="c-card" style={{ border: "1.5px solid var(--c-green)" }}>
      <div className="c-row" style={{ gap: 8, color: "var(--c-green)", fontWeight: 700, fontSize: 13, letterSpacing: 0.3 }}>
        <FileText size={16} /> NEW TERMS FROM {from.toUpperCase()}
      </div>
      {p.note && <div className="c-small" style={{ marginTop: 6 }}>&ldquo;{p.note}&rdquo;</div>}
      <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "6px 14px", marginTop: 10, fontSize: 14 }}>
        <span className="c-small">Amount</span><span className="c-strong">{naira(Number(loan.principal))} · {loan.days} days</span>
        <span className="c-small">Repayment</span>
        <span>
          <span className="c-small" style={{ textDecoration: "line-through", display: "block" }}>{plan(total, loan.days, p.old_every)}</span>
          <span className="c-strong">{plan(total, loan.days, p.repayment_every)}</span>
        </span>
        <span className="c-small">Total</span><span className="c-strong">{naira(total)} (no change)</span>
        <span className="c-small">Late fee</span><span className="c-strong">{Number(loan.late_fee_pct_day)}% a day, max {Number(loan.late_fee_cap_pct)}%</span>
      </div>
      {borrower ? (
        <div className="c-row" style={{ gap: 10, marginTop: 14 }}>
          <button type="button" className="c-btn outline" style={{ flex: 1 }} disabled={busy !== null} onClick={() => respond(false)}>Decline</button>
          <button type="button" className="c-btn" style={{ flex: 1.6 }} disabled={busy !== null} onClick={() => respond(true)}>
            {busy === "yes" ? "Accepting…" : "Accept terms"}
          </button>
        </div>
      ) : (
        <div className="c-small" style={{ marginTop: 12 }}>Waiting for @{loan.other_handle ?? "the borrower"} to accept.</div>
      )}
      <div className="c-tiny" style={{ textAlign: "right", marginTop: 6 }}>{time(p.created_at)}</div>
      {toast}
    </section>
  );
}

/** Lender, on a waiting request: suggest a different repayment plan. */
export function ProposeTerms({ loan }: { loan: LoanBits }) {
  const { run, busy, toast } = useMoney();
  const [open, setOpen] = useState(false);
  const current = !loan.repayment_every || loan.repayment_every >= loan.days ? 0 : loan.repayment_every;
  const choices = [0, 15, 30].filter(e => (e === 0 || e < loan.days) && e !== current);
  const [every, setEvery] = useState(choices[0] ?? 0);
  const [note, setNote] = useState("");
  if (!choices.length) return null;
  const total = Number(loan.total_due);
  return (
    <>
      <button type="button" className="c-btn block outline" onClick={() => setOpen(true)}>Suggest new terms</button>
      <Sheet open={open} onClose={() => setOpen(false)}>
        <div className="c-h2">Suggest new terms</div>
        <div className="c-small" style={{ margin: "4px 0 12px" }}>
          Change how they repay. The total stays {naira(total)}. If they accept, the loan is approved and they sign next.
        </div>
        <div className="c-small" style={{ marginBottom: 6 }}>Now: {plan(total, loan.days, current)}</div>
        <div className="c-col" style={{ gap: 8 }}>
          {choices.map(e => (
            <button key={e} type="button" className={`c-btn block ${every === e ? "" : "outline"}`} onClick={() => setEvery(e)}>
              {plan(total, loan.days, e)}
            </button>
          ))}
        </div>
        <div className="c-field" style={{ marginTop: 12 }}><label htmlFor="tn">Message <span className="c-hint" style={{ fontWeight: 400 }}>(optional)</span></label>
          <input id="tn" className="c-input" maxLength={200} value={note} onChange={e => setNote(e.target.value)} placeholder="Monthly suits your customers" /></div>
        <button type="button" className="c-btn block" style={{ marginTop: 14 }} disabled={busy !== null}
          onClick={async () => {
            const r = await run("loan_terms_propose", { p_loan_id: loan.id, p_every: every, p_note: note.trim() || null }, { success: "Terms sent" });
            if (r.ok) { setOpen(false); setNote(""); }
          }}>
          {busy ? "Sending…" : "Send terms"}
        </button>
      </Sheet>
      {toast}
    </>
  );
}

/** Waiting loan page: the open proposal, if any, kept live. */
export function OpenProposal({ loan }: { loan: LoanBits }) {
  const [p, setP] = useState<Proposal | null>(null);
  const load = useCallback(async () => {
    const { data } = await createClient().from("loan_proposals").select("*")
      .eq("loan_id", loan.id).eq("status", "pending").order("created_at", { ascending: false }).limit(1).maybeSingle();
    setP((data as Proposal | null) ?? null);
  }, [loan.id]);
  useEffect(() => {
    void load();
    const sb = createClient();
    const ch = sb.channel(`loan-proposals-${loan.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "loan_proposals", filter: `loan_id=eq.${loan.id}` }, () => { void load(); })
      .subscribe();
    return () => { void sb.removeChannel(ch); };
  }, [loan.id, load]);
  return p ? <ProposalCard p={p} loan={loan} onDone={load} /> : null;
}

/** Top of a personal chat: the loan between the two of you, and any terms waiting on it. */
export function LoanChatBanner({ otherId }: { otherId: string }) {
  const [loan, setLoan] = useState<(LoanBits & { other_id: string }) | null>(null);
  useEffect(() => {
    createClient().from("my_loans").select("*").eq("other_id", otherId)
      .in("status", ["requested", "approved", "active", "overdue"]).order("created_at", { ascending: false }).limit(1).maybeSingle()
      .then(({ data }) => setLoan((data as (LoanBits & { other_id: string }) | null) ?? null));
  }, [otherId]);
  if (!loan) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 10 }}>
      <Link href={`/market/loans/${loan.id}`} className="c-card tight" style={{ textDecoration: "none", color: "inherit", background: "var(--c-cream)" }}>
        <div className="c-strong" style={{ fontSize: 14 }}>
          {loan.my_side === "borrower" ? "Your loan" : "Their loan"} · {naira(Number(loan.principal))} for {loan.days} days
        </div>
        <div className="c-tiny" style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 4 }}>
          <Info size={13} /> Support can read this chat if either of you opens a dispute.
        </div>
      </Link>
      {loan.status === "requested" && <OpenProposal loan={loan} />}
    </div>
  );
}
