import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";
import { sendNotification } from "@/lib/notifications/send";
import { naira } from "@/lib/format";

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { recipient_id, amount, note, request_id } = await req.json().catch(() => ({}));
  const value = Number(amount);
  if (typeof recipient_id !== "string" || !Number.isFinite(value) || value <= 0) {
    return NextResponse.json({ error: "recipient_id and amount required" }, { status: 400 });
  }
  const cleanNote = typeof note === "string" ? note.trim().slice(0, 140) : "";
  // The app sends one id per tap, so a double tap or a retry can't send twice.
  const reference = `TXF-${typeof request_id === "string" && /^[\w-]{8,64}$/.test(request_id) ? request_id : crypto.randomUUID()}`;

  const { data, error } = await adminClient().rpc("wallet_transfer", {
    p_from: user.id, p_to: recipient_id, p_amount: value, p_note: cleanNote || null, p_reference: reference,
  });
  if (error) {
    console.error("[transfer]", error.message);
    return NextResponse.json({ error: "Transfer failed. Please try again." }, { status: 500 });
  }
  if (!data?.success) return NextResponse.json({ error: data?.error || "Transfer failed" }, { status: 400 });

  const amt = naira(Number(data.amount));
  await Promise.all([
    sendNotification({
      userId: user.id, type: "payment", actionUrl: "/wallet/activity",
      title: `Transfer sent · ${amt}`,
      message: `${amt} sent to ${data.to_name}${cleanNote ? `. Message: "${cleanNote}"` : ""}. Ref: ${reference}`,
      metadata: { amount: data.amount, reference, recipient_id },
    }),
    sendNotification({
      userId: recipient_id, type: "payment", actionUrl: "/wallet/activity",
      title: `${amt} received from ${data.from_name}`,
      message: `${data.from_name} sent you ${amt}${cleanNote ? `. Message: "${cleanNote}"` : ""}. Ref: ${reference}`,
      metadata: { amount: data.amount, reference, sender_id: user.id },
    }),
  ]).catch(() => {});

  return NextResponse.json({ success: true, reference });
}
