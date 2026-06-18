import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  sendNotification,
  sendNotificationToMany,
  sendNotificationToCommunity,
} from "@/lib/notifications/send";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

function fmtDate(d: Date) {
  return d.toISOString().split("T")[0];
}

function addDays(d: Date, n: number) {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

function isSameMonthDay(dob: Date, target: Date) {
  return dob.getMonth() === target.getMonth() && dob.getDate() === target.getDate();
}

async function job1_walletWarnings(today: Date) {
  const twoDaysFromNow = fmtDate(addDays(today, 2));
  const { data: due } = await supabaseAdmin
    .from("scheduled_contributions")
    .select("contributor_id, amount, profiles!contributor_id(wallet_balance)")
    .eq("status", "pending")
    .eq("due_date", twoDaysFromNow);

  let sent = 0;
  for (const row of due || []) {
    const balance = Number((row.profiles as any)?.wallet_balance || 0);
    const amount  = Number(row.amount);
    if (balance < amount) {
      await sendNotification({
        userId:    row.contributor_id,
        title:     "Top up needed before tomorrow",
        message:   `You have a birthday contribution of ₦${amount.toLocaleString("en-NG")} due in 2 days but your wallet balance is ₦${balance.toLocaleString("en-NG")}. Top up now to avoid a missed contribution.`,
        type:      "reminder",
        actionUrl: "/dashboard/wallet",
      });
      sent++;
    }
  }
  return sent;
}

async function getWishlistCount(userId: string): Promise<number> {
  const { count } = await supabaseAdmin
    .from("wishlist_items")
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId);
  return count ?? 0;
}

async function job2_birthdayAlerts5Day(today: Date, year: number) {
  const target = addDays(today, 5);
  const { data: profiles } = await supabaseAdmin
    .from("profiles")
    .select("id, full_name, date_of_birth, community_id, account_health")
    .not("date_of_birth", "is", null)
    .not("community_id", "is", null)
    .eq("is_verified", true);

  let sent = 0;
  for (const person of profiles || []) {
    if (!person.date_of_birth) continue;
    const dob    = new Date(person.date_of_birth);
    const health = Number(person.account_health ?? 0);
    if (health < 95) continue;
    if (!isSameMonthDay(dob, target)) continue;

    const birthdayDate   = target.toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "long" });
    const wishlistCount  = await getWishlistCount(person.id);
    const wishlistSuffix = wishlistCount > 0
      ? ` They've shared a wishlist — view it →`
      : "";
    const wishlistUrl    = wishlistCount > 0 ? `/dashboard/wishlist/${person.id}` : undefined;

    const { data: members } = await supabaseAdmin
      .from("community_members")
      .select("user_id")
      .eq("community_id", person.community_id)
      .neq("user_id", person.id);

    for (const member of members || []) {
      const { data: alreadySent } = await supabaseAdmin
        .from("birthday_alert_log")
        .select("id")
        .eq("notified_user", member.user_id)
        .eq("birthday_user", person.id)
        .eq("alert_type", "5day")
        .eq("year", year)
        .maybeSingle();

      if (alreadySent) continue;

      await sendNotification({
        userId:    member.user_id,
        title:     `${person.full_name}'s birthday is in 5 days`,
        message:   `${person.full_name} is a High Standing member and their birthday is on ${birthdayDate}. Their window is already open — be one of the first to contribute.${wishlistSuffix}`,
        type:      "birthday",
        actionUrl: wishlistUrl ?? `/dashboard/contribute?recipient=${person.id}`,
        metadata:  { birthday_user_id: person.id, days_until: 5 },
      });

      await supabaseAdmin.from("birthday_alert_log").insert({
        notified_user: member.user_id, birthday_user: person.id, alert_type: "5day", year,
      }).maybeSingle();
      sent++;
    }

    // Notify the birthday person themselves
    await sendNotification({
      userId:    person.id,
      title:     "Your birthday window is open",
      message:   "Your birthday is in 5 days and your contribution window is now open. Your community has been notified.",
      type:      "birthday",
      actionUrl: `/dashboard/birthdays/${person.id}`,
    });
  }
  return sent;
}

