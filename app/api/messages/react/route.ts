import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { awardEngagement } from "@/lib/engagement/award";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

// POST — toggle a reaction on a message.
// If the user already reacted with this emoji, removes it.
// If the user reacted with a different emoji, replaces it.
// If no reaction exists, inserts it.
// Returns { action: "added" | "removed", reaction }
export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { message_id, emoji } = await req.json();

  if (!message_id) return NextResponse.json({ error: "message_id is required" }, { status: 400 });
  if (!emoji?.trim()) return NextResponse.json({ error: "emoji is required" }, { status: 400 });

  // Check for existing reaction from this user on this message
  const { data: existing } = await supabaseAdmin
    .from("message_reactions")
    .select("id, emoji")
    .eq("message_id", message_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (existing) {
    if (existing.emoji === emoji) {
      // Same emoji — remove (toggle off)
      await supabaseAdmin.from("message_reactions").delete().eq("id", existing.id);
      return NextResponse.json({ action: "removed", reaction: null });
    }
    // Different emoji — replace
    const { data: updated } = await supabaseAdmin
      .from("message_reactions")
      .update({ emoji: emoji.trim() })
      .eq("id", existing.id)
      .select()
      .single();
    return NextResponse.json({ action: "replaced", reaction: updated });
  }

  // New reaction
  const { data: reaction, error } = await supabaseAdmin
    .from("message_reactions")
    .insert({ message_id, user_id: user.id, emoji: emoji.trim() })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await awardEngagement(user.id, "message_reaction").catch(() => {});

  return NextResponse.json({ action: "added", reaction });
}

// GET — fetch all reactions for a message, grouped by emoji
export async function GET(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const message_id = req.nextUrl.searchParams.get("message_id");
  if (!message_id) return NextResponse.json({ error: "message_id is required" }, { status: 400 });

  const { data, error } = await supabaseAdmin
    .from("message_reactions")
    .select("id, emoji, user_id")
    .eq("message_id", message_id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Group by emoji with count and whether current user reacted
  const grouped: Record<string, { count: number; reacted_by_me: boolean }> = {};
  for (const r of data ?? []) {
    if (!grouped[r.emoji]) grouped[r.emoji] = { count: 0, reacted_by_me: false };
    grouped[r.emoji].count++;
    if (r.user_id === user.id) grouped[r.emoji].reacted_by_me = true;
  }

  return NextResponse.json({ reactions: grouped });
}
