import { NextResponse } from "next/server";
import { generateText } from "ai";
import { createClient } from "@supabase/supabase-js";
import { anthropic, SONNET } from "@/lib/ai/client";
import { checkAiRateLimit } from "@/lib/ai/rate-limit";
import { getAiCache, setAiCache } from "@/lib/ai/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const HEALTH_REASON_LABELS: Record<string, string> = {
  contribution_3plus_days_early:  "Contribution 3+ days early (+pts)",
  contribution_1_2_days_early:    "Contribution 1–2 days early (+pts)",
  contribution_on_due_date:       "Contribution on due date (+pts)",
  contribution_after_due_date:    "Late contribution (–pts)",
  above_community_average:        "Above community average (+pts)",
  voluntary_gift_sent:            "Voluntary gift sent (+pts)",
  "30_day_clean_record":          "30-day clean record (+pts)",
  missed_contribution:            "Missed contribution (–pts)",
  missed_mandatory_assignment:    "Missed mandatory assignment (–pts)",
  wallet_unfunded_on_due_date:    "Wallet unfunded on due date (–pts)",
  "30_day_inactivity":            "30-day inactivity (–pts)",
  left_and_rejoined_community:    "Left & rejoined community (–pts)",
};

export async function POST(_req: Request) {
  const sb = await createServerSupabaseClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { allowed } = await checkAiRateLimit(user.id, "explain", 3);
  if (!allowed) {
    return NextResponse.json(
      { error: "You've used all 3 explanations for this hour. Try again later." },
      { status: 429 },
    );
  }

  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );

  const [{ data: profile }, { data: healthLog }] = await Promise.all([
    admin.from("profiles").select("account_health, role, created_at").eq("id", user.id).single(),
    admin.from("account_health_log")
      .select("change_amount, reason, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  if (!profile) return NextResponse.json({ error: "Profile not found" }, { status: 404 });

  const score    = profile.account_health ?? 60;
  const cacheKey = `explain:${user.id}:${score}`;
  const cached   = await getAiCache(cacheKey);
  if (cached) return NextResponse.json({ explanation: cached });

  const recentEvents = (healthLog ?? [])
    .map(e => `${e.change_amount > 0 ? "+" : ""}${e.change_amount} — ${HEALTH_REASON_LABELS[e.reason] ?? e.reason}`)
    .join("\n");

  const prompt = `You are a helpful financial health advisor for Celeray, a birthday contribution platform.

A user has an Account Health Score of ${score}/100 (role: ${profile.role}).
${recentEvents ? `\nRecent health events:\n${recentEvents}` : "\nNo health events recorded yet."}

In 2–3 short sentences, explain what this score means for them and give one concrete tip to improve or maintain it. Be encouraging and specific. Do not repeat the score number. No bullet points.`;

  const { text } = await generateText({
    model: anthropic(SONNET),
    prompt,
    maxOutputTokens: 180,
  });

  await setAiCache(cacheKey, text, 3600);
  return NextResponse.json({ explanation: text });
}
