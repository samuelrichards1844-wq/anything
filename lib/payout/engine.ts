import { createClient } from "@supabase/supabase-js";
import { sendNotification } from "@/lib/notifications/send";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

// ── TYPES ────────────────────────────────────────────────────────
export type DailyJobResult = {
  date:                  string;
  reminders_48h_sent:    number;
  reminders_24h_sent:    number;
  contributions_debited: number;
  contributions_defaulted: number;
  payouts_processed:     number;
  payouts_failed:        number;
  total_paid_out:        number;
  errors:                string[];
};

export type ContributionResult = {
  scheduled_id: string;
  success:      boolean;
  reason:       string;
  amount?:      number;
};

// ── STEP 1: SEND REMINDER NOTIFICATIONS ──────────────────────────
export async function sendBirthdayReminders(): Promise<{
  sent_48h: number;
  sent_24h: number;
}> {
  const today    = new Date();
  const tomorrow = new Date(today);
  const dayAfter = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  dayAfter.setDate(today.getDate() + 2);

  const fmtDate = (d: Date) => d.toISOString().split("T")[0];

  let sent48 = 0;
  let sent24 = 0;

  // 48-hour reminders
  const { data: upcoming48 } = await supabase
    .from("scheduled_contributions")
    .select(`
      id, contributor_id, amount, due_date,
      profiles!recipient_id (full_name)
    `)
    .eq("due_date", fmtDate(dayAfter))
    .eq("status", "pending")
    .eq("reminder_48h_sent", false);

  for (const sc of upcoming48 || []) {
    const recipientName = (sc.profiles as any)?.full_name || "a community member";

    await supabase.from("notifications").insert({
      user_id: sc.contributor_id,
      title:   "🎂 Birthday contribution due in 48 hours",
      message: `${recipientName}'s birthday is in 2 days. ₦${Number(sc.amount).toLocaleString("en-NG")} will be auto-debited from your wallet on ${fmtDate(dayAfter)}. Make sure your wallet is funded.`,
      type:    "payment",
    });

    await supabase
      .from("scheduled_contributions")
      .update({ reminder_48h_sent: true })
      .eq("id", sc.id);

    sent48++;
  }

  // 24-hour reminders
  const { data: upcoming24 } = await supabase
    .from("scheduled_contributions")
    .select(`
      id, contributor_id, amount, due_date,
      profiles!recipient_id (full_name)
    `)
    .eq("due_date", fmtDate(tomorrow))
    .eq("status", "pending")
    .eq("reminder_24h_sent", false);

  for (const sc of upcoming24 || []) {
    const recipientName = (sc.profiles as any)?.full_name || "a community member";

    // Get current wallet balance
    const { data: contributor } = await supabase
      .from("profiles")
      .select("wallet_balance, full_name")
      .eq("id", sc.contributor_id)
      .single();

    const balance = contributor?.wallet_balance || 0;
    const isLow   = balance < sc.amount;

    await supabase.from("notifications").insert({
      user_id: sc.contributor_id,
      title:   isLow
        ? "⚠️ Low balance — birthday contribution due tomorrow"
        : "🎂 Birthday contribution due tomorrow",
      message: isLow
        ? `${recipientName}'s birthday is TOMORROW. You need ₦${Number(sc.amount).toLocaleString("en-NG")} but your wallet only has ₦${Number(balance).toLocaleString("en-NG")}. Top up now to avoid defaulting.`
        : `${recipientName}'s birthday is tomorrow. ₦${Number(sc.amount).toLocaleString("en-NG")} will be auto-debited from your wallet tonight.`,
      type: isLow ? "warning" : "payment",
    });

    await supabase
      .from("scheduled_contributions")
      .update({ reminder_24h_sent: true })
      .eq("id", sc.id);

    sent24++;
  }

  return { sent_48h: sent48, sent_24h: sent24 };
}

