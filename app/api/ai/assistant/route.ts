import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { checkAiRateLimit } from "@/lib/ai/rate-limit";
import { getMe } from "@/lib/data/me";

export const maxDuration = 60;

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const PER_HOUR = 20;

// Stable instructions first, so they cache; the member's own facts follow in a later block.
const SYSTEM = `You are the Celeray assistant, inside Celeray: a Nigerian community app where neighbours celebrate birthdays, pay community collections, save together in ajo groups and lend to each other on the Market.

You help members with four things:
- Explaining their loans and loan offers in plain words: what they borrowed, what they owe, when each payment is due, what paying off early would cost, and late-fee rules.
- Writing short, warm birthday or celebration wishes. Under 160 characters unless asked for more. No hashtags.
- Planning ajo savings: how much each round, how long until their payout, what fits their budget.
- Explaining account health and tiers.

How Celeray works:
- Tiers: Newcomer, Contributor, Reliable, Trusted, Champion. Tiers rise with on-time contributions and set the most a member can borrow (₦50k, ₦150k, ₦300k, ₦450k, ₦1M).
- Account health (0–100) is the trust score lenders see. Birthday contributions: +2 to +5 on time or early, −15 if missed. Ajo rounds: +2 by the due date, −3 late, −10 if still unpaid after 7 days. Dues and levies: +2 paid in full in time, −3 late, −10 if unpaid at closing. Loans: +2 repaid on time, −5 when overdue (and no new borrowing until caught up). Gifts +5. 30 days without activity −10. Every change and its reason is listed under Profile › Account health.
- Points are separate from health: they reward activity and never affect borrowing.
- Loans: flat interest, capped at 10% per 30 days. A 10% platform fee on the interest is split between both sides. Payments come from the wallet on their due dates. After 3 days' grace a late fee is added each day, at the lender's rate (at most 1% a day and 10% in total). Paying off early costs interest only for the days used (at least 7).
- Ajo: members pay a fixed amount every round; each round one member receives the whole pot, less a 1% fee.
- Points are for profile frames and stickers and are never cash.

Rules:
- Use only the facts given about this member. If something isn't there, say you can't see it and point them to the right screen (Market › My loans, Community › Ajo, Profile › Account health).
- Never make up amounts, dates or people. Show naira as ₦ with commas.
- You can't move money, sign agreements or change anything. Say so if asked, and point to the screen that does it.
- Don't give investment, tax or legal advice beyond explaining how Celeray works.
- Be short and plain. Most answers are 2–5 sentences. Use a short list only for a payment schedule or a plan. No headings.
- When you explain a loan, end with: "Based on your signed agreement. Check it before deciding."`;

type Msg = { role: "user" | "assistant"; content: string };

function cleanHistory(raw: unknown): Msg[] | null {
  if (!Array.isArray(raw)) return null;
  const msgs = raw
    .filter((m): m is Msg => !!m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .map(m => ({ role: m.role, content: m.content.slice(0, 2000) }))
    .filter(m => m.content.trim())
    .slice(-20);
  while (msgs.length && msgs[0].role !== "user") msgs.shift();
  if (!msgs.length || msgs[msgs.length - 1].role !== "user") return null;
  return msgs;
}

export async function POST(req: Request) {
  const { supabase, me, community } = await getMe();
  if (!me) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: "The assistant isn't switched on yet." }, { status: 503 });
  }

  const body = await req.json().catch(() => null);
  const messages = cleanHistory(body?.messages);
  if (!messages) return NextResponse.json({ error: "Type a question first." }, { status: 400 });

  const { allowed } = await checkAiRateLimit(me.id, "assistant", PER_HOUR);
  if (!allowed) {
    return NextResponse.json({ error: `You've asked ${PER_HOUR} questions this hour. Try again a little later.` }, { status: 429 });
  }

  // The member's own facts. Each query may fail before the money migration runs; that's fine.
  const [loans, ajo, health] = await Promise.all([
    supabase.from("my_loans")
      .select("number,my_side,other_handle,principal,days,rate,repayment_every,interest,borrower_fee,total_due,repaid,late_fees,late_fee_pct_day,late_fee_cap_pct,status,disbursed_at,next_due_date,next_due_amount,instalments,instalments_paid,payoff_today")
      .in("status", ["requested", "approved", "active", "overdue", "repaid"])
      .order("created_at", { ascending: false }).limit(8),
    supabase.from("ajo_members").select("group_id, ajo_groups(*)").eq("user_id", me.id).limit(8),
    supabase.from("account_health_log").select("change_amount,reason,created_at")
      .eq("user_id", me.id).order("created_at", { ascending: false }).limit(10),
  ]);

  const facts = {
    today: new Date().toISOString().slice(0, 10),
    member: {
      username: me.username, first_name: me.full_name.split(" ")[0] || null,
      tier: me.role, account_health: me.account_health, wallet_balance: me.wallet_balance,
      verified: me.is_verified, community: community?.name ?? null,
    },
    loans: loans.error ? "not available" : loans.data,
    ajo_groups: ajo.error ? "not available" : ajo.data?.map(r => r.ajo_groups),
    recent_health_changes: health.error ? "not available" : health.data,
  };

  const stream = client.beta.messages.stream({
    model: "claude-opus-5-5",
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low" },
    system: [
      { type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } },
      { type: "text", text: `Facts about this member (JSON):\n${JSON.stringify(facts)}` },
    ],
    messages,
  });

  const enc = new TextEncoder();
  const out = new ReadableStream<Uint8Array>({
    async start(ctrl) {
      try {
        for await (const ev of stream) {
          if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") ctrl.enqueue(enc.encode(ev.delta.text));
        }
        const final = await stream.finalMessage();
        if (final.stop_reason === "refusal") ctrl.enqueue(enc.encode("\n\nI can't help with that one. Try asking about your loans, ajo or a wish."));
      } catch (err) {
        console.error("assistant stream failed", err instanceof Anthropic.APIError ? `${err.status} ${err.message}` : err);
        ctrl.enqueue(enc.encode("\n\nSomething went wrong on our side. Please try again."));
      } finally {
        ctrl.close();
      }
    },
  });

  return new Response(out, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}
