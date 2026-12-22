import { adminClient } from "@/lib/supabase/admin";

export async function checkAiRateLimit(
  userId: string,
  feature: string,
  maxPerHour: number,
): Promise<{ allowed: boolean; remaining: number }> {
  const sb    = adminClient(); // members can no longer write or clear this log themselves
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();

  const { count } = await sb
    .from("ai_rate_log")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("feature", feature)
    .gte("created_at", since);

  const used      = count ?? 0;
  const remaining = Math.max(0, maxPerHour - used);
  const allowed   = remaining > 0;

  if (allowed) {
    await sb.from("ai_rate_log").insert({ user_id: userId, feature });
  }

  return { allowed, remaining };
}
