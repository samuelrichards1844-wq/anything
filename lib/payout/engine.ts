import { createClient } from "@supabase/supabase-js";
import { sendNotification } from "@/lib/notifications/send";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

// ── TYPES ────────────────────────────────────────────────────────
export type DailyJobResult = {
  date:              string;
  payouts_processed: number;
  payouts_failed:    number;
  total_paid_out:    number;
  errors:            string[];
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
      profiles!contributor_id (wallet_balance, full_name, account_health, consecutive_payments)
    `)
    .eq("due_date", today)
    .eq("status", "pending");

  // Batch-fetch recipient names for descriptions and notifications
  const recipientIds = [...new Set((due || []).map((sc: any) => sc.recipient_id).filter(Boolean))];
  const recipientMap: Record<string, string> = {};
  if (recipientIds.length > 0) {
    const { data: recs } = await supabase
      .from("profiles").select("id, full_name").in("id", recipientIds);
    for (const r of recs || []) recipientMap[r.id] = r.full_name;
  }

  let debited   = 0;
  let defaulted = 0;
  const results: ContributionResult[] = [];

  for (const sc of due || []) {
    const contributor   = (sc.profiles as any);
    const balance       = contributor?.wallet_balance || 0;
    const amount        = Number(sc.amount);
    const recipientName = recipientMap[sc.recipient_id] || "a community member";
    const contributorName = contributor?.full_name || "A community member";

    // ── ZERO-AMOUNT: check for direct payment, penalise if none ──
    if (amount === 0) {
      const { count: directCount } = await supabase
        .from("scheduled_contributions")
        .select("id", { count: "exact", head: true })
        .eq("contributor_id", sc.contributor_id)
        .eq("recipient_id", sc.recipient_id)
        .eq("status", "paid");

      if ((directCount || 0) > 0) {
        await supabase.from("scheduled_contributions")
          .update({ status: "skipped" }).eq("id", sc.id);
        results.push({ scheduled_id: sc.id, success: false, reason: "skipped" });
      } else {
        await supabase.from("scheduled_contributions")
          .update({ status: "defaulted" }).eq("id", sc.id);
        await supabase.rpc("calculate_health_change", {
          p_user_id: sc.contributor_id, p_reason: "missed_contribution",
        }).maybeSingle();
        await supabase.rpc("increment_contributions_missed", {
          p_user_id: sc.contributor_id, p_community_id: sc.community_id,
        }).maybeSingle();
        defaulted++;
        results.push({ scheduled_id: sc.id, success: false, reason: "defaulted" });
      }
      continue;
    }

    if (balance >= amount) {
      // ── SUCCESSFUL DEBIT ──
      await supabase.from("profiles").update({
        wallet_balance:       balance - amount,
        total_contributed:    supabase.rpc as any,
        consecutive_payments: (contributor?.consecutive_payments || 0) + 1,
      }).eq("id", sc.contributor_id);

      await supabase.rpc("increment_total_contributed", {
        p_user_id: sc.contributor_id,
        p_amount:  amount,
      }).match(() => null);

      await supabase
        .from("scheduled_contributions")
        .update({ status: "paid", paid_at: new Date().toISOString() })
        .eq("id", sc.id);

      await supabase.from("transactions").insert({
        user_id:      sc.contributor_id,
        recipient_id: sc.recipient_id,
        type:         "contribution",
        amount:       amount,
        cely_amount:  25,
        description:  `Birthday contribution for ${recipientName} (scheduled)`,
        status:       "completed",
      });

      await supabase.rpc("award_contribution_cely", {
        p_user_id: sc.contributor_id,
      }).match(() => null);

      await supabase.from("community_members")
        .update({ contributions_made: supabase.rpc as any })
        .eq("user_id", sc.contributor_id)
        .eq("community_id", sc.community_id);

      // Notify both parties
      await sendNotification({
        userId:    sc.contributor_id,
        title:     `Contribution sent for ${recipientName}`,
        message:   `₦${amount.toLocaleString("en-NG")} was automatically contributed for ${recipientName}'s birthday.`,
        type:      "contribution",
        actionUrl: "/dashboard/birthdays",
        metadata:  { recipient_id: sc.recipient_id, amount },
      });
      await sendNotification({
        userId:    sc.recipient_id,
        title:     `${contributorName} contributed for your birthday`,
        message:   `₦${amount.toLocaleString("en-NG")} was automatically contributed by ${contributorName} toward your birthday payout.`,
        type:      "birthday",
        actionUrl: `/dashboard/birthdays/${sc.recipient_id}`,
        metadata:  { contributor_id: sc.contributor_id, amount },
      });

      debited++;
      results.push({ scheduled_id: sc.id, success: true, reason: "debited", amount });

    } else {
      // ── WALLET INSUFFICIENT: check if already paid manually ──
      const { count: directCount } = await supabase
        .from("scheduled_contributions")
        .select("id", { count: "exact", head: true })
        .eq("contributor_id", sc.contributor_id)
        .eq("recipient_id", sc.recipient_id)
        .eq("status", "paid");

      if ((directCount || 0) > 0) {
        // Already paid — mark skipped, no penalty
        await supabase.from("scheduled_contributions")
          .update({ status: "skipped" }).eq("id", sc.id);
        results.push({ scheduled_id: sc.id, success: false, reason: "skipped" });
        continue;
      }

      // Wallet insufficient, no direct payment — leave pending, penalty fires at midnight
      await sendNotification({
        userId:    sc.contributor_id,
        title:     "Last chance — contribute before midnight",
        message:   `You haven't contributed for ${recipientName}'s birthday and your wallet is empty. Pay before midnight to avoid a health score penalty.`,
        type:      "reminder",
        actionUrl: `/dashboard/contribute?recipient=${sc.recipient_id}`,
        metadata:  { recipient_id: sc.recipient_id, amount },
      });

      results.push({ scheduled_id: sc.id, success: false, reason: "pending_unfunded" });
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

      // Populate payout breakdown for the slideshow
      const yr = new Date().getFullYear();
      const [{ data: targetData }, { count: mandatoryCount }, { count: optionalCount }] = await Promise.all([
        supabase.rpc("get_target_pool_size", { p_recipient_id: person.id, p_year: yr }),
        supabase.from("birthday_assignments").select("id", { count: "exact", head: true })
          .eq("recipient_id", person.id).eq("year", yr).eq("is_mandatory", true).eq("status", "paid"),
        supabase.from("birthday_assignments").select("id", { count: "exact", head: true })
          .eq("recipient_id", person.id).eq("year", yr).eq("is_mandatory", false).eq("status", "paid"),
      ]);
      const td = targetData as any;
      await supabase.from("birthday_payout_breakdown").upsert({
        recipient_id:      person.id,
        year:              yr,
        total_received:    Number(data.total || 0),
        contributor_count: Number(data.contributor_count || 0),
        mandatory_count:   mandatoryCount ?? 0,
        optional_count:    optionalCount  ?? 0,
        base_pool:         Number(td?.base_pool    || 0),
        gen_bonus:         Number(td?.gen_bonus    || 0),
        health_bonus:      Number(td?.health_bonus || 0),
        role_bonus:        Number(td?.role_bonus   || 0),
        target_pool:       Number(td?.target_pool  || 0),
        updated_at:        new Date().toISOString(),
      }, { onConflict: "recipient_id,year" }).match(() => null);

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
    date:              new Date().toISOString().split("T")[0],
    payouts_processed: 0,
    payouts_failed:    0,
    total_paid_out:    0,
    errors,
  };

  // 1. Process birthday payouts (manual contributions only — no auto-debit)
  try {
    const payouts = await processTodayPayouts();
    result.payouts_processed = payouts.processed;
    result.payouts_failed    = payouts.failed;
    result.total_paid_out    = payouts.total_paid;
  } catch (e) {
    errors.push(`Payouts failed: ${e}`);
  }

  // 2. Catch up any overdue birthday payouts (missed cron runs)
  try {
    await supabase.rpc("process_overdue_birthday_payouts").single();
  } catch (e) {
    errors.push(`Overdue payouts failed: ${e}`);
  }

  // 6. 30-day inactivity penalty (dedup: skip if DB engine already ran today)
  try {
    const today = new Date().toISOString().split("T")[0];
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const { data: inactiveUsers } = await supabase
      .from("profiles")
      .select("id")
      .lt("created_at", thirtyDaysAgo)
      .or(`last_activity_at.is.null,last_activity_at.lt.${thirtyDaysAgo}`);

    for (const u of inactiveUsers || []) {
      const { data: snap } = await supabase
        .from("daily_activity_snapshots")
        .select("health_30day_processed")
        .eq("user_id", u.id)
        .eq("activity_date", today)
        .single();

      if (snap?.health_30day_processed) continue;

      await supabase.rpc("calculate_health_change", {
        p_user_id: u.id,
        p_reason:  "30_day_inactivity",
      }).maybeSingle();

      await supabase
        .from("daily_activity_snapshots")
        .upsert({ user_id: u.id, activity_date: today, health_30day_processed: true },
          { onConflict: "user_id,activity_date" });
    }
  } catch (e) {
    errors.push(`Inactivity penalties failed: ${e}`);
  }

  // 7. 30-day clean record bonus (dedup: skip if DB engine already ran today)
  try {
    const today = new Date().toISOString().split("T")[0];
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];

    const { data: scheduledPaid } = await supabase
      .from("scheduled_contributions").select("contributor_id")
      .eq("status", "paid").gte("paid_at", thirtyDaysAgo);

    const candidateIds = [...new Set((scheduledPaid || []).map((c: any) => c.contributor_id))];

    for (const uid of candidateIds) {
      const { data: snap } = await supabase
        .from("daily_activity_snapshots")
        .select("health_30day_processed")
        .eq("user_id", uid)
        .eq("activity_date", today)
        .single();

      if (snap?.health_30day_processed) continue;

      const { count: scheduledDefaulted } = await supabase
        .from("scheduled_contributions").select("id", { count: "exact", head: true })
        .eq("contributor_id", uid).eq("status", "defaulted").gte("due_date", thirtyDaysAgo);

      if ((scheduledDefaulted ?? 0) === 0) {
        await supabase.rpc("calculate_health_change", {
          p_user_id: uid,
          p_reason:  "30_day_clean_record",
        }).maybeSingle();

        await supabase
          .from("daily_activity_snapshots")
          .upsert({ user_id: uid, activity_date: today, health_30day_processed: true },
            { onConflict: "user_id,activity_date" });
      }
    }
  } catch (e) {
    errors.push(`Clean record bonuses failed: ${e}`);
  }

  // 8. Nightly role upgrade checks — batched to avoid timeout
  try {
    const { data: eligibleUsers } = await supabase
      .from("profiles")
      .select("id")
      .not("community_id", "is", null)
      .not("role", "in", '("odogwu","legend")');

    const BATCH = 50;
    for (let i = 0; i < (eligibleUsers || []).length; i += BATCH) {
      const batch = (eligibleUsers || []).slice(i, i + BATCH);
      await Promise.all(
        batch.map(u =>
          supabase.rpc("check_role_upgrade", { p_user_id: u.id }).maybeSingle()
        )
      );
    }
  } catch (e) {
    errors.push(`Role upgrade checks failed: ${e}`);
  }

  return result;
}