"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BottomBar, Sheet } from "@/components/ui";
import { useMoney } from "@/components/money/useMoney";
import { naira } from "@/lib/format";

const toNum = (s: string) => Number(s.replace(/[^\d]/g, "")) || 0;

/** Admin: ask members to approve spending from the community wallet. */
export function RequestWithdrawal({ balance }: { balance: number }) {
  const router = useRouter();
  const { run, busy, toast } = useMoney();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [purpose, setPurpose] = useState("");
  const [payee, setPayee] = useState("");
  const value = toNum(amount);

  async function submit() {
    const res = await run<{ withdrawal_id: string; votes_needed: number }>("community_withdrawal_request",
      { p_amount: value, p_purpose: purpose.trim(), p_payee: payee.trim() || null },
      { success: "Sent to members for their votes" });
    if (res.ok) { setOpen(false); router.push(`/community/contributions/withdrawals/${res.withdrawal_id}`); }
  }

  return (
    <>
      <button type="button" className="c-btn block" onClick={() => setOpen(true)} disabled={balance <= 0}>Request a withdrawal</button>
      <Sheet open={open} onClose={() => setOpen(false)}>
        <div className="c-h2">Request a withdrawal</div>
        <div className="c-small" style={{ margin: "4px 0 14px" }}>
          Members at Reliable tier or above vote, and a moderator signs. Once approved, the money goes to your wallet so you can pay the supplier, and the whole community sees the record.
        </div>
        <label className="c-label" htmlFor="wd-amt">Amount · wallet holds {naira(balance)}</label>
        <input id="wd-amt" className="c-input" inputMode="numeric" value={amount} placeholder="₦0"
          onChange={e => { const n = toNum(e.target.value); setAmount(n ? n.toLocaleString("en-NG") : ""); }} />
        <label className="c-label" htmlFor="wd-for" style={{ marginTop: 14 }}>What is it for?</label>
        <input id="wd-for" className="c-input" maxLength={160} value={purpose} onChange={e => setPurpose(e.target.value)}
          placeholder="Gate installation, first payment to the contractor" />
        <label className="c-label" htmlFor="wd-to" style={{ marginTop: 14 }}>Who gets paid (optional)</label>
        <input id="wd-to" className="c-input" maxLength={120} value={payee} onChange={e => setPayee(e.target.value)}
          placeholder="Gatefix Works · GTBank ···· 2231" />
        <button type="button" className="c-btn block" style={{ marginTop: 16 }}
          disabled={value < 100 || value > balance || purpose.trim().length < 3 || busy !== null} onClick={submit}>
          {busy ? "Sending…" : `Ask for ${naira(value)}`}
        </button>
      </Sheet>
      {toast}
    </>
  );
}

/** Support or object, as a voting member or moderator. */
export function VoteBar({ id, canVote, why, myVote, isRequester }: {
  id: string; canVote: boolean; why: string; myVote: boolean | null; isRequester: boolean;
}) {
  const { run, busy, toast } = useMoney();
  if (isRequester) {
    return (
      <>
        <BottomBar note="You asked for this withdrawal, so you can't vote on it.">
          <button type="button" className="c-btn danger block" disabled={busy !== null}
            onClick={() => run("community_withdrawal_cancel", { p_withdrawal_id: id }, { success: "Request cancelled" })}>
            Cancel request
          </button>
        </BottomBar>
        {toast}
      </>
    );
  }
  return (
    <>
      <BottomBar note={why}>
        <button type="button" className="c-btn outline" disabled={!canVote || busy !== null || myVote === false}
          onClick={() => run("community_withdrawal_vote", { p_withdrawal_id: id, p_support: false }, { key: "no", success: "Your objection is shown to the whole community" })}>
          {myVote === false ? "Objected" : "Object"}
        </button>
        <button type="button" className="c-btn" style={{ flex: 1.6 }} disabled={!canVote || busy !== null || myVote === true}
          onClick={() => run("community_withdrawal_vote", { p_withdrawal_id: id, p_support: true }, { key: "yes", success: "Thanks. Your support is counted." })}>
          {myVote === true ? "You supported it" : "Support withdrawal"}
        </button>
      </BottomBar>
      {toast}
    </>
  );
}
