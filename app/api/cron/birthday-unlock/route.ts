import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function GET(req: NextRequest) {
  const secret =
    req.headers.get("x-cron-secret") ??
    req.nextUrl.searchParams.get("secret");

  if (!secret || secret !== process.env.CRON_SECRET) {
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
