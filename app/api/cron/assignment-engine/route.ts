import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { sendNotification } from "@/lib/notifications/send";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

function getDayOfYear(date: Date): number {
  const start = new Date(date.getFullYear(), 0, 1);
  return Math.ceil((date.getTime() - start.getTime()) / 86400000) + 1;
}

async function handler() {
  const results: Record<string, unknown> = {};
  const today = new Date();
  const todayStr = today.toISOString().split("T")[0];
  const year = today.getFullYear();

  // ── JOB 1: Monthly participation snapshots (first of month) ──────
  if (today.getDate() === 1) {
    let snapshotted = 0;
    const { data: allMembers } = await supabase
      .from("profiles")
      .select("id, community_id")
      .not("community_id", "is", null)
      .eq("is_verified", true);

    for (const member of allMembers || []) {
      const { data: communitySize } = await supabase
        .from("community_members")
        .select("id", { count: "exact", head: true })
        .eq("community_id", member.community_id);

      const size = (communitySize as unknown as number) || 0;
      const dayOfYear = getDayOfYear(today);
      const yearFraction = dayOfYear / 365;
      const onPaceTarget = Math.floor(size * 0.5 * yearFraction);

      const { count: madeSoFar } = await supabase
        .from("scheduled_contributions")
        .select("id", { count: "exact", head: true })
        .eq("contributor_id", member.id)
        .eq("status", "paid")
        .gte("due_date", `${year}-01-01`)
        .lte("due_date", todayStr);

      const made = madeSoFar ?? 0;
      const deficit = Math.max(0, onPaceTarget - made);

      await supabase.from("participation_snapshots").upsert({
        user_id:        member.id,
        community_id:   member.community_id,
        year,
        month:          today.getMonth() + 1,
        contributions_made: made,
        community_size: size,
        on_pace_target: onPaceTarget,
        deficit,
        snapshotted_at: new Date().toISOString(),
      }, { onConflict: "user_id,year,month" });

      snapshotted++;
    }
    results.snapshots = snapshotted;
  }

  // ── JOB 2 + 3: Build deficit map and assign to upcoming birthdays ─
  const cutoff = new Date(today);
  cutoff.setDate(cutoff.getDate() + 60);
  const cutoffStr = cutoff.toISOString().split("T")[0];

  // Get all verified community members with their community
  const { data: allProfiles } = await supabase
    .from("profiles")
    .select("id, community_id, date_of_birth, verified_dob, contribution_amount")
    .not("community_id", "is", null)
    .eq("is_verified", true);

  // Group members by community
  const byCommunity: Record<string, typeof allProfiles> = {};
  for (const p of allProfiles || []) {
    if (!byCommunity[p.community_id]) byCommunity[p.community_id] = [];
    byCommunity[p.community_id]!.push(p);
  }

  let assigned = 0;

  for (const [communityId, members] of Object.entries(byCommunity)) {
    const size = members!.length;
    if (size < 2) continue;

    const dayOfYear = getDayOfYear(today);
    const yearFraction = dayOfYear / 365;

    // Build deficit map for this community
    const deficitMap: { userId: string; deficit: number }[] = [];
    for (const member of members!) {
      const { count: made } = await supabase
        .from("scheduled_contributions")
        .select("id", { count: "exact", head: true })
        .eq("contributor_id", member.id)
        .eq("status", "paid")
        .gte("due_date", `${year}-01-01`)
        .lte("due_date", todayStr);

      const onPaceTarget = Math.floor(size * 0.5 * yearFraction);
      const deficit = Math.max(0, onPaceTarget - (made ?? 0));
      deficitMap.push({ userId: member.id, deficit });
    }

    // Sort by deficit descending
    deficitMap.sort((a, b) => b.deficit - a.deficit);

    // Find upcoming birthdays in next 60 days for this community
    const upcomingBirthdays = (members!).filter(m => {
      const dob = m.verified_dob || m.date_of_birth;
      if (!dob) return false;
      const d = new Date(dob);
      // Calculate this year's birthday date string
      const thisYearBday = `${year}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      return thisYearBday > todayStr && thisYearBday <= cutoffStr;
    });

    for (const recipient of upcomingBirthdays) {
      const dob = recipient.verified_dob || recipient.date_of_birth;
      const d = new Date(dob);
      const birthdayDate = `${year}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

      // Get target pool size to know mandatory slot count
      const { data: targetData } = await supabase
        .rpc("get_target_pool_size", { p_recipient_id: recipient.id, p_year: year });

      const communitySize = (targetData as any)?.community_size ?? size;
      const mandatoryTarget = Math.floor(communitySize * 0.5);

      // Count existing mandatory assignments for this birthday this year
      const { count: existingMandatory } = await supabase
        .from("birthday_assignments")
        .select("id", { count: "exact", head: true })
        .eq("recipient_id", recipient.id)
        .eq("year", year)
        .eq("is_mandatory", true)
        .in("status", ["pending", "paid"]);

      const slotsToFill = Math.max(0, mandatoryTarget - (existingMandatory ?? 0));

      // Get already-assigned contributor IDs for this birthday
      const { data: existingAssignments } = await supabase
        .from("birthday_assignments")
        .select("contributor_id")
        .eq("recipient_id", recipient.id)
        .eq("year", year);

      const alreadyAssigned = new Set(
        (existingAssignments || []).map((a: any) => a.contributor_id)
      );

      // Assign mandatory slots from highest-deficit contributors
      let mandatorySlotsFilled = 0;
      for (const { userId, deficit } of deficitMap) {
        if (mandatorySlotsFilled >= slotsToFill) break;
        if (userId === recipient.id) continue;
        if (alreadyAssigned.has(userId)) continue;
        if (deficit <= 0) break; // no more deficit contributors

        const { error } = await supabase.from("birthday_assignments").upsert({
          contributor_id: userId,
          recipient_id:   recipient.id,
          year,
          birthday_date:  birthdayDate,
          is_mandatory:   true,
          status:         "pending",
          assigned_at:    new Date().toISOString(),
        }, { onConflict: "contributor_id,recipient_id,year" });

        if (!error) {
          alreadyAssigned.add(userId);
          mandatorySlotsFilled++;
          assigned++;
        }
      }

      // Assign optional slots for on-pace contributors (deficit = 0)
      for (const { userId, deficit } of deficitMap) {
        if (userId === recipient.id) continue;
        if (alreadyAssigned.has(userId)) continue;
        if (deficit > 0) continue; // only on-pace users for optional

        await supabase.from("birthday_assignments").upsert({
          contributor_id: userId,
          recipient_id:   recipient.id,
          year,
          birthday_date:  birthdayDate,
          is_mandatory:   false,
          status:         "pending",
          assigned_at:    new Date().toISOString(),
        }, { onConflict: "contributor_id,recipient_id,year" });

        alreadyAssigned.add(userId);
        assigned++;
      }
    }
  }

  results.assignments_created = assigned;

  // ── JOB 4: Send assignment notifications ─────────────────────────
  // New assignments: notified_at is null
  const { data: newAssignments } = await supabase
    .from("birthday_assignments")
    .select("id, contributor_id, recipient_id, birthday_date, is_mandatory")
    .eq("status", "pending")
    .is("notified_at", null);

  let notified = 0;
  const recipientNameCache: Record<string, string> = {};

  for (const assignment of newAssignments || []) {
    if (!recipientNameCache[assignment.recipient_id]) {
      const { data: rp } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", assignment.recipient_id)
        .single();
      recipientNameCache[assignment.recipient_id] = rp?.full_name ?? "a community member";
    }
    const recipientName = recipientNameCache[assignment.recipient_id];
    const daysUntilBday = Math.ceil(
      (new Date(assignment.birthday_date).getTime() - today.getTime()) / 86400000
    );

    await sendNotification({
      userId:    assignment.contributor_id,
      title:     assignment.is_mandatory
        ? `Mandatory: contribute for ${recipientName}`
        : `Suggested: contribute for ${recipientName}`,
      message:   assignment.is_mandatory
        ? `You have been assigned to contribute for ${recipientName}'s birthday in ${daysUntilBday} day${daysUntilBday !== 1 ? "s" : ""}. This is mandatory to keep your health score.`
        : `You're on pace — consider contributing for ${recipientName}'s birthday in ${daysUntilBday} day${daysUntilBday !== 1 ? "s" : ""}.`,
      type:      assignment.is_mandatory ? "reminder" : "birthday",
      actionUrl: `/dashboard/contribute?recipient_id=${assignment.recipient_id}`,
      metadata:  { recipient_id: assignment.recipient_id, birthday_date: assignment.birthday_date, is_mandatory: assignment.is_mandatory },
    });

    await supabase
      .from("birthday_assignments")
      .update({ notified_at: new Date().toISOString() })
      .eq("id", assignment.id);

    notified++;
  }

  // Reminders for pending mandatory assignments ≤ 3 days from birthday
  const in3Days = new Date(today);
  in3Days.setDate(in3Days.getDate() + 3);
  const in3DaysStr = in3Days.toISOString().split("T")[0];

  const { data: urgentAssignments } = await supabase
    .from("birthday_assignments")
    .select("id, contributor_id, recipient_id, birthday_date")
    .eq("status", "pending")
    .eq("is_mandatory", true)
    .not("notified_at", "is", null)
    .lte("birthday_date", in3DaysStr)
    .gte("birthday_date", todayStr);

  for (const assignment of urgentAssignments || []) {
    if (!recipientNameCache[assignment.recipient_id]) {
      const { data: rp } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", assignment.recipient_id)
        .single();
      recipientNameCache[assignment.recipient_id] = rp?.full_name ?? "a community member";
    }
    const recipientName = recipientNameCache[assignment.recipient_id];
    const daysLeft = Math.ceil(
      (new Date(assignment.birthday_date).getTime() - today.getTime()) / 86400000
    );

    await sendNotification({
      userId:    assignment.contributor_id,
      title:     `Urgent: contribute for ${recipientName}'s birthday`,
      message:   `Only ${daysLeft} day${daysLeft !== 1 ? "s" : ""} left! You have a mandatory contribution for ${recipientName}. Failing to contribute will impact your health score.`,
      type:      "reminder",
      actionUrl: `/dashboard/contribute?recipient_id=${assignment.recipient_id}`,
      metadata:  { recipient_id: assignment.recipient_id, birthday_date: assignment.birthday_date },
    });

    notified++;
  }

  results.notifications_sent = notified;

  // ── JOB 5: Mark missed mandatory assignments ──────────────────────
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = yesterday.toISOString().split("T")[0];

  const { data: missedAssignments } = await supabase
    .from("birthday_assignments")
    .select("id, contributor_id, recipient_id")
    .eq("status", "pending")
    .eq("is_mandatory", true)
    .lt("birthday_date", todayStr);

  let penalised = 0;
  for (const assignment of missedAssignments || []) {
    await supabase
      .from("birthday_assignments")
      .update({ status: "missed" })
      .eq("id", assignment.id);

    await supabase.rpc("calculate_health_change", {
      p_user_id: assignment.contributor_id,
      p_reason:  "missed_mandatory_assignment",
    }).maybeSingle();

    await sendNotification({
      userId:    assignment.contributor_id,
      title:     "Mandatory contribution missed — health penalty applied",
      message:   "You missed a mandatory birthday contribution. Your health score has been reduced by 25 points. Build it back by contributing on time.",
      type:      "health",
      actionUrl: "/dashboard",
    });

    penalised++;
  }

  results.penalties_applied = penalised;

  return NextResponse.json({ success: true, ran_at: new Date().toISOString(), results });
}

async function authorise(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return null;
}

export async function GET(req: NextRequest) {
  const denied = await authorise(req);
  if (denied) return denied;
  return handler();
}

export async function POST(req: NextRequest) {
  const denied = await authorise(req);
  if (denied) return denied;
  return handler();
}
