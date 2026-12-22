import { notFound } from "next/navigation";
import { getMe } from "@/lib/data/me";
import LoanChat, { type ChatLoan } from "@/components/market/LoanChat";

/** The lender and borrower's chat about one loan (backend migration 027). */
export default async function LoanChatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, me } = await getMe();
  if (!me) return null;
  const { data } = await supabase.from("my_loans").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  return <LoanChat loan={data as ChatLoan} meId={me.id} />;
}
