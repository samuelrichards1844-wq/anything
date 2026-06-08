import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { sendNotificationToMany, NotificationType } from "@/lib/notifications/send";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { data: adminProfile } = await supabaseAdmin
    .from("profiles").select("is_admin").eq("id", user.id).single();
  if (!adminProfile?.is_admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const { title, message, type, community_id } = await req.json();
  if (!title || !message) {
    return NextResponse.json({ error: "title and message required" }, { status: 400 });
  }

  let targetQuery = supabaseAdmin.from("profiles").select("id").eq("is_verified", true);
  if (community_id) targetQuery = targetQuery.eq("community_id", community_id);

  const { data: targets, error } = await targetQuery;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!targets || targets.length === 0) {
    return NextResponse.json({ success: true, sent: 0 });
  }

  await sendNotificationToMany(
    targets.map(t => t.id),
    {
      title,
      message,
      type: (type || "system") as NotificationType,
    }
  );

  await supabaseAdmin.from("admin_logs").insert({
    admin_id:    user.id,
    action:      "BROADCAST_NOTIFICATION",
    target_id:   community_id || null,
    target_type: community_id ? "community" : "all_users",
    details:     `Broadcast "${title}" to ${targets.length} users`,
  });

  return NextResponse.json({ success: true, sent: targets.length });
}