async function job3_birthdayAlerts3Day(today: Date, year: number) {
  const target = addDays(today, 3);
  const { data: profiles } = await supabaseAdmin
    .from("profiles")
    .select("id, full_name, date_of_birth, community_id")
    .not("date_of_birth", "is", null)
    .not("community_id", "is", null)
    .eq("is_verified", true);

  let sent = 0;
  for (const person of profiles || []) {
    if (!person.date_of_birth) continue;
    const dob = new Date(person.date_of_birth);
    if (!isSameMonthDay(dob, target)) continue;

    const birthdayDate   = target.toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "long" });
    const wishlistCount  = await getWishlistCount(person.id);
    const wishlistSuffix = wishlistCount > 0
      ? ` They've shared a wishlist — view it →`
      : "";
    const wishlistUrl    = wishlistCount > 0 ? `/dashboard/wishlist/${person.id}` : undefined;

    const { data: members } = await supabaseAdmin
      .from("community_members")
      .select("user_id")
      .eq("community_id", person.community_id)
      .neq("user_id", person.id);

    for (const member of members || []) {
      const { data: alreadySent } = await supabaseAdmin
        .from("birthday_alert_log")
        .select("id")
        .eq("notified_user", member.user_id)
        .eq("birthday_user", person.id)
        .eq("alert_type", "3day")
        .eq("year", year)
        .maybeSingle();

      if (alreadySent) continue;

      await sendNotification({
        userId:    member.user_id,
        title:     `${person.full_name}'s birthday is in 3 days`,
        message:   `Contribute toward ${person.full_name}'s birthday payout before ${birthdayDate}. Every contribution counts.${wishlistSuffix}`,
        type:      "birthday",
        actionUrl: wishlistUrl ?? `/dashboard/contribute?recipient=${person.id}`,
        metadata:  { birthday_user_id: person.id, days_until: 3 },
      });

      await supabaseAdmin.from("birthday_alert_log").insert({
        notified_user: member.user_id, birthday_user: person.id, alert_type: "3day", year,
      }).maybeSingle();
      sent++;
    }

    // Notify the birthday person (skip if already notified by 5-day job)
    const { data: alreadyNotified } = await supabaseAdmin
      .from("birthday_alert_log")
      .select("id")
      .eq("notified_user", person.id)
      .eq("birthday_user", person.id)
      .eq("alert_type", "self_5day")
      .eq("year", year)
      .maybeSingle();

    if (!alreadyNotified) {
      await sendNotification({
        userId:    person.id,
        title:     "Your birthday is in 3 days",
        message:   "Your contribution window is open. Your community will be notified to contribute for you.",
        type:      "birthday",
        actionUrl: `/dashboard/birthdays/${person.id}`,
      });
    }
  }
  return sent;
}

async function job4_todayBirthdayReminder(today: Date) {
  const todayStr = fmtDate(today);
  const year     = today.getUTCFullYear();

  // Bucket by UTC hour so each run only sends once per time window
  const hour = today.getUTCHours();
  let alertType: string;
  if      (hour < 11) alertType = "today_morning";
  else if (hour < 15) alertType = "today_afternoon";
  else if (hour < 20) alertType = "today_evening";
  else                alertType = "today_late";

  const { data: profiles } = await supabaseAdmin
    .from("profiles")
    .select("id, full_name, date_of_birth, community_id")
    .not("date_of_birth", "is", null)
    .not("community_id", "is", null)
    .eq("is_verified", true);

  let sent = 0;
  for (const person of profiles || []) {
    if (!person.date_of_birth) continue;
    const dob = new Date(person.date_of_birth);
    if (!isSameMonthDay(dob, today)) continue;

    // Who has already paid (scheduled or direct)
    const [{ data: scheduledPaid }, { data: directPaid }] = await Promise.all([
      supabaseAdmin.from("scheduled_contributions")
        .select("contributor_id").eq("recipient_id", person.id)
        .eq("due_date", todayStr).in("status", ["paid", "covered"]),
      supabaseAdmin.from("birthday_contributions")
        .select("contributor_id").eq("recipient_id", person.id).eq("status", "paid"),
    ]);

    const paidIds  = new Set([
      ...(scheduledPaid || []).map(c => c.contributor_id),
      ...(directPaid   || []).map(c => c.contributor_id),
      person.id,
    ]);

    const { data: allMembers } = await supabaseAdmin
      .from("community_members")
      .select("user_id")
      .eq("community_id", person.community_id);

    const unpaidIds = (allMembers || []).map(m => m.user_id).filter(id => !paidIds.has(id));

    for (const userId of unpaidIds) {
      // Dedup: only send once per alert type per birthday per year
      const { data: alreadySent } = await supabaseAdmin
        .from("birthday_alert_log")
        .select("id")
        .eq("notified_user", userId)
        .eq("birthday_user", person.id)
        .eq("alert_type", alertType)
        .eq("year", year)
        .maybeSingle();

      if (alreadySent) continue;

      const urgency = alertType === "today_late"
        ? `Only a few hours left — the window closes at midnight.`
        : `The contribution window closes at midnight tonight.`;

      await sendNotification({
        userId,
        title:     `Today is ${person.full_name}'s birthday`,
        message:   `${urgency} Contribute now for ${person.full_name}'s birthday payout.`,
        type:      "birthday",
        actionUrl: `/dashboard/contribute?recipient=${person.id}`,
        metadata:  { birthday_user_id: person.id },
      });

      await supabaseAdmin.from("birthday_alert_log").insert({
        notified_user: userId, birthday_user: person.id, alert_type: alertType, year,
      }).maybeSingle();

      sent++;
    }
  }
  return sent;
}

