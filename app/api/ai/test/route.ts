import { NextResponse } from "next/server";
import { anthropic, HAIKU } from "@/lib/ai/client";
import { generateText } from "ai";

export async function GET() {
  try {
    const key = process.env.ANTHROPIC_API_KEY;
    if (!key || key === "your_key_here") {
      return NextResponse.json({ error: "ANTHROPIC_API_KEY not set on server" }, { status: 500 });
    }

    const { text } = await generateText({
      model: anthropic(HAIKU),
      prompt: "Say exactly: AI integration working!",
    });

    return NextResponse.json({ ok: true, message: text });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message ?? String(err) }, { status: 500 });
  }
}
