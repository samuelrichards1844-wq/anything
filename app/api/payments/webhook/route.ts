import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { sendNotification } from "@/lib/notifications/send";
import crypto from "crypto";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  const body    = await req.text();
  const sig     = req.headers.get("x-paystack-signature") || "";
  const secret  = process.env.PAYSTACK_SECRET_KEY || "";
  const hash    = crypto.createHmac("sha512", secret).update(body).digest("hex");

  if (hash !== sig) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  const event = JSON.parse(body);

  if (event.event === "charge.success") {
    const meta      = event.data?.metadata || {};
    const reference = event.data?.reference || "";
    const amountNGN = Math.round((event.data?.amount || 0) / 100);
    const userId    = meta.user_id || meta.userId;

    if (userId && reference) {
      // Idempotency: skip if reference already processed
      const { data: existing } = await supabaseAdmin
        .from("transactions")
        .select("id")
        .eq("paystack_reference", reference)
        .maybeSingle();
      if (existing) return NextResponse.json({ received: true });

      // Credit wallet
      await supabaseAdmin.rpc("credit_wallet", {
        p_user_id: userId,
        p_amount:  amountNGN,
      }).maybeSingle();

      // Log transaction
      await supabaseAdmin.from("transactions").insert({
        user_id:           userId,
        type:              "top_up",
        amount:            amountNGN,
        paystack_reference: reference,
        description:       `Wallet funded via Paystack. Ref: ${reference}`,
        status:            "completed",
        direction:         "credit",
      });

      await sendNotification({
        userId,
        title:     `Wallet funded — ₦${amountNGN.toLocaleString("en-NG")}`,
        message:   `Your Celeray wallet has been credited with ₦${amountNGN.toLocaleString("en-NG")}. Reference: ${reference}`,
        type:      "payment",
        actionUrl: "/dashboard/wallet",
        metadata:  { amount: amountNGN, reference },
      });
    }
  }

  if (event.event === "transfer.success") {
    const reference = event.data?.reference || "";
    const amountNGN = Math.round((event.data?.amount || 0) / 100);

    const { data: txn } = await supabaseAdmin
      .from("transactions")
      .select("user_id")
      .eq("paystack_reference", reference)
      .maybeSingle();

    if (txn?.user_id) {
      await sendNotification({
        userId:    txn.user_id,
        title:     "Withdrawal completed",
        message:   `₦${amountNGN.toLocaleString("en-NG")} has been sent to your bank account. Reference: ${reference}`,
        type:      "payment",
        actionUrl: "/dashboard/wallet",
      });
    }
  }

  if (event.event === "transfer.failed") {
    const reference = event.data?.reference || "";
    const amountNGN = Math.round((event.data?.amount || 0) / 100);

    const { data: txn } = await supabaseAdmin
      .from("transactions")
      .select("user_id")
      .eq("paystack_reference", reference)
      .maybeSingle();

    if (txn?.user_id) {
      // Refund wallet
      await supabaseAdmin.rpc("credit_wallet", {
        p_user_id: txn.user_id,
        p_amount:  amountNGN,
      }).maybeSingle();

      await sendNotification({
        userId:    txn.user_id,
        title:     "Withdrawal failed — wallet refunded",
        message:   `Your withdrawal of ₦${amountNGN.toLocaleString("en-NG")} could not be processed. The amount has been returned to your wallet.`,
        type:      "payment",
        actionUrl: "/dashboard/wallet",
      });
    }
  }

  return NextResponse.json({ received: true });
}