async function job5_windowClosingSoon(today: Date) {
  // Find birthday members whose window is today and collected < 50%
  const todayStr = fmtDate(today);
  const { data: progress } = await supabaseAdmin
    .from("birthday_progress")
    .select("user_id, collected_amount, target_amount")
    .eq("birthday_date", todayStr)
    .eq("is_active", true);

  let sent = 0;
  for (const p of progress || []) {
    const collected = Number(p.collected_amount || 0);
    const target    = Number(p.target_amount || 1);
    if (collected / target < 0.5) {
      await sendNotification({
        userId:    p.user_id,
        title:     "Contribution window closing soon",
        message:   `Your birthday contribution window closes at midnight. ₦${collected.toLocaleString("en-NG")} has been collected so far.`,
        type:      "reminder",
        actionUrl: `/dashboard/birthdays/${p.user_id}`,
      });
      sent++;
    }
  }
  return sent;
}

async function job6_lowBalanceMonday(today: Date) {
  if (today.getDay() !== 1) return 0; // Monday only

  const thirtyDaysAgo = new Date(today);
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const { data: users } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .not("community_id", "is", null)
    .eq("is_verified", true)
    .lt("wallet_balance", 1)
    .lt("created_at", thirtyDaysAgo.toISOString());

  let sent = 0;
  for (const u of users || []) {
    await sendNotification({
      userId:    u.id,
      title:     "Your wallet is empty",
      message:   "Add funds to your Celeray wallet to ensure your birthday contributions go through. Missed contributions affect your account health.",
      type:      "reminder",
      actionUrl: "/dashboard/wallet",
    });
    sent++;
  }
  return sent;
}

// ── Onboarding follow-up reminders (Phase 6) ────────────────────────────────

async function job_onboardingReminders(today: Date) {
  const oneDayAgo  = new Date(today); oneDayAgo.setDate(today.getDate() - 1);
  const twoDaysAgo = new Date(today); twoDaysAgo.setDate(today.getDate() - 2);

  // After 24h: missing DOB
  const { data: missingDob } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .is("date_of_birth", null)
    .lt("created_at", today.toISOString())
    .gte("created_at", oneDayAgo.toISOString());

  for (const u of missingDob || []) {
    await sendNotification({
      userId:    u.id,
      title:     "Add your birthday",
      message:   "Your birthday is needed to set up your contribution schedule. Add it in your profile settings.",
      type:      "reminder",
      actionUrl: "/dashboard/profile",
    });
  }

  // After 48h: missing community
  const { data: missingCommunity } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .is("community_id", null)
    .lt("created_at", oneDayAgo.toISOString())
    .gte("created_at", twoDaysAgo.toISOString());

  for (const u of missingCommunity || []) {
    await sendNotification({
      userId:    u.id,
      title:     "Join a community to get started",
      message:   "Join a Celeray community to start contributing for others and receiving birthday payouts yourself.",
      type:      "reminder",
      actionUrl: "/dashboard/search?tab=communities",
    });
  }

  // After 48h: zero wallet balance
  const { data: emptyWallet } = await supabaseAdmin
    .from("profiles")
    .select("id, wallet_balance")
    .lt("wallet_balance", 1)
    .lt("created_at", oneDayAgo.toISOString())
    .gte("created_at", twoDaysAgo.toISOString());

  for (const u of emptyWallet || []) {
    await sendNotification({
      userId:    u.id,
      title:     "Fund your wallet",
      message:   "Add money to your Celeray wallet so you are ready when the next community birthday comes up.",
      type:      "reminder",
      actionUrl: "/dashboard/wallet",
    });
  }
}

// ── Route handler ────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return handler();
}

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return handler();
}

async function handler() {
  const today = new Date();
  const year  = today.getFullYear();
  const results: Record<string, number | string> = {};

  try { results.wallet_warnings       = await job1_walletWarnings(today); }
  catch (e) { results.wallet_warnings_error = String(e); }

  try { results.alerts_5day           = await job2_birthdayAlerts5Day(today, year); }
  catch (e) { results.alerts_5day_error = String(e); }

  try { results.alerts_3day           = await job3_birthdayAlerts3Day(today, year); }
  catch (e) { results.alerts_3day_error = String(e); }

  try { results.today_reminders       = await job4_todayBirthdayReminder(today); }
  catch (e) { results.today_reminders_error = String(e); }

  try { results.window_closing        = await job5_windowClosingSoon(today); }
  catch (e) { results.window_closing_error = String(e); }

  try { results.low_balance           = await job6_lowBalanceMonday(today); }
  catch (e) { results.low_balance_error = String(e); }

  try { await job_onboardingReminders(today); results.onboarding_reminders = "done"; }
  catch (e) { results.onboarding_reminders_error = String(e); }

  console.log("[CRON/notifications]", results);
  return NextResponse.json({ success: true, date: today.toISOString().split("T")[0], results });
}
