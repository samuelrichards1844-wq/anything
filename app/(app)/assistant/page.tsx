import { getMe } from "@/lib/data/me";
import AssistantChat from "./AssistantChat";

export const metadata = { title: "Assistant — Celeray" };

export default async function AssistantPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const { supabase, me } = await getMe();

  // Suggestions follow what the member actually has.
  const suggestions: string[] = [];
  const { data: loan } = await supabase.from("my_loans").select("my_side,other_handle,status")
    .in("status", ["active", "overdue", "approved"]).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (loan) {
    suggestions.push(loan.my_side === "borrower"
      ? `Explain my loan${loan.other_handle ? ` from @${loan.other_handle}` : ""} in simple words`
      : `Explain the loan I gave${loan.other_handle ? ` @${loan.other_handle}` : ""}`);
  }
  suggestions.push("Write a birthday wish for a neighbour", "Plan my ajo savings", "Why did my health score change?");
  if (!loan) suggestions.push("How does borrowing on Market work?");

  return <AssistantChat firstName={me?.full_name.split(" ")[0] || ""} suggestions={suggestions} initial={q?.slice(0, 500) || ""} />;
}
