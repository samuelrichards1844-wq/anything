"use client";

// Loan chat (backend migration 027): the lender and borrower talk here, never in direct messages.
// Text only. It closes with the loan (repaid, declined, expired, cancelled) and stays read-only.
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Info, Lock, Send } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { callMoney } from "@/lib/money/db";
import { Avatar, BackButton, useToast } from "@/components/ui";
import { naira } from "@/lib/format";
import { OpenProposal } from "@/components/market/LoanTermsChat";

type Msg = { id: string; loan_id: string; sender_id: string; body: string; created_at: string };
export type ChatLoan = {
  id: string; number?: number; principal: number | string; days: number; total_due: number | string;
  late_fee_pct_day: number | string; late_fee_cap_pct: number | string; repayment_every: number;
  status: string; my_side: "borrower" | "lender"; other_handle: string | null; other_id: string;
};

export const OPEN_STATUSES = ["requested", "approved", "active", "overdue", "defaulted"];
const CLOSED_NOTE: Record<string, string> = {
  repaid: "This chat closed when the loan was repaid.",
  declined: "This chat closed when the request was declined.",
  expired: "This chat closed when the request expired.",
  cancelled: "This chat closed when the request was cancelled.",
};
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const dayLabel = (iso: string) => {
  const d = new Date(iso), t = new Date();
  if (d.toDateString() === t.toDateString()) return "Today";
  const y = new Date(t); y.setDate(t.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
};

export default function LoanChat({ loan, meId }: { loan: ChatLoan; meId: string }) {
  const toast = useToast();
  const [msgs, setMsgs] = useState<Msg[] | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(loan.status);
  const bottom = useRef<HTMLDivElement>(null);
  const open = OPEN_STATUSES.includes(status);
  const other = loan.other_handle ? `@${loan.other_handle.replace(/^@/, "")}` : loan.my_side === "borrower" ? "your lender" : "your borrower";

  const load = useCallback(async () => {
    const sb = createClient();
    const [{ data }, { data: l }] = await Promise.all([
      sb.from("loan_messages").select("*").eq("loan_id", loan.id).order("created_at").limit(500),
      sb.from("my_loans").select("status").eq("id", loan.id).maybeSingle(),
    ]);
    setMsgs((data as Msg[]) || []);
    if (l?.status) setStatus(l.status as string);
  }, [loan.id]);

  useEffect(() => {
    void load();
    const sb = createClient();
    const ch = sb.channel(`loan-chat-${loan.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "loan_messages", filter: `loan_id=eq.${loan.id}` }, () => { void load(); })
      .subscribe();
    return () => { void sb.removeChannel(ch); };
  }, [loan.id, load]);

  useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs?.length]);

  async function send() {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    const r = await callMoney(createClient(), "loan_message_send", { p_loan: loan.id, p_body: body });
    setBusy(false);
    if (!r.ok) { toast.show(r.error); if (/closed/.test(r.error)) void load(); return; }
    setText("");
    await load();
  }

  let lastDay = "";
  return (
    <div className="c-chat">
      <header className="c-chat-head">
        <BackButton href={`/market/loans/${loan.id}`} />
        <Avatar name={loan.other_handle} />
        <div className="c-grow" style={{ minWidth: 0 }}>
          <div className="c-h3 c-ellipsis" style={{ fontSize: 17 }}>{other}</div>
          <div className="c-tiny">Loan{loan.number ? ` #${loan.number}` : ""} · {naira(Number(loan.principal))} for {loan.days} days</div>
        </div>
        <Link href={`/market/loans/${loan.id}`} className="c-btn sm outline">Loan</Link>
      </header>

      <main className="c-chat-body">
        <div className="c-card tight" style={{ background: "var(--c-cream)", display: "flex", gap: 8, alignItems: "flex-start", marginBottom: 10 }}>
          <Info size={15} style={{ flexShrink: 0, marginTop: 2 }} />
          <div className="c-tiny" style={{ color: "var(--c-text)" }}>
            This chat is only for this loan. It closes when the loan is paid off, and support can read it if either of you opens a dispute.
          </div>
        </div>
        {status === "requested" && <OpenProposal loan={{ ...loan, status }} />}
        {msgs === null ? (
          <div className="c-col">{[0, 1, 2].map(i => <div key={i} className="c-skel" style={{ height: 46, width: "60%", alignSelf: i % 2 ? "flex-end" : "flex-start" }} />)}</div>
        ) : msgs.length === 0 ? (
          <div className="c-empty">{open ? `Say hello to ${other} about the loan.` : "No messages were sent about this loan."}</div>
        ) : msgs.map(m => {
          const day = dayLabel(m.created_at);
          const sep = day !== lastDay ? (lastDay = day, <div className="c-day">{day}</div>) : null;
          const mine = m.sender_id === meId;
          return (
            <div key={m.id} style={{ display: "contents" }}>
              {sep}
              <div className={`c-bubble${mine ? " mine" : ""}`}>
                <span style={{ whiteSpace: "pre-wrap" }}>{m.body}</span>
                <div className="time">{clock(m.created_at)}</div>
              </div>
            </div>
          );
        })}
        <div ref={bottom} />
      </main>

      <div className="c-composer">
        {open ? (
          <div className="c-row" style={{ gap: 10 }}>
            <input value={text} maxLength={1000} onChange={e => setText(e.target.value)} aria-label="Message"
              onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}
              placeholder={`Message ${other} about the loan`} />
            <button type="button" className="c-icon-btn" style={{ background: "var(--c-green)", color: "#fff", width: 44, height: 44 }}
              onClick={send} disabled={busy || !text.trim()} aria-label="Send"><Send size={18} /></button>
          </div>
        ) : (
          <div className="c-small c-row" style={{ justifyContent: "center", gap: 6, padding: "12px 0" }}>
            <Lock size={14} /> {CLOSED_NOTE[status] ?? "This chat is closed."} You can still read it.
          </div>
        )}
      </div>
      {toast.node}
    </div>
  );
}
