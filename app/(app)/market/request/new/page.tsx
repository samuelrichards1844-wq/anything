import { redirect } from "next/navigation";
import { getMe } from "@/lib/data/me";
import { SubHeader } from "@/components/ui";
import { NotReady } from "@/components/money/useMoney";
import { isMissing } from "@/lib/money/db";
import { asTier, TIER_LIMIT, tierName } from "@/lib/money/tiers";
import AskForm from "./AskForm";

export default async function NewAskPage() {
  const { supabase, me, community } = await getMe();
  if (!me) return null;
  const [openRes, loansRes] = await Promise.all([
    supabase.from("market_asks").select("id").eq("is_mine", true).eq("status", "open").limit(1).maybeSingle(),
    supabase.from("my_loans").select("status,principal,total_due,late_fees,repaid,my_side"),
  ]);
  if (isMissing(openRes.error)) return <main className="c-screen"><SubHeader title="Post a loan request" backHref="/market" /><NotReady what="Loan requests" /></main>;
  if (openRes.data) redirect(`/market/requests/${openRes.data.id}`);

  const tier = asTier(me.role);
  const limit = TIER_LIMIT[tier];
  const open = ((loansRes.data || []) as { status: string; principal: number; total_due: number; late_fees: number; repaid: number; my_side: string }[])
    .filter(l => l.my_side === "borrower" && ["requested", "approved", "active", "overdue"].includes(l.status))
    .reduce((s, l) => s + (["requested", "approved"].includes(l.status) ? Number(l.principal) : Number(l.total_due) + Number(l.late_fees) - Number(l.repaid)), 0);

  return <AskForm left={Math.max(0, limit - open)} limitLabel={`Your limit as ${tierName(tier)}`} communityName={community?.name ?? null} />;
}
