import { NextResponse } from "next/server";

// Automatic birthday unlocks have been disabled.
// Payouts are now admin-initiated only via /admin/payouts.
export async function GET() {
  return NextResponse.json({ error: "Disabled — payouts are admin-initiated only" }, { status: 410 });
}
