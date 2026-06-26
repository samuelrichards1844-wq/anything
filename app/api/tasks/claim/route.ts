import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { awardEngagement } from "@/lib/engagement/award";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const ROLE_ORDER = ["newcomer", "contributor", "reliable", "champion", "odogwu"];

const TASK_TITLES: Record<string, string> = {
  t01: "Complete identity verification",
  t02: "Complete your profile",
  t03: "Make your first wallet top-up",
  t04: "Send your first message in chat",
  t05: "Make your first birthday contribution",
  t06: "Contribute on time for 3 consecutive birthdays",
  t07: "Perfect quarter — zero missed payments",
  t08: "Two perfect consecutive quarters",
  t09: "Send your first gift",
  t10: "Gift 5 people at Fair level or above",
  t11: "Gift 5 people at Impressive level",
  t12: "Send a High-level gift",
  t13: "Send an Expensive gift",
  t14: "Be first contributor for 3 birthdays",
  t15: "Refer your first verified friend",
  t16: "Refer 5 verified friends",
  t17: "Have 10 messages flagged as quality",
  t18: "Help a Newcomer in #help-desk",
  t19: "Reach Contributor role",
  t20: "Reach Reliable role",
  t21: "Accumulate 10,000 $CELY",
  t22: "Accumulate 50,000 $CELY",
  t23: "Stake $CELY for reputation boost",
  t24: "Cast your first governance vote",
  t25: "Stay active 7 days in a row",
};

// Rewards mirror ALL_TASKS in the tasks page
const TASK_REWARDS: Record<string, { reward_cely: number; reward_es: number }> = {
  t01: { reward_cely: 800,  reward_es: 5  },
  t02: { reward_cely: 200,  reward_es: 3  },
  t03: { reward_cely: 150,  reward_es: 2  },
  t04: { reward_cely: 100,  reward_es: 5  },
  t05: { reward_cely: 500,  reward_es: 8  },
  t06: { reward_cely: 750,  reward_es: 12 },
  t07: { reward_cely: 2000, reward_es: 20 },
  t08: { reward_cely: 5000, reward_es: 35 },
  t09: { reward_cely: 200,  reward_es: 4  },
  t10: { reward_cely: 500,  reward_es: 8  },
  t11: { reward_cely: 1500, reward_es: 15 },
  t12: { reward_cely: 2500, reward_es: 20 },
  t13: { reward_cely: 5000, reward_es: 30 },
  t14: { reward_cely: 1000, reward_es: 12 },
  t15: { reward_cely: 1000, reward_es: 10 },
  t16: { reward_cely: 5000, reward_es: 25 },
  t17: { reward_cely: 800,  reward_es: 20 },
  t18: { reward_cely: 500,  reward_es: 10 },
  t19: { reward_cely: 1000, reward_es: 0  },
  t20: { reward_cely: 2500, reward_es: 0  },
  t21: { reward_cely: 1000, reward_es: 15 },
  t22: { reward_cely: 5000, reward_es: 30 },
  t23: { reward_cely: 300,  reward_es: 5  },
  t24: { reward_cely: 200,  reward_es: 8  },
  t25: { reward_cely: 600,  reward_es: 15 },
};

// Tasks that require mod/admin to award — cannot be self-claimed
const MOD_AWARDED = new Set(["t07", "t08", "t14", "t15", "t16", "t17", "t18", "t23", "t24"]);

