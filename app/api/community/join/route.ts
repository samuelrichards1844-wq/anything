import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();

  // Allow unauthenticated calls during signup (user_id passed in body)
  let userId = user?.id;

  const body = await req.json();
  const { code, user_id } = body;

  if (!userId && user_id) userId = user_id;
  if (!userId) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  if (!code?.trim()) {
    return NextResponse.json({ error: "Community code is required" }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin.rpc("join_community_by_code", {
    p_user_id: userId,
    p_code:    code.trim().toUpperCase(),
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!data.success) {
    return NextResponse.json({ error: data.error }, { status: 400 });
  }

  // Send welcome notification
  await supabaseAdmin.from("notifications").insert({
    user_id: userId,
    title:   `Welcome to ${data.community_name}! 🎉`,
    message: `You've successfully joined ${data.community_name} (${data.community_code}). Your contribution schedule has been generated.`,
    type:    "success",
  });

  return NextResponse.json({ success: true, ...data });
}