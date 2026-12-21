import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

function generateCaseId(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let id = "TKT-";
  for (let i = 0; i < 6; i++) id += chars[Math.floor(Math.random() * chars.length)];
  return id;
}

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { subject, description, community_id } = await req.json();

  if (!subject?.trim()) return NextResponse.json({ error: "Subject is required" }, { status: 400 });
  if (!description?.trim()) return NextResponse.json({ error: "Description is required" }, { status: 400 });

  let caseId = generateCaseId();
  // Retry once on collision (astronomically unlikely but safe)
  const { data: existing } = await supabaseAdmin.from("support_tickets").select("id").eq("case_id", caseId).maybeSingle();
  if (existing) caseId = generateCaseId();

  const { data, error } = await supabaseAdmin.from("support_tickets").insert({
    case_id:      caseId,
    user_id:      user.id,
    community_id: community_id || null,
    subject:      subject.trim(),
    description:  description.trim(),
    status:       "open",
  }).select("case_id, created_at").single();

  if (error) return NextResponse.json({ error: "Failed to create ticket. Please try again." }, { status: 500 });

  return NextResponse.json({ case_id: data.case_id, created_at: data.created_at });
}

export async function GET(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { data, error } = await supabaseAdmin
    .from("support_tickets")
    .select("case_id, subject, status, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) return NextResponse.json({ tickets: [] });
  return NextResponse.json({ tickets: data });
}
