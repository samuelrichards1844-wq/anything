import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { sendNotification } from "@/lib/notifications/send";

const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  const sb = await createServerSupabaseClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { reference } = await req.json();
  if (!reference) return NextResponse.json({ error: "reference required" }, { status: 400 });

  // Idempotency — webhook may have already processed this
  const { data: existing } = await admin
    .from("transactions")
    .select("id")
    .eq("paystack_reference", reference)
    .maybeSingle();
  if (existing) return NextResponse.json({ success: true, already: true });

  // Verify with Paystack
  const res = await fetch(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
    { headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` } }
  );
  const body = await res.json();

  if (!body.status || body.data?.status !== "success") {
    return NextResponse.json({ error: "Payment not confirmed by Paystack" }, { status: 400 });
  }

  const amountNGN  = Math.round((body.data.amount || 0) / 100);
  const metaUserId = body.data?.metadata?.user_id || body.data?.metadata?.userId;

  // Ensure the payment belongs to the authenticated user
  if (metaUserId && metaUserId !== user.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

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

  await sendNotification({
    userId:    user.id,
    title:     `Wallet funded — ₦${amountNGN.toLocaleString("en-NG")}`,
    message:   `Your Celeray wallet has been credited with ₦${amountNGN.toLocaleString("en-NG")}. Reference: ${reference}`,
    type:      "payment",
    actionUrl: "/dashboard/wallet",
    metadata:  { amount: amountNGN, reference },
  });

  return NextResponse.json({ success: true, amount: amountNGN });
}
