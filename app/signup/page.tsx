"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";
import {
  Eye, EyeOff, CheckCircle, Sprout,
  Star, Gem, Crown, ArrowRight, Users,
  Search, MapPin,
} from "lucide-react";
import { Spinner } from "@/components/loading/Spinner";
import KYCVerificationForm from "@/components/kyc/KYCVerificationForm";

const TIERS = [
  { id:"starter",  Icon:Sprout, label:"Starter",  color:"#1A8FBF", range:"₦1,000 – ₦4,999",  min:"₦12k/qtr" },
  { id:"standard", Icon:Star,   label:"Standard", color:"#D4A820", range:"₦5,000 – ₦9,999",  min:"₦40k/qtr", popular:true },
  { id:"premium",  Icon:Gem,    label:"Premium",  color:"#8B5CF6", range:"₦10,000 – ₦24,999", min:"₦80k/qtr" },
  { id:"elite",    Icon:Crown,  label:"Elite",    color:"#EF4444", range:"₦25,000+",           min:"₦180k/qtr" },
];

type CommunityPreview = {
  id:             string;
  name:           string;
  community_code: string;
  description:    string;
  tier:           string;
  member_count:   number;
  max_members:    number;
  banner_color:   string;
  spots_left:     number;
};

export default function SignupPage() {
  const supabase = createClient();
  const router   = useRouter();

  const [step,         setStep]         = useState(1);
  const [email,        setEmail]        = useState("");
  const [password,     setPassword]     = useState("");
  const [confirmPass,  setConfirmPass]  = useState("");
  const [fullName,     setFullName]     = useState("");
  const [username,     setUsername]     = useState("");
  const [dob,          setDob]          = useState("");
  const [phone,        setPhone]        = useState("");
  const [tier,         setTier]         = useState("standard");
  const [location,     setLocation]     = useState("");
  const [geoLoading,   setGeoLoading]   = useState(false);
  const [geoError,     setGeoError]     = useState(false);
  const [communityCode,setCommunityCode]= useState("");
  const [commPreview,  setCommPreview]  = useState<CommunityPreview | null>(null);
  const [commSearch,   setCommSearch]   = useState("");
  const [commResults,  setCommResults]  = useState<CommunityPreview[]>([]);
  const [searching,    setSearching]    = useState(false);
  const [showPass,     setShowPass]     = useState(false);
  const [loading,      setLoading]      = useState(false);
  const [error,        setError]        = useState("");
  const [resendToast,  setResendToast]  = useState(false);

  const goldText: React.CSSProperties = {
    background:"linear-gradient(135deg,#D4A820,#F0C93A)",
    WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent", backgroundClip:"text",
  };
  const INPUT: React.CSSProperties = {
    width:"100%", padding:"13px 16px",
    background:"var(--bg-input)", border:"1px solid var(--border-input)",
    borderRadius:12, fontSize:15, color:"var(--text-primary)", outline:"none",
    fontFamily:"DM Sans, sans-serif", transition:"border-color 0.2s",
  };
  const LABEL: React.CSSProperties = {
    fontSize:12, fontWeight:700, color:"var(--text-label)",
    display:"block", marginBottom:8,
    textTransform:"uppercase", letterSpacing:"0.08em",
  };

  // Geolocation + reverse geocode
  async function detectLocation() {
    if (!navigator.geolocation) { setGeoError(true); return; }
    setGeoLoading(true);
    setGeoError(false);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude: lat, longitude: lon } = pos.coords;
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`,
            { headers: { "Accept-Language": "en" } }
          );
          const json = await res.json();
          const addr = json.address || {};
          const city    = addr.city || addr.town || addr.state_district || addr.county || "";
          const country = addr.country || "";
          const formatted = [city, country].filter(Boolean).join(", ");
          setLocation(formatted);
        } catch {
          setGeoError(true);
        }
        setGeoLoading(false);
      },
      () => { setGeoError(true); setGeoLoading(false); }
    );
  }

  // Community lookup by code
  async function lookupByCode(code: string) {
    if (!code.trim()) { setCommPreview(null); return; }
    setSearching(true);
    const { data } = await supabase
      .from("sub_communities")
      .select("id, name, community_code, description, tier, member_count, max_members, banner_color")
      .ilike("community_code", code.trim())
      .eq("is_active", true)
      .single();

    if (data) {
      setCommPreview({
        ...data,
        spots_left: (data.max_members || 150) - (data.member_count || 0),
      } as CommunityPreview);
    } else {
      setCommPreview(null);
    }
    setSearching(false);
  }

  // Community search by name
  async function searchCommunities(q: string) {
    if (!q.trim()) { setCommResults([]); return; }
    setSearching(true);
    const { data } = await supabase.rpc("search_communities", { p_query: q.trim() });
    if (data) setCommResults(data as CommunityPreview[]);
    setSearching(false);
  }

  // Step 1 → 2 validation
  function goStep2() {
    setError("");
    if (!email.trim()) { setError("Email is required."); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError("Enter a valid email."); return; }
    if (password.length < 8) { setError("Password must be at least 8 characters."); return; }
    if (password !== confirmPass) { setError("Passwords do not match."); return; }
    setStep(2);
  }

  // Step 2 → 3 validation
  function goStep3() {
    setError("");
    if (!fullName.trim()) { setError("Full name is required."); return; }
    if (!dob) { setError("Date of birth is required."); return; }
    const age = (Date.now() - new Date(dob).getTime()) / (1000 * 60 * 60 * 24 * 365.25);
    if (age < 18) { setError("You must be 18 or older to join Celeray."); return; }
    setStep(3);
  }

  // Final submit
  async function handleSubmit() {
    setLoading(true);
    setError("");

    try {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/confirm`,
          data: { full_name: fullName, date_of_birth: dob, tier },
        },
      });

      if (signUpError) {
        setError(signUpError.message);
        setLoading(false);
        return;
      }

      if (data.user) {
        // Update profile
        await supabase.from("profiles").update({
          phone:    phone || null,
          username: username?.trim().replace("@","") || null,
          location: location.trim() || null,
        }).eq("id", data.user.id);

        // Join community if code provided
        if (communityCode.trim()) {
          await fetch("/api/community/join", {
            method:  "POST",
            headers: { "Content-Type":"application/json" },
            body:    JSON.stringify({ code: communityCode.trim(), user_id: data.user.id }),
          });
        }

        setStep(4);
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const stepLabels = ["Account", "Personal", "Tier & Community", "Verify Identity"];
  const TIER_COLORS: Record<string,string> = { starter:"#1A8FBF",standard:"#D4A820",premium:"#8B5CF6",elite:"#EF4444" };

  return (
    <div style={{ minHeight:"100vh", background:"var(--bg-primary, #050D18)", fontFamily:"DM Sans, sans-serif", display:"flex", flexDirection:"column" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:wght@400;500;600;700&display=swap');
        input::placeholder { color: var(--text-placeholder, rgba(255,255,255,0.25)); }
        textarea::placeholder { color: var(--text-placeholder, rgba(255,255,255,0.25)); }
        input:focus { border-color: #D4A820 !important; }
        [data-theme="light"] .signup-nav { border-bottom-color: var(--border-subtle) !important; }
        [data-theme="light"] .signup-text-muted { color: var(--text-muted) !important; }
        [data-theme="light"] .signup-text { color: var(--text-primary) !important; }
        [data-theme="light"] .signup-card { background: var(--bg-card) !important; border-color: var(--border-default) !important; }
        [data-theme="light"] .signup-divider { background: var(--border-subtle) !important; }
      `}</style>

      {/* Nav */}
      <nav style={{ padding:"20px 24px", borderBottom:"1px solid var(--border-subtle)" }}>
        <Link href="/" style={{ textDecoration:"none" }}>
          <span style={{ fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:20, color:"var(--text-primary)" }}>
            Celer<span style={goldText}>ay</span>
          </span>
        </Link>
      </nav>

      <div style={{ flex:1, display:"flex", alignItems:"flex-start", justifyContent:"center", padding:"40px 24px" }}>
        <div style={{ width:"100%", maxWidth: step === 3 || step === 4 || step === 99 ? 640 : 480 }}>

          {/* Check email step */}
          {step === 99 && (
            <div style={{ textAlign:"center" }}>
              <div style={{ fontSize:64, marginBottom:20 }}>📬</div>
              <h1 style={{ fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:28, color:"var(--text-primary)", marginBottom:12 }}>
                Check your email
              </h1>
              <p style={{ color:"var(--text-muted)", fontSize:15, lineHeight:1.8, marginBottom:8 }}>
                We sent a confirmation link to
              </p>
              <p style={{ color:"#F0C93A", fontWeight:700, fontSize:16, marginBottom:24 }}>{email}</p>
              {commPreview && (
                <div style={{ padding:"14px 18px", background:"rgba(212,168,32,0.08)", border:"1px solid rgba(212,168,32,0.2)", borderRadius:12, marginBottom:20, fontSize:13, color:"rgba(255,255,255,0.6)", lineHeight:1.7 }}>
                  🏘️ You'll be joining <strong style={{ color:"#F0C93A" }}>{commPreview.name}</strong> once your email is confirmed.
                </div>
              )}
              <p style={{ color:"var(--text-muted)", fontSize:14, lineHeight:1.7, maxWidth:380, margin:"0 auto 24px" }}>
                Click the link in the email to activate your account. Check spam if you don't see it within 2 minutes.
              </p>
              <button
                onClick={async () => {
                  await supabase.auth.resend({ type:"signup", email, options:{ emailRedirectTo:`${window.location.origin}/auth/confirm` } });
                  setResendToast(true);
                  setTimeout(() => setResendToast(false), 3000);
                }}
                style={{ background:"none", border:"none", color:"#D4A820", fontSize:14, fontWeight:600, cursor:"pointer", textDecoration:"underline" }}
              >
                Didn't receive it? Resend email
              </button>
            </div>
          )}

          {step !== 99 && (
            <>
              {/* Progress */}
              <div style={{ display:"flex", gap:6, alignItems:"center", marginBottom:36 }}>
                {[1,2,3,4].map(s => (
                  <div key={s} style={{ display:"flex", alignItems:"center", gap:6 }}>
                    <div style={{
                      width:28, height:28, borderRadius:"50%", display:"flex", alignItems:"center", justifyContent:"center",
                      background: step > s ? "linear-gradient(135deg,#D4A820,#F0C93A)" : step === s ? "rgba(212,168,32,0.15)" : "rgba(255,255,255,0.05)",
                      border: `2px solid ${step >= s ? "#D4A820" : "rgba(255,255,255,0.1)"}`,
                      fontSize:11, fontWeight:800,
                      color: step > s ? "#050D18" : step === s ? "#D4A820" : "rgba(255,255,255,0.3)",
                    }}>
                      {step > s ? <CheckCircle size={14} strokeWidth={3} /> : s}
                    </div>
                    <span style={{ fontSize:12, color: step === s ? "#D4A820" : "rgba(255,255,255,0.3)", fontWeight: step === s ? 700 : 400, display: s === 4 ? "none" : undefined }}>
                      {stepLabels[s-1]}
                    </span>
                    {s < 4 && <div style={{ width:24, height:1, background: step > s ? "#D4A820" : "rgba(255,255,255,0.1)", margin:"0 2px" }} />}
                  </div>
                ))}
              </div>

              {/* Title */}
              <div style={{ marginBottom:28 }}>
                <h1 style={{ fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:28, color:"var(--text-primary)", marginBottom:6 }}>
                  {step === 1 ? <>Create your <span style={goldText}>account</span></> :
                   step === 2 ? <>Personal <span style={goldText}>details</span></> :
                   step === 3 ? <>Choose your <span style={goldText}>tier</span></> :
                   <>Verify your <span style={goldText}>identity</span></>}
                </h1>
                <p style={{ color:"var(--text-muted)", fontSize:14 }}>
                  {step === 1 ? "Start earning $CELY from day one." :
                   step === 2 ? "Your birthday determines your payout date." :
                   step === 3 ? "Your tier sets your contribution range and community." :
                   "Verified members can receive birthday payouts. You can also skip and verify later."}
                </p>
              </div>

              {/* Error */}
              {error && (
                <div style={{ marginBottom:16, padding:"12px 16px", background:"rgba(239,68,68,0.1)", border:"1px solid rgba(239,68,68,0.25)", borderRadius:10, fontSize:13, color:"#FCA5A5" }}>
                  {error}
                </div>
              )}

              {/* ── STEP 1 ── */}
              {step === 1 && (
                <div style={{ display:"flex", flexDirection:"column", gap:16 }}>
                  <div>
                    <label style={LABEL}>Email address</label>
                    <input style={INPUT} type="email" placeholder="you@email.com" value={email} onChange={e => setEmail(e.target.value)} />
                  </div>
                  <div>
                    <label style={LABEL}>Password</label>
                    <div style={{ position:"relative" }}>
                      <input style={{ ...INPUT, paddingRight:60 }} type={showPass ? "text" : "password"} placeholder="Minimum 8 characters" value={password} onChange={e => setPassword(e.target.value)} />
                      <button onClick={() => setShowPass(s=>!s)} type="button" style={{ position:"absolute", right:14, top:"50%", transform:"translateY(-50%)", background:"none", border:"none", cursor:"pointer", color:"rgba(255,255,255,0.4)" }}>
                        {showPass ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                    {password.length > 0 && (
                      <div style={{ marginTop:8 }}>
                        <div style={{ height:4, background:"rgba(255,255,255,0.08)", borderRadius:99, overflow:"hidden" }}>
                          <div style={{ height:"100%", borderRadius:99, transition:"all 0.3s", width: password.length >= 12 ? "100%" : password.length >= 8 ? "60%" : "30%", background: password.length >= 12 ? "#22C55E" : password.length >= 8 ? "#D4A820" : "#EF4444" }} />
                        </div>
                        <p style={{ fontSize:11, marginTop:4, color: password.length >= 12 ? "#22C55E" : password.length >= 8 ? "#D4A820" : "#EF4444" }}>
                          {password.length >= 12 ? "Strong" : password.length >= 8 ? "Good" : "Too short"}
                        </p>
                      </div>
                    )}
                  </div>
                  <div>
                    <label style={LABEL}>Confirm password</label>
                    <input style={INPUT} type={showPass ? "text" : "password"} placeholder="Repeat password" value={confirmPass} onChange={e => setConfirmPass(e.target.value)} onKeyDown={e => e.key === "Enter" && goStep2()} />
                    {confirmPass.length > 0 && password !== confirmPass && (
                      <p style={{ fontSize:12, color:"#EF4444", marginTop:4 }}>Passwords do not match</p>
                    )}
                  </div>
                  <button onClick={goStep2} style={{ padding:"14px", borderRadius:12, border:"none", background:"linear-gradient(135deg,#D4A820,#F0C93A)", color:"#050D18", fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:16, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", gap:8, marginTop:4 }}>
                    Continue <ArrowRight size={18} strokeWidth={2.5} />
                  </button>
                  <p style={{ textAlign:"center", fontSize:13, color:"var(--text-disabled)" }}>
                    Already have an account? <Link href="/login" style={{ color:"#D4A820", textDecoration:"none", fontWeight:600 }}>Log in</Link>
                  </p>
                </div>
              )}

              {/* ── STEP 2 ── */}
              {step === 2 && (
                <div style={{ display:"flex", flexDirection:"column", gap:16 }}>
                  <div>
                    <label style={LABEL}>Full name <span style={{ color:"#EF4444" }}>*</span></label>
                    <input style={INPUT} type="text" placeholder="As on your government ID" value={fullName} onChange={e => setFullName(e.target.value)} />
                  </div>
                  <div>
                    <label style={LABEL}>Username</label>
                    <div style={{ position:"relative" }}>
                      <span style={{ position:"absolute", left:14, top:"50%", transform:"translateY(-50%)", color:"rgba(255,255,255,0.3)", fontSize:15 }}>@</span>
                      <input style={{ ...INPUT, paddingLeft:28 }} type="text" placeholder="your_username" value={username} onChange={e => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g,""))} />
                    </div>
                  </div>
                  <div>
                    <label style={LABEL}>Date of birth <span style={{ color:"#EF4444" }}>*</span></label>
                    <input style={INPUT} type="date" value={dob} onChange={e => setDob(e.target.value)} max={new Date(Date.now() - 18*365.25*86400000).toISOString().split("T")[0]} />
                    <p style={{ fontSize:11, color:"var(--text-disabled)", marginTop:4 }}>Must be 18+. Your birthday triggers your payout.</p>
                  </div>
                  <div>
                    <label style={LABEL}>Phone number</label>
                    <input style={INPUT} type="tel" placeholder="+234 800 000 0000" value={phone} onChange={e => setPhone(e.target.value)} />
                  </div>

                  <div>
                    <label style={LABEL}>Your location <span style={{ color:"rgba(255,255,255,0.25)", fontWeight:400, textTransform:"none", letterSpacing:0 }}>— optional</span></label>
                    <button
                      type="button"
                      onClick={detectLocation}
                      disabled={geoLoading}
                      style={{ display:"flex", alignItems:"center", gap:8, padding:"10px 14px", marginBottom:8, borderRadius:10, border:"1px solid rgba(255,255,255,0.1)", background:"rgba(255,255,255,0.04)", color:"rgba(255,255,255,0.6)", fontSize:13, fontFamily:"DM Sans, sans-serif", cursor:"pointer", width:"100%", transition:"all 0.15s" }}
                    >
                      <MapPin size={14} color={geoLoading ? "#D4A820" : "rgba(255,255,255,0.4)"} />
                      {geoLoading ? "Detecting your location…" : "Use my location"}
                    </button>
                    {geoError && (
                      <p style={{ fontSize:11, color:"rgba(255,100,100,0.8)", marginBottom:6 }}>
                        Could not detect location. Enter it manually below.
                      </p>
                    )}
                    <input
                      style={INPUT}
                      type="text"
                      placeholder="City, Country  e.g. Lagos, Nigeria"
                      value={location}
                      onChange={e => setLocation(e.target.value.slice(0, 60))}
                      maxLength={60}
                    />
                  </div>

                  <div style={{ display:"flex", gap:10, marginTop:4 }}>
                    <button onClick={() => setStep(1)} style={{ flex:1, padding:"13px", borderRadius:12, border:"none", background:"rgba(255,255,255,0.06)", outline:"1px solid rgba(255,255,255,0.1)", color:"rgba(255,255,255,0.6)", fontSize:14, fontWeight:600, cursor:"pointer" }}>
                      Back
                    </button>
                    <button onClick={goStep3} style={{ flex:2, padding:"13px", borderRadius:12, border:"none", background:"linear-gradient(135deg,#D4A820,#F0C93A)", color:"#050D18", fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:15, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", gap:8 }}>
                      Continue <ArrowRight size={16} strokeWidth={2.5} />
                    </button>
                  </div>
                </div>
              )}

              {/* ── STEP 3 ── */}
              {step === 3 && (
                <div>
                  {/* Tier selector */}
                  <div style={{ marginBottom:24 }}>
                    <label style={{ ...LABEL, fontSize:13, color:"rgba(255,255,255,0.5)", marginBottom:12 }}>Select your contribution tier</label>
                    <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(140px, 1fr))", gap:10 }}>
                      {TIERS.map(t => (
                        <button
                          key={t.id}
                          onClick={() => setTier(t.id)}
                          style={{
                            padding:"16px 12px", borderRadius:14, border:"none", cursor:"pointer",
                            background: tier === t.id ? `${t.color}18` : "rgba(255,255,255,0.03)",
                            outline: `2px solid ${tier === t.id ? t.color : "rgba(255,255,255,0.07)"}`,
                            textAlign:"center", transition:"all 0.2s", position:"relative",
                          }}
                        >
                          {t.popular && (
                            <div style={{ position:"absolute", top:-8, left:"50%", transform:"translateX(-50%)", padding:"1px 10px", borderRadius:99, background:`linear-gradient(135deg,${t.color},${t.color}CC)`, fontSize:8, fontWeight:800, color:"#050D18", textTransform:"uppercase", letterSpacing:"0.08em", whiteSpace:"nowrap" }}>Popular</div>
                          )}
                          <t.Icon size={22} color={tier === t.id ? t.color : "rgba(255,255,255,0.3)"} strokeWidth={1.8} style={{ marginBottom:8 }} />
                          <div style={{ fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:14, color: tier === t.id ? t.color : "white", marginBottom:3 }}>{t.label}</div>
                          <div style={{ fontSize:10, color:"rgba(255,255,255,0.4)", marginBottom:2 }}>{t.range}</div>
                          <div style={{ fontSize:9, color:"rgba(255,255,255,0.3)" }}>{t.min}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Community section */}
                  <div style={{ background:"var(--bg-card)", border:"1px solid var(--border-subtle)", borderRadius:16, padding:"20px", marginBottom:20 }}>
                    <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:14 }}>
                      <Users size={16} color="#1A8FBF" strokeWidth={2} />
                      <span style={{ fontSize:14, fontWeight:700, color:"var(--text-primary)" }}>Join a Community</span>
                      <span style={{ fontSize:11, padding:"1px 8px", borderRadius:99, background:"var(--bg-input)", color:"var(--text-muted)" }}>Optional</span>
                    </div>
                    <p style={{ fontSize:13, color:"var(--text-muted)", lineHeight:1.7, marginBottom:16 }}>
                      Enter a community code or search by name. If you skip this, you'll be placed in an available community after verification.
                    </p>

                    {/* Code input */}
                    <div style={{ marginBottom:14 }}>
                      <label style={LABEL}>Enter community code</label>
                      <div style={{ display:"flex", gap:8 }}>
                        <input
                          style={{ ...INPUT, flex:1, textTransform:"uppercase", fontFamily:"monospace", letterSpacing:"0.05em" }}
                          type="text"
                          placeholder="e.g. CELY-MAIN01"
                          value={communityCode}
                          onChange={e => {
                            const val = e.target.value.toUpperCase();
                            setCommunityCode(val);
                            if (val.length >= 8) lookupByCode(val);
                            else setCommPreview(null);
                          }}
                        />
                        <button
                          onClick={() => lookupByCode(communityCode)}
                          disabled={searching || !communityCode.trim()}
                          style={{ padding:"0 14px", borderRadius:12, border:"none", cursor:"pointer", background:"rgba(26,143,191,0.12)", outline:"1px solid rgba(26,143,191,0.25)", color:"#60C4E8", flexShrink:0 }}
                        >
                          {searching ? <Spinner size={16} color="#60C4E8" /> : <Search size={16} />}
                        </button>
                      </div>
                    </div>

                    {/* Code preview */}
                    {commPreview && (
                      <div style={{ padding:"14px", background:`${commPreview.banner_color || "#D4A820"}0A`, border:`1px solid ${commPreview.banner_color || "#D4A820"}33`, borderRadius:12, marginBottom:14 }}>
                        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start" }}>
                          <div>
                            <div style={{ fontSize:15, fontWeight:700, color:"white", marginBottom:3 }}>{commPreview.name}</div>
                            <div style={{ fontSize:12, color:"rgba(255,255,255,0.45)", marginBottom:6, fontFamily:"monospace" }}>{commPreview.community_code}</div>
                            {commPreview.description && (
                              <div style={{ fontSize:12, color:"rgba(255,255,255,0.4)", lineHeight:1.5 }}>{commPreview.description}</div>
                            )}
                          </div>
                          <div style={{ textAlign:"right", flexShrink:0, marginLeft:12 }}>
                            <div style={{ fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:18, color: commPreview.spots_left <= 10 ? "#F97316" : "#22C55E" }}>
                              {commPreview.spots_left}
                            </div>
                            <div style={{ fontSize:10, color:"rgba(255,255,255,0.35)" }}>spots left</div>
                          </div>
                        </div>
                        {commPreview.spots_left === 0 && (
                          <div style={{ marginTop:8, fontSize:12, color:"#FCA5A5" }}>
                            This community is full. Try a different code.
                          </div>
                        )}
                      </div>
                    )}

                    {communityCode.length >= 4 && !commPreview && !searching && (
                      <div style={{ fontSize:12, color:"var(--text-disabled)", marginBottom:14 }}>
                        No community found with that code.
                      </div>
                    )}

                    {/* Divider */}
                    <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:14 }}>
                      <div style={{ flex:1, height:1, background:"var(--border-subtle)" }} />
                      <span style={{ fontSize:12, color:"var(--text-disabled)", fontWeight:600 }}>or search by name</span>
                      <div style={{ flex:1, height:1, background:"var(--border-subtle)" }} />
                    </div>

                    {/* Name search */}
                    <div style={{ position:"relative", marginBottom: commResults.length > 0 ? 10 : 0 }}>
                      <Search size={15} color="rgba(255,255,255,0.3)" style={{ position:"absolute", left:12, top:"50%", transform:"translateY(-50%)", pointerEvents:"none" }} />
                      <input
                        style={{ ...INPUT, paddingLeft:34 }}
                        type="text"
                        placeholder="Search community name…"
                        value={commSearch}
                        onChange={e => { setCommSearch(e.target.value); searchCommunities(e.target.value); }}
                      />
                    </div>

                    {/* Search results */}
                    {commResults.length > 0 && (
                      <div style={{ display:"flex", flexDirection:"column", gap:6, maxHeight:220, overflowY:"auto" }}>
                        {commResults.map(c => (
                          <button
                            key={c.id}
                            onClick={() => { setCommunityCode(c.community_code); setCommPreview(c); setCommSearch(""); setCommResults([]); }}
                            style={{
                              display:"flex", alignItems:"center", gap:10, padding:"10px 12px",
                              background: communityCode === c.community_code ? "rgba(212,168,32,0.1)" : "rgba(255,255,255,0.03)",
                              border:`1px solid ${communityCode === c.community_code ? "rgba(212,168,32,0.3)" : "rgba(255,255,255,0.06)"}`,
                              borderRadius:10, cursor:"pointer", textAlign:"left", transition:"all 0.2s",
                            }}
                          >
                            <div style={{ flex:1, minWidth:0 }}>
                              <div style={{ fontSize:13, fontWeight:600, color:"white" }}>{c.name}</div>
                              <div style={{ fontSize:11, color:"rgba(255,255,255,0.35)", fontFamily:"monospace" }}>{c.community_code}</div>
                            </div>
                            <div style={{ textAlign:"right", flexShrink:0 }}>
                              <div style={{ fontSize:12, fontWeight:700, color: c.spots_left <= 10 ? "#F97316" : "#22C55E" }}>{c.spots_left} spots</div>
                              <div style={{ fontSize:10, color:"rgba(255,255,255,0.3)", textTransform:"capitalize" }}>{c.tier}</div>
                            </div>
                            {communityCode === c.community_code && <CheckCircle size={14} color="#22C55E" strokeWidth={2.5} />}
                          </button>
                        ))}
                      </div>
                    )}

                    {!communityCode && (
                      <p style={{ fontSize:12, color:"var(--text-disabled)", marginTop:10, lineHeight:1.6 }}>
                        💡 If you skip this, you'll be automatically placed in an available community after verifying your identity.
                      </p>
                    )}
                  </div>

                  {/* Buttons */}
                  <div style={{ display:"flex", gap:10 }}>
                    <button onClick={() => setStep(2)} style={{ flex:1, padding:"13px", borderRadius:12, border:"none", background:"rgba(255,255,255,0.06)", outline:"1px solid rgba(255,255,255,0.1)", color:"rgba(255,255,255,0.6)", fontSize:14, fontWeight:600, cursor:"pointer" }}>
                      Back
                    </button>
                    <button
                      onClick={handleSubmit}
                      disabled={loading}
                      style={{ flex:2, padding:"13px", borderRadius:12, border:"none", background:"linear-gradient(135deg,#D4A820,#F0C93A)", color:"#050D18", fontFamily:"Syne, sans-serif", fontWeight:800, fontSize:15, cursor:loading?"not-allowed":"pointer", display:"flex", alignItems:"center", justifyContent:"center", gap:8, opacity:loading?0.7:1 }}
                    >
                      {loading ? <><Spinner size={16} color="#050D18" /> Creating account…</> : <>Create Account <ArrowRight size={16} strokeWidth={2.5} /></>}
                    </button>
                  </div>

                  <p style={{ textAlign:"center", fontSize:13, color:"var(--text-disabled)", marginTop:16 }}>
                    By signing up you agree to our <a href="/terms" target="_blank" rel="noopener noreferrer" style={{ color:"#D4A820", textDecoration:"none" }}>Terms of Service</a> and <a href="/privacy" target="_blank" rel="noopener noreferrer" style={{ color:"#D4A820", textDecoration:"none" }}>Privacy Policy</a>
                  </p>
                </div>
              )}

              {/* ── STEP 4: KYC ── */}
              {step === 4 && (
                <div style={{ display:"flex", flexDirection:"column", gap:20 }}>
                  <div style={{ background:"var(--bg-card)", border:"1px solid var(--border-default)", borderRadius:16, padding:"24px" }}>
                    <KYCVerificationForm
                      onSuccess={() => setStep(99)}
                      onCancel={() => setStep(99)}
                    />
                  </div>
                  <button
                    onClick={() => setStep(99)}
                    style={{ background:"none", border:"none", color:"var(--text-muted)", fontSize:13, cursor:"pointer", textDecoration:"underline", padding:"4px 0" }}
                  >
                    Skip for now — I'll verify later
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {resendToast && (
        <div style={{ position:"fixed", bottom:28, left:"50%", transform:"translateX(-50%)", zIndex:9999, display:"flex", alignItems:"center", gap:8, background:"#1A2A1A", border:"1px solid #22C55E", borderRadius:12, padding:"10px 18px", boxShadow:"0 4px 24px rgba(0,0,0,0.5)" }}>
          <CheckCircle size={16} color="#22C55E" />
          <span style={{ fontSize:13, fontWeight:600, color:"#22C55E", fontFamily:"DM Sans, sans-serif" }}>Confirmation email resent!</span>
        </div>
      )}
    </div>
  );
}