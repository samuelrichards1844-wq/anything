import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { awardEngagement } from "@/lib/engagement/award";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function GET(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { data, error } = await supabaseAdmin
    .from("saved_bank_accounts")
    .select("*")
    .eq("user_id", user.id)
    .order("is_default", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ data: data ?? [] });
}

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { bank_name, bank_code, account_number, account_name } = await req.json();

  if (!bank_name?.trim() || !account_number?.trim() || !account_name?.trim()) {
    return NextResponse.json({ error: "bank_name, account_number, and account_name are required" }, { status: 400 });
  }
  if (!/^\d{10}$/.test(account_number.trim())) {
    return NextResponse.json({ error: "Account number must be 10 digits" }, { status: 400 });
  }

  const { count: existing } = await supabaseAdmin
    .from("saved_bank_accounts")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);

  const isFirst = (existing ?? 0) === 0;

  const { data, error } = await supabaseAdmin
    .from("saved_bank_accounts")
    .insert({
      user_id:        user.id,
      bank_name:      bank_name.trim(),
      bank_code:      bank_code?.trim() ?? "",
      account_number: account_number.trim(),
      account_name:   account_name.trim(),
      is_default:     isFirst,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Award once — first bank account ever saved
  if (isFirst) {
    await awardEngagement(user.id, "bank_account_added").catch(() => {});
  }

  return NextResponse.json({ data, is_first: isFirst });
}

export async function DELETE(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { id } = await req.json();
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  // Verify ownership before delete
  const { data: account } = await supabaseAdmin
    .from("saved_bank_accounts")
    .select("id, is_default")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (!account) return NextResponse.json({ error: "Not found" }, { status: 404 });

  await supabaseAdmin.from("saved_bank_accounts").delete().eq("id", id);

  // If deleted account was default, promote the next one
  if (account.is_default) {
    const { data: next } = await supabaseAdmin
      .from("saved_bank_accounts")
      .select("id")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true })
      .limit(1)
      .single();

    if (next) {
      await supabaseAdmin
        .from("saved_bank_accounts")
        .update({ is_default: true })
        .eq("id", next.id);
    }
  }

  return NextResponse.json({ success: true });
}
