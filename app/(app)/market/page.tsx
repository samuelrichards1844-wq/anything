import { getMe } from "@/lib/data/me";
import { TabTitle } from "@/components/ui";
import { naira } from "@/lib/format";
import { asTier, TIER_LIMIT, tierName } from "@/lib/money/tiers";
import MarketClient, { MarketHeaderActions, type Offer } from "./MarketClient";

export default async function MarketPage({ searchParams }: { searchParams: Promise<{ side?: string }> }) {
  const { side } = await searchParams;
  const { me } = await getMe();
  if (!me) return null;

  const tier = asTier(me.role);
  const limitLabel = `Your limit as ${tierName(tier)}: ${naira(TIER_LIMIT[tier])}`;

  // Loan ads arrive with the Market backend (phase 3).
  const offers: Offer[] = [];

  return (
    <main className="c-screen">
      <TabTitle title="Market" actions={<MarketHeaderActions />} />
      <MarketClient offers={offers} limitLabel={limitLabel} roleChosen={false}
        initialSide={side === "lend" ? "lend" : "borrow"} />
    </main>
  );
}
