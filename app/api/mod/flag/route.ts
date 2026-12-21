import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createClient } from "@supabase/supabase-js";
import { sendNotification } from "@/lib/notifications/send";

const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

async function verifyMod(userId: string) {
  const { data: modProfile } = await admin
    .from("profiles")
    .select("community_id, full_name")
    .eq("id", userId)
    .single();

  if (!modProfile?.community_id) return null;

  const { data: comm } = await admin
    .from("sub_communities")
    .select("id, name")
    .eq("id", modProfile.community_id)
    .eq("mod_id", userId)
    .single();

  return comm ? { comm, community_id: modProfile.community_id as string } : null;
}

export async function POST(req: NextRequest) {
  const sb = await createServerSupabaseClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { member_id, reason } = await req.json();
  if (!member_id || !reason?.trim())
    return NextResponse.json({ error: "member_id and reason are required" }, { status: 400 });
  if (member_id === user.id)
    return NextResponse.json({ error: "Cannot flag yourself" }, { status: 400 });

  const modData = await verifyMod(user.id);
  if (!modData) return NextResponse.json({ error: "Mod access only" }, { status: 403 });

  const { community_id, comm } = modData;

  const { data: target } = await admin
    .from("profiles")
    .select("id, full_name, account_health")
    .eq("id", member_id)
    .eq("community_id", community_id)
    .single();
  if (!target) return NextResponse.json({ error: "Member not found in your community" }, { status: 404 });

  const { data: existing } = await admin
    .from("mod_flags")
    .select("id")
    .eq("user_id", member_id)
    .eq("community_id", community_id)
    .maybeSingle();
  if (existing) return NextResponse.json({ error: "Member is already flagged" }, { status: 409 });

  const { data: flag, error: flagErr } = await admin
    .from("mod_flags")
    .insert({
      user_id:       member_id,
      flagged_by:    user.id,
      community_id,
      reason:        reason.trim(),
      health_at_flag: target.account_health ?? 0,
    })
    .select()
    .single();
  if (flagErr) return NextResponse.json({ error: flagErr.message }, { status: 500 });

  await admin.from("profiles").update({ birthday_eligible: false }).eq("id", member_id);

  await sendNotification({
    userId:    member_id,
    title:     "Birthday eligibility suspended",
    message:   `The moderator of ${comm.name} has suspended your birthday eligibility. Contact your mod for details.`,
    type:      "community",
    actionUrl: "/dashboard/profile",
  });

  return NextResponse.json({ success: true, flag });
}

export async function DELETE(req: NextRequest) {
  const sb = await createServerSupabaseClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { member_id } = await req.json();
  if (!member_id) return NextResponse.json({ error: "member_id required" }, { status: 400 });

  const modData = await verifyMod(user.id);
  if (!modData) return NextResponse.json({ error: "Mod access only" }, { status: 403 });

  const { community_id, comm } = modData;

  await admin.from("mod_flags").delete()
    .eq("user_id", member_id)
    .eq("community_id", community_id);

  await admin.from("profiles").update({ birthday_eligible: true }).eq("id", member_id);

  await sendNotification({
    userId:    member_id,
    title:     "Birthday eligibility restored",
    message:   `Your account has been cleared by the moderator of ${comm.name}. You are eligible to appear in upcoming birthdays again.`,
    type:      "community",
    actionUrl: "/dashboard/profile",
  });

  return NextResponse.json({ success: true });
}
