import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { sendNotificationToCommunityMods } from "@/lib/notifications/send";

const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  // Capture community_id before leaving
  const { data: profile } = await admin
    .from("profiles")
    .select("full_name, community_id")
    .eq("id", user.id)
    .single();

  const { data, error } = await admin.rpc("leave_community", { p_user_id: user.id });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data.success) return NextResponse.json({ error: data.error }, { status: 400 });

  if (profile?.community_id) {
    await sendNotificationToCommunityMods(profile.community_id, {
      title:     `${profile?.full_name || "A member"} left the community`,
      message:   `${profile?.full_name || "A member"} has left ${data.community_name}.`,
      type:      "community",
      actionUrl: "/admin/communities",
    });
  }

  return NextResponse.json({ success: true, community_name: data.community_name });
}
