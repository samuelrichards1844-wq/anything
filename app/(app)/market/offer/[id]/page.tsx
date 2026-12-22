import { notFound } from "next/navigation";
import { getMe } from "@/lib/data/me";
import { SubHeader } from "@/components/ui";
import { NotReady } from "@/components/money/useMoney";
import { isMissing } from "@/lib/money/db";
import type { OfferRow } from "../../market";
import OfferClient from "./OfferClient";

export default async function OfferPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ amount?: string; days?: string }>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { supabase, me } = await getMe();
  if (!me) return null;
  const [{ data, error }, { data: mine }] = await Promise.all([
    supabase.from("market_offers").select("*").eq("id", id).maybeSingle(),
    supabase.from("profiles").select("market_role").eq("id", me.id).maybeSingle(),
  ]);
  if (isMissing(error)) return <main className="c-screen"><SubHeader title="Loan offer" backHref="/market" /><NotReady what="Market" /></main>;
  if (!data) notFound();
  const o = data as OfferRow;
  return <OfferClient offer={o} initialAmount={Number(sp.amount) || Number(o.min_amount)} initialDays={Number(sp.days) || o.terms[0]?.days}
    myTier={me.role} myHealth={me.account_health} marketRole={(mine as { market_role?: string | null } | null)?.market_role ?? null} />;
}
