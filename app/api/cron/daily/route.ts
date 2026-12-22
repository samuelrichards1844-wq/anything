import { NextRequest, NextResponse } from "next/server";
import { isCron } from "@/lib/cron-auth";
import { runDailyBirthdayJob } from "@/lib/payout/engine";

export async function POST(req: NextRequest) {
  if (!isCron(req)) {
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
  if (!isCron(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await runDailyBirthdayJob();
    return NextResponse.json({ success: true, result });
  } catch (error) {
    return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
  }
}