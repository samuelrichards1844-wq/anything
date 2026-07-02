import { NextResponse } from "next/server";
import { streamText } from "ai";
import { anthropic, HAIKU } from "@/lib/ai/client";
import { checkAiRateLimit } from "@/lib/ai/rate-limit";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function POST(req: Request) {
  const sb = await createServerSupabaseClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { allowed } = await checkAiRateLimit(user.id, "wish", 8);
  if (!allowed) {
    return NextResponse.json(
      { error: "You've used all 8 AI wishes for this hour. Try again later." },
      { status: 429 },
    );
  }

  const { recipientName, senderName, communityName } = await req.json();

  const communityPart = communityName ? ` in the ${communityName} community` : "";
  const senderPart    = senderName    ? ` from ${senderName}`               : "";

  const result = streamText({
    model: anthropic(HAIKU),
    prompt: `Write a warm, heartfelt birthday message for ${recipientName}${communityPart}${senderPart}. Keep it genuine, friendly, and under 160 characters. No hashtags, no emojis, no quotation marks — just the message text itself.`,
    maxOutputTokens: 120,
  });

  return result.toTextStreamResponse();
}
