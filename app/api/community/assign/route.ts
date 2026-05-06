import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  try {
    const { user_id } = await req.json();
    if (!user_id) return NextResponse.json({ error: "user_id required" }, { status: 400 });

    // Assign to community
    const { data: communityId, error: assignError } = await supabaseAdmin
      .rpc("assign_user_to_community", { p_user_id: user_id });

    if (assignError) {
      console.error("Community assignment error:", assignError);
      return NextResponse.json({ error: assignError.message }, { status: 500 });
    }

    if (!communityId) {
      return NextResponse.json({ error: "Could not assign community" }, { status: 500 });
    }

    // Generate contribution schedule
    const { data: scheduleCount, error: scheduleError } = await supabaseAdmin
      .rpc("generate_contribution_schedule", {
        p_user_id:      user_id,
        p_community_id: communityId,
      });

    if (scheduleError) {
      console.error("Schedule generation error:", scheduleError);
    }

    return NextResponse.json({
      success:        true,
      community_id:   communityId,
      contributions_scheduled: scheduleCount || 0,
    });

  } catch (error) {
    console.error("Assign community error:", error);
    return NextResponse.json({ error: String(error) }, { status: 500 });
  }
}