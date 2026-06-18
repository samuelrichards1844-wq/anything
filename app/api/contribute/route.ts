import { NextRequest, NextResponse } from "next/server";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { sendNotification } from "@/lib/notifications/send";

const admin = createServiceClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

function makeTxnId(date: Date): string {
  const d    = date.toISOString().slice(0, 10).replace(/-/g, "");
  const rand = Math.random().toString(36).substring(2, 10).toUpperCase();
  return `TXN-${d}-${rand}`;
}

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  let body: { recipient_id?: string; amount?: number; message?: string };
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const { recipient_id, amount, message } = body;
  if (!recipient_id || !amount || amount <= 0) {
    return NextResponse.json({ error: "recipient_id and amount are required" }, { status: 400 });
  }
  if (user.id === recipient_id) {
    return NextResponse.json({ error: "You cannot contribute to your own birthday" }, { status: 400 });
  }

  // Load contributor wallet
  const { data: contributor, error: contErr } = await admin
    .from("profiles")
    .select("wallet_balance, community_id, account_health")
    .eq("id", user.id)
    .single();
  if (contErr || !contributor) {
    return NextResponse.json({ error: "Could not load your profile" }, { status: 500 });
  }

  // Load recipient + birthday progress
  const { data: recipient, error: recErr } = await admin
    .from("profiles")
    .select("id, full_name, date_of_birth, community_id, account_health")
    .eq("id", recipient_id)
    .single();
  if (recErr || !recipient) {
    return NextResponse.json({ error: "Recipient not found" }, { status: 404 });
  }

  // Check birthday window is open
  const { data: progress } = await admin
    .from("birthday_progress")
    .select("id, birthday_date, is_active, collected_amount")
    .eq("user_id", recipient_id)
    .eq("birthday_year", new Date().getFullYear())
    .maybeSingle();

  if (!progress?.is_active) {
    return NextResponse.json({ error: "Birthday contribution window is not open for this member" }, { status: 400 });
  }

  // Enforce max 3 voluntary contributions per birthday
  const startOfYear = `${new Date().getFullYear()}-01-01`;
  const { count: existingCount } = await admin
    .from("birthday_contributions")
    .select("*", { count: "exact", head: true })
    .eq("contributor_id", user.id)
    .eq("recipient_id", recipient_id)
    .eq("status", "paid")
    .gte("due_date", startOfYear);
  if ((existingCount || 0) >= 3) {
    return NextResponse.json(
      { error: "You have already made 3 contributions for this birthday — that is the maximum allowed." },
      { status: 400 }
    );
  }

  // Calculate surcharge
  const surcharge    = Math.round(amount * 0.04 * 100) / 100;
  const totalCharged = Math.round((amount + surcharge) * 100) / 100;

  // Check wallet balance
  const walletBalance = Number(contributor.wallet_balance || 0);
  if (walletBalance < totalCharged) {
    return NextResponse.json({
      error: `Insufficient wallet balance. You need ₦${totalCharged.toLocaleString("en-NG")} but have ₦${walletBalance.toLocaleString("en-NG")}`,
    }, { status: 400 });
  }

  // Calculate timing for health change
  const today        = new Date();
  const birthdayDate = progress.birthday_date ? new Date(progress.birthday_date) : null;
  let daysEarly      = 0;
  let healthReason   = "contribution_after_due_date";
  if (birthdayDate) {
    const bd         = new Date(birthdayDate.getFullYear(), birthdayDate.getMonth(), birthdayDate.getDate());
    const td         = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    daysEarly        = Math.max(0, Math.floor((bd.getTime() - td.getTime()) / 86400000));
    if      (daysEarly >= 3) healthReason = "contribution_3plus_days_early";
    else if (daysEarly >= 1) healthReason = "contribution_1_2_days_early";
    else if (daysEarly === 0 && bd.getTime() === td.getTime()) healthReason = "contribution_on_due_date";
  }

  const txnId = makeTxnId(today);
  const now   = today.toISOString();

  try {
    // 1. Deduct from contributor wallet
    await admin.from("profiles")
      .update({
        wallet_balance: walletBalance - totalCharged,
        last_activity_at: now,
      })
      .eq("id", user.id);

    // 2. Insert birthday_contribution record
    const { error: insertErr } = await admin
      .from("birthday_contributions")
      .insert({
        contributor_id:    user.id,
        recipient_id:      recipient_id,
        community_id:      recipient.community_id,
        amount:            amount,
        surcharge:         surcharge,
        total_charged:     totalCharged,
        message:           message || null,
        contribution_date: today.toISOString().slice(0, 10),
        due_date:          progress.birthday_date,
        days_early:        daysEarly,
        status:            "paid",
      })
      .select("id")
      .single();

    if (insertErr) throw new Error(insertErr.message);

    // 3. Update birthday_progress collected_amount
    await admin.from("birthday_progress")
      .update({
        collected_amount: Number(progress.collected_amount || 0) + amount,
        updated_at: now,
      })
      .eq("id", progress.id);

    // 4. Add surcharge to community reserve
    if (recipient.community_id && surcharge > 0) {
      await admin.rpc("add_to_reserve", {
        p_community_id: recipient.community_id,
        p_amount: surcharge,
      }).maybeSingle();
    }

    // 5. Contributor transaction record
    await admin.from("transactions").insert({
      user_id:      user.id,
      recipient_id: recipient_id,
      type:         "contribution",
      amount:       totalCharged,
      cely_amount:  0,
      description:  `${txnId} — Birthday contribution for ${recipient.full_name} (₦${amount} + ₦${surcharge} surcharge)`,
      status:       "completed",
    });

    // 6. Health change for contributor
    await admin.rpc("calculate_health_change", {
      p_user_id: user.id,
      p_reason:  healthReason,
    }).maybeSingle();

    // 7. Activity log
    await admin.from("activity_log").insert({
      user_id:       user.id,
      activity_type: "birthday_contribution",
      community_id:  recipient.community_id,
    });

    // Load contributor name for notifications
    const { data: contributorProfile } = await admin
      .from("profiles")
      .select("full_name")
      .eq("id", user.id)
      .single();
    const contributorName = contributorProfile?.full_name || "Someone";

    // 8. Notify contributor (confirmation)
    await sendNotification({
      userId:    user.id,
      title:     `Contribution sent for ${recipient.full_name}`,
      message:   `₦${amount.toLocaleString("en-NG")} contributed for ${recipient.full_name}'s birthday. Thank you for showing up.`,
      type:      "contribution",
      actionUrl: "/dashboard/birthdays",
      metadata:  { recipient_id: recipient_id, amount },
    });

    // 9. Notify recipient
    await sendNotification({
      userId:    recipient_id,
      title:     `${contributorName} contributed for your birthday`,
      message:   `${contributorName} contributed ₦${amount.toLocaleString("en-NG")} toward your birthday payout.${message ? ` They said: "${message}"` : ""}`,
      type:      "birthday",
      actionUrl: `/dashboard/birthdays/${recipient_id}`,
      metadata:  { contributor_id: user.id, amount },
    });

    return NextResponse.json({
      success: true,
      txn_id: txnId,
      amount,
      surcharge,
      total_charged: totalCharged,
      days_early: daysEarly,
    });

  } catch (err: any) {
    console.error("[contribute]", err);
    await admin.from("profiles")
      .update({ wallet_balance: walletBalance })
      .eq("id", user.id);
    return NextResponse.json({ error: err?.message || "Contribution failed" }, { status: 500 });
  }
}
