import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

async function handler() {
  const results: Record<string, unknown> = {};

  // Penalise anyone who had a pending contribution due yesterday (or earlier)
  const { data: contribData, error: contribErr } = await supabase
    .rpc("process_overdue_contributions");
  if (contribErr) results.contributions_error = contribErr.message;
  else results.contributions = contribData;

  // Process any birthday payouts that were missed by the daily engine
  const { data: payoutData, error: payoutErr } = await supabase
    .rpc("process_overdue_birthday_payouts");
  if (payoutErr) results.payouts_error = payoutErr.message;
  else results.payouts = payoutData;

  return NextResponse.json({ success: true, ran_at: new Date().toISOString(), results });
}

export async function POST(req: NextRequest) {
  const isVercelCron = req.headers.get("x-vercel-cron") === "1";
  const isAdminCall  = !!process.env.CRON_SECRET && req.headers.get("authorization") === `Bearer ${process.env.CRON_SECRET}`;
  if (!isVercelCron && !isAdminCall) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return handler();
}

export async function GET(req: NextRequest) {
  const isVercelCron = req.headers.get("x-vercel-cron") === "1";
  const isAdminCall  = !!process.env.CRON_SECRET && req.headers.get("authorization") === `Bearer ${process.env.CRON_SECRET}`;
  if (!isVercelCron && !isAdminCall) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return handler();
}
