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

  const { recipient_id, message, is_public = true } = await req.json();

  if (!recipient_id) return NextResponse.json({ error: "recipient_id is required" }, { status: 400 });
  if (!message?.trim()) return NextResponse.json({ error: "message is required" }, { status: 400 });
  if (message.trim().length > 500) return NextResponse.json({ error: "Message must be 500 characters or fewer" }, { status: 400 });
  if (recipient_id === user.id) return NextResponse.json({ error: "Cannot send a wish to yourself" }, { status: 400 });

  // Verify recipient exists
  const { data: recipient } = await supabaseAdmin
    .from("profiles")
    .select("id, full_name")
    .eq("id", recipient_id)
    .single();

  if (!recipient) return NextResponse.json({ error: "Recipient not found" }, { status: 404 });

  const { data, error } = await supabaseAdmin
    .from("birthday_wishes")
    .insert({
      sender_id:    user.id,
      recipient_id,
      message:      message.trim(),
      is_public:    !!is_public,
    })
    .select("*, recipient:recipient_id(full_name, username, role)")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await awardEngagement(user.id, "birthday_wish").catch(() => {});

  return NextResponse.json({ data });
}
