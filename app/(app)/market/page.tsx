import Link from "next/link";
import { getMe } from "@/lib/data/me";
import { TabTitle } from "@/components/ui";
import { NotReady } from "@/components/money/useMoney";
import { naira } from "@/lib/format";
import { isMissing } from "@/lib/money/db";
import { asTier, TIER_LIMIT, tierName } from "@/lib/money/tiers";
import MarketClient, { MarketHeaderActions, type Offer } from "./MarketClient";
import LendPanel from "./LendPanel";
import { timeLeft, type AskRow, type LoanRow, type OfferRow } from "./market";
import { Megaphone } from "lucide-react";

export default async function MarketPage({ searchParams }: { searchParams: Promise<{ side?: string }> }) {
  const { side } = await searchParams;
  const { supabase, me } = await getMe();
  if (!me) return null;

  const [profRes, offersRes, loansRes, asksRes] = await Promise.all([
    supabase.from("profiles").select("market_role,balance_locked").eq("id", me.id).single(),
    supabase.from("market_offers").select("*").order("created_at", { ascending: false }).limit(200),
    supabase.from("my_loans").select("*").order("created_at", { ascending: false }).limit(200),
    // Loan requests (migration 007). Before it runs this errors and the lists stay empty.
    supabase.from("market_asks").select("*").order("created_at", { ascending: false }).limit(200),
  ]);
  if (isMissing(offersRes.error)) {
    return <main className="c-screen"><TabTitle title="Market" actions={<MarketHeaderActions waiting={0} />} /><NotReady what="Market" /></main>;
  }

  const role = (profRes.data?.market_role ?? null) as "borrower" | "lender" | "business_lender" | null;
  const all = (offersRes.data || []) as OfferRow[];
  const loans = (loansRes.data || []) as LoanRow[];
  const tier = asTier(me.role);
  const limit = role === "business_lender" ? TIER_LIMIT.business : TIER_LIMIT[tier];
  const open = loans.filter(l => l.my_side === "borrower" && ["requested", "approved", "active", "overdue"].includes(l.status))
    .reduce((s, l) => s + (["requested", "approved"].includes(l.status) ? Number(l.principal) : Number(l.total_due) + Number(l.late_fees) - Number(l.repaid)), 0);
  const limitLabel = `Your limit as ${tierName(tier)}: ${naira(limit)}${open > 0 ? ` · ${naira(Math.max(0, limit - open))} left` : ""}`;

  const offers: Offer[] = all.filter(o => !o.is_mine && o.status === "active").map(o => ({
    id: o.id,
    lender: o.lender_handle ? `@${o.lender_handle}` : "Lender",
    avatar: o.lender_avatar,
    loans: o.lender_loans,
    completedPct: o.lender_completed_pct,
    rating: o.lender_rating === null ? null : Number(o.lender_rating),
    replyMins: o.lender_reply_mins,
    minAmount: Number(o.min_amount),
    maxAmount: Number(o.max_amount),
    available: Number(o.available_amount),
    rates: Object.fromEntries(o.terms.map(t => [t.days, Number(t.rate)])),
    minRole: o.min_role, minHealth: o.min_health,
  }));
  const waiting = loans.filter(l => (l.my_side === "lender" && l.status === "requested") || (l.my_side === "borrower" && l.status === "approved")).length;
  const isLender = role === "lender" || role === "business_lender";
  const asks = (asksRes.error ? [] : asksRes.data || []) as AskRow[];
  const myAsk = asks.find(a => a.is_mine && a.status === "open");
  const requestCard = asksRes.error || isLender ? null : myAsk ? (
    <Link href={`/market/requests/${myAsk.id}`} className="c-card c-row" style={{ gap: 12, border: "1.5px solid var(--c-green)" }}>
      <span className="c-icon-tile"><Megaphone size={19} /></span>
      <div className="c-grow">
        <div className="c-strong">Your request: {naira(Number(myAsk.amount))} for {myAsk.days} days</div>
        <div className="c-small">
          {myAsk.offers ? `${myAsk.offers} offer${myAsk.offers === 1 ? "" : "s"}${myAsk.best_rate !== null ? `, lowest ${Number(myAsk.best_rate)}%` : ""}` : "No offers yet"} · {timeLeft(myAsk.expires_at)}
        </div>
      </div>
      <span className={`c-pill${myAsk.offers ? "" : " grey"}`}>{myAsk.offers ? "Compare" : "Waiting"}</span>
    </Link>
  ) : (
    <Link href="/market/request/new" className="c-card c-row" style={{ gap: 12 }}>
      <span className="c-icon-tile"><Megaphone size={19} /></span>
      <div className="c-grow">
        <div className="c-strong">Post a loan request</div>
        <div className="c-small">Say what you need and let lenders send you offers</div>
      </div>
      <span className="c-btn sm outline">Post</span>
    </Link>
  );

  return (
    <main className="c-screen">
      <TabTitle title="Market" actions={<MarketHeaderActions waiting={waiting} />} />
      {loans.some(l => l.my_side === "borrower" && l.status === "approved") && (
        <Link href={`/market/loans/${loans.find(l => l.my_side === "borrower" && l.status === "approved")!.id}`} className="c-card green c-spread">
          <div><div className="c-strong" style={{ color: "#fff" }}>Your loan was approved</div><div className="c-small">Sign the agreement to get the money</div></div>
          <span className="c-btn light sm">Sign</span>
        </Link>
      )}
      <MarketClient offers={offers} limitLabel={limitLabel} role={role} myTier={tier} myHealth={me.account_health}
        initialSide={side === "lend" || (isLender && side !== "borrow") ? "lend" : "borrow"} requestCard={requestCard}
        lendPanel={<LendPanel role={role} me={me} offers={all.filter(o => o.is_mine)} loans={loans.filter(l => l.my_side === "lender")}
          locked={Number(profRes.data?.balance_locked ?? 0)} asks={asks} />} />
    </main>
  );
}
