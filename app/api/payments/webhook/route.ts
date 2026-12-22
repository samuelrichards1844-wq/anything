import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { adminClient } from "@/lib/supabase/admin";
import { sendNotification } from "@/lib/notifications/send";
import { topUpOwner } from "@/lib/money/paystack-server";
import { naira } from "@/lib/format";

// Paystack retries a webhook until it gets a 2xx, so every branch here is safe to repeat:
// the database functions credit, complete or refund each reference once.
export async function POST(req: NextRequest) {
  const body = await req.text();
  const secret = process.env.PAYSTACK_SECRET_KEY || "";
  const sig = req.headers.get("x-paystack-signature") || "";
  const hash = crypto.createHmac("sha512", secret).update(body).digest("hex");
  if (!secret || sig.length !== hash.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(hash))) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  const event = JSON.parse(body) as { event: string; data: { reference?: string; amount?: number; status?: string; metadata?: unknown } };
  const reference = event.data?.reference || "";
  const amount = (event.data?.amount || 0) / 100;
  const db = adminClient();

  if (event.event === "charge.success" && reference) {
    const userId = topUpOwner(event.data);
    if (!userId) return NextResponse.json({ received: true }); // card checks and other charges
    const { data, error } = await db.rpc("wallet_deposit", { p_user: userId, p_amount: amount, p_reference: reference });
    if (error || !data?.success) {
      console.error("[webhook] deposit failed", reference, error?.message || data?.error);
      return NextResponse.json({ error: "retry" }, { status: 500 }); // Paystack will retry
    }
    if (data.credited) {
      await sendNotification({
        userId, type: "payment", actionUrl: "/wallet",
        title: `Wallet funded · ${naira(amount)}`,
        message: `Your Celeray wallet has been credited with ${naira(amount)}. Reference: ${reference}`,
        metadata: { amount, reference },
      });
    }
  }

  if ((event.event === "transfer.success" || event.event === "transfer.failed" || event.event === "transfer.reversed") && reference) {
    const outcome = event.event === "transfer.success" ? "completed" : event.event === "transfer.failed" ? "failed" : "reversed";
    const { data, error } = await db.rpc("wallet_withdraw_settle", { p_reference: reference, p_outcome: outcome });
    if (error) {
      console.error("[webhook] settle failed", reference, error.message);
      return NextResponse.json({ error: "retry" }, { status: 500 });
    }
    if (data?.success && data.changed && data.user_id) {
      const amt = Number(data.amount);
      await sendNotification(outcome === "completed"
        ? { userId: data.user_id, type: "payment", actionUrl: "/wallet/activity", title: "Withdrawal completed",
            message: `${naira(amt)} has been sent to your bank account. Reference: ${reference}` }
        : { userId: data.user_id, type: "payment", actionUrl: "/wallet/activity", title: "Withdrawal returned to your wallet",
            message: `Your withdrawal of ${naira(amt)} didn't go through, so the money is back in your Celeray wallet. Reference: ${reference}` });
    }
  }

  return NextResponse.json({ received: true });
}
