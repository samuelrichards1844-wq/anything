import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Clock, MessageSquare } from "lucide-react";
import { getMe } from "@/lib/data/me";
import { Avatar, HealthRing, ProgressBar, SubHeader } from "@/components/ui";
import { NotReady } from "@/components/money/useMoney";
import { naira } from "@/lib/format";
import { callMoney, isMissing } from "@/lib/money/db";
import { tierName } from "@/lib/money/tiers";
import { healthBand, healthReason } from "@/lib/money/health";

type HealthItem = { delta: number; reason: string; at: string };
import { Countdown } from "../../MarketActions";
import { everyLabel, schedule, shortDate, STATUS_PILL, type LoanRow } from "../../market";
import { CancelRequest, RateForm, RepayButtons, RespondBar, SignAgreement } from "./LoanActions";

type Inst = { n: number; due_date: string; amount: number; paid: number; paid_at: string | null };
type Record_ = {
  username: string | null; tier: string | null; health: number; member_since: string; verified: boolean; level: number;
  loans_repaid: number; loans_repaid_late: number; loans_open: number; loans_overdue: number; ajo_paid: number; ajo_late: number;
  dues_paid: number; rating: number | null; ratings: number; disputes: number; in_community: boolean;
  recent: { principal: number; days: number; status: string; late: boolean; paid_early: boolean }[];
};

export default async function LoanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, me } = await getMe();
  if (!me) return null;

  const { data, error } = await supabase.from("my_loans").select("*").eq("id", id).maybeSingle();
  if (isMissing(error)) return <main className="c-screen"><SubHeader title="Loan" backHref="/market/loans" /><NotReady what="Market" /></main>;
  if (!data) notFound();
  const l = data as LoanRow;
  const borrower = l.my_side === "borrower";
  const other = `@${l.other_handle ?? "member"}`;
  const pill = STATUS_PILL[l.status];

  // ── Lender reviewing a request (p13) ────────────────────────────
  if (!borrower && l.status === "requested") {
    const rec = await callMoney<Record_>(supabase, "loan_borrower_record", { p_loan_id: id });
    const r = rec.ok ? rec : null;
    const hl = await callMoney<{ items: HealthItem[] }>(supabase, "borrower_health_log", { p_loan_id: id });
    const changes = hl.ok ? hl.items : null;
    return (
      <main className="c-screen" style={{ paddingBottom: 120 }}>
        <SubHeader title="Loan request" backHref="/market?side=lend"
          action={l.respond_by ? <span className="c-pill cream"><Clock size={14} /> <Countdown until={l.respond_by} suffix=" to respond" /></span> : undefined} />
        <section className="c-card">
          <div className="c-row" style={{ gap: 12 }}>
            <Avatar name={l.other_handle} size="lg" tone="dark" />
            <div className="c-grow">
              <div className="c-row" style={{ gap: 8 }}><span className="c-h3">{other}</span><span className="c-pill">{tierName(l.other_tier || "newcomer")}</span></div>
              <div className="c-small">
                {r ? `Member since ${new Date(r.member_since).toLocaleDateString("en-GB", { month: "short", year: "numeric" })}` : ""}
                {r?.verified ? " · identity verified" : ""}
              </div>
            </div>
          </div>
          <hr className="c-divider" style={{ margin: "14px 0" }} />
          <LoanTerms l={l} lenderView />
        </section>
        {r && <HealthBreakdown r={r} />}
        {changes && (
          <section className="c-card">
            <div className="c-h3">Recent health changes</div>
            <div className="c-small" style={{ marginBottom: 6 }}>What actually moved their score.</div>
            {changes.length === 0 && <div className="c-small">No changes yet.</div>}
            {changes.map((x, i) => (
              <div key={i} className="c-spread" style={{ padding: "10px 0", borderTop: i ? "1px solid var(--c-line)" : undefined, gap: 12 }}>
                <span style={{ fontSize: 14 }}>{healthReason(x.reason)}<span className="c-tiny" style={{ display: "block" }}>{shortDate(x.at)}</span></span>
                <span className="c-strong" style={{ color: x.delta > 0 ? "var(--c-green)" : "var(--c-red)" }}>{x.delta > 0 ? "+" : ""}{x.delta}</span>
              </div>
            ))}
          </section>
        )}
        {r && r.recent.length > 0 && (
          <section className="c-card">
            <div className="c-h3" style={{ marginBottom: 6 }}>Recent loans</div>
            {r.recent.map((x, i) => (
              <div key={i} className="c-spread" style={{ padding: "10px 0", borderTop: i ? "1px solid var(--c-line)" : undefined }}>
                <span>{naira(Number(x.principal))} · {x.days} days</span>
                <span className={`c-strong ${x.status === "repaid" && !x.late ? "c-green-text" : x.status === "repaid" ? "" : x.status === "active" ? "" : "c-red-text"}`}>
                  {x.status === "repaid" ? (x.paid_early ? "Repaid early" : x.late ? "Repaid late" : "Repaid on time") : x.status === "active" ? "Running" : "Overdue"}
                </span>
              </div>
            ))}
          </section>
        )}
        <RespondBar id={l.id} amount={Number(l.principal)} otherId={l.other_id} />
      </main>
    );
  }

  const { data: instData } = await supabase.from("loan_instalments").select("n,due_date,amount,paid,paid_at").eq("loan_id", id).order("n");
  const inst = (instData || []) as Inst[];

  // ── Borrower signing (p26) ──────────────────────────────────────
  if (borrower && l.status === "approved") {
    const sched = schedule(Number(l.total_due), l.days, l.repayment_every);
    return (
      <main className="c-screen" style={{ paddingBottom: 120 }}>
        <SubHeader title="Loan agreement" backHref="/market/loans" />
        <section className="c-card green c-row" style={{ gap: 12 }}>
          <CheckCircle2 size={30} />
          <div>
            <div className="c-strong" style={{ color: "#fff", fontSize: 16 }}>{other} approved your request</div>
            <div className="c-small">Sign within <Countdown until={l.sign_by!} /> to receive the money</div>
          </div>
        </section>
        <section className="c-card">
          <Row k="Lender" v={other} />
          <Row k="Borrower" v={`You (@${me.username ?? "you"})`} />
          <Row k="Amount" v={naira(Number(l.principal))} />
          <Row k="Repay" v={<>{sched.map(s => <div key={s.n}>{naira(s.amount)} on {shortDate(s.due)}</div>)}</>} />
          <Row k="Total" v={`${naira(Number(l.total_due))} · ${Number(l.rate)}% flat`} />
          <div className="c-strong" style={{ margin: "14px 0 6px" }}>What you&apos;re agreeing to</div>
          <ul style={{ margin: 0, paddingLeft: 20, fontSize: 14, lineHeight: 1.6 }}>
            <li>Payments are taken from your wallet on each due date. Keep enough money in it.</li>
            <li>After the 3-day grace period, a late fee of {Number(l.late_fee_pct_day)}% a day is added, up to {Number(l.late_fee_cap_pct)}%. Borrowing pauses until you catch up.</li>
            <li>Repaying early means you pay interest only for the days used (at least 7).</li>
            <li>The loan is between you and {other}. Celeray runs the process and holds the record.</li>
            <li>Either of you can open a dispute. Support may read your chat to resolve it.</li>
          </ul>
          <Link href="/terms" className="c-btn link" style={{ marginTop: 10, fontSize: 14 }}>Read the full terms</Link>
        </section>
        <section className="c-card">
          <div className="c-strong">Repay from</div>
          <div className="c-card tight" style={{ border: "1.5px solid var(--c-green)", marginTop: 8 }}>
            <div className="c-strong">Celeray wallet</div>
            <div className="c-small">Balance {naira(me.wallet_balance)} · add money before each due date</div>
          </div>
          <SignAgreement id={l.id} amount={Number(l.principal)} />
        </section>
      </main>
    );
  }

  // ── Waiting states ──────────────────────────────────────────────
  if (l.status === "requested" || l.status === "approved") {
    const until = l.status === "requested" ? l.respond_by : l.sign_by;
    return (
      <main className="c-screen">
        <SubHeader title={`Loan #${l.number}`} backHref="/market/loans" action={<span className={`c-pill ${pill.cls}`}>{pill.label}</span>} />
        <section className="c-card" style={{ textAlign: "center" }}>
          <Clock size={28} color="var(--c-green)" />
          <div className="c-h3" style={{ marginTop: 8 }}>
            {l.status === "requested" ? `Waiting for ${other} to respond` : `Waiting for ${other} to sign`}
          </div>
          {until && <div className="c-small" style={{ marginTop: 4 }}><Countdown until={until} /> left · we&apos;ll notify you</div>}
        </section>
        <section className="c-card"><LoanTerms l={l} /></section>
        {borrower && <CancelRequest id={l.id} />}
      </main>
    );
  }

  // ── Repaid: rate the other side (p28) ───────────────────────────
  if (l.status === "repaid" && !l.rated) {
    return (
      <main className="c-screen">
        <SubHeader title={`Loan #${l.number}`} backHref="/market/loans" />
        <div style={{ textAlign: "center", margin: "8px 0" }}>
          <span className="c-icon-tile" style={{ width: 76, height: 76, borderRadius: 40, background: "var(--c-green)", color: "#fff" }}><CheckCircle2 size={38} /></span>
          <div className="c-h1" style={{ fontSize: 26, marginTop: 14 }}>Loan repaid</div>
          <div className="c-small" style={{ fontSize: 15 }}>
            {naira(Number(l.repaid))} {borrower ? `paid to ${other}` : `repaid by ${other}`}{l.paid_early ? ", early" : ""}.
            {borrower ? " Repaying on time raises your account health." : ""}
          </div>
        </div>
        <RateForm id={l.id} other={other} side={l.my_side} />
      </main>
    );
  }

  // ── Running or finished loan (p27) ──────────────────────────────
  const left = Math.max(0, Number(l.total_due) + Number(l.late_fees) - Number(l.repaid));
  const nextAmt = Number(l.next_due_amount ?? 0) + (l.status === "overdue" ? Math.max(0, left - inst.reduce((s, i) => s + Math.max(0, Number(i.amount) - Number(i.paid)), 0)) : 0);
  const save = l.payoff_today !== null ? Math.max(0, left - Number(l.payoff_today)) : 0;
  const daysTo = l.next_due_date ? Math.ceil((new Date(l.next_due_date).getTime() - Date.now()) / 86400000) : null;
  const running = l.status === "active" || l.status === "overdue";

  return (
    <main className="c-screen">
      <SubHeader title={`Loan #${l.number}`} subtitle={`Shown as of ${new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long" })}`}
        backHref="/market/loans" action={<span className={`c-pill ${pill.cls}`}>{pill.label}</span>} />

      <section className="c-card dark">
        <div className="c-small">{running ? (borrower ? "Left to repay" : "Owed back to you") : "Repaid"}</div>
        <div className="c-money" style={{ fontSize: 32, margin: "4px 0 12px" }}>{naira(running ? left : Number(l.repaid))}</div>
        <ProgressBar pct={(l.instalments_paid / Math.max(1, l.instalments)) * 100} onDark />
        <div className="c-spread c-small" style={{ marginTop: 8 }}>
          <span>{l.instalments_paid} of {l.instalments} payments made</span>
          {running && l.next_due_date && <span>Next: {shortDate(l.next_due_date)} · {daysTo! < 0 ? `${-daysTo!} days late` : daysTo === 0 ? "today" : `in ${daysTo} days`}</span>}
        </div>
        {running && borrower && <RepayButtons id={l.id} next={nextAmt} payoff={l.payoff_today} wallet={me.wallet_balance} />}
      </section>

      {running && borrower && save > 0 && (
        <div className="c-card mint" style={{ fontSize: 14.5 }}>
          <strong>Pay off today for {naira(Number(l.payoff_today))}</strong> and save {naira(save)}. Early repayment means interest only for the days used.
        </div>
      )}
      {l.status === "overdue" && (
        <div className="c-note" style={{ background: "var(--c-red-tint)", color: "var(--c-red)" }}>
          {borrower ? `A payment is overdue. Late fees so far: ${naira(Number(l.late_fees))}. Borrowing is paused until you catch up.`
            : `The borrower is behind. Late fees of ${naira(Number(l.late_fees))} are added for you, and payments are taken from their wallet as soon as it has money.`}
        </div>
      )}

      <section className="c-card">
        <div className="c-h3" style={{ marginBottom: 10 }}>Schedule</div>
        {inst.map(i => {
          const paid = Number(i.paid) >= Number(i.amount);
          const late = !paid && new Date(i.due_date) < new Date(new Date().toDateString());
          return (
            <div key={i.n} className="c-row c-card tight" style={{ gap: 12, marginBottom: 8,
              background: paid ? "var(--c-bg)" : "transparent", border: paid ? undefined : `1.5px dashed ${late ? "var(--c-red)" : "var(--c-line-strong)"}` }}>
              {paid ? <CheckCircle2 size={26} color="#fff" fill="var(--c-green)" /> : <span style={{ width: 24, height: 24, borderRadius: 12, border: "2px solid var(--c-line-strong)", flexShrink: 0 }} />}
              <div className="c-grow">
                <div className="c-strong">{shortDate(i.due_date)}</div>
                <div className="c-small">{paid ? `Paid ${i.paid_at ? shortDate(i.paid_at) : ""}` : late ? "Late · taken as soon as the wallet has money" : "Auto-debit from the wallet"}</div>
              </div>
              <strong>{naira(Number(i.amount))}</strong>
            </div>
          );
        })}
      </section>

      <section className="c-card">
        <div className="c-row" style={{ gap: 12 }}>
          <Avatar name={l.other_handle} size="lg" />
          <div className="c-grow"><div className="c-h3">{other}</div><div className="c-small">{borrower ? "Your lender" : "Your borrower"}</div></div>
          <Link href={`/chats/${l.other_id}`} className="c-icon-btn" aria-label={`Chat with ${other}`}><MessageSquare size={19} /></Link>
        </div>
        <hr className="c-divider" style={{ margin: "14px 0" }} />
        <Row k="Borrowed" v={`${naira(Number(l.principal))}${l.disbursed_at ? ` on ${shortDate(l.disbursed_at)}` : ""}`} />
        <Row k="Rate" v={`${Number(l.rate)}% flat for ${l.days} days`} />
        <Row k="Late fee" v={`${Number(l.late_fee_pct_day)}% a day after 3 days, max ${Number(l.late_fee_cap_pct)}%`} />
        <Row k="Repayment" v={everyLabel(l.repayment_every, l.days)} />
      </section>

      <div className="c-spread" style={{ padding: "0 4px" }}>
        <Link href={`/assistant?q=${encodeURIComponent(`Explain loan #${l.number} in simple words`)}`} className="c-btn link" style={{ fontSize: 14 }}>Explain this loan</Link>
        {l.disputed
          ? <span className="c-small">A dispute is open · support will reply within 3 working days</span>
          : <Link href={`/market/loans/${l.id}/dispute`} className="c-btn link c-red-text" style={{ fontSize: 14 }}>Open a dispute</Link>}
        {l.status === "repaid" && <span className="c-small">Rated · thank you</span>}
      </div>
    </main>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="c-row" style={{ alignItems: "flex-start", gap: 12, padding: "5px 0", fontSize: 14.5 }}>
      <div className="c-small" style={{ width: 96, flexShrink: 0, fontSize: 14 }}>{k}</div>
      <div className="c-strong">{v}</div>
    </div>
  );
}

function LoanTerms({ l, lenderView }: { l: LoanRow; lenderView?: boolean }) {
  const n = l.instalments || (l.repayment_every && l.repayment_every < l.days ? Math.ceil(l.days / l.repayment_every) : 1);
  const each = Number(l.total_due) / n;
  const back = lenderView ? Number(l.total_due) - Number(l.borrower_fee) - Number(l.lender_fee) : Number(l.total_due);
  const T = ({ k, v }: { k: string; v: string }) => <div><div className="c-label">{k}</div><div className="c-strong" style={{ fontSize: 15 }}>{v}</div></div>;
  return (
    <div className="c-grid2" style={{ rowGap: 14 }}>
      <div><div className="c-label">Amount</div><div className="c-money" style={{ fontSize: 22 }}>{naira(Number(l.principal))}</div></div>
      <div><div className="c-label">Length</div><div className="c-money" style={{ fontSize: 22 }}>{l.days} days</div></div>
      <T k="Repayment" v={n === 1 ? `One payment of ${naira(Number(l.total_due))}` : `${n} × ${naira(each)}, ${everyLabel(l.repayment_every, l.days).toLowerCase()}`} />
      <T k={lenderView ? "Total back to you" : "Total you repay"} v={`${naira(back)} (${Number(l.rate)}% flat)`} />
      <T k="Late fee" v={`${Number(l.late_fee_pct_day)}% a day, max ${Number(l.late_fee_cap_pct)}%`} />
      <T k="Purpose" v={l.purpose || "Not given"} />
    </div>
  );
}

function HealthBreakdown({ r }: { r: Record_ }) {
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
