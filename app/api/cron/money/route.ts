import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

// Daily: auto-debits ajo rounds and loan instalments that are due, marks loans
// overdue with capped late fees, expires stale requests and votes, and takes
// account health for missed ajo rounds and unpaid dues.
// money_daily_run() does its work at most once per day, so a repeated or
// spoofed call can't add late fees twice.

async function run() {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  const { data, error } = await supabase.rpc("money_daily_run");
  if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  // Missed ajo rounds and unpaid dues (migration 005). Each counts once, so re-running is safe.
  const health = await supabase.rpc("health_daily_run");
  // Loan requests past their 7 days close and hand lenders' offer money back (migration 007).
  const asks = await supabase.rpc("loan_asks_expire");
  return NextResponse.json({
    success: true, ran_at: new Date().toISOString(), result: data,
    health: health.error ? { skipped: health.error.message } : health.data,
    loan_requests_expired: asks.error ? { skipped: asks.error.message } : asks.data,
  });
}

function allowed(req: NextRequest) {
  // Vercel sends "Authorization: Bearer $CRON_SECRET" when CRON_SECRET is set.
  if (process.env.CRON_SECRET) return req.headers.get("authorization") === `Bearer ${process.env.CRON_SECRET}`;
  return req.headers.get("x-vercel-cron") === "1";
}

export async function GET(req: NextRequest) {
  if (!allowed(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return run();
}

export const POST = GET;
