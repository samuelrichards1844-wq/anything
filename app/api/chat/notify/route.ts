import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { sendPushToUser } from "@/lib/notifications/push";
import { awardEngagement } from "@/lib/engagement/award";

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { recipientId, senderName, content, type } = await req.json();
  if (!recipientId || !senderName) {
    return NextResponse.json({ error: "recipientId and senderName required" }, { status: 400 });
  }

  // Never push to yourself
  if (recipientId === user.id) {
    return NextResponse.json({ success: true });
  }

  const message =
    type === "gift"
      ? "🎁 Sent you a gift!"
      : typeof content === "string" && content.length > 80
      ? content.slice(0, 77) + "…"
      : content || "Sent you a message";

  await sendPushToUser(recipientId, {
    title:     senderName,
    message,
    type:      "chat",
    actionUrl: `/dashboard/chat/${user.id}`,
  });

  if (type !== "gift") {
    await awardEngagement(user.id, "direct_message").catch(() => {});
  }

  return NextResponse.json({ success: true });
}