export async function sendThreeDayBirthdayAlerts(): Promise<number> {
  const targetDate = new Date();
  targetDate.setDate(targetDate.getDate() + 3);
  const year = new Date().getFullYear();

  // Find users whose birthday is in exactly 3 days
  const { data: allProfiles } = await supabase
    .from("profiles")
    .select("id, full_name, date_of_birth, verified_dob, community_id")
    .not("community_id", "is", null)
    .eq("is_verified", true);

  const upcoming = (allProfiles || []).filter(p => {
    const dob = p.verified_dob || p.date_of_birth;
    if (!dob) return false;
    const d = new Date(dob);
    return (
      d.getMonth() === targetDate.getMonth() &&
      d.getDate()  === targetDate.getDate()
    );
  });

  let sent = 0;

  for (const person of upcoming) {
    // Get all community members excluding the birthday person
    const { data: members } = await supabase
      .from("community_members")
      .select("user_id")
      .eq("community_id", person.community_id)
      .neq("user_id", person.id);

    for (const member of members || []) {
      // Check if already notified this year (prevent duplicates)
      const { data: alreadySent } = await supabase
        .from("birthday_notifications_log")
        .select("id")
        .eq("notified_user", member.user_id)
        .eq("birthday_user", person.id)
        .eq("year", year)
        .maybeSingle();

      if (alreadySent) continue;

      const birthdayDate = targetDate.toLocaleDateString("en-NG", {
        weekday: "long", day: "numeric", month: "long",
      });

      await supabase.from("notifications").insert({
        user_id:    member.user_id,
        title:      `🎂 ${person.full_name}'s birthday is in 3 days!`,
        message:    `${person.full_name}'s birthday is on ${birthdayDate}. Contribute for their birthday payout or send them a personal gift.`,
        type:       "birthday",
        action_url: `/dashboard/contribute?recipient=${person.id}`,
      });

      // Log to prevent duplicate
      await supabase
        .from("birthday_notifications_log")
        .insert({ notified_user: member.user_id, birthday_user: person.id, year })
        .match(() => null);

      sent++;
    }
  }

  return sent;
}

