import Link from "next/link";
import { LineChart, Plus } from "lucide-react";
import type { Me } from "@/lib/data/me";
import { Empty, HealthRing, ProgressBar } from "@/components/ui";
import { naira, nairaShort } from "@/lib/format";
import { tierName } from "@/lib/money/tiers";
import { AdActions, Countdown } from "./MarketActions";
import AskList from "./AskList";
import { OFFER_PILL, type AskRow, type LoanRow, type OfferRow } from "./market";

/** The Lend tab: a lender's money, waiting requests and ads. */
export default function LendPanel({ role, me, offers, loans, locked, asks = [] }: {
  role: string | null; me: Me; offers: OfferRow[]; loans: LoanRow[]; locked: number; asks?: AskRow[];
}) {
  if (!role) {
    return (
      <section className="c-card">
        <Empty icon={<LineChart size={20} />} title="Lend to people you can check"
          body="Post a loan ad with your own amounts, rates and rules. You see each borrower's account health, repayment history and community record before you approve."
          action={<Link href="/market/role" className="c-btn">Choose how you use Market</Link>} />
      </section>
    );
  }
  if (role === "borrower") {
    return (
      <section className="c-card">
        <Empty icon={<LineChart size={20} />} title="Your account is set up for borrowing"
          body="Each account holds one Market role. To lend instead, open a support ticket and we'll help you switch."
          action={<Link href="/community/tickets" className="c-btn outline">Contact support</Link>} />
      </section>
    );
  }

  const running = loans.filter(l => l.status === "active" || l.status === "overdue");
  const lentOut = running.reduce((s, l) => s + Number(l.principal), 0);
  const owed = running.reduce((s, l) => s + Number(l.total_due) + Number(l.late_fees) - Number(l.repaid), 0);
  const waiting = loans.filter(l => l.status === "requested" && l.respond_by && new Date(l.respond_by) > new Date());
  const ads = offers.filter(o => o.status !== "ended");
  // Loan requests from borrowers (migration 007), and the offers this lender has made.
  const openAsks = asks.filter(a => !a.is_mine && a.status === "open");
  const myOffers = asks.filter(a => a.my_bid_id).sort((x, y) => Number(y.my_bid_status === "pending") - Number(x.my_bid_status === "pending")).slice(0, 6);

  // Interest earned: what lenders keep from finished loans, by the month they closed.
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - (5 - i));
    return { key: d.toISOString().slice(0, 7), label: d.toLocaleDateString("en-GB", { month: "short" }), value: 0 };
  });
  for (const l of loans) {
    if (l.status !== "repaid" || !l.closed_at) continue;
    const m = months.find(x => x.key === l.closed_at!.slice(0, 7));
    if (m) m.value += Math.max(0, Number(l.interest) - Number(l.lender_fee) + Number(l.late_fees));
  }
  const max = Math.max(1, ...months.map(m => m.value));
  const total6 = months.reduce((s, m) => s + m.value, 0);

  return (
    <>
      <section className="c-card dark">
        <div className="c-small">Money set aside in your ads and offers</div>
        <div className="c-money" style={{ fontSize: 30, margin: "4px 0 14px" }}>{naira(locked)}</div>
        <hr className="c-divider" style={{ borderColor: "rgba(255,255,255,.16)" }} />
        <div className="c-grid2" style={{ marginTop: 12 }}>
          <div><div className="c-small">Lent out now</div><div className="c-money" style={{ fontSize: 18 }}>{naira(lentOut)}</div></div>
          <div><div className="c-small">Owed back to you</div><div className="c-money" style={{ fontSize: 18 }}>{naira(owed)}</div></div>
        </div>
      </section>


      <div className="c-spread" style={{ margin: "8px 4px -4px" }}>
        <span className="c-section-label" style={{ margin: 0 }}>Approval requests</span>
        {waiting.length > 0 && <span className="c-pill cream">{waiting.length} waiting</span>}
      </div>
      {waiting.length === 0 ? (
        <div className="c-card c-small">When someone asks to borrow from your ad, it shows here. You have 10 minutes to respond.</div>
      ) : waiting.map(l => (
        <Link key={l.id} href={`/market/loans/${l.id}`} className="c-card c-row" style={{ gap: 12 }}>
          <HealthRing value={l.other_health ?? 50} size={50} stroke={5} />
          <div className="c-grow">
            <div className="c-strong">@{l.other_handle} · {naira(l.principal)}</div>
            <div className="c-small">{l.days} days · {tierName(l.other_tier || "newcomer")}{l.purpose ? ` · purpose: ${l.purpose.toLowerCase()}` : ""}</div>
          </div>
          <Countdown until={l.respond_by!} className="c-strong c-brown-text" />
        </Link>
      ))}

      <div className="c-spread" style={{ margin: "8px 4px -4px" }}>
        <span className="c-section-label" style={{ margin: 0 }}>Loan requests</span>
        {openAsks.length > 0 && <span className="c-small">Borrowers looking for a lender</span>}
      </div>
      <AskList asks={openAsks} wallet={me.wallet_balance} />

      {myOffers.length > 0 && <>
        <div className="c-section-label" style={{ margin: "8px 4px -4px" }}>Your offers</div>
        <section className="c-card">
          {myOffers.map((a, i) => (
            <Link key={a.id} href={a.my_bid_status === "accepted" && a.loan_id ? `/market/loans/${a.loan_id}` : `/market/requests/${a.id}`}
              className="c-spread" style={{ padding: "10px 0", borderTop: i ? "1px solid var(--c-line)" : undefined, gap: 10 }}>
              <span style={{ fontSize: 14 }}>
                <span className="c-strong">@{a.borrower_handle ?? "member"}</span> · {naira(Number(a.my_bid_amount))} at {Number(a.my_bid_rate)}%
                <span className="c-tiny" style={{ display: "block" }}>Request #{a.number} · {a.days} days</span>
              </span>
              <span className={`c-pill ${OFFER_PILL[a.my_bid_status!].cls}`}>{OFFER_PILL[a.my_bid_status!].label}</span>
            </Link>
          ))}
        </section>
      </>}

      <div className="c-spread" style={{ margin: "8px 4px -4px" }}>
        <span className="c-section-label" style={{ margin: 0 }}>My ads</span>
        <Link href="/market/lend/new" className="c-btn link" style={{ fontSize: 14 }}><Plus size={15} /> Post a new ad</Link>
      </div>
      {ads.length === 0 ? (
        <div className="c-card">
          <Empty title="No ads yet" body={`Lock money from your wallet (${naira(me.wallet_balance)} available) and set your own rates and rules.`}
            action={<Link href="/market/lend/new" className="c-btn">Post a loan ad</Link>} />
        </div>
      ) : ads.map(o => {
        const lengths = o.terms.map(t => t.days).sort((a, b) => a - b);
        const rates = o.terms.map(t => Number(t.rate)).sort((a, b) => a - b);
        const activeLoans = loans.filter(l => l.offer_id === o.id && (l.status === "active" || l.status === "overdue")).length;
        const low = Number(o.available_amount) < Number(o.max_amount);
        return (
          <article key={o.id} className="c-card">
            <div className="c-spread" style={{ alignItems: "flex-start" }}>
              <div className="c-strong" style={{ fontSize: 15 }}>
                {nairaShort(Number(o.min_amount))}–{nairaShort(Number(o.max_amount))} · {rates[0]}{rates.length > 1 ? `–${rates[rates.length - 1]}` : ""}% flat · {lengths[0]}{lengths.length > 1 ? `–${lengths[lengths.length - 1]}` : ""} days
              </div>
              {o.status === "paused" ? <span className="c-pill grey">Paused</span> : low ? <span className="c-pill cream">Running low</span> : <span className="c-pill">Active</span>}
            </div>
            <div style={{ margin: "12px 0 8px" }}><ProgressBar pct={(Number(o.available_amount) / Math.max(1, Number(o.total_amount))) * 100} /></div>
            <div className="c-spread c-small">
              <span>{naira(Number(o.available_amount))} of {naira(Number(o.total_amount))} left</span>
              <span>{activeLoans} active loan{activeLoans === 1 ? "" : "s"}</span>
            </div>
            <AdActions id={o.id} status={o.status} />
          </article>
        );
      })}

      <section className="c-card">
        <div className="c-spread"><div className="c-h3">Interest earned</div><div className="c-small">Last 6 months · <strong>{naira(total6)}</strong></div></div>
        <div className="c-row" style={{ alignItems: "flex-end", gap: 10, height: 150, marginTop: 14 }} role="img"
          aria-label={`Interest by month: ${months.map(m => `${m.label} ${naira(m.value)}`).join(", ")}`}>
          {months.map((m, i) => (
            <div key={m.key} style={{ flex: 1, textAlign: "center" }}>
              <div className="c-tiny c-strong" style={{ marginBottom: 4 }}>{m.value ? nairaShort(m.value).replace("₦", "") : ""}</div>
              <div style={{ height: Math.max(4, (m.value / max) * 110), borderRadius: 10,
                background: i === 5 ? "var(--c-green)" : "#A8D5BC" }} />
              <div className="c-tiny" style={{ marginTop: 6 }}>{m.label}{i === 5 ? "*" : ""}</div>
            </div>
          ))}
        </div>
        <div className="c-tiny" style={{ marginTop: 6 }}>*This month so far · after the platform fee</div>
      </section>
    </>
  );
}
