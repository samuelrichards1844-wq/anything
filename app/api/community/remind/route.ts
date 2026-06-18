import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createClient } from "@supabase/supabase-js";
import { sendNotification } from "@/lib/notifications/send";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  const sb = await createServerSupabaseClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { recipient_id } = await req.json();
  if (!recipient_id) return NextResponse.json({ error: "recipient_id required" }, { status: 400 });

  // Verify caller is mod of their community
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("community_id")
    .eq("id", user.id)
    .single();

  if (!profile?.community_id) return NextResponse.json({ error: "Not in a community" }, { status: 403 });

  const { data: comm } = await supabaseAdmin
    .from("sub_communities")
    .select("id, name")
    .eq("id", profile.community_id)
    .eq("mod_id", user.id)
    .single();

  if (!comm) return NextResponse.json({ error: "Mod access only" }, { status: 403 });

  // Verify recipient is in same community
  const { data: recipient } = await supabaseAdmin
    .from("profiles")
    .select("id, full_name, date_of_birth, community_id")
    .eq("id", recipient_id)
    .eq("community_id", profile.community_id)
    .single();

  if (!recipient) return NextResponse.json({ error: "Recipient not found in community" }, { status: 404 });

  const todayStr = new Date().toISOString().split("T")[0];

  // Find members who have not yet contributed for this recipient
  const { data: allMembers } = await supabaseAdmin
    .from("community_members")
    .select("user_id")
    .eq("community_id", profile.community_id)
    .neq("user_id", recipient_id);

  const { data: contributors } = await supabaseAdmin
    .from("transactions")
    .select("user_id")
    .eq("type", "birthday_contribution")
    .eq("metadata->>recipient_id", recipient_id)
    .gte("created_at", `${new Date().getFullYear()}-01-01`);

  const contributorIds = new Set((contributors || []).map((c: any) => c.user_id));
  const unpaidIds = (allMembers || [])
    .map(m => m.user_id)
    .filter(id => !contributorIds.has(id));

  const firstName  = recipient.full_name?.split(" ")[0] ?? "your community member";
  let sent = 0;
  for (const userId of unpaidIds) {
    await sendNotification({
      userId,
      title:     `Reminder: ${firstName}'s birthday contribution window is open`,
      message:   `Your moderator is reminding you to contribute for ${recipient.full_name}. The window closes at midnight.`,
      type:      "birthday",
      actionUrl: `/dashboard/contribute?recipient_id=${recipient_id}`,
      metadata:  { birthday_user_id: recipient_id, sent_by_mod: user.id },
    });
    sent++;
  }

  return NextResponse.json({ success: true, sent });
}
