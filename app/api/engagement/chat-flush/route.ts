import { NextRequest, NextResponse } from "next/server";
import { createServerDemoClient } from "@/lib/demo/server";
import { awardEngagement } from "@/lib/engagement/award";

export async function POST(req: NextRequest) {
  const supabase = await createServerDemoClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await awardEngagement(user.id, "chat_batch").catch(() => {});
  return NextResponse.json({ success: true });
}
