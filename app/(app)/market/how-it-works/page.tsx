import Link from "next/link";
import { BadgeCheck, CalendarClock, FileSignature, HeartPulse, Lock, Scale, ShieldCheck, Users } from "lucide-react";
import { SubHeader } from "@/components/ui";
import { nairaShort } from "@/lib/format";
import { TIER_LIMIT, TIERS, tierName } from "@/lib/money/tiers";

export const metadata = { title: "How Market works — Celeray" };

const STEPS = [
  { Icon: Users, title: "People lend to people", body: "Verified members post loan ads with their own amounts, rates and rules. Celeray runs the process and keeps the record." },
  { Icon: Lock, title: "Lenders lock the money first", body: "An ad's money is set aside from the lender's wallet when it's posted, so an approved loan is always paid out." },
  { Icon: HeartPulse, title: "Your record speaks for you", body: "Lenders see your username, tier, account health, repayment history, ajo and dues record. Never your real name or phone number." },
  { Icon: FileSignature, title: "Request, approve, sign", body: "The lender has 10 minutes to approve. You then have 30 minutes to read and sign the agreement, and the money lands in your wallet." },
  { Icon: CalendarClock, title: "Repay from your wallet", body: "Each payment is taken from your wallet on its due date. Pay off early and you pay interest only for the days used." },
  { Icon: Scale, title: "Fair limits on cost", body: "Rates are flat and capped at 10% per 30 days. Late fees start after 3 days' grace, at most 1% a day and 10% in total." },
  { Icon: ShieldCheck, title: "Disputes go to support", body: "Either side can open a dispute. Support replies within 3 working days and may read your chat to decide." },
];

export default function HowMarketWorksPage() {
  return (
    <main className="c-screen">
      <SubHeader title="How Market works" backHref="/market" />
      <section className="c-list">
        {STEPS.map(s => (
          <div key={s.title} className="c-item" style={{ alignItems: "flex-start" }}>
            <span className="c-icon-tile"><s.Icon size={18} /></span>
            <div className="c-grow"><div className="title">{s.title}</div><div className="sub">{s.body}</div></div>
          </div>
        ))}
      </section>

      <section className="c-card">
        <div className="c-h3" style={{ marginBottom: 10 }}>How much you can borrow</div>
        <div className="c-grid3">
          {TIERS.map(t => (
            <div key={t} className="c-card tight" style={{ background: "var(--c-bg)" }}>
              <div className="c-strong" style={{ fontSize: 13.5 }}>{tierName(t)}</div>
              <div className="c-tiny">up to {nairaShort(TIER_LIMIT[t])}</div>
            </div>
          ))}
        </div>
        <div className="c-small" style={{ marginTop: 10 }}>Your tier rises as you contribute on time in your community. Borrowing needs a verified identity; lending also needs a saved bank account.</div>
      </section>

      <section className="c-card c-row" style={{ gap: 12 }}>
        <BadgeCheck size={22} color="var(--c-green)" />
        <div className="c-grow c-small">Celeray takes a platform fee of 10% of the interest, half from each side. Part of it goes into a pool that protects lenders when loans go bad.</div>
      </section>

      <div className="c-grid2">
        <Link href="/profile/verification" className="c-btn outline">Get verified</Link>
        <Link href="/market" className="c-btn">Go to Market</Link>
      </div>
    </main>
  );
}
