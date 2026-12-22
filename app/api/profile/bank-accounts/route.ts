import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";
import { awardEngagement } from "@/lib/engagement/award";
import { listBanks, namesMatch, resolveAccount } from "@/lib/money/paystack-server";

async function me() {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}

const PUBLIC_COLS = "id, bank_name, bank_code, account_number, account_name, is_default, verified_at, created_at";

export async function GET() {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  const { data, error } = await adminClient().from("saved_bank_accounts").select(PUBLIC_COLS)
    .eq("user_id", user.id).order("is_default", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data: data ?? [] });
}

/**
 * Two steps, the usual Nigerian banking pattern:
 *  { bank_code, account_number }              → the name the bank holds (nothing saved)
 *  { bank_code, account_number, confirm: true } → saves it, if the name is the member's own
 */
export async function POST(req: NextRequest) {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { bank_code, account_number, confirm } = await req.json().catch(() => ({}));
  const number = String(account_number ?? "").trim();
  if (!/^\d{10}$/.test(number)) return NextResponse.json({ error: "Account number must be 10 digits" }, { status: 400 });
  const bank = (await listBanks()).find(b => b.code === bank_code);
  if (!bank) return NextResponse.json({ error: "Choose your bank from the list" }, { status: 400 });

  const accountName = await resolveAccount(number, bank.code);
  if (!accountName) {
    return NextResponse.json({ error: `${bank.name} doesn't recognise that account number. Check it and try again.` }, { status: 400 });
  }

  const db = adminClient();
  const { data: profile } = await db.from("profiles").select("full_name, verified_name").eq("id", user.id).single();
  const ownName = (profile?.verified_name as string | null) || (profile?.full_name as string | null) || "";
  const ownAccount = ownName ? namesMatch(accountName, ownName) : false;

  if (!confirm) return NextResponse.json({ account_name: accountName, bank_name: bank.name, own: ownAccount });

  if (!ownAccount) {
    return NextResponse.json({
      error: `This account belongs to ${accountName}. You can only withdraw to an account in your own name${profile?.verified_name ? "" : ". If your profile name is different from your bank name, update it in Edit profile first"}.`,
    }, { status: 400 });
  }

  const { data: existing } = await db.from("saved_bank_accounts").select("id, account_number, bank_code").eq("user_id", user.id);
  if ((existing || []).some(a => a.account_number === number && a.bank_code === bank.code)) {
    return NextResponse.json({ error: "You've already saved this account" }, { status: 400 });
  }
  const isFirst = !(existing || []).length;

  const { data, error } = await db.from("saved_bank_accounts").insert({
    user_id: user.id, bank_name: bank.name, bank_code: bank.code, account_number: number,
    account_name: accountName, is_default: isFirst, verified_at: new Date().toISOString(),
  }).select(PUBLIC_COLS).single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (isFirst) await awardEngagement(user.id, "bank_account_added").catch(() => {});
  return NextResponse.json({ data, is_first: isFirst, held: !isFirst });
}

export async function DELETE(req: NextRequest) {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { id } = await req.json().catch(() => ({}));
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const db = adminClient();
  const { data: account } = await db.from("saved_bank_accounts").select("id, is_default").eq("id", id).eq("user_id", user.id).single();
  if (!account) return NextResponse.json({ error: "Not found" }, { status: 404 });

  await db.from("saved_bank_accounts").delete().eq("id", id);
  if (account.is_default) {
    const { data: next } = await db.from("saved_bank_accounts").select("id").eq("user_id", user.id)
      .order("created_at", { ascending: true }).limit(1).maybeSingle();
    if (next) await db.from("saved_bank_accounts").update({ is_default: true }).eq("id", next.id);
  }
  return NextResponse.json({ success: true });
}
