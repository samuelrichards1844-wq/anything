"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import s from "@/components/money/money.module.css";
import { createClient } from "@/lib/db/client";
import { LOAN_STATUS, naira, shortDate, type MyLoan } from "@/lib/money";

const TABS = [
  { key: "active", label: "Active", statuses: ["active"] },
  { key: "pending", label: "Pending", statuses: ["requested", "approved"] },
  { key: "overdue", label: "Overdue", statuses: ["overdue", "defaulted"] },
  { key: "done", label: "Completed", statuses: ["repaid", "declined", "expired", "cancelled"] },
];

export default function MyLoansPage() {
  const [loans, setLoans] = useState<MyLoan[] | null>(null);
  const [tab, setTab] = useState("active");

  useEffect(() => {
    const db = createClient();
    const load = () => db.from("my_loans").select("*").order("created_at", { ascending: false }).then(({ data }) => setLoans((data ?? []) as MyLoan[]));
    load();
    const ch = db.channel("my-loans").on("postgres_changes", { event: "INSERT", schema: "public", table: "loan_events" }, load).subscribe();
    return () => { db.removeChannel(ch); };
  }, []);

  const shown = (loans ?? []).filter((l) => TABS.find((t) => t.key === tab)!.statuses.includes(l.status));
  return (
    <div className={s.page}>
      <Link href="/market" className={s.link}>← Market</Link>
      <h1 className={s.title}>My loans</h1>
      <div className={s.tabs}>
        {TABS.map((t) => (
          <button key={t.key} className={`${s.tab} ${tab === t.key ? s.tabOn : ""}`} onClick={() => setTab(t.key)}>
            {t.label}{loans ? ` ${loans.filter((l) => t.statuses.includes(l.status)).length || ""}` : ""}
          </button>
        ))}
      </div>
      {loans == null ? <div className={s.empty}>Loading…</div> : shown.length === 0 ? (
        <div className={s.empty}>Nothing here. <Link href="/market" className={s.link}>Find an offer</Link></div>
      ) : shown.map((l) => {
        const st = LOAN_STATUS[l.status] ?? { label: l.status, tone: "muted" };
        return (
          <Link key={l.id} href={`/market/loans/${l.id}`} className={s.card}>
            <div className={s.row}>
              <span className={s.handle}>Loan #{l.number}</span>
              <span className={`${s.badge} ${st.tone === "warn" ? s.badgeWarn : st.tone === "bad" ? s.badgeBad : st.tone === "muted" ? s.badgeMuted : ""}`}>{st.label}</span>
            </div>
            <p className={s.small} style={{ margin: "6px 0" }}>
              {naira(l.principal)} {l.my_side === "borrower" ? "from" : "to"} @{l.other_handle} · {l.days} days · {l.rate}% flat
            </p>
            <div className={s.bar}><div className={s.barFill} style={{ width: `${Math.min(100, (l.repaid / (l.total_due + l.late_fees)) * 100)}%` }} /></div>
            <div className={s.row}>
              <span className={s.small}>{naira(l.repaid)} of {naira(l.total_due + l.late_fees)} repaid</span>
              {l.next_due_date && <span className={s.small}>Next: {naira(l.next_due_amount)} on {shortDate(l.next_due_date)}</span>}
            </div>
          </Link>
        );
      })}
    </div>
  );
}
