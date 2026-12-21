import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createClient } from "@supabase/supabase-js";
import { getGame } from "@/lib/games/registry";
import "@/lib/games/definitions/trivia-duel";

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

  const { data: challenge, error: fetchErr } = await supabaseAdmin
    .from("game_challenges")
    .select("id, game_type_id, status, players_needed, game_challenge_players(user_id, status)")
    .eq("id", challengeId)
    .single();

  if (fetchErr || !challenge) {
    return NextResponse.json({ error: "Challenge not found" }, { status: 404 });
  }

  if (challenge.status !== "open") {
    return NextResponse.json({ error: `Challenge is ${challenge.status}` }, { status: 409 });
  }

  const players = (challenge.game_challenge_players ?? []).filter(
    (p: { status: string }) => p.status !== "left"
  );

  const def = getGame(challenge.game_type_id);
  if (def && players.length >= def.maxPlayers) {
    return NextResponse.json({ error: "Challenge is full" }, { status: 409 });
  }

  const alreadyIn = players.some((p: { user_id: string }) => p.user_id === user.id);
  if (alreadyIn) {
    return NextResponse.json({ error: "Already joined" }, { status: 409 });
  }

  const { error: joinErr } = await supabaseAdmin
    .from("game_challenge_players")
    .upsert(
      { challenge_id: challengeId, user_id: user.id, status: "joined" },
      { onConflict: "challenge_id,user_id" }
    );

  if (joinErr) {
    return NextResponse.json({ error: joinErr.message }, { status: 500 });
  }

  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("full_name")
    .eq("id", user.id)
    .single();

  await supabaseAdmin.from("game_events").insert({
    challenge_id: challengeId,
    user_id:      user.id,
    event_type:   "player_joined",
    payload:      { userId: user.id, name: profile?.full_name ?? "" },
  });

  // Lock the challenge when enough players join
  const newCount = players.length + 1;
  if (def && newCount >= def.minPlayers) {
    await supabaseAdmin
      .from("game_challenges")
      .update({ status: "locked" })
      .eq("id", challengeId)
      .eq("status", "open");
  }

  return NextResponse.json({ ok: true });
}
