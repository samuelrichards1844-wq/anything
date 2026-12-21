import { notFound } from "next/navigation";
import { getMe } from "@/lib/data/me";
import { SubHeader } from "@/components/ui";
import { NotReady } from "@/components/money/useMoney";
import { isMissing } from "@/lib/money/db";
import type { OfferRow } from "../../../market";
import RequestClient from "./RequestClient";

export default async function RequestPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ amount?: string; days?: string }>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { supabase, me } = await getMe();
  if (!me) return null;
  const { data, error } = await supabase.from("market_offers").select("*").eq("id", id).maybeSingle();
  if (isMissing(error)) return <main className="c-screen"><SubHeader title="Your loan request" backHref="/market" /><NotReady what="Market" /></main>;
  if (!data) notFound();
  const o = data as OfferRow;
  const days = Number(sp.days);
  const term = o.terms.find(t => t.days === days) ?? o.terms[0];
  return <RequestClient offer={o} amount={Number(sp.amount) || Number(o.min_amount)} days={term.days} rate={Number(term.rate)}
    verified={me.is_verified} />;
}
