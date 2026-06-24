import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { awardEngagement } from "@/lib/engagement/award";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { reference } = await req.json();
  if (!reference) {
    return NextResponse.json({ error: "Missing reference" }, { status: 400 });
  }

  // Verify transaction with Paystack
  const res = await fetch(`https://api.paystack.co/transaction/verify/${reference}`, {
    headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` },
  });
  const data = await res.json();

  if (!data.status || data.data?.status !== "success") {
    return NextResponse.json({ error: "Transaction verification failed" }, { status: 400 });
  }

  const auth = data.data?.authorization;
  if (!auth?.authorization_code) {
    return NextResponse.json({ error: "No authorization code returned" }, { status: 400 });
  }

  // Check if card is already saved (by authorization_code for this user)
  const { data: existing } = await supabaseAdmin
    .from("saved_cards")
    .select("id")
    .eq("user_id", user.id)
    .eq("authorization_code", auth.authorization_code)
    .maybeSingle();

  if (existing) {
    return NextResponse.json({ message: "Card already saved", already_exists: true });
  }

  // First card for user? Make it default
  const { count } = await supabaseAdmin
    .from("saved_cards")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);

  const { data: card, error } = await supabaseAdmin.from("saved_cards").insert({
    user_id:            user.id,
    authorization_code: auth.authorization_code,
    card_type:          auth.card_type || "",
    last4:              auth.last4 || "",
    exp_month:          auth.exp_month || "",
    exp_year:           auth.exp_year || "",
    bank:               auth.bank || "",
    is_default:         (count ?? 0) === 0,
  }).select().single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // First card for this user — award once
  if ((count ?? 0) === 0) {
    await supabaseAdmin
      .from("profiles")
      .update({ has_saved_card: true })
      .eq("id", user.id);
    await awardEngagement(user.id, "card_added").catch(() => {});
  }

  return NextResponse.json({ card });
}
