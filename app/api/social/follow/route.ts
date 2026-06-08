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

  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { following_id, action } = await req.json();

  if (!following_id || !["follow", "unfollow"].includes(action)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  if (following_id === user.id) {
    return NextResponse.json({ error: "Cannot follow yourself" }, { status: 400 });
  }

  if (action === "follow") {
    const { error } = await supabaseAdmin
      .from("follows")
      .insert({ follower_id: user.id, following_id })
      .select()
      .single();

    if (error && error.code !== "23505") { // ignore duplicate
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // Get updated counts + follower's name for the notification
    const [{ data: updatedProfile }, { data: followerProfile }] = await Promise.all([
      supabaseAdmin.from("profiles").select("followers_count, following_count").eq("id", following_id).single(),
      supabaseAdmin.from("profiles").select("full_name, username").eq("id", user.id).single(),
    ]);

    const displayName = followerProfile?.username
      ? `@${followerProfile.username}`
      : followerProfile?.full_name || "Someone";

    await supabaseAdmin.from("notifications").insert({
      user_id:    following_id,
      title:      `${displayName} started following you`,
      message:    `${displayName} is now following you on Celeray.`,
      type:       "follow",
      action_url: `/dashboard/users/${user.id}`,
    });

    return NextResponse.json({
      success:        true,
      action:         "followed",
      followers_count: updatedProfile?.followers_count || 0,
    });
  }

  if (action === "unfollow") {
    await supabaseAdmin
      .from("follows")
      .delete()
      .eq("follower_id", user.id)
      .eq("following_id", following_id);

    const { data: updatedProfile } = await supabaseAdmin
      .from("profiles")
      .select("followers_count")
      .eq("id", following_id)
      .single();

    return NextResponse.json({
      success:         true,
      action:          "unfollowed",
      followers_count: updatedProfile?.followers_count || 0,
    });
  }
}

// Get follow status
export async function GET(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ following: false });

  const { searchParams } = new URL(req.url);
  const following_id = searchParams.get("following_id");
  if (!following_id) return NextResponse.json({ following: false });

  const { data } = await supabaseAdmin
    .from("follows")
    .select("id")
    .eq("follower_id", user.id)
    .eq("following_id", following_id)
    .maybeSingle();

  return NextResponse.json({ following: !!data });
}