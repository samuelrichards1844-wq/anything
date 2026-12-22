import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";

// Closes tournaments that have ended (ranks them, pays the prize points). The lobby calls it when it
// opens so a result shows straight away; the notifications cron calls the same function as a backstop.
export async function POST() {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  const { data, error } = await adminClient().rpc("tournaments_finish_due");
  if (error) return NextResponse.json({ error: "Couldn't update tournaments" }, { status: 500 });
  return NextResponse.json(data);
}
