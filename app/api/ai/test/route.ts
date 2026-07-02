import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { anthropic, HAIKU } from "@/lib/ai/client";
import { generateText } from "ai";

export async function GET() {
  const sb = await createServerSupabaseClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { text } = await generateText({
    model: anthropic(HAIKU),
    prompt: "Say 'AI integration working!' and nothing else.",
  });

  return NextResponse.json({ ok: true, message: text });
}
