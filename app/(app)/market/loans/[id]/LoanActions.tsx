"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Lock, MessageSquare, Star } from "lucide-react";
import { BottomBar, Sheet } from "@/components/ui";
import { useMoney } from "@/components/money/useMoney";
import PinSheet from "@/components/money/PinSheet";
import { naira } from "@/lib/format";

/** Lender: approve or decline a request. */
export function RespondBar({ id, amount, otherId }: { id: string; amount: number; otherId: string }) {
  const { run, busy, toast } = useMoney();
  return (
    <>
      <BottomBar>
        <Link href={`/market/loans/${id}/chat`} className="c-icon-btn" aria-label="Loan chat with the borrower" style={{ width: 50, height: 50 }}><MessageSquare size={20} /></Link>
        <button type="button" className="c-btn outline" disabled={busy !== null}
          onClick={() => run("loan_respond", { p_loan_id: id, p_accept: false }, { key: "no", success: "Declined. The money is back on your ad." })}>Decline</button>
        <button type="button" className="c-btn" style={{ flex: 1.6 }} disabled={busy !== null}
          onClick={() => run("loan_respond", { p_loan_id: id, p_accept: true }, { key: "yes", success: "Approved. The borrower has 30 minutes to sign." })}>
          {busy === "yes" ? "Approving…" : `Approve ${naira(amount)}`}
        </button>
      </BottomBar>
      {toast}
    </>
  );
}

export function CancelRequest({ id }: { id: string }) {
  const { run, busy, toast } = useMoney();
  return (
    <>
      <button type="button" className="c-btn block outline" disabled={busy !== null}
        onClick={() => run("loan_cancel", { p_loan_id: id }, { success: "Request cancelled" })}>Cancel request</button>
      {toast}
    </>
  );
}

/** Borrower: agree to the terms and receive the money. */
export function SignAgreement({ id, amount }: { id: string; amount: number }) {
  const { run, busy, toast } = useMoney();
  const [agree, setAgree] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  return (
    <>
      <label className="c-row" style={{ gap: 10, alignItems: "flex-start", fontSize: 14, marginTop: 12 }}>
        <input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} style={{ marginTop: 3 }} />
        I&apos;ve read the agreement and allow these payments to be taken from my wallet on each due date
      </label>
      <BottomBar>
        <button type="button" className="c-btn block lg" disabled={!agree || busy !== null} onClick={() => setPinOpen(true)}>
          <Lock size={17} /> {busy ? "Signing…" : `Sign with PIN and get ${naira(amount)}`}
        </button>
      </BottomBar>
      <PinSheet open={pinOpen} onClose={() => setPinOpen(false)} title={`Sign and get ${naira(amount)}`}
        onVerified={async () => { setPinOpen(false); await run("loan_sign", { p_loan_id: id }, { success: `${naira(amount)} is in your wallet` }); }} />
      {toast}
    </>
  );
}

/** Borrower: pay the next instalment, or everything early. */
export function RepayButtons({ id, next, payoff, wallet }: { id: string; next: number; payoff: number | null; wallet: number }) {
  const { run, busy, toast } = useMoney();
  const [confirm, setConfirm] = useState<null | "next" | "payoff">(null);
  const value = confirm === "payoff" ? payoff || 0 : next;
  return (
    <>
      <div className="c-grid2" style={{ marginTop: 14 }}>
        <button type="button" className="c-btn ghost-dark" disabled={!next} onClick={() => setConfirm("next")}>Pay next now</button>
        <button type="button" className="c-btn" disabled={!payoff} onClick={() => setConfirm("payoff")}>Pay off early</button>
      </div>
      <Sheet open={confirm !== null} onClose={() => setConfirm(null)}>
        <div className="c-h2">{confirm === "payoff" ? "Pay off the loan" : "Pay the next instalment"}</div>
        <div className="c-money" style={{ fontSize: 30, margin: "10px 0 4px" }}>{naira(value)}</div>
        <div className="c-small">From your wallet ({naira(wallet)}).{value > wallet ? " Add money first." : ""}</div>
        <button type="button" className="c-btn block" style={{ marginTop: 16 }} disabled={busy !== null || value > wallet}
          onClick={async () => {
            const r = await run("loan_repay", { p_loan_id: id, p_mode: confirm, p_amount: null }, { success: confirm === "payoff" ? "Paid off. Well done!" : "Payment made" });
            if (r.ok) setConfirm(null);
          }}>
          {busy ? "Paying…" : `Pay ${naira(value)}`}
        </button>
        {value > wallet && <Link href="/wallet/add" className="c-btn block outline" style={{ marginTop: 8 }}>Add money</Link>}
      </Sheet>
      {toast}
    </>
  );
}

const TAGS = ["Fair terms", "Flexible", "Fast approval", "Polite", "Clear in chat", "Paid on time"] as const;
const WORDS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

export function RateForm({ id, other, side }: { id: string; other: string; side: "borrower" | "lender" }) {
  const router = useRouter();
  const { run, busy, toast } = useMoney();
  const [stars, setStars] = useState(5);
  const [tags, setTags] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const options = TAGS.filter(t => side === "lender" ? t !== "Fast approval" : t !== "Paid on time");
  return (
    <>
      <section className="c-card" style={{ textAlign: "center" }}>
        <div className="c-h3">How was {other}?</div>
        <div className="c-row" style={{ justifyContent: "center", gap: 10, margin: "14px 0 6px" }}>
          {[1, 2, 3, 4, 5].map(n => (
            <button key={n} type="button" aria-label={`${n} star${n === 1 ? "" : "s"}`} onClick={() => setStars(n)}
              style={{ background: "none", border: 0, padding: 0, cursor: "pointer" }}>
              <Star size={34} fill={n <= stars ? "#E0A40B" : "none"} color={n <= stars ? "#E0A40B" : "var(--c-line-strong)"} />
            </button>
          ))}
        </div>
        <div className="c-small">{WORDS[stars]}</div>
        <div style={{ margin: "14px 0", display: "flex", justifyContent: "center" }}>
          <div className="c-chips" style={{ justifyContent: "center" }}>
            {options.map(t => (
              <button key={t} type="button" className="c-chip" aria-pressed={tags.includes(t)}
                onClick={() => setTags(v => v.includes(t) ? v.filter(x => x !== t) : [...v, t])}>{t}</button>
            ))}
          </div>
        </div>
        <textarea className="c-input" rows={3} maxLength={500} value={comment} onChange={e => setComment(e.target.value)} placeholder="Anything to add? (optional)" />
        <div className="c-small" style={{ marginTop: 10 }}>Your rating shows on {other}&apos;s profile. They&apos;ll rate you too.</div>
      </section>
      <button type="button" className="c-btn block lg" disabled={busy !== null}
        onClick={async () => { const r = await run("loan_rate", { p_loan_id: id, p_stars: stars, p_tags: tags, p_comment: comment.trim() || null }, { success: "Thanks for rating" }); if (r.ok) router.refresh(); }}>
        <Check size={18} /> Submit rating
      </button>
      {toast}
    </>
  );
}

