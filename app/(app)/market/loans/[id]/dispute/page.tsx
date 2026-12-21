"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BottomBar, Chips, SubHeader } from "@/components/ui";
import { useMoney } from "@/components/money/useMoney";
import { createClient } from "@/lib/supabase/client";
import { naira } from "@/lib/format";

const REASONS = ["Payment not received", "Wrong amount taken", "Terms not honoured", "Harassment", "Other"] as const;

export default function DisputePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { run, busy, toast } = useMoney();
  const [loan, setLoan] = useState<{ number: number; principal: number; days: number; other_handle: string | null; status: string } | null>(null);
  const [reason, setReason] = useState<(typeof REASONS)[number] | null>(null);
  const [details, setDetails] = useState("");

  useEffect(() => {
    createClient().from("my_loans").select("number,principal,days,other_handle,status").eq("id", id).maybeSingle()
      .then(({ data }) => setLoan(data as typeof loan));
  }, [id]);

  async function submit() {
    const res = await run("loan_dispute_open", { p_loan_id: id, p_reason: reason, p_details: details.trim(), p_evidence_url: null },
      { success: "Dispute sent. Support replies within 3 working days.", refresh: false });
    if (res.ok) router.replace(`/market/loans/${id}`);
  }

  return (
    <main className="c-screen" style={{ paddingBottom: 110 }}>
      <SubHeader title="Open a dispute" backHref={`/market/loans/${id}`} />
      {loan && (
        <section className="c-card c-spread">
          <div>
            <div className="c-small">Loan #{loan.number} · with @{loan.other_handle}</div>
            <div className="c-strong" style={{ fontSize: 16 }}>{naira(Number(loan.principal))} · {loan.days} days</div>
          </div>
          <span className="c-pill">{loan.status === "overdue" ? "Overdue" : loan.status === "repaid" ? "Repaid" : "Active"}</span>
        </section>
      )}
      <section className="c-card">
        <div className="c-strong" style={{ marginBottom: 10 }}>What went wrong?</div>
        <Chips value={reason} onChange={setReason} options={REASONS.map(r => ({ value: r, label: r }))} />
        <label className="c-label" htmlFor="what" style={{ marginTop: 16 }}>Tell us what happened</label>
        <textarea id="what" className="c-input" rows={5} maxLength={2000} value={details} onChange={e => setDetails(e.target.value)}
          placeholder="₦43,600 was taken twice on 14 Jan. My statement shows two debits." />
        <div className="c-small" style={{ marginTop: 8 }}>Have a screenshot or statement? Mention it, and support will ask for it in the reply.</div>
      </section>
      <div className="c-note" style={{ background: "var(--c-cream)", color: "var(--c-brown)" }}>
        Support replies within <strong>3 working days</strong>. To decide, they may read your chat with @{loan?.other_handle ?? "the other person"}. You&apos;ll both be told the outcome.
      </div>
      <BottomBar>
        <button type="button" className="c-btn dark block lg" disabled={!reason || details.trim().length < 10 || busy !== null} onClick={submit}>
          {busy ? "Sending…" : "Submit dispute"}
        </button>
      </BottomBar>
      {toast}
    </main>
  );
}
