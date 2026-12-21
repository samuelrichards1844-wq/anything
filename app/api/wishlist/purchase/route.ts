import { NextRequest, NextResponse } from "next/server";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { sendNotification } from "@/lib/notifications/send";

const admin = createServiceClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  let body: { recipient_id?: string; product_id?: string; gift_message?: string };
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const { recipient_id, product_id, gift_message } = body;
  if (!recipient_id || !product_id) {
    return NextResponse.json({ error: "recipient_id and product_id are required" }, { status: 400 });
  }
  if (user.id === recipient_id) {
    return NextResponse.json({ error: "You cannot send a gift to yourself" }, { status: 400 });
  }

  const { data: result, error: rpcError } = await admin.rpc("purchase_wishlist_item", {
    p_sender_id:    user.id,
    p_recipient_id: recipient_id,
    p_product_id:   product_id,
    p_gift_message: gift_message || null,
  });

  if (rpcError) {
    return NextResponse.json({ error: rpcError.message }, { status: 500 });
  }

  if (!result?.success) {
    return NextResponse.json({ error: result?.error || "Purchase failed" }, { status: 400 });
  }

  // Load sender and recipient names for notifications
  const [{ data: sender }, { data: recipient }] = await Promise.all([
    admin.from("profiles").select("full_name").eq("id", user.id).single(),
    admin.from("profiles").select("full_name").eq("id", recipient_id).single(),
  ]);

  const senderName    = sender?.full_name    || "Someone";
  const recipientName = recipient?.full_name || "them";
  const productTitle  = result.product_title as string;
  const txnId         = result.transaction_id as string;

  // Notify recipient
  await sendNotification({
    userId:    recipient_id,
    title:     `${senderName} sent you a gift! 🎁`,
    message:   `${senderName} sent you ${productTitle} for your birthday. We're arranging delivery — you'll be notified when it ships.`,
    type:      "gift",
    actionUrl: `/dashboard/wishlist/${recipient_id}`,
  });

  // Notify sender
  await sendNotification({
    userId:    user.id,
    title:     `Gift sent to ${recipientName}`,
    message:   `Your gift of ${productTitle} is being arranged for delivery. Ref: ${txnId}`,
    type:      "gift",
    actionUrl: `/dashboard/wishlist/${recipient_id}`,
  });

  return NextResponse.json({
    success:        true,
    order_id:       result.order_id,
    transaction_id: txnId,
    product_title:  productTitle,
    price:          result.price,
    service_fee:    result.service_fee,
    total:          result.total,
  });
}
