import { NextRequest, NextResponse } from "next/server";
import { createServerDemoClient } from "@/lib/demo/server";
import { createClient } from "@/lib/demo/client";

const supabaseAdmin = createClient();

export async function POST(req: NextRequest) {
  const supabase = await createServerDemoClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { endpoint, p256dh, auth, userAgent } = await req.json();
  if (!endpoint || !p256dh || !auth) {
    return NextResponse.json({ error: "endpoint, p256dh, auth required" }, { status: 400 });
  }

  const { error } = await supabaseAdmin.from("push_subscriptions").upsert({
    user_id:    user.id,
    endpoint,
    p256dh,
    auth_key:   auth,
    user_agent: userAgent || null,
  }, { onConflict: "user_id,endpoint" });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}

export async function DELETE(req: NextRequest) {
  const supabase = await createServerDemoClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { endpoint } = await req.json();
  if (!endpoint) return NextResponse.json({ error: "endpoint required" }, { status: 400 });

  await supabaseAdmin
    .from("push_subscriptions")
    .delete()
    .eq("user_id", user.id)
    .eq("endpoint", endpoint);

  return NextResponse.json({ success: true });
}
