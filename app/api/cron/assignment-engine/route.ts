import { NextRequest, NextResponse } from "next/server";

export async function GET(_req: NextRequest) {
  return NextResponse.json({
    message: "Assignment engine deactivated. Community moderators manage contributions.",
    status: "deactivated",
  });
}

export async function POST(_req: NextRequest) {
  return NextResponse.json({
    message: "Assignment engine deactivated. Community moderators manage contributions.",
    status: "deactivated",
  });
}
