import { NextRequest, NextResponse } from "next/server";
import { TIERS } from "@/lib/money/tiers";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { sendNotification } from "@/lib/notifications/send";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { data: adminProfile } = await supabaseAdmin
    .from("profiles")
    .select("is_admin, full_name")
    .eq("id", user.id)
    .single();

  if (!adminProfile?.is_admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const { user_id, action, role, is_admin } = await req.json();
  if (!user_id) return NextResponse.json({ error: "user_id required" }, { status: 400 });

  const { data: targetUser } = await supabaseAdmin
    .from("profiles")
    .select("full_name, is_verified, tier, community_id")
    .eq("id", user_id)
    .single();

  if (!targetUser) return NextResponse.json({ error: "User not found" }, { status: 404 });

  if (action === "verify") {
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({ is_verified: true })
      .eq("id", user_id);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await supabaseAdmin.from("admin_logs").insert({
      admin_id:    user.id,
      action:      "USER_VERIFIED",
      target_id:   user_id,
      target_type: "profile",
      details:     `${adminProfile.full_name} verified ${targetUser.full_name}`,
    });

    await sendNotification({
      userId:    user_id,
      title:     "Identity verified",
      message:   "Your identity has been verified. You can now join a community and participate in birthday contributions.",
      type:      "system",
      actionUrl: "/dashboard",
    });

    return NextResponse.json({
      success: true,
      message: `${targetUser.full_name} has been verified. Community assigned and schedule generated.`,
    });
  }

  if (action === "unverify") {
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({ is_verified: false })
      .eq("id", user_id);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await supabaseAdmin.from("admin_logs").insert({
      admin_id:    user.id,
      action:      "USER_UNVERIFIED",
      target_id:   user_id,
      target_type: "profile",
      details:     `${adminProfile.full_name} removed verification from ${targetUser.full_name}`,
    });

    return NextResponse.json({ success: true });
  }

  // Members can't change these columns themselves (migration 008), so staff changes go through here.
  if (action === "role") {
    if (!TIERS.includes(role)) return NextResponse.json({ error: "Unknown role" }, { status: 400 });
    const { error } = await supabaseAdmin.from("profiles").update({ role }).eq("id", user_id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await supabaseAdmin.from("admin_logs").insert({
      admin_id: user.id, action: "USER_ROLE_CHANGED", target_id: user_id, target_type: "profile",
      details: `${adminProfile.full_name} set ${targetUser.full_name}'s role to ${role}`,
    });
    return NextResponse.json({ success: true });
  }

  if (action === "admin") {
    if (user_id === user.id) return NextResponse.json({ error: "You can't change your own admin access" }, { status: 400 });
    const { error } = await supabaseAdmin.from("profiles").update({ is_admin: !!is_admin }).eq("id", user_id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await supabaseAdmin.from("admin_logs").insert({
      admin_id: user.id, action: is_admin ? "ADMIN_GRANTED" : "ADMIN_REMOVED", target_id: user_id, target_type: "profile",
      details: `${adminProfile.full_name} ${is_admin ? "made" : "removed"} ${targetUser.full_name} ${is_admin ? "an admin" : "as admin"}`,
    });
    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}