async function verifyTaskCompletion(taskId: string, userId: string): Promise<boolean> {
  switch (taskId) {
    case "t01": {
      const { data } = await supabaseAdmin.from("profiles").select("is_verified").eq("id", userId).single();
      return !!data?.is_verified;
    }
    case "t02": {
      const { data } = await supabaseAdmin.from("profiles").select("full_name, username").eq("id", userId).single();
      return !!(data?.full_name && data?.username);
    }
    case "t03": {
      const { count } = await supabaseAdmin.from("transactions")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .in("type", ["wallet_topup", "credit"]);
      return (count ?? 0) >= 1;
    }
    case "t04": {
      const { count } = await supabaseAdmin.from("community_messages")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId);
      return (count ?? 0) >= 1;
    }
    case "t05": {
      const { count } = await supabaseAdmin.from("transactions")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("type", "contribution");
      return (count ?? 0) >= 1;
    }
    case "t06": {
      const { count } = await supabaseAdmin.from("transactions")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("type", "contribution");
      return (count ?? 0) >= 3;
    }
    case "t09": {
      const { count } = await supabaseAdmin.from("transactions")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("type", "gift_sent");
      return (count ?? 0) >= 1;
    }
    case "t10": {
      const { data } = await supabaseAdmin.from("transactions")
        .select("recipient_id")
        .eq("user_id", userId)
        .eq("type", "gift_sent")
        .gte("amount", 1000);
      const distinct = new Set((data ?? []).map((r: { recipient_id: string | null }) => r.recipient_id).filter(Boolean));
      return distinct.size >= 5;
    }
    case "t11": {
      const { data } = await supabaseAdmin.from("transactions")
        .select("recipient_id")
        .eq("user_id", userId)
        .eq("type", "gift_sent")
        .gte("amount", 5000);
      const distinct = new Set((data ?? []).map((r: { recipient_id: string | null }) => r.recipient_id).filter(Boolean));
      return distinct.size >= 5;
    }
    case "t12": {
      const { data } = await supabaseAdmin.from("transactions")
        .select("recipient_id")
        .eq("user_id", userId)
        .eq("type", "gift_sent")
        .gte("amount", 10000);
      const distinct = new Set((data ?? []).map((r: { recipient_id: string | null }) => r.recipient_id).filter(Boolean));
      return distinct.size >= 1;
    }
    case "t13": {
      const { data } = await supabaseAdmin.from("transactions")
        .select("recipient_id")
        .eq("user_id", userId)
        .eq("type", "gift_sent")
        .gte("amount", 25000);
      const distinct = new Set((data ?? []).map((r: { recipient_id: string | null }) => r.recipient_id).filter(Boolean));
      return distinct.size >= 1;
    }
    case "t19": {
      const { data } = await supabaseAdmin.from("profiles").select("role").eq("id", userId).single();
      return ROLE_ORDER.indexOf(data?.role ?? "") >= 1;
    }
    case "t20": {
      const { data } = await supabaseAdmin.from("profiles").select("role").eq("id", userId).single();
      return ROLE_ORDER.indexOf(data?.role ?? "") >= 2;
    }
    case "t21": {
      const { data } = await supabaseAdmin.from("profiles").select("cely_balance").eq("id", userId).single();
      return (data?.cely_balance ?? 0) >= 10000;
    }
    case "t22": {
      const { data } = await supabaseAdmin.from("profiles").select("cely_balance").eq("id", userId).single();
      return (data?.cely_balance ?? 0) >= 50000;
    }
    case "t25": {
      const { data } = await supabaseAdmin
        .from("daily_activity_snapshots")
        .select("activity_date")
        .eq("user_id", userId)
        .eq("was_active", true)
        .order("activity_date", { ascending: false })
        .limit(60);
      const dates = (data || []).map((r: any) => r.activity_date as string);
      if (!dates.length) return false;
      const today     = new Date().toISOString().split("T")[0];
      const yesterday = new Date(Date.now() - 86400000).toISOString().split("T")[0];
      if (dates[0] !== today && dates[0] !== yesterday) return false;
      let streak = 1;
      for (let i = 1; i < dates.length; i++) {
        const prev = new Date(dates[i - 1]);
        prev.setDate(prev.getDate() - 1);
        if (prev.toISOString().split("T")[0] === dates[i]) streak++;
        else break;
      }
      return streak >= 7;
    }
    default:
      return false;
  }
}

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { taskId } = body as { taskId: string };

  if (!taskId || !TASK_REWARDS[taskId]) {
    return NextResponse.json({ error: "Invalid task" }, { status: 400 });
  }

  if (MOD_AWARDED.has(taskId)) {
    return NextResponse.json({ error: "This task can only be awarded by a moderator" }, { status: 403 });
  }

  // Check not already claimed (also enforced by DB unique index)
  const { data: existing } = await supabaseAdmin
    .from("transactions")
    .select("id")
    .eq("user_id", user.id)
    .eq("type", "task_reward")
    .eq("note", taskId)
    .maybeSingle();

  if (existing) {
    return NextResponse.json({ error: "Already claimed" }, { status: 409 });
  }

  // Verify task was actually completed
  const completed = await verifyTaskCompletion(taskId, user.id);
  if (!completed) {
    return NextResponse.json({ error: "Task not completed yet" }, { status: 400 });
  }

  const { reward_cely, reward_es } = TASK_REWARDS[taskId];

  // Read current balances
  const { data: profile, error: profileErr } = await supabaseAdmin
    .from("profiles")
    .select("cely_balance, engagement_score")
    .eq("id", user.id)
    .single();

  if (profileErr || !profile) {
    return NextResponse.json({ error: "Profile not found" }, { status: 500 });
  }

  const newCelyBalance     = (profile.cely_balance ?? 0) + reward_cely;
  const newEngagementScore = Math.min(Number(profile.engagement_score ?? 0) + reward_es, 10000);

  // Insert claim transaction — DB unique index prevents duplicate claims under race
  // amount stays 0 (no naira movement); cely_amount holds the CELY reward
  const { error: txErr } = await supabaseAdmin.from("transactions").insert({
    user_id:     user.id,
    type:        "task_reward",
    amount:      0,
    cely_amount: reward_cely,
    description: TASK_TITLES[taskId] || taskId,
    note:        taskId,
    status:      "completed",
  });

  if (txErr) {
    if (txErr.code === "23505") {
      return NextResponse.json({ error: "Already claimed" }, { status: 409 });
    }
    return NextResponse.json({ error: "Failed to record claim" }, { status: 500 });
  }

  // Award cely balance
  await supabaseAdmin.from("profiles").update({
    cely_balance: newCelyBalance,
  }).eq("id", user.id);

  // Route engagement through the unified award system
  if (reward_es > 0) {
    await awardEngagement(user.id, "task_claim", reward_es);
  }

  await supabaseAdmin.from("notifications").insert({
    user_id: user.id,
    title:   "Task complete!",
    message: `You earned +${reward_cely.toLocaleString("en-NG")} $CELY${reward_es > 0 ? ` and +${reward_es} Engagement Score` : ""}.`,
    type:    "success",
  });

  return NextResponse.json({ success: true, newCelyBalance, newEngagementScore });
}
