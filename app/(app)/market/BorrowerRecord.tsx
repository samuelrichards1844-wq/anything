import { HealthRing, ProgressBar } from "@/components/ui";
import { healthBand } from "@/lib/money/health";

/** What a lender sees about a borrower: loan_borrower_record() and loan_ask_borrower(). */
export type BorrowerRecordData = {
  username: string | null; tier: string | null; health: number; member_since: string; verified: boolean; level: number;
  loans_repaid: number; loans_repaid_late: number; loans_open: number; loans_overdue: number; ajo_paid: number; ajo_late: number;
  dues_paid: number; rating: number | null; ratings: number; disputes: number; in_community: boolean;
};

/** Health ring plus a plain summary of the borrower's record. */
export default function HealthBreakdown({ r }: { r: BorrowerRecordData }) {
  const months = Math.max(0, Math.floor((Date.now() - new Date(r.member_since).getTime()) / (30.44 * 86400000)));
  const age = months >= 12 ? `${Math.floor(months / 12)} year${months >= 24 ? "s" : ""}${months % 12 ? ` ${months % 12} month${months % 12 === 1 ? "" : "s"}` : ""}` : `${months} month${months === 1 ? "" : "s"}`;
  const finished = r.loans_repaid + r.loans_overdue;
  const factors = [
    { k: "Repayment history", v: finished ? `${r.loans_repaid} repaid${r.loans_repaid_late ? `, ${r.loans_repaid_late} late` : ", all on time"}${r.loans_overdue ? ` · ${r.loans_overdue} overdue` : ""}` : "No loans yet",
      pct: finished ? ((r.loans_repaid - r.loans_repaid_late * 0.5) / finished) * 100 : 50 },
    { k: "Ajo and dues record", v: r.ajo_paid + r.dues_paid ? `${r.ajo_paid + r.dues_paid} paid${r.ajo_late ? `, ${r.ajo_late} late` : " on time"}` : "Nothing yet",
      pct: r.ajo_paid + r.dues_paid ? ((r.ajo_paid + r.dues_paid - r.ajo_late) / (r.ajo_paid + r.dues_paid)) * 100 : 40 },
    { k: "Lender ratings", v: r.ratings ? `${Number(r.rating).toFixed(1)} from ${r.ratings} lender${r.ratings === 1 ? "" : "s"}` : "No ratings yet", pct: r.ratings ? (Number(r.rating) / 5) * 100 : 50 },
    { k: "Current borrowing", v: r.loans_open ? `${r.loans_open} other active loan${r.loans_open === 1 ? "" : "s"}` : "No active loans", pct: r.loans_open ? Math.max(20, 100 - r.loans_open * 35) : 100 },
    { k: "Disputes", v: r.disputes ? `${r.disputes} in 12 months` : "None in 12 months", pct: r.disputes ? Math.max(10, 100 - r.disputes * 40) : 100 },
    { k: "Verification", v: r.level >= 2 ? "NIN and bank account" : r.verified ? "NIN" : "Not verified", pct: r.level >= 2 ? 100 : r.verified ? 70 : 10 },
    { k: "Community standing", v: r.in_community ? "In a community" : "Not in a community", pct: r.in_community ? 85 : 30 },
    { k: "Account age", v: age, pct: Math.min(100, (months / 24) * 100) },
  ];
  const word = healthBand(r.health).word;
  return (
    <section className="c-card">
      <div className="c-row" style={{ gap: 16, marginBottom: 14 }}>
        <HealthRing value={r.health} size={96} stroke={10} />
        <div>
          <div className="c-h2">Account health: {word}</div>
          <div className="c-small">Out of 100. It moves with on-time and missed payments for birthdays, ajo, dues and loans.</div>
        </div>
      </div>
      <hr className="c-divider" style={{ margin: "4px 0 14px" }} />
      <div className="c-h3">Their record</div>
      <div className="c-small" style={{ marginBottom: 12 }}>A summary of their history to help you decide. It is not how the score is worked out.</div>
      {factors.map(f => (
        <div key={f.k} style={{ marginBottom: 12 }}>
          <div className="c-spread" style={{ fontSize: 14, marginBottom: 6 }}><span className="c-strong">{f.k}</span><span className="c-small" style={{ textAlign: "right" }}>{f.v}</span></div>
          <ProgressBar pct={f.pct} tone={f.pct < 45 ? "orange" : undefined} />
        </div>
      ))}
    </section>
  );
}
