import { redirect } from "next/navigation";

// Market no longer asks members to pick borrower or lender: everyone can do both.
// Old links land back where they were heading.
export default async function MarketRolePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  redirect(next && next.startsWith("/market") ? next : "/market");
}
