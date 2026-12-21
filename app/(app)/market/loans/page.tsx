import Link from "next/link";
import { ClipboardList } from "lucide-react";
import { getMe } from "@/lib/data/me";
import { Empty, SubHeader } from "@/components/ui";
import { NotReady } from "@/components/money/useMoney";
import { naira } from "@/lib/format";
import { isMissing } from "@/lib/money/db";
import { shortDate, STATUS_PILL, type LoanRow } from "../market";

const FILTERS = {
  active: { label: "Active", match: ["active"] },
  pending: { label: "Pending", match: ["requested", "approved"] },
  overdue: { label: "Overdue", match: ["overdue", "defaulted"] },
  completed: { label: "Completed", match: ["repaid"] },
  closed: { label: "Closed", match: ["declined", "expired", "cancelled"] },
} as const;
type F = keyof typeof FILTERS;

export default async function MyLoansPage({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const { f } = await searchParams;
  const { supabase, me } = await getMe();
  if (!me) return null;
  const { data, error } = await supabase.from("my_loans").select("*").order("created_at", { ascending: false }).limit(300);
  if (isMissing(error)) return <main className="c-screen"><SubHeader title="My loans" backHref="/market" /><NotReady what="Market" /></main>;
  const loans = (data || []) as LoanRow[];
  const count = (k: F) => loans.filter(l => (FILTERS[k].match as readonly string[]).includes(l.status)).length;
  // Open on what needs attention first.
  const filter: F = (f && f in FILTERS ? f : count("pending") ? "pending" : count("overdue") ? "overdue" : "active") as F;
  const list = loans.filter(l => (FILTERS[filter].match as readonly string[]).includes(l.status));

  return (
    <main className="c-screen">
      <SubHeader title="My loans" backHref="/market" />
      <div className="c-chips scroll">
        {(Object.keys(FILTERS) as F[]).map(k => (
          <Link key={k} href={`/market/loans?f=${k}`} className="c-chip" aria-pressed={k === filter}>
            {FILTERS[k].label}{count(k) ? ` · ${count(k)}` : ""}
          </Link>
        ))}
      </div>

      {list.length === 0 ? (
        <div className="c-card">
          <Empty icon={<ClipboardList size={20} />} title={`No ${FILTERS[filter].label.toLowerCase()} loans`}
            body="Loans you borrow or lend show here, with every payment." action={<Link href="/market" className="c-btn outline">Go to Market</Link>} />
        </div>
      ) : list.map(l => {
        const pill = l.my_side === "lender" && l.status === "requested" ? { label: "Approve?", cls: "cream" }
          : l.my_side === "lender" && l.status === "approved" ? { label: "Waiting to sign", cls: "grey" } : STATUS_PILL[l.status];
        const sub = l.status === "active" || l.status === "overdue"
          ? (l.next_due_date ? `Next payment ${naira(Number(l.next_due_amount))} on ${shortDate(l.next_due_date)}` : "All payments made")
          : l.status === "repaid" ? `Repaid ${l.closed_at ? shortDate(l.closed_at) : ""}${l.paid_early ? " · early" : ""}`
          : l.status === "requested" ? `${l.days} days · ${l.purpose || "no purpose given"}`
          : l.status === "approved" ? (l.my_side === "borrower" ? "Approved · sign to get the money" : "The borrower is signing")
          : `${l.days} days · ${shortDate(l.created_at)}`;
        return (
          <Link key={l.id} href={`/market/loans/${l.id}`} className="c-card">
            <div className="c-spread"><span className="c-small">Loan #{l.number}</span><span className={`c-pill ${pill.cls}`}>{pill.label}</span></div>
            <div className="c-spread" style={{ margin: "4px 0 2px" }}>
              <span className="c-money" style={{ fontSize: 24 }}>{naira(Number(l.principal))}</span>
              <span className="c-small">{l.my_side === "borrower" ? "from" : "to"} @{l.other_handle}</span>
            </div>
            <div className="c-small">{sub}</div>
          </Link>
        );
      })}
    </main>
  );
}
