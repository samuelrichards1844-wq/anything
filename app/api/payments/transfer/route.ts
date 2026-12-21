import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { sendNotification } from "@/lib/notifications/send";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { recipient_id, amount, note } = await req.json();
  if (!recipient_id || !amount || amount <= 0) {
    return NextResponse.json({ error: "recipient_id and amount required" }, { status: 400 });
  }
  if (user.id === recipient_id) {
    return NextResponse.json({ error: "Cannot transfer to yourself" }, { status: 400 });
  }

  const [{ data: sender }, { data: recipient }] = await Promise.all([
    supabaseAdmin.from("profiles").select("full_name, wallet_balance").eq("id", user.id).single(),
    supabaseAdmin.from("profiles").select("full_name, wallet_balance").eq("id", recipient_id).single(),
  ]);

  if (!sender || Number(sender.wallet_balance) < amount) {
    return NextResponse.json({ error: "Insufficient wallet balance" }, { status: 400 });
  }
  if (!recipient) return NextResponse.json({ error: "Recipient not found" }, { status: 404 });

  const reference = `TXF-${Date.now()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

  try {
    const { error: deductErr } = await supabaseAdmin
      .from("profiles")
      .update({ wallet_balance: Number(sender.wallet_balance) - amount })
      .eq("id", user.id);
    if (deductErr) throw new Error(`Deduct failed: ${deductErr.message}`);

    const { error: creditErr } = await supabaseAdmin
      .from("profiles")
      .update({ wallet_balance: Number(recipient.wallet_balance) + amount })
      .eq("id", recipient_id);
    if (creditErr) {
      // Best-effort rollback
      await supabaseAdmin
        .from("profiles")
        .update({ wallet_balance: Number(sender.wallet_balance) })
        .eq("id", user.id);
      throw new Error(`Credit failed: ${creditErr.message}`);
    }

    await supabaseAdmin.from("transactions").insert([
      {
        user_id:     user.id,
        type:        "transfer_out",
        amount,
        reference,
        description: `Transfer to ${recipient.full_name}${note ? `. "${note}"` : ""}. Ref: ${reference}`,
        status:      "completed",
      },
      {
        user_id:     recipient_id,
        type:        "transfer_in",
        amount,
        reference,
        description: `Transfer from ${sender.full_name}${note ? `. "${note}"` : ""}. Ref: ${reference}`,
        status:      "completed",
      },
    ]);

    await Promise.all([
      sendNotification({
        userId:    user.id,
        title:     `Transfer sent — ₦${amount.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        message:   `₦${amount.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} sent to ${recipient.full_name}${note ? `. Message: "${note}"` : ""}. Ref: ${reference}`,
        type:      "payment",
        actionUrl: "/dashboard/wallet",
        metadata:  { amount, reference, recipient_id },
      }),
      sendNotification({
        userId:    recipient_id,
        title:     `₦${amount.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} received from ${sender.full_name}`,
        message:   `${sender.full_name} sent you ₦${amount.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${note ? `. Message: "${note}"` : ""}. Ref: ${reference}`,
        type:      "payment",
        actionUrl: "/dashboard/wallet",
        metadata:  { amount, reference, sender_id: user.id },
      }),
    ]);
  } catch (err) {
    console.error("[Transfer] Failed:", err);
    return NextResponse.json({ error: "Transfer failed. Please try again." }, { status: 500 });
  }

  return NextResponse.json({ success: true, reference });
}
