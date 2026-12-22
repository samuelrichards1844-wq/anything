import { NextRequest, NextResponse } from "next/server";
import { isCron } from "@/lib/cron-auth";
import { createClient } from "@/lib/db/client";
import { sendNotification } from "@/lib/notifications/send";

const supabaseAdmin = createClient();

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

async function getWishlistCount(userId: string): Promise<number> {
  const { count } = await supabaseAdmin
    .from("wishlist_items")
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId);
  return count ?? 0;
}

type NotifPrefs = { low_balance?: boolean; monthly_projection?: boolean; birthday_due?: boolean; auto_debit?: boolean; };

function prefEnabled(prefs: NotifPrefs | null | undefined, key: keyof NotifPrefs, defaultVal = true): boolean {
  if (!prefs || prefs[key] === undefined) return defaultVal;
  return !!prefs[key];
}

// ── Single merged function: fires when a birthday window opens ────
// For health >= 95: window opens 5 days before birthday
// For everyone else: window opens 3 days before birthday
// One notification per birthday per year per member (deduped via birthday_alert_log)
async function job_birthdayWindowOpen(today: Date, year: number) {
  const { data: profiles } = await supabaseAdmin
    .from("profiles")
    .select("id, full_name, date_of_birth, community_id, account_health")
    .not("date_of_birth", "is", null)
    .not("community_id", "is", null)
    .eq("is_verified", true);

  let sent = 0;

  for (const person of profiles || []) {
    if (!person.date_of_birth) continue;
    const dob        = new Date(person.date_of_birth);
    const health     = Number(person.account_health ?? 0);
    const windowDays = health >= 95 ? 5 : 3;
    const target     = addDays(today, windowDays);

    if (!isSameMonthDay(dob, target)) continue;

    const birthdayDate  = target.toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "long" });
    const wishlistCount = await getWishlistCount(person.id);
    const wishlistSuffix = wishlistCount > 0 ? ` They've shared a wishlist — view it →` : "";
    const wishlistUrl    = wishlistCount > 0 ? `/dashboard/wishlist/${person.id}` : undefined;

    const { data: members } = await supabaseAdmin
      .from("community_members")
      .select("user_id, profiles!inner(notification_preferences)")
      .eq("community_id", person.community_id)
      .neq("user_id", person.id);

    for (const member of members || []) {
      const prefs = (member.profiles as any)?.notification_preferences as NotifPrefs | null;
      if (!prefEnabled(prefs, "birthday_due")) continue;

      const { data: alreadySent } = await supabaseAdmin
        .from("birthday_alert_log")
        .select("id")
        .eq("notified_user", member.user_id)
        .eq("birthday_user", person.id)
        .eq("alert_type", "window_open")
        .eq("year", year)
        .maybeSingle();

      if (alreadySent) continue;

      await sendNotification({
        userId:    member.user_id,
        title:     `${person.full_name.split(" ")[0]}'s birthday is in ${windowDays} days — window now open`,
        message:   `Contribute for ${person.full_name} before their birthday on ${birthdayDate}.${wishlistSuffix}`,
        type:      "birthday",
        actionUrl: wishlistUrl ?? `/dashboard/contribute?recipient_id=${person.id}`,
        metadata:  { birthday_user_id: person.id, days_until: windowDays },
      });

      await supabaseAdmin.from("birthday_alert_log").insert({
        notified_user: member.user_id,
        birthday_user: person.id,
        alert_type:    "window_open",
        year,
      }).maybeSingle();

      sent++;
    }

    // Notify birthday person (birthday_due pref applies to self too)
    const { data: selfProfile } = await supabaseAdmin
      .from("profiles")
      .select("notification_preferences")
      .eq("id", person.id)
      .single();

    const selfPrefs = selfProfile?.notification_preferences as NotifPrefs | null;
    if (!prefEnabled(selfPrefs, "birthday_due")) continue;

    const { data: selfNotified } = await supabaseAdmin
      .from("birthday_alert_log")
      .select("id")
      .eq("notified_user", person.id)
      .eq("birthday_user", person.id)
      .eq("alert_type", "window_open_self")
      .eq("year", year)
      .maybeSingle();

    if (!selfNotified) {
      await sendNotification({
        userId:    person.id,
        title:     "Your birthday contribution window is open",
        message:   `Your community has been notified. Your birthday is on ${birthdayDate}.`,
        type:      "birthday",
        actionUrl: "/dashboard/wallet",
      });

      await supabaseAdmin.from("birthday_alert_log").insert({
        notified_user: person.id,
        birthday_user: person.id,
        alert_type:    "window_open_self",
        year,
      }).maybeSingle();
    }
  }

  return sent;
}

// ── Birthday-day reminders to unpaid members ──────────────────────
async function job_todayBirthdayReminder(today: Date) {
  const year = today.getUTCFullYear();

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

    const { data: scheduledPaid } = await supabaseAdmin
      .from("scheduled_contributions")
      .select("contributor_id")
      .eq("recipient_id", person.id)
      .gte("due_date", `${year}-01-01`)
      .eq("status", "paid");

    const paidIds = new Set([
      ...(scheduledPaid || []).map(c => c.contributor_id),
      person.id,
    ]);

    const { data: allMembers } = await supabaseAdmin
      .from("community_members")
      .select("user_id, profiles!inner(notification_preferences)")
      .eq("community_id", person.community_id);

    const unpaidMembers = (allMembers || []).filter(m => !paidIds.has(m.user_id));

    for (const member of unpaidMembers) {
      const prefs = (member.profiles as any)?.notification_preferences as NotifPrefs | null;
      if (!prefEnabled(prefs, "birthday_due")) continue;

      const { data: alreadySent } = await supabaseAdmin
        .from("birthday_alert_log")
        .select("id")
        .eq("notified_user", member.user_id)
        .eq("birthday_user", person.id)
        .eq("alert_type", alertType)
        .eq("year", year)
        .maybeSingle();

      if (alreadySent) continue;

      const urgency = alertType === "today_late"
        ? "Only a few hours left — the window closes at midnight."
        : "The contribution window closes at midnight tonight.";

      await sendNotification({
        userId:    member.user_id,
        title:     `Today is ${person.full_name}'s birthday`,
        message:   `${urgency} Contribute now for ${person.full_name}'s birthday payout.`,
        type:      "birthday",
        actionUrl: `/dashboard/contribute?recipient_id=${person.id}`,
        metadata:  { birthday_user_id: person.id },
      });

      await supabaseAdmin.from("birthday_alert_log").insert({
        notified_user: member.user_id, birthday_user: person.id, alert_type: alertType, year,
      }).maybeSingle();

      sent++;
    }
  }
  return sent;
}

