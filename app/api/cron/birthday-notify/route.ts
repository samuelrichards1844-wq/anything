import { NextRequest, NextResponse } from "next/server";
import { isCron } from "@/lib/cron-auth";
import { createClient } from "@/lib/db/client";
import { sendNotification } from "@/lib/notifications/send";

const admin = createClient();

export async function GET(req: NextRequest) {
  if (!isCron(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Saved birthdays: loved ones and bookmarked members, once per reminder (backend migration 020).
  const { data: reminders, error: remErr } = await admin.rpc("birthday_reminders_run");
  if (remErr) console.error("[birthday-notify] reminders", remErr.message);

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const currentYear = today.getFullYear();

  const { data: communities, error: commErr } = await admin
    .from("sub_communities")
    .select("id, name, min_months_until_birthday, min_contribution_amount");

  if (commErr || !communities) {
    return NextResponse.json({ error: "Failed to fetch communities" }, { status: 500 });
  }

  let notifsSent = 0;

  for (const comm of communities) {
    const minMonths = comm.min_months_until_birthday ?? 3;

    const { data: rows } = await admin
      .from("community_members")
      .select("user_id, profiles(id, full_name, date_of_birth, birthday_eligible, account_health, role)")
      .eq("community_id", comm.id);

    if (!rows) continue;

    for (const row of rows as any[]) {
      const p = row.profiles;
      if (!p?.date_of_birth || p.birthday_eligible === false) continue;

      const dob = new Date(p.date_of_birth);
      let nextBirthday = new Date(currentYear, dob.getMonth(), dob.getDate());
      if (nextBirthday <= today) nextBirthday = new Date(currentYear + 1, dob.getMonth(), dob.getDate());

      const windowOpen = new Date(nextBirthday);
      windowOpen.setMonth(windowOpen.getMonth() - minMonths);
      windowOpen.setHours(0, 0, 0, 0);

      if (windowOpen.getTime() !== today.getTime()) continue;

      // Window opens today for this member — notify the rest of the community
      const { data: communityMembers } = await admin
        .from("community_members")
        .select("user_id")
        .eq("community_id", comm.id)
        .neq("user_id", p.id);

      if (!communityMembers) continue;

      const { data: progress } = await admin
        .from("birthday_progress")
        .select("collected_amount, contributor_count")
        .eq("user_id", p.id)
        .eq("birthday_year", nextBirthday.getFullYear())
        .maybeSingle();

      const collected  = Number(progress?.collected_amount ?? 0);
      const firstName  = (p.full_name as string).split(" ")[0];
      const minAmt     = Number(comm.min_contribution_amount);

      for (const member of communityMembers) {
        await sendNotification({
          userId:    member.user_id,
          title:     `🎂 ${firstName}'s birthday window is now open`,
          message:   `${p.full_name}'s birthday is in ${minMonths} month${minMonths !== 1 ? "s" : ""}. ` +
                     `Health: ${p.account_health}/100 · Role: ${p.role} · ` +
                     `Suggested: ₦${minAmt.toLocaleString("en-NG")}${collected > 0 ? ` · Collected so far: ₦${collected.toLocaleString("en-NG")}` : ""}`,
          type:      "birthday",
          actionUrl: "/dashboard/birthdays",
          metadata:  {
            birthday_user_id: p.id,
            health:           p.account_health,
            role:             p.role,
            community_min:    minAmt,
            collected,
          },
        });
        notifsSent++;
      }
    }
  }

  console.log(`[BirthdayNotify] Sent ${notifsSent} notifications`);
  return NextResponse.json({ success: true, notifsSent, savedReminders: (reminders as { sent?: number } | null)?.sent ?? 0 });
}
