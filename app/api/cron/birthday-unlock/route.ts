import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function GET(req: NextRequest) {
  const isVercelCron = req.headers.get("x-vercel-cron") === "1";
  const isAdminCall  = !!process.env.CRON_SECRET && req.headers.get("authorization") === `Bearer ${process.env.CRON_SECRET}`;
  if (!isVercelCron && !isAdminCall) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  console.log("[BirthdayUnlock] Running at:", new Date().toISOString());

  const { data, error } = await supabaseAdmin.rpc("process_birthday_unlocks");

  if (error) {
    console.error("[BirthdayUnlock] Error:", error.message);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }

  console.log("[BirthdayUnlock] Result:", data);

  return NextResponse.json({
    success:        true,
    unlocked_count: data.unlocked_count,
    total_unlocked: data.total_unlocked,
    errors:         data.errors,
    ran_at:         new Date().toISOString(),
  });
}