// ── STEP 2: DEBIT CONTRIBUTIONS ───────────────────────────────────
export async function processTodayContributions(): Promise<{
  debited:   number;
  defaulted: number;
  results:   ContributionResult[];
}> {
  const today = new Date().toISOString().split("T")[0];

  const { data: due } = await supabase
    .from("scheduled_contributions")
    .select(`
      id, contributor_id, recipient_id,
      community_id, amount,
      profiles!contributor_id (wallet_balance, full_name, account_health_score, consecutive_payments)
    `)
    .eq("due_date", today)
    .eq("status", "pending");

  let debited   = 0;
  let defaulted = 0;
  const results: ContributionResult[] = [];

  for (const sc of due || []) {
    const contributor = (sc.profiles as any);
    const balance     = contributor?.wallet_balance || 0;
    const amount      = Number(sc.amount);

    if (balance >= amount) {
      // ── SUCCESSFUL DEBIT ──
      await supabase.from("profiles").update({
        wallet_balance:       balance - amount,
        total_contributed:    supabase.rpc as any,
        consecutive_payments: (contributor?.consecutive_payments || 0) + 1,
      }).eq("id", sc.contributor_id);

      // Use a simpler update to avoid rpc complexity
      await supabase.rpc("increment_total_contributed", {
        p_user_id: sc.contributor_id,
        p_amount:  amount,
      }).match(() => null);

      await supabase
        .from("scheduled_contributions")
        .update({ status: "paid", paid_at: new Date().toISOString() })
        .eq("id", sc.id);

      await supabase.from("transactions").insert({
        user_id:     sc.contributor_id,
        type:        "contribution",
        amount:      amount,
        cely_amount: 25,
        description: `Birthday contribution for community member`,
        status:      "completed",
      });

      // Award $CELY for on-time payment
      await supabase.from("profiles").update({
        cely_balance:     supabase.rpc as any,
        engagement_score: supabase.rpc as any,
      }).eq("id", sc.contributor_id);

      await supabase.rpc("award_contribution_cely", {
        p_user_id: sc.contributor_id,
      }).match(() => null);

      // Update community member stats
      await supabase.from("community_members")
        .update({ contributions_made: supabase.rpc as any })
        .eq("user_id", sc.contributor_id)
        .eq("community_id", sc.community_id);

      debited++;
      results.push({ scheduled_id: sc.id, success: true, reason: "debited", amount });

    } else {
      // ── DEFAULT: COVER FROM RESERVE FUND ──
      const { data: community } = await supabase
        .from("sub_communities")
        .select("reserve_balance")
        .eq("id", sc.community_id)
        .single();

      const reserveBalance = community?.reserve_balance || 0;

      if (reserveBalance >= amount) {
        // Wallet unfunded but reserve covers it — penalise lightly
        await supabase
          .from("sub_communities")
          .update({ reserve_balance: reserveBalance - amount })
          .eq("id", sc.community_id);

        await supabase
          .from("scheduled_contributions")
          .update({ status: "covered_by_reserve", paid_at: new Date().toISOString() })
          .eq("id", sc.id);

        await supabase.rpc("calculate_health_change", {
          p_user_id: sc.contributor_id,
          p_reason:  "wallet_unfunded_on_due_date",
        }).maybeSingle();
      } else {
        // Full default — no reserve coverage
        await supabase
          .from("scheduled_contributions")
          .update({ status: "defaulted" })
          .eq("id", sc.id);

        await supabase.rpc("calculate_health_change", {
          p_user_id: sc.contributor_id,
          p_reason:  "missed_contribution",
        }).maybeSingle();

        await supabase.rpc("increment_contributions_missed", {
          p_user_id:     sc.contributor_id,
          p_community_id: sc.community_id,
        }).maybeSingle();

        defaulted++;
        results.push({ scheduled_id: sc.id, success: false, reason: "defaulted" });
        continue;
      }

      defaulted++;
      results.push({ scheduled_id: sc.id, success: false, reason: "covered_by_reserve" });
    }
  }

  // Add 4% of all debited amounts to reserve fund
  const reserveContribution = (debited > 0)
    ? (due || [])
        .filter((_, i) => results[i]?.success)
        .reduce((sum, sc) => sum + Number(sc.amount) * 0.04, 0)
    : 0;

  if (reserveContribution > 0) {
    // Group by community and add to reserve
    const communityReserves = new Map<string, number>();
    for (let i = 0; i < (due || []).length; i++) {
      if (results[i]?.success) {
        const sc = (due || [])[i];
        const current = communityReserves.get(sc.community_id) || 0;
        communityReserves.set(sc.community_id, current + Number(sc.amount) * 0.04);
      }
    }
    for (const [communityId, amount] of communityReserves) {
      await supabase.rpc("add_to_reserve", {
        p_community_id: communityId,
        p_amount:       amount,
      }).match(() => null);
    }
  }

  return { debited, defaulted, results };
}

// ── STEP 3: PROCESS ALL TODAY'S BIRTHDAY PAYOUTS ─────────────────
export async function processTodayPayouts(): Promise<{
  processed:    number;
  failed:       number;
  total_paid:   number;
  results:      { user_id: string; name: string; amount: number; success: boolean }[];
}> {
  const today = new Date().toISOString().split("T")[0];

  // Find all verified users whose birthday is today (use verified_dob when available)
  const { data: birthdays } = await supabase
    .from("profiles")
    .select("id, full_name, date_of_birth, verified_dob, community_id, is_verified")
    .not("community_id", "is", null)
    .eq("is_verified", true);

  const todayBirthdays = (birthdays || []).filter(p => {
    const dob = p.verified_dob || p.date_of_birth;
    if (!dob) return false;
    const d         = new Date(dob);
    const todayDate = new Date(today);
    return (
      d.getMonth() === todayDate.getMonth() &&
      d.getDate()  === todayDate.getDate()
    );
  });

  let processed  = 0;
  let failed     = 0;
  let totalPaid  = 0;
  const results: { user_id: string; name: string; amount: number; success: boolean }[] = [];

  for (const person of todayBirthdays) {
    const { data, error } = await supabase
      .rpc("process_birthday_payout", { p_recipient_id: person.id });

    if (error || !data?.success) {
      failed++;
      results.push({ user_id: person.id, name: person.full_name, amount: 0, success: false });
    } else {
      processed++;
      totalPaid += Number(data.total || 0);
      results.push({
        user_id: person.id,
        name:    person.full_name,
        amount:  Number(data.total || 0),
        success: true,
      });

      // Log to admin
      await supabase.from("admin_logs").insert({
        admin_id:    null,
        action:      "BIRTHDAY_PAYOUT_PROCESSED",
        target_id:   person.id,
        target_type: "profile",
        details:     `Birthday payout of ₦${Number(data.total || 0).toLocaleString("en-NG")} processed for ${person.full_name}`,
      }).match(() => null);

      const payoutAmount = Number(data.total || 0);
      const contribCount = Number(data.contributor_count || 0);

      // Notify birthday person
      await sendNotification({
        userId:    person.id,
        title:     `Birthday payout received — ₦${payoutAmount.toLocaleString("en-NG")}`,
        message:   `Happy Birthday! ₦${payoutAmount.toLocaleString("en-NG")} from your community has been credited to your wallet. ${contribCount} ${contribCount === 1 ? "person" : "people"} contributed for you.`,
        type:      "birthday",
        actionUrl: `/dashboard/birthdays/${person.id}`,
        metadata:  { total_payout: payoutAmount, contributor_count: contribCount },
      });
    }
  }

  return { processed, failed, total_paid: totalPaid, results };
}

// ── NEW: SEND BIRTHDAY ALERTS (window open notifications) ─────────
export async function sendBirthdayAlerts(): Promise<{ sent: number }> {
  const today = new Date();
  let sent    = 0;

  const { data: allProfiles } = await supabase
    .from("profiles")
    .select("id, full_name, date_of_birth, verified_dob, community_id, account_health")
    .not("community_id", "is", null)
    .eq("is_verified", true);

  for (const person of allProfiles || []) {
    const dobStr = person.verified_dob || person.date_of_birth;
    if (!dobStr) continue;

    const dob         = new Date(dobStr);
    const health      = Number(person.account_health ?? 60);
    const windowDays  = health >= 95 ? 5 : 3;

    // Calculate this year's birthday
    const birthdayThisYear = new Date(
      today.getFullYear(),
      dob.getMonth(),
      dob.getDate()
    );

    const opensAt = new Date(birthdayThisYear);
    opensAt.setDate(opensAt.getDate() - windowDays);

    // Only notify today = window open day
    const todayStr    = today.toISOString().slice(0, 10);
    const opensAtStr  = opensAt.toISOString().slice(0, 10);
    if (todayStr !== opensAtStr) continue;

    const { data: members } = await supabase
      .from("community_members")
      .select("user_id")
      .eq("community_id", person.community_id)
      .neq("user_id", person.id);

    for (const member of members || []) {
      await supabase.from("notifications").insert({
        user_id:    member.user_id,
        title:      `🎂 ${person.full_name}'s birthday in ${windowDays} days!`,
        message:    `The birthday contribution window is now open for ${person.full_name}. Contribute before their birthday to show your appreciation.`,
        type:       "birthday",
        action_url: `/contribute/${person.id}`,
      });
      sent++;
    }
  }

  return { sent };
}

// ── NEW: CHECK ALL ROLE UPGRADES ──────────────────────────────────
export async function checkAllRoleUpgrades(): Promise<{ upgraded: number; checked: number }> {
  const { data: users } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("is_verified", true)
    .not("role", "in", '("odogwu","legend")');

  let checked  = 0;
  let upgraded = 0;

  for (const user of users || []) {
    const { data } = await supabase.rpc("check_role_upgrade", { p_user_id: user.id });
    checked++;
    if (data && data !== user.role) upgraded++;
  }

  return { upgraded, checked };
}

