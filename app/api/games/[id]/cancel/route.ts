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
    .select("id, status, creator_id, community_id")
    .eq("id", challengeId)
    .single();

  if (!challenge) {
    return NextResponse.json({ error: "Challenge not found" }, { status: 404 });
  }

  if (challenge.status === "completed" || challenge.status === "cancelled") {
    return NextResponse.json({ error: `Already ${challenge.status}` }, { status: 409 });
  }

  // Only the creator or a community moderator may cancel
  const isMod = await (async () => {
    const { data } = await supabaseAdmin
      .from("community_members")
      .select("role")
      .eq("community_id", challenge.community_id)
      .eq("user_id", user.id)
      .single();
    return data?.role === "admin" || data?.role === "moderator";
  })();

  if (challenge.creator_id !== user.id && !isMod) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await supabaseAdmin
    .from("game_challenges")
    .update({ status: "cancelled" })
    .eq("id", challengeId);

  await supabaseAdmin.from("game_events").insert({
    challenge_id: challengeId,
    user_id:      user.id,
    event_type:   "challenge_cancelled",
    payload:      {},
  });

  return NextResponse.json({ ok: true });
}
