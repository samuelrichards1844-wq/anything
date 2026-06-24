import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import bcrypt from "bcryptjs";
import { awardEngagement } from "@/lib/engagement/award";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

function normalizeDOB(premblyDate: string): string {
  const parts = premblyDate.split("-");
  if (parts.length !== 3) return "";
  return `${parts[2]}-${parts[1]}-${parts[0]}`;
}

function fuzzyNameMatch(registeredName: string, premblyName: string): boolean {
  const normalize = (s: string) => s.toLowerCase().trim().split(/\s+/);
  const regParts = normalize(registeredName);
  const prmParts = normalize(premblyName);
  const overlap  = regParts.filter(p => prmParts.includes(p));
  return overlap.length >= 2;
}

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { nin, full_name, dob } = await req.json();

  if (!nin || !/^\d{11}$/.test(nin)) {
    return NextResponse.json({ error: "NIN must be exactly 11 digits" }, { status: 400 });
  }
  if (!full_name || full_name.trim().split(/\s+/).length < 2) {
    return NextResponse.json({ error: "Provide your full name (first and last)" }, { status: 400 });
  }
  if (!dob) {
    return NextResponse.json({ error: "Date of birth is required" }, { status: 400 });
  }

  const { data: existing } = await supabaseAdmin
    .from("profiles")
    .select("kyc_status")
    .eq("id", user.id)
    .single();

  if (existing?.kyc_status === "verified") {
    return NextResponse.json({ error: "Already verified" }, { status: 400 });
  }

  await supabaseAdmin
    .from("profiles")
    .update({ kyc_status: "pending", kyc_attempted_at: new Date().toISOString() })
    .eq("id", user.id);

  // Duplicate NIN check — compare against all existing hashed NINs
  const { data: hashedProfiles } = await supabaseAdmin
    .from("profiles")
    .select("id, nin_hash")
    .not("nin_hash", "is", null)
    .neq("id", user.id);

  for (const p of hashedProfiles || []) {
    if (p.nin_hash && await bcrypt.compare(nin, p.nin_hash)) {
      await supabaseAdmin
        .from("profiles")
        .update({ kyc_status: "failed" })
        .eq("id", user.id);
      return NextResponse.json(
        { error: "This NIN is already registered to another account" },
        { status: 409 }
      );
    }
  }

  // Call Prembly NIN verification
  let ninData: Record<string, string> | null = null;

  const appId  = process.env.PREMBLY_APP_ID;
  const apiKey = process.env.PREMBLY_API_KEY;

  if (!appId || !apiKey) {
    // TODO: Remove mock once PREMBLY_APP_ID and PREMBLY_API_KEY are set in env
    console.warn("[KYC] Prembly credentials not configured — using mock response");
    const parts = full_name.trim().split(/\s+/);
    ninData = {
      firstname:  parts[0]?.toUpperCase() ?? "",
      middlename: parts.length > 2 ? parts[1].toUpperCase() : "",
      lastname:   parts[parts.length - 1]?.toUpperCase() ?? "",
      birthdate:  dob.split("-").reverse().join("-"), // YYYY-MM-DD → DD-MM-YYYY
      nin,
    };
  } else {
    let premblyData: any;
    try {
      const premblyRes = await fetch(
        "https://api.prembly.com/identitypass/verification/nin",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "app-id":       appId,
            "x-api-key":   apiKey,
          },
          body: JSON.stringify({ number: nin }),
        }
      );
      premblyData = await premblyRes.json();
    } catch {
      await supabaseAdmin
        .from("profiles")
        .update({ kyc_status: "failed" })
        .eq("id", user.id);
      return NextResponse.json(
        { error: "Verification service unavailable. Please try again." },
        { status: 503 }
      );
    }

    if (!premblyData.status || premblyData.response_code !== "00" || !premblyData.nin_data) {
      await supabaseAdmin
        .from("profiles")
        .update({ kyc_status: "failed" })
        .eq("id", user.id);
      return NextResponse.json(
        { error: premblyData.description || "NIN verification failed. Check your NIN and try again." },
        { status: 422 }
      );
    }

    ninData = premblyData.nin_data;
  }

  if (!ninData) {
    await supabaseAdmin.from("profiles").update({ kyc_status: "failed" }).eq("id", user.id);
    return NextResponse.json({ error: "Verification failed. Please try again." }, { status: 422 });
  }

  const premblyFullName = [ninData.firstname, ninData.middlename, ninData.lastname]
    .filter(Boolean).join(" ");

  if (!fuzzyNameMatch(full_name, premblyFullName)) {
    await supabaseAdmin
      .from("profiles")
      .update({ kyc_status: "failed" })
      .eq("id", user.id);
    return NextResponse.json(
      { error: "Name does not match NIN records. Enter your name exactly as registered with NIMC." },
      { status: 422 }
    );
  }

  const normalizedDob = normalizeDOB(ninData.birthdate);
  if (normalizedDob !== dob) {
    await supabaseAdmin
      .from("profiles")
      .update({ kyc_status: "failed" })
      .eq("id", user.id);
    return NextResponse.json(
      { error: "Date of birth does not match NIN records." },
      { status: 422 }
    );
  }

  // Never store raw NIN — always hash with bcrypt
  const ninHash = await bcrypt.hash(nin, 12);

  await supabaseAdmin
    .from("profiles")
    .update({
      nin_hash:        ninHash,
      verified_name:   premblyFullName,
      verified_dob:    normalizedDob,
      date_of_birth:   normalizedDob,
      kyc_status:      "verified",
      kyc_provider:    appId ? "prembly" : "mock",
      kyc_reference:   ninData.nin ?? null,
      kyc_verified_at: new Date().toISOString(),
      is_verified:     true,
    })
    .eq("id", user.id);

  await supabaseAdmin.from("notifications").insert({
    user_id:    user.id,
    title:      "Identity verified",
    message:    "Your NIN has been verified. You can now receive birthday payouts.",
    type:       "success",
    action_url: "/dashboard/profile",
  });

  await awardEngagement(user.id, "kyc_verified").catch(() => {});

  return NextResponse.json({ success: true, verified_name: premblyFullName });
}