// ── NEW: RUN FULL BIRTHDAY ENGINE (calls DB function) ─────────────
export async function runBirthdayEngine(): Promise<any> {
  const { data, error } = await supabase.rpc("run_daily_birthday_engine");
  if (error) throw new Error(error.message);
  return data;
}

// ── MAIN DAILY JOB ────────────────────────────────────────────────
export async function runDailyBirthdayJob(): Promise<DailyJobResult> {
  const errors: string[] = [];
  const result: DailyJobResult = {
    date:                    new Date().toISOString().split("T")[0],
    reminders_48h_sent:      0,
    reminders_24h_sent:      0,
    contributions_debited:   0,
    contributions_defaulted: 0,
    payouts_processed:       0,
    payouts_failed:          0,
    total_paid_out:          0,
    errors,
  };

  // 1. Send reminders
  try {
    const reminders = await sendBirthdayReminders();
    result.reminders_48h_sent = reminders.sent_48h;
    result.reminders_24h_sent = reminders.sent_24h;
  } catch (e) {
    errors.push(`Reminders failed: ${e}`);
  }

  // 2. Debit contributions for today's birthdays
  try {
    const contributions = await processTodayContributions();
    result.contributions_debited   = contributions.debited;
    result.contributions_defaulted = contributions.defaulted;
  } catch (e) {
    errors.push(`Contributions failed: ${e}`);
  }

  // 3. Process birthday payouts
  try {
    const payouts = await processTodayPayouts();
    result.payouts_processed = payouts.processed;
    result.payouts_failed    = payouts.failed;
    result.total_paid_out    = payouts.total_paid;
  } catch (e) {
    errors.push(`Payouts failed: ${e}`);
  }

  // 4a. Process overdue contributions (debit or default + health penalty)
  try {
    await supabase.rpc("process_overdue_contributions").single();
  } catch (e) {
    errors.push(`Overdue contributions failed: ${e}`);
  }

  // 4b. Catch up any overdue birthday payouts (missed cron runs)
  try {
    await supabase.rpc("process_overdue_birthday_payouts").single();
  } catch (e) {
    errors.push(`Overdue payouts failed: ${e}`);
  }

  // 6. 30-day inactivity penalty
  try {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const { data: inactiveUsers } = await supabase
      .from("profiles")
      .select("id")
      .lt("created_at", thirtyDaysAgo)
      .or(`last_activity_at.is.null,last_activity_at.lt.${thirtyDaysAgo}`);

    for (const u of inactiveUsers || []) {
      await supabase.rpc("calculate_health_change", {
        p_user_id: u.id,
        p_reason:  "30_day_inactivity",
      }).maybeSingle();
    }
  } catch (e) {
    errors.push(`Inactivity penalties failed: ${e}`);
  }

  // 7. 30-day clean record bonus
  try {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
    const { data: paidContribs } = await supabase
      .from("birthday_contributions")
      .select("contributor_id")
      .eq("status", "paid")
      .gte("contribution_date", thirtyDaysAgo);

    const candidateIds = [...new Set((paidContribs || []).map((c: any) => c.contributor_id))];

    for (const uid of candidateIds) {
      const { count } = await supabase
        .from("birthday_contributions")
        .select("id", { count: "exact", head: true })
        .eq("contributor_id", uid)
        .eq("status", "missed")
        .gte("due_date", thirtyDaysAgo);

      if ((count ?? 0) === 0) {
        await supabase.rpc("calculate_health_change", {
          p_user_id: uid,
          p_reason:  "30_day_clean_record",
        }).maybeSingle();
      }
    }
  } catch (e) {
    errors.push(`Clean record bonuses failed: ${e}`);
  }

  return result;
}