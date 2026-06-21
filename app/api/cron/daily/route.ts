import { NextRequest, NextResponse } from "next/server";
import { runDailyBirthdayJob } from "@/lib/payout/engine";

export async function POST(req: NextRequest) {
  const isVercelCron = req.headers.get("x-vercel-cron") === "1";
  const isAdminCall  = !!process.env.CRON_SECRET && req.headers.get("authorization") === `Bearer ${process.env.CRON_SECRET}`;
  if (!isVercelCron && !isAdminCall) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  console.log("[CRON] Daily birthday job starting:", new Date().toISOString());

  try {
    const result = await runDailyBirthdayJob();

    console.log("[CRON] Daily birthday job complete:", result);

    return NextResponse.json({
      success: true,
      result,
    });
  } catch (error) {
    console.error("[CRON] Daily birthday job failed:", error);
    return NextResponse.json(
      { success: false, error: String(error) },
      { status: 500 }
    );
  }
}

// Allow GET for manual testing from admin panel
export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await runDailyBirthdayJob();
    return NextResponse.json({ success: true, result });
  } catch (error) {
    return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
  }
}