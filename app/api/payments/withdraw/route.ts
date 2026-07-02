import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { sendNotification } from "@/lib/notifications/send";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const PAYSTACK_SECRET = process.env.PAYSTACK_SECRET_KEY!;

async function resolvePaystackBankCode(bankName: string): Promise<string | null> {
  try {
    const res = await fetch("https://api.paystack.co/bank?country=nigeria&perPage=100", {
      headers: { Authorization: `Bearer ${PAYSTACK_SECRET}` },
    });
    const json = await res.json();
    if (!json.status || !Array.isArray(json.data)) return null;
    const normalized = bankName.toLowerCase().trim();
    const match = json.data.find((b: { name: string; code: string }) =>
      b.name.toLowerCase().includes(normalized) || normalized.includes(b.name.toLowerCase())
    );
    return match?.code ?? null;
  } catch {
    return null;
  }
}

async function createPaystackRecipient(
  name: string,
  accountNumber: string,
  bankCode: string
): Promise<string | null> {
  try {
    const res = await fetch("https://api.paystack.co/transferrecipient", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${PAYSTACK_SECRET}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        type: "nuban",
        name,
        account_number: accountNumber,
        bank_code: bankCode,
        currency: "NGN",
      }),
    });
    const json = await res.json();
    return json.status ? json.data?.recipient_code ?? null : null;
  } catch {
    return null;
  }
}

async function initiatePaystackTransfer(
  recipientCode: string,
  amountKobo: number,
  reference: string
): Promise<boolean> {
  try {
    const res = await fetch("https://api.paystack.co/transfer", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${PAYSTACK_SECRET}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        source: "balance",
        amount: amountKobo,
        recipient: recipientCode,
        reference,
        reason: "Celeray wallet withdrawal",
      }),
    });
    const json = await res.json();
    return json.status === true;
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const body = await req.json();
  const { amount, bank_name, account_number, account_name } = body;

  if (!amount || amount <= 0) return NextResponse.json({ error: "Amount required" }, { status: 400 });
  if (!bank_name || !account_number || !account_name) {
    return NextResponse.json({ error: "bank_name, account_number, and account_name are required" }, { status: 400 });
  }

  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("wallet_balance, full_name")
    .eq("id", user.id)
    .single();

  if (!profile || Number(profile.wallet_balance) < amount) {
    return NextResponse.json({ error: "Insufficient wallet balance" }, { status: 400 });
  }

  const reference = `WD-${Date.now()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

  // Deduct from wallet first so funds are reserved
  const { error: deductError } = await supabaseAdmin
    .from("profiles")
    .update({ wallet_balance: Number(profile.wallet_balance) - amount })
    .eq("id", user.id);

  if (deductError) {
    return NextResponse.json({ error: "Failed to process withdrawal" }, { status: 500 });
  }

  // Log pending transaction immediately (before Paystack, so webhook can reconcile)
  await supabaseAdmin.from("transactions").insert({
    user_id:            user.id,
    type:               "withdrawal",
    amount,
    paystack_reference: reference,
    description:        `Withdrawal to ${account_name} (${bank_name}) — ${account_number}. Ref: ${reference}`,
    status:             "pending",
    direction:          "debit",
  });

  // Attempt Paystack transfer (best-effort; transfer.success/failed webhook handles outcome)
  let paystackInitiated = false;
  const bankCode = await resolvePaystackBankCode(bank_name);
  if (bankCode) {
    const recipientCode = await createPaystackRecipient(account_name, account_number, bankCode);
    if (recipientCode) {
      paystackInitiated = await initiatePaystackTransfer(recipientCode, amount * 100, reference);
    }
  }

  if (!paystackInitiated) {
    // Log for manual processing — funds already deducted, admin will process
    console.warn(`[Withdraw] Paystack transfer not initiated for ref ${reference}. Requires manual processing.`);
  }

  await sendNotification({
    userId:    user.id,
    title:     `Withdrawal of ₦${amount.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} initiated`,
    message:   `₦${amount.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} is being transferred to ${account_name} (${bank_name}). This usually takes 1–3 hours. Ref: ${reference}`,
    type:      "payment",
    actionUrl: "/dashboard/wallet",
  });

  return NextResponse.json({ success: true, reference, paystack_initiated: paystackInitiated });
}
