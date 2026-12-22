import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { awardEngagement } from "@/lib/engagement/award";
import { METER_FULL, readMeter } from "@/lib/engagement/chat-meter";

async function userId() {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user?.id ?? null;
}

/** The meter as the server counts it. */
export async function GET() {
  const id = await userId();
  if (!id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await readMeter(id));
}

/** Pays out a full meter. The app only asks; the server checks the messages. */
export async function POST() {
  const id = await userId();
  if (!id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const meter = await readMeter(id);
  if (meter.value < METER_FULL || meter.capped) return NextResponse.json({ awarded: false, ...meter });
  await awardEngagement(id, "chat_batch").catch(() => {});
  return NextResponse.json({ awarded: true, ...(await readMeter(id)) });
}
