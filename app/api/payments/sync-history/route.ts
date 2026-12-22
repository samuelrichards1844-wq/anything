import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";
import { topUpOwner, type Charge } from "@/lib/money/paystack-server";

// Picks up wallet top-ups whose webhook never arrived. Only top-ups tagged with
// this member's id are credited, each once (wallet_deposit ignores repeats).
export async function POST() {
  const sb = await createServerSupabaseClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = adminClient();
  const { data: authData } = await db.auth.admin.getUserById(user.id);
  const email = authData?.user?.email;
  if (!email) return NextResponse.json({ error: "Could not resolve email" }, { status: 500 });

  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const res = await fetch(
    `https://api.paystack.co/transaction?status=success&perPage=50&from=${since}&customer=${encodeURIComponent(email)}`,
    { headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` }, cache: "no-store" },
  ).catch(() => null);
  const body = res ? await res.json().catch(() => null) : null;
  if (!body?.status) return NextResponse.json({ error: "Paystack fetch failed" }, { status: 502 });

  let synced = 0;
  for (const charge of (body.data || []) as Charge[]) {
    if (!charge.reference || topUpOwner(charge) !== user.id) continue;
    const { data } = await db.rpc("wallet_deposit", { p_user: user.id, p_amount: charge.amount / 100, p_reference: charge.reference });
    if (data?.credited) synced++;
  }
  return NextResponse.json({ success: true, synced });
}
