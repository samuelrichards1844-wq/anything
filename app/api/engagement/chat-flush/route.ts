import { NextRequest, NextResponse } from "next/server";
import { createServerDbClient } from "@/lib/db/server";
import { awardEngagement } from "@/lib/engagement/award";

export async function POST(req: NextRequest) {
  const supabase = await createServerDbClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await awardEngagement(user.id, "chat_batch").catch(() => {});
  return NextResponse.json({ success: true });
}