// ── Window closing soon — notify birthday person if < 50% collected ─
async function job_windowClosingSoon(today: Date) {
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

// ── Low wallet balance nudge (daily, ₦5,000 threshold) ───────────
async function job_lowBalance(today: Date) {
  const thirtyDaysAgo = new Date(today);
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const { data: users } = await supabaseAdmin
    .from("profiles")
    .select("id, wallet_balance, notification_preferences")
    .not("community_id", "is", null)
    .eq("is_verified", true)
    .lt("wallet_balance", 5000)
    .lt("created_at", thirtyDaysAgo.toISOString());

  let sent = 0;
  for (const u of users || []) {
    const prefs = u.notification_preferences as NotifPrefs | null;
    if (!prefEnabled(prefs, "low_balance")) continue;

    const balance = Number(u.wallet_balance ?? 0);
    await sendNotification({
      userId:    u.id,
      title:     "Your wallet balance is low",
      message:   `Your wallet has ₦${balance.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}. Top up to avoid missing birthday contributions.`,
      type:      "reminder",
      actionUrl: "/dashboard/wallet",
    });
    sent++;
  }
  return sent;
}

// ── Monthly spend projection (1st of every month) ─────────────────
async function job_monthlyProjection(today: Date) {
  if (today.getDate() !== 1) return 0;

  const year  = today.getFullYear();
  const month = today.getMonth() + 1;
  const monthStr = String(month).padStart(2, "0");
  const startStr = `${year}-${monthStr}-01`;
  const endStr   = new Date(year, month, 0).toISOString().split("T")[0];

  const { data: users } = await supabaseAdmin
    .from("profiles")
    .select("id, full_name, notification_preferences")
    .not("community_id", "is", null)
    .eq("is_verified", true);

  let sent = 0;
  for (const u of users || []) {
    const prefs = u.notification_preferences as NotifPrefs | null;
    if (!prefEnabled(prefs, "monthly_projection")) continue;

    const { data: pending } = await supabaseAdmin
      .from("scheduled_contributions")
      .select("amount")
      .eq("contributor_id", u.id)
      .in("status", ["pending"])
      .gte("due_date", startStr)
      .lte("due_date", endStr);

    if (!pending || pending.length === 0) continue;

    const total = pending.reduce((sum, row) => sum + Number(row.amount ?? 0), 0);
    const monthName = today.toLocaleDateString("en-NG", { month: "long", year: "numeric" });

    await sendNotification({
      userId:    u.id,
      title:     `${monthName} contribution projection`,
      message:   `You have ${pending.length} contribution${pending.length > 1 ? "s" : ""} scheduled this month totalling ₦${total.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}.`,
      type:      "reminder",
      actionUrl: "/dashboard/birthdays",
    });
    sent++;
  }
  return sent;
}

// ── Onboarding follow-up reminders ───────────────────────────────
async function job_onboardingReminders(today: Date) {
  const oneDayAgo  = new Date(today); oneDayAgo.setDate(today.getDate() - 1);
  const twoDaysAgo = new Date(today); twoDaysAgo.setDate(today.getDate() - 2);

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

// ── Route handler ────────────────────────────────────────────────
export async function POST(req: NextRequest) {
  if (!isCron(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  // Game tournaments that have ended get their winner and prize (backend migration 022).
  const { error: tErr } = await supabaseAdmin.rpc("tournaments_finish_due");
  if (tErr) console.error("[cron/notifications] tournaments", tErr.message);
  return handler();
}

export async function GET(req: NextRequest) {
  if (!isCron(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  // Game tournaments that have ended get their winner and prize (backend migration 022).
  const { error: tErr } = await supabaseAdmin.rpc("tournaments_finish_due");
  if (tErr) console.error("[cron/notifications] tournaments", tErr.message);
  return handler();
}

async function handler() {
  const today = new Date();
  const year  = today.getFullYear();
  const results: Record<string, number | string> = {};

  try { results.window_open_alerts   = await job_birthdayWindowOpen(today, year); }
  catch (e) { results.window_open_error = String(e); }

  try { results.today_reminders      = await job_todayBirthdayReminder(today); }
  catch (e) { results.today_reminders_error = String(e); }

  try { results.window_closing       = await job_windowClosingSoon(today); }
  catch (e) { results.window_closing_error = String(e); }

  try { results.low_balance          = await job_lowBalance(today); }
  catch (e) { results.low_balance_error = String(e); }

  try { results.monthly_projection   = await job_monthlyProjection(today); }
  catch (e) { results.monthly_projection_error = String(e); }

  try { await job_onboardingReminders(today); results.onboarding_reminders = "done"; }
  catch (e) { results.onboarding_reminders_error = String(e); }

  console.log("[CRON/notifications]", results);
  return NextResponse.json({ success: true, date: today.toISOString().split("T")[0], results });
}
