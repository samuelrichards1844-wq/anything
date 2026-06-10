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
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { data: contributor } = await supabaseAdmin
    .from("profiles")
    .select("is_verified")
    .eq("id", user.id)
    .single();

  if (!contributor?.is_verified) {
    return NextResponse.json(
      { error: "Identity verification required before contributing. Please verify your NIN on your profile page." },
      { status: 403 }
    );
  }

  const { recipient_id, amount, message } = await req.json();
  if (!recipient_id || !amount || Number(amount) <= 0) {
    return NextResponse.json(
      { error: "recipient_id and a positive amount are required" },
      { status: 400 }
    );
  }

  const { data, error } = await supabaseAdmin.rpc("submit_birthday_contribution", {
    p_contributor_id: user.id,
    p_recipient_id:   recipient_id,
    p_amount:         Number(amount),
    p_message:        message || null,
  });

  if (error) {
    console.error("[Contribution] DB error:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!data.success) {
    return NextResponse.json({ error: data.error }, { status: 400 });
  }

  // Confirmation notification to contributor (non-blocking)
  const { data: recipient } = await supabaseAdmin
    .from("profiles").select("full_name").eq("id", recipient_id).single();

  sendNotification({
    userId:    user.id,
    title:     "Contribution confirmed for " + (recipient?.full_name ?? "community member"),
    message:   "₦" + Number(amount).toLocaleString("en-NG") + " contributed."
               + " Total charged: ₦" + Number(data.total_charged).toLocaleString("en-NG")
               + " (includes 4% community reserve). Ref: " + (data.transaction_id ?? ""),
    type:      "contribution",
    actionUrl: "/dashboard/wallet?tab=history",
  }).catch(() => {});

  return NextResponse.json({
    success:        true,
    amount:         data.amount,
    surcharge:      data.surcharge,
    total_charged:  data.total_charged,
    transaction_id: data.transaction_id,
    unlock_time:    data.unlock_time,
  });
}
