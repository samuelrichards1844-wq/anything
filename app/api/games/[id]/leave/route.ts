import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: challengeId } = await params;

  const { data: challenge } = await supabaseAdmin
    .from("game_challenges")
    .select("id, status, creator_id")
    .eq("id", challengeId)
    .single();

  if (!challenge) {
    return NextResponse.json({ error: "Challenge not found" }, { status: 404 });
  }

  if (!["open", "locked"].includes(challenge.status)) {
    return NextResponse.json({ error: "Cannot leave an in-progress game" }, { status: 409 });
  }

  await supabaseAdmin
    .from("game_challenge_players")
    .update({ status: "left" })
    .eq("challenge_id", challengeId)
    .eq("user_id", user.id);

  await supabaseAdmin.from("game_events").insert({
    challenge_id: challengeId,
    user_id:      user.id,
    event_type:   "player_left",
    payload:      { userId: user.id },
  });

  // Cancel if the creator leaves while still open
  if (challenge.creator_id === user.id) {
    await supabaseAdmin
      .from("game_challenges")
      .update({ status: "cancelled" })
      .eq("id", challengeId);
  } else {
    // Reopen if falling below min players
    await supabaseAdmin
      .from("game_challenges")
      .update({ status: "open" })
      .eq("id", challengeId)
      .eq("status", "locked");
  }

  return NextResponse.json({ ok: true });
}
