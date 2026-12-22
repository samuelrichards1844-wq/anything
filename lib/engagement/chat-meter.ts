import { adminClient } from "@/lib/supabase/admin";

// Each room message fills the meter by 0.04 and each direct message by 0.05 (100 room
// messages or 80 DMs). A full meter (4) is worth +4 engagement, a few times a day.
export const ROOM_STEP = 0.04;
export const DM_STEP = 0.05;
export const METER_FULL = 4;

/** Midnight in Lagos (UTC+1, no daylight saving), as an ISO time. */
export function lagosMidnightIso(): string {
  const now = new Date(Date.now() + 3_600_000);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 3_600_000).toISOString();
}

export type Meter = { value: number; batchesToday: number; maxPerDay: number; capped: boolean };

/** The meter, worked out from the messages the member actually sent since their last reward. */
export async function readMeter(userId: string): Promise<Meter> {
  const db = adminClient();
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const [{ data: last }, { count: today }, { data: cap }] = await Promise.all([
    db.from("engagement_score_log").select("created_at").eq("user_id", userId).eq("reason", "chat_batch")
      .order("created_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("engagement_score_log").select("id", { count: "exact", head: true }).eq("user_id", userId)
      .eq("reason", "chat_batch").gte("created_at", lagosMidnightIso()),
    db.from("platform_settings").select("value").eq("key", "chat_batches_per_day").maybeSingle(),
  ]);
  const since = last?.created_at && last.created_at > weekAgo ? last.created_at : weekAgo;
  const [{ count: room }, { count: dm }] = await Promise.all([
    db.from("community_messages").select("id", { count: "exact", head: true }).eq("user_id", userId).gt("created_at", since),
    db.from("direct_messages").select("id", { count: "exact", head: true }).eq("sender_id", userId).gt("created_at", since),
  ]);
  const maxPerDay = Number(cap?.value ?? 5);
  const batchesToday = today ?? 0;
  const value = Math.min(METER_FULL, +((room ?? 0) * ROOM_STEP + (dm ?? 0) * DM_STEP).toFixed(2));
  return { value, batchesToday, maxPerDay, capped: batchesToday >= maxPerDay };
}
