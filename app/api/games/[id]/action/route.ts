import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { processAction } from "@/lib/games/kernel";
import { awardEngagement } from "@/lib/engagement/award";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: challengeId } = await params;
  const body = await req.json();
  const { type, payload = {} } = body;

  if (!type) {
    return NextResponse.json({ error: "Missing action type" }, { status: 400 });
  }

  const result = await processAction(challengeId, {
    type,
    userId:    user.id,
    payload,
    timestamp: new Date().toISOString(),
  });

  if (!result.ok) {
    const status = result.error?.includes("Concurrent") ? 409 : 400;
    return NextResponse.json({ error: result.error }, { status });
  }

  // Award engagement when game completes
  if (result.newStatus === "completed" && result.results) {
    const winner = (result.results as Array<{ userId: string; rank: number }>).find(r => r.rank === 1);
    for (const r of result.results as Array<{ userId: string; rank: number }>) {
      const pts = r.userId === winner?.userId ? 1.0 : 0.5;
      await awardEngagement(r.userId, "game_played", pts).catch(() => {});
    }
  }

  return NextResponse.json(result);
}
