import { createAnthropic } from "@ai-sdk/anthropic";

export const anthropic = createAnthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

export const SONNET = "claude-sonnet-5";
export const HAIKU  = "claude-haiku-4-5-20251001";
