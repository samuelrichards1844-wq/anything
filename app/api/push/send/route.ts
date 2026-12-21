import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createClient } from "@supabase/supabase-js";
import { sendPushToUser } from "@/lib/notifications/push";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  // Only callable server-side via service role or admin
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { data: adminProfile } = await supabaseAdmin
    .from("profiles").select("is_admin").eq("id", user.id).single();
  if (!adminProfile?.is_admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const { userId, title, message, type, actionUrl } = await req.json();
  if (!userId || !title || !message) {
    return NextResponse.json({ error: "userId, title, message required" }, { status: 400 });
  }

  await sendPushToUser(userId, { title, message, type, actionUrl });
  return NextResponse.json({ success: true });
}
