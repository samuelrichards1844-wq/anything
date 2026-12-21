import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { card_id, amount } = await req.json();
  if (!card_id || !amount || amount < 100) {
    return NextResponse.json({ error: "card_id and amount (minimum ₦100) required" }, { status: 400 });
  }

  // Fetch card — verify it belongs to this user
  const { data: card } = await supabaseAdmin
    .from("saved_cards")
    .select("authorization_code")
    .eq("id", card_id)
    .eq("user_id", user.id)
    .single();

  if (!card?.authorization_code) {
    return NextResponse.json({ error: "Card not found" }, { status: 404 });
  }

  // Get user email for Paystack
  const { data: authData } = await supabaseAdmin.auth.admin.getUserById(user.id);
  if (!authData?.user?.email) {
    return NextResponse.json({ error: "Could not retrieve account email" }, { status: 500 });
  }

  const reference = `cc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const res = await fetch("https://api.paystack.co/transaction/charge_authorization", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email:              authData.user.email,
      amount:             amount * 100,
      authorization_code: card.authorization_code,
      reference,
      metadata: {
        user_id: user.id,
        custom_fields: [{ display_name: "User ID", variable_name: "user_id", value: user.id }],
      },
    }),
  });

  const data = await res.json();

  if (!data.status || data.data?.status !== "success") {
    return NextResponse.json({ error: data.message || "Card charge failed" }, { status: 400 });
  }

  return NextResponse.json({ success: true, reference });
}
