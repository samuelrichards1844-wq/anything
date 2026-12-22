import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";
import { sendNotification } from "@/lib/notifications/send";
import { createRecipient, startTransfer } from "@/lib/money/paystack-server";
import { naira } from "@/lib/format";

type Account = {
  id: string; user_id: string; bank_name: string; bank_code: string | null; account_number: string;
  account_name: string; verified_at: string | null; recipient_code: string | null; created_at: string;
};

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { amount, bank_account_id, request_id } = await req.json().catch(() => ({}));
  const value = Math.floor(Number(amount));
  if (!Number.isFinite(value) || value < 100) return NextResponse.json({ error: "The smallest withdrawal is ₦100" }, { status: 400 });
  if (typeof bank_account_id !== "string") return NextResponse.json({ error: "Choose a bank account" }, { status: 400 });

  const db = adminClient();
  const { data: accounts } = await db.from("saved_bank_accounts").select("*").eq("user_id", user.id);
  const list = (accounts || []) as Account[];
  const acct = list.find(a => a.id === bank_account_id);
  if (!acct) return NextResponse.json({ error: "Bank account not found" }, { status: 404 });

  // Money only goes to accounts the bank has confirmed.
  if (!acct.verified_at || !acct.bank_code) {
    return NextResponse.json({ error: "Remove this account and add it again so we can confirm it with your bank.", reconfirm: true }, { status: 400 });
  }

  // A new account added next to an existing one waits before it can receive money:
  // that's the usual pattern when someone else gets into an account.
  const { data: hold } = await db.from("platform_settings").select("value").eq("key", "new_bank_hold_hours").maybeSingle();
  const holdHours = Number(hold?.value ?? 24);
  const older = list.some(a => a.id !== acct.id && a.verified_at && new Date(a.created_at) < new Date(acct.created_at));
  const readyAt = new Date(new Date(acct.verified_at).getTime() + holdHours * 3_600_000);
  if (older && readyAt > new Date()) {
    const when = readyAt.toLocaleString("en-GB", { timeZone: "Africa/Lagos", weekday: "short", hour: "numeric", minute: "2-digit" });
    return NextResponse.json({ error: `For your safety, a newly added account can receive money from ${when}. You can use your other account now.` }, { status: 400 });
  }

  const reference = `WD-${typeof request_id === "string" && /^[\w-]{8,64}$/.test(request_id) ? request_id : crypto.randomUUID()}`;
  const description = `Withdrawal to ${acct.account_name} (${acct.bank_name} ···· ${acct.account_number.slice(-4)})`;

  const { data: started, error } = await db.rpc("wallet_withdraw_start", {
    p_user: user.id, p_amount: value, p_reference: reference, p_description: description,
  });
  if (error) {
    // The same tap sent twice: the first one is already on its way.
    if (/duplicate|unique/i.test(error.message)) return NextResponse.json({ success: true, reference, repeated: true });
    console.error("[withdraw] start", error.message);
    return NextResponse.json({ error: "Withdrawal failed. Please try again." }, { status: 500 });
  }
  if (!started?.success) return NextResponse.json({ error: started?.error || "Withdrawal failed" }, { status: 400 });

  let recipient = acct.recipient_code;
  if (!recipient) {
    recipient = await createRecipient(acct.account_name, acct.account_number, acct.bank_code);
    if (recipient) await db.from("saved_bank_accounts").update({ recipient_code: recipient }).eq("id", acct.id);
  }

  const transfer = recipient ? await startTransfer(recipient, value * 100, reference) : { result: "refused" as const, message: "no recipient" };

  if (transfer.result === "refused") {
    // Nothing left Paystack, so the money goes straight back.
    await db.rpc("wallet_withdraw_settle", { p_reference: reference, p_outcome: "failed" });
    console.error("[withdraw] refused", reference, transfer.message);
    return NextResponse.json({ error: "We couldn't start this transfer, so the money is back in your wallet. Please try again later." }, { status: 502 });
  }

  await sendNotification({
    userId: user.id, type: "payment", actionUrl: "/wallet/activity",
    title: `Withdrawal of ${naira(value)} on its way`,
    message: `${naira(value)} is being sent to ${acct.account_name} (${acct.bank_name}). This usually takes a few minutes. Ref: ${reference}`,
  }).catch(() => {});

  // "unknown": we couldn't hear back from Paystack. The webhook settles it either way.
  return NextResponse.json({ success: true, reference, confirming: transfer.result === "unknown" });
}
