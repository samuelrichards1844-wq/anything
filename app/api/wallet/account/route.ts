import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";
import { createCustomer, createDedicatedAccount, customerId, customerTransfersIn } from "@/lib/money/paystack-server";
import { naira } from "@/lib/format";
import { sendNotification } from "@/lib/notifications/send";

// Personal account number (screens 4 and 39). GET returns it, creating it on first ask for a
// verified member. POST checks Paystack for transfers that came in (webhooks can't reach a laptop)
// and credits each one once; in production the webhook does that too.

type Row = { status: string; account_number: string | null; account_name: string | null; bank_name: string | null; customer_code: string; error: string | null };
const shape = (d: Row | null) => d && d.status === "active"
  ? { status: "active", account_number: d.account_number, account_name: d.account_name, bank_name: d.bank_name }
  : { status: d?.status ?? "none", error: d?.status === "failed" ? "We couldn't set up your account number yet." : undefined };

async function me() {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}

export async function GET() {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  if (!process.env.PAYSTACK_SECRET_KEY) return NextResponse.json({ status: "unavailable" });
  const db = adminClient();
  const { data: existing } = await db.rpc("dedicated_account_get", { p_user: user.id });
  const row = existing as Row | null;
  if (row?.status === "active") return NextResponse.json(shape(row));

  const { data: p } = await db.from("profiles").select("full_name,is_verified").eq("id", user.id).single();
  if (!p?.is_verified) return NextResponse.json({ status: "needs_verification" });
  const [first, ...rest] = String(p.full_name || "Celeray Member").trim().split(/\s+/);
  const { data: u } = await db.from("users").select("phone").eq("id", user.id).single();

  let code = row?.customer_code ?? null;
  if (!code) {
    const c = await createCustomer({ userId: user.id, firstName: first, lastName: rest.join(" ") || first, phone: u?.phone ?? null });
    if (!c.code) {
      console.error("[wallet/account] customer", c.message);
      return NextResponse.json({ status: "failed", error: "We couldn't set up your account number yet." });
    }
    code = c.code;
  }
  const a = await createDedicatedAccount(code);
  if (!a.account) {
    console.error("[wallet/account] dedicated account", a.message);
    await db.rpc("dedicated_account_save", { p_user: user.id, p_customer_code: code, p_status: "failed", p_error: a.message.slice(0, 300) });
    return NextResponse.json({ status: "failed", error: "We couldn't set up your account number yet." });
  }
  await db.rpc("dedicated_account_save", {
    p_user: user.id, p_customer_code: code, p_status: "active", p_account_number: a.account.account_number,
    p_account_name: a.account.account_name, p_bank_name: a.account.bank?.name ?? null, p_bank_slug: a.account.bank?.slug ?? null,
  });
  return NextResponse.json({ status: "active", account_number: a.account.account_number, account_name: a.account.account_name, bank_name: a.account.bank?.name ?? null });
}

export async function POST() {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  const db = adminClient();
  const { data } = await db.rpc("dedicated_account_get", { p_user: user.id });
  const row = data as Row | null;
  if (row?.status !== "active") return NextResponse.json({ credited: 0 });
  const id = await customerId(row.customer_code);
  if (!id) return NextResponse.json({ credited: 0 });
  let credited = 0;
  for (const c of await customerTransfersIn(id)) {
    const amount = c.amount / 100;
    const { data: d } = await db.rpc("wallet_deposit", { p_user: user.id, p_amount: amount, p_reference: c.reference });
    if (d?.credited) {
      credited += amount;
      await sendNotification({ userId: user.id, type: "payment", actionUrl: "/wallet",
        title: `Transfer received · ${naira(amount)}`, message: `${naira(amount)} landed in your Celeray account. Reference: ${c.reference}`,
        metadata: { amount, reference: c.reference } });
    }
  }
  return NextResponse.json({ credited });
}
