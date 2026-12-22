import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { awardEngagement } from "@/lib/engagement/award";
import { streakReward } from "@/lib/engagement/streak";

/** Checks the member in for today (Lagos time). Repeat calls the same day change nothing. */
export async function POST() {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data, error } = await supabase.rpc("streak_check_in");
  if (error || !data?.success) return NextResponse.json({ error: error?.message || data?.error || "unavailable" }, { status: 503 });

  let earned = 0;
  let milestone: number | null = null;
  if (data.new_today) {
    const r = streakReward(Number(data.current));
    earned = r.points; milestone = r.milestone;
    await awardEngagement(user.id, "daily_streak", r.points).catch(() => {});
  }
  return NextResponse.json({ ...data, earned, milestone });
}
