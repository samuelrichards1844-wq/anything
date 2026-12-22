import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export type EngagementReason =
  | "channel_message"
  | "direct_message"
  | "message_reaction"
  | "birthday_contribution"
  | "birthday_wish"
  | "kyc_verified"
  | "profile_photo_added"
  | "bank_account_added"
  | "card_added"
  | "referral_joined"
  | "referral_first_contribution"
  | "task_claim"
  | "chat_batch"
  | "game_played"
  | "daily_streak";

const BASE_POINTS: Record<EngagementReason, number> = {
  channel_message:              0.04,
  direct_message:               0.05,
  message_reaction:             0.01,
  birthday_contribution:        2.00,
  birthday_wish:                0.50,
  kyc_verified:                25.00,
  profile_photo_added:          5.00,
  bank_account_added:          25.00,
  card_added:                  25.00,
  referral_joined:             10.00,
  referral_first_contribution: 10.00,
  task_claim:                   0,
  chat_batch:                   4.00,
  game_played:                  1.00,
  daily_streak:                 0.50,
};

// One-time reasons — awarded only once per user ever
const ONE_TIME_REASONS = new Set<EngagementReason>([
  "kyc_verified",
  "profile_photo_added",
  "bank_account_added",
  "card_added",
]);

// Bypass daily cap — these reasons have their own gate (task reward, chat meter flush)
const BYPASS_DAILY_CAP = new Set<EngagementReason>([
  "task_claim",
  "chat_batch",
  "daily_streak",
]);

function getDailyCapByAge(accountAgeDays: number): number {
  if (accountAgeDays <= 30)  return 3;
  if (accountAgeDays <= 60)  return 5;
  if (accountAgeDays <= 90)  return 8;
  if (accountAgeDays <= 180) return 12;
  return 18;
}

function getBracketMult(score: number): number {
  if (score <= 2000) return 1.00;
  if (score <= 5000) return 0.80;
  if (score <= 8000) return 0.60;
  return 0.40;
}

async function getMomentumMult(userId: string): Promise<number> {
  const cutoff = new Date(Date.now() - 14 * 86400000).toISOString().split("T")[0];
  const { count } = await supabaseAdmin
    .from("daily_activity_snapshots")
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("was_active", true)
    .gte("activity_date", cutoff);

  const activeDays = count ?? 0;
  if (activeDays >= 12) return 1.25;
  if (activeDays >=  9) return 1.10;
  if (activeDays >=  6) return 1.00;
  if (activeDays >=  3) return 0.85;
  return 0.70;
}

export async function awardEngagement(
  userId:         string,
  reason:         EngagementReason,
  overridePoints?: number
): Promise<void> {
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("engagement_score, created_at, referral_count")
    .eq("id", userId)
    .single();

  if (!profile) return;

  const currentScore = Number(profile.engagement_score ?? 0);
  if (currentScore >= 10000) return;

  // One-time check
  if (ONE_TIME_REASONS.has(reason)) {
    const { count } = await supabaseAdmin
      .from("engagement_score_log")
      .select("*", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("reason", reason);
    if ((count ?? 0) > 0) return;
  }

  const accountAgeDays = Math.floor(
    (Date.now() - new Date(profile.created_at).getTime()) / 86400000
  );
  const dailyCap = getDailyCapByAge(accountAgeDays);
  const today = new Date().toISOString().split("T")[0];

  // Daily cap check (does not apply to one-time events or bypass reasons)
  if (!ONE_TIME_REASONS.has(reason) && !BYPASS_DAILY_CAP.has(reason)) {
    const { data: todaySnapshot } = await supabaseAdmin
      .from("daily_activity_snapshots")
      .select("engagement_events")
      .eq("user_id", userId)
      .eq("activity_date", today)
      .single();

    const todayPoints = Number(todaySnapshot?.engagement_events ?? 0);
    if (todayPoints >= dailyCap) return;
  }

  let basePoints = overridePoints ?? BASE_POINTS[reason];
  if (basePoints <= 0) return;

  // Referral tier logic
  if (reason === "referral_joined") {
    const refCount = (Number(profile.referral_count) ?? 0) + 1;
    if      (refCount <= 5)  basePoints = 10;
    else if (refCount <= 10) basePoints = 5;
    else                     basePoints = 1;
  }

  let finalPoints = basePoints;
  if (!ONE_TIME_REASONS.has(reason) && !BYPASS_DAILY_CAP.has(reason)) {
    const bracketMult  = getBracketMult(currentScore);
    const momentumMult = await getMomentumMult(userId);
    finalPoints = basePoints * bracketMult * momentumMult;
  }

  const remaining = 10000 - currentScore;
  finalPoints = Math.min(finalPoints, remaining);
  if (finalPoints <= 0) return;

  const newScore = currentScore + finalPoints;

  await supabaseAdmin
    .from("profiles")
    .update({ engagement_score: newScore })
    .eq("id", userId);

  await supabaseAdmin
    .from("engagement_score_log")
    .insert({ user_id: userId, change_amount: finalPoints, reason });

  // Update daily snapshot for momentum tracking
  const { data: existingSnap } = await supabaseAdmin
    .from("daily_activity_snapshots")
    .select("engagement_events")
    .eq("user_id", userId)
    .eq("activity_date", today)
    .single();

  await supabaseAdmin
    .from("daily_activity_snapshots")
    .upsert({
      user_id:           userId,
      activity_date:     today,
      was_active:        true,
      engagement_events: Number(existingSnap?.engagement_events ?? 0) + finalPoints,
    }, { onConflict: "user_id,activity_date" });
}
