"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Avatar, Switch } from "@/components/ui";
import { useMoney } from "@/components/money/useMoney";
import { naira } from "@/lib/format";

export function PayRound({ id, amount, walletBalance }: { id: string; amount: number; walletBalance: number }) {
  const { run, busy, toast } = useMoney();
  return (
    <>
      <button type="button" className="c-btn block lg" disabled={busy !== null}
        onClick={() => run("ajo_pay", { p_group_id: id }, { success: "Paid. Thank you for keeping the group on time." })}>
        {busy ? "Paying…" : `Pay ${naira(amount)} now`}
      </button>
      {walletBalance < amount && <div className="c-small c-red-text" style={{ textAlign: "center", marginTop: 6 }}>Your wallet has {naira(walletBalance)}. Add money first.</div>}
      {toast}
    </>
  );
}

export function AutoDebit({ id, on }: { id: string; on: boolean }) {
  const { run, toast } = useMoney();
  const [value, setValue] = useState(on);
  return (
    <div className="c-spread" style={{ marginTop: 12 }}>
      <div className="c-small" style={{ maxWidth: 260 }}>
        {value ? "Auto-debit is on. We'll take it from your wallet on the due date." : "Auto-debit is off. Pay each round yourself."}
      </div>
      <Switch checked={value} label="Auto-debit" onChange={async v => {
        setValue(v);
        const r = await run("ajo_set_auto_debit", { p_group_id: id, p_on: v }, { refresh: false });
        if (!r.ok) setValue(!v);
      }} />
      {toast}
    </div>
  );
}

type M = { id: string; name: string; avatar: string | null };

/** While a group fills: join or leave; the creator arranges the payout order and starts it. */
export function FormingActions({ id, isCreator, inGroup, full, slots, inviteOnly, firstDue, members }: {
  id: string; isCreator: boolean; inGroup: boolean; full: boolean; slots: number; inviteOnly: boolean; firstDue: string; members: M[];
}) {
  const { run, busy, toast } = useMoney();
  const [order, setOrder] = useState(members.map(m => m.id));
  const byId = (uid: string) => members.find(m => m.id === uid)!;
  const move = (i: number, d: -1 | 1) => setOrder(o => {
    const n = [...o]; const j = i + d; if (j < 0 || j >= n.length) return o;
    [n[i], n[j]] = [n[j], n[i]]; return n;
  });
  // New members since this screen loaded go to the end of the order.
  const ids = [...order.filter(x => members.some(m => m.id === x)), ...members.map(m => m.id).filter(x => !order.includes(x))];

  return (
    <>
      <section className="c-card">
        <div className="c-spread">
          <div className="c-h3">{isCreator ? "Payout order" : "Members"}</div>
          <span className="c-pill cream">{members.length} of {slots} slots</span>
        </div>
        <div className="c-small" style={{ margin: "2px 0 10px" }}>
          {isCreator ? "Arrange who receives first. Members see it before the first contribution." : `The group starts on ${new Date(firstDue).toLocaleDateString("en-GB", { day: "numeric", month: "short" })} or when the creator starts it.`}
        </div>
        {ids.map((uid, i) => {
          const m = byId(uid);
          return (
            <div key={uid} className="c-item" style={{ padding: "8px 0" }}>
              {isCreator && <div className="c-h3" style={{ width: 22, color: "var(--c-text-2)" }}>{i + 1}</div>}
              <Avatar name={m.name} src={m.avatar} size="sm" />
              <div className="c-grow title">{m.name}</div>
              {isCreator && (
                <div className="c-row" style={{ gap: 6 }}>
                  <button type="button" className="c-icon-btn" aria-label={`Move ${m.name} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={16} /></button>
                  <button type="button" className="c-icon-btn" aria-label={`Move ${m.name} down`} disabled={i === ids.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} /></button>
                </div>
              )}
            </div>
          );
        })}
        {members.length === 0 && <div className="c-small">No one has joined yet.</div>}
      </section>

      {!inGroup && !full && !inviteOnly && (
        <button type="button" className="c-btn block lg" disabled={busy !== null}
          onClick={() => run("ajo_join", { p_group_id: id }, { success: "You're in. You'll see your slot when the order is set." })}>
          Join this group
        </button>
      )}
      {!inGroup && inviteOnly && <div className="c-small" style={{ textAlign: "center" }}>This group is by invite. Ask the admin to add you.</div>}
      {inGroup && !isCreator && (
        <button type="button" className="c-btn block outline" disabled={busy !== null}
          onClick={() => run("ajo_leave", { p_group_id: id }, { success: "You've left the group" })}>Leave group</button>
      )}
      {isCreator && (
        <button type="button" className="c-btn block lg" disabled={busy !== null || members.length < 2}
          onClick={() => run("ajo_start", { p_group_id: id, p_order: ids }, { success: "Started. Everyone has their slot." })}>
          {members.length < 2 ? "Needs at least 2 members" : `Start with ${members.length} member${members.length === 1 ? "" : "s"}`}
        </button>
      )}
      {toast}
    </>
  );
}
