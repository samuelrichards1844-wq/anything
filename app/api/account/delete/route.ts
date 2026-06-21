import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function DELETE(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { confirmation } = await req.json();
  if (confirmation !== "DELETE MY ACCOUNT") {
    return NextResponse.json({ error: "Confirmation text does not match" }, { status: 400 });
  }

  // Check for non-zero wallet balance — require withdrawal first
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("wallet_balance, full_name")
    .eq("id", user.id)
    .single();

  if (profile && Number(profile.wallet_balance) > 0) {
    return NextResponse.json(
      { error: `Please withdraw your wallet balance of ₦${Number(profile.wallet_balance).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} before deleting your account.` },
      { status: 400 }
    );
  }

  // Mark account as deleted (soft delete) and anonymise PII
  const { error: updateError } = await supabaseAdmin
    .from("profiles")
    .update({
      full_name:   "Deleted User",
      username:    `deleted_${user.id.slice(0, 8)}`,
      avatar_url:  null,
      date_of_birth: null,
      phone:       null,
      deleted_at:  new Date().toISOString(),
    })
    .eq("id", user.id);

  if (updateError) {
    return NextResponse.json({ error: "Failed to delete account" }, { status: 500 });
  }

  // Delete the auth user (this will invalidate all sessions)
  const { error: authError } = await supabaseAdmin.auth.admin.deleteUser(user.id);
  if (authError) {
    console.error("[AccountDelete] Auth user deletion failed:", authError.message);
    // Profile already anonymised — auth deletion failure is non-fatal but logged
  }

  return NextResponse.json({ success: true });
}
