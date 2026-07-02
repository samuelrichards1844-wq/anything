import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  const sb = await createServerSupabaseClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: authData } = await admin.auth.admin.getUserById(user.id);
  const email = authData?.user?.email;
  if (!email) return NextResponse.json({ error: "Could not resolve email" }, { status: 500 });

  // Fetch up to 100 successful Paystack transactions for this email
  const res = await fetch(
    `https://api.paystack.co/transaction?status=success&perPage=100&customer=${encodeURIComponent(email)}`,
    { headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` } }
  );
  const body = await res.json();
  if (!body.status) return NextResponse.json({ error: "Paystack fetch failed" }, { status: 502 });

  const charges = (body.data || []) as any[];

  // Fetch already-recorded Paystack references for this user
  const { data: existing } = await admin
    .from("transactions")
    .select("paystack_reference")
    .eq("user_id", user.id)
    .not("paystack_reference", "is", null);

  const recorded = new Set((existing || []).map((r: any) => r.paystack_reference));

  let synced = 0;
  for (const charge of charges) {
    const reference = charge.reference;
    const amountNGN = Math.round((charge.amount || 0) / 100);
    if (!reference || recorded.has(reference)) continue;

    // Credit wallet and record transaction
    await admin.rpc("credit_wallet", { p_user_id: user.id, p_amount: amountNGN }).maybeSingle();
    await admin.from("transactions").insert({
      user_id:            user.id,
      type:               "top_up",
      amount:             amountNGN,
      paystack_reference: reference,
      description:        `Wallet funded via Paystack. Ref: ${reference}`,
      status:             "completed",
      direction:          "credit",
    });
    synced++;
  }

  return NextResponse.json({ success: true, synced });
}
