import { NextRequest, NextResponse } from "next/server";
import { createServerDemoClient } from "@/lib/demo/server";
import { sendPushToCommunity } from "@/lib/notifications/push";

export async function POST(req: NextRequest) {
  const supabase = await createServerDemoClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { communityId, channelId, channelName, senderName, content } = await req.json();
  if (!communityId || !senderName) {
    return NextResponse.json({ error: "communityId and senderName required" }, { status: 400 });
  }

  const message =
    typeof content === "string" && content.length > 80
      ? content.slice(0, 77) + "…"
      : content || "Sent a message";

  await sendPushToCommunity(communityId, user.id, {
    title:     `${senderName} in #${channelName || "general"}`,
    message,
    type:      "chat",
    actionUrl: `/dashboard/community/channel/${channelId || communityId}`,
  });

  return NextResponse.json({ success: true });
}
