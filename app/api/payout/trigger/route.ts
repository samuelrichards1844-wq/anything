import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  processTodayPayouts,
  processTodayContributions,
  sendBirthdayReminders,
  sendBirthdayAlerts,
  checkAllRoleUpgrades,
  runBirthdayEngine,
} from "@/lib/payout/engine";

// Service role client — for database writes
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {

  // Use server client to read the auth cookie from the browser
  const supabase = await createServerSupabaseClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: "Not logged in" },
      { status: 401 }
    );
  }

  // Check if this user is an admin
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("is_admin, full_name")
    .eq("id", user.id)
    .single();

  if (!profile?.is_admin) {
    return NextResponse.json(
      { error: "Admin access required" },
      { status: 403 }
    );
  }

  // Parse the action
  let body: { action?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const { action } = body;

  if (!action) {
    return NextResponse.json({ error: "action is required" }, { status: 400 });
  }

  console.log(`[ADMIN] ${profile.full_name} triggered: ${action}`);

  // Log the admin action
  await supabaseAdmin.from("admin_logs").insert({
    admin_id:    user.id,
    action:      `MANUAL_TRIGGER_${action.toUpperCase()}`,
    target_type: "payout_engine",
    details:     `Manual trigger of ${action} by ${profile.full_name}`,
  }).match(() => null);

  try {
    switch (action) {
      case "reminders":
        const reminders = await sendBirthdayReminders();
        return NextResponse.json({
          action,
          success: true,
          ...reminders,
        });

      case "contributions":
        const contributions = await processTodayContributions();
        return NextResponse.json({
          action,
          success: true,
          ...contributions,
        });

      case "payouts":
        const payouts = await processTodayPayouts();
        return NextResponse.json({
          action,
          success: true,
          ...payouts,
        });

      case "birthday_engine":
        const engineResult = await runBirthdayEngine();
        return NextResponse.json({ action, success: true, ...engineResult });

      case "birthday_alerts":
        const alertsResult = await sendBirthdayAlerts();
        return NextResponse.json({ action, success: true, ...alertsResult });

      case "role_upgrades":
        const rolesResult = await checkAllRoleUpgrades();
        return NextResponse.json({ action, success: true, ...rolesResult });

      default:
        return NextResponse.json(
          { error: `Unknown action: ${action}` },
          { status: 400 }
        );
    }
  } catch (error) {
    console.error(`[ADMIN] ${action} failed:`, error);
    return NextResponse.json(
      { action, success: false, error: String(error) },
      { status: 500 }
    );
  }
}