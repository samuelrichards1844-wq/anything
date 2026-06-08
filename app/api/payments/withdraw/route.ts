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

  const { amount, bank_account_id } = await req.json();
  if (!amount || amount <= 0) return NextResponse.json({ error: "Amount required" }, { status: 400 });
  if (!bank_account_id) return NextResponse.json({ error: "bank_account_id required" }, { status: 400 });

  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("wallet_balance, full_name")
    .eq("id", user.id)
    .single();

  if (!profile || Number(profile.wallet_balance) < amount) {
    return NextResponse.json({ error: "Insufficient wallet balance" }, { status: 400 });
  }

  const { data: bankAccount } = await supabaseAdmin
    .from("bank_accounts")
    .select("account_name, bank_name, account_number")
    .eq("id", bank_account_id)
    .eq("user_id", user.id)
    .single();

  if (!bankAccount) return NextResponse.json({ error: "Bank account not found" }, { status: 404 });

  const reference = `WD-${Date.now()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

  // Deduct from wallet
  await supabaseAdmin
    .from("profiles")
    .update({ wallet_balance: Number(profile.wallet_balance) - amount })
    .eq("id", user.id);

  // Log transaction
  await supabaseAdmin.from("transactions").insert({
    user_id:     user.id,
    type:        "withdrawal",
    amount:      amount,
    reference:   reference,
    description: `Withdrawal to ${bankAccount.account_name} (${bankAccount.bank_name}). Ref: ${reference}`,
    status:      "pending",
  });

  await sendNotification({
    userId:    user.id,
    title:     `Withdrawal initiated — ₦${amount.toLocaleString("en-NG")}`,
    message:   `₦${amount.toLocaleString("en-NG")} is being transferred to ${bankAccount.account_name} (${bankAccount.bank_name}). This usually takes 1–3 hours. Ref: ${reference}`,
    type:      "payment",
    actionUrl: "/dashboard/wallet",
  });

  return NextResponse.json({ success: true, reference });
}
