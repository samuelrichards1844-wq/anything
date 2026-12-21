import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createClient } from "@supabase/supabase-js";

const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const VALID_KEYS = ["low_balance", "monthly_projection", "birthday_due", "auto_debit"] as const;
type PrefKey = typeof VALID_KEYS[number];

export async function PATCH(req: NextRequest) {
  const sb = await createServerSupabaseClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();

  // Validate: only known keys, boolean values
  const updates: Partial<Record<PrefKey, boolean>> = {};
  for (const key of VALID_KEYS) {
    if (key in body) {
      if (typeof body[key] !== "boolean") {
        return NextResponse.json({ error: `${key} must be a boolean` }, { status: 400 });
      }
      updates[key] = body[key];
    }
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No valid preference keys provided" }, { status: 400 });
  }

  // Merge into existing JSONB
  const { data, error } = await admin.rpc("update_notification_preferences", {
    p_user_id: user.id,
    p_updates: updates,
  });

  if (error) {
    // Fallback: direct update if RPC doesn't exist yet
    const { data: current } = await admin
      .from("profiles")
      .select("notification_preferences")
      .eq("id", user.id)
      .single();

    const merged = { ...(current?.notification_preferences ?? {}), ...updates };
    await admin.from("profiles")
      .update({ notification_preferences: merged })
      .eq("id", user.id);
  }

  return NextResponse.json({ success: true, updated: updates });
}
