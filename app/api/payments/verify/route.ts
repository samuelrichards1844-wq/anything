import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";
import { sendNotification } from "@/lib/notifications/send";
import { topUpOwner, verifyCharge } from "@/lib/money/paystack-server";
import { naira } from "@/lib/format";

// Called by the app right after checkout. The webhook may get there first;
// wallet_deposit credits each payment once either way.
export async function POST(req: NextRequest) {
  const sb = await createServerSupabaseClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { reference } = await req.json().catch(() => ({}));
  if (typeof reference !== "string" || !reference) return NextResponse.json({ error: "reference required" }, { status: 400 });

  const charge = await verifyCharge(reference);
  if (!charge || charge.status !== "success") {
    return NextResponse.json({ error: "Payment not confirmed by Paystack" }, { status: 400 });
  }
  // Only a top-up made by this member, for this member, can be credited here.
  if (topUpOwner(charge) !== user.id) {
    return NextResponse.json({ error: "This payment isn't a wallet top-up for your account" }, { status: 403 });
  }

  const amount = charge.amount / 100;
  const { data, error } = await adminClient().rpc("wallet_deposit", { p_user: user.id, p_amount: amount, p_reference: reference });
  if (error || !data?.success) {
    console.error("[verify] deposit failed", reference, error?.message || data?.error);
    return NextResponse.json({ error: "We couldn't record this payment. It will be added automatically shortly." }, { status: 500 });
  }

  if (data.credited) {
    await sendNotification({
      userId: user.id, type: "payment", actionUrl: "/wallet",
      title: `Wallet funded · ${naira(amount)}`,
      message: `Your Celeray wallet has been credited with ${naira(amount)}. Reference: ${reference}`,
      metadata: { amount, reference },
    });
  }
  return NextResponse.json({ success: true, amount, already: !data.credited });
}
