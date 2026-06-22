"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";
import {
  Eye, EyeOff, CheckCircle, ArrowRight, MapPin,
} from "lucide-react";
import { Spinner } from "@/components/loading/Spinner";
import KYCVerificationForm from "@/components/kyc/KYCVerificationForm";

export default function SignupPage() {
  const supabase = createClient();

  const [step,          setStep]          = useState(1);
  const [email,         setEmail]         = useState("");
  const [password,      setPassword]      = useState("");
  const [confirmPass,   setConfirmPass]   = useState("");
  const [fullName,      setFullName]      = useState("");
  const [username,      setUsername]      = useState("");
  const [phone,       setPhone]       = useState("");
  const [dob,         setDob]         = useState("");
  const [location,    setLocation]    = useState("");
  const [geoLoading,  setGeoLoading]  = useState(false);
  const [geoError,    setGeoError]    = useState(false);
  const [showPass,    setShowPass]    = useState(false);
  const [loading,        setLoading]        = useState(false);
  const [error,          setError]          = useState("");
  const [resendLoading,  setResendLoading]  = useState(false);
  const [resendMsg,      setResendMsg]      = useState<{ ok: boolean; text: string } | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  const goldText: React.CSSProperties = {
    background: "linear-gradient(135deg,#D4A820,#F0C93A)",
    WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text",
  };
  const INPUT: React.CSSProperties = {
    width: "100%", padding: "13px 16px",
    background: "var(--bg-input)", border: "1px solid var(--border-input)",
    borderRadius: 12, fontSize: 15, color: "var(--text-primary)", outline: "none",
    fontFamily: "DM Sans, sans-serif", transition: "border-color 0.2s",
  };
  const LABEL: React.CSSProperties = {
    fontSize: 12, fontWeight: 700, color: "var(--text-label)",
    display: "block", marginBottom: 8,
    textTransform: "uppercase", letterSpacing: "0.08em",
  };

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
          setLocation([city, country].filter(Boolean).join(", "));
        } catch {
          setGeoError(true);
        }
        setGeoLoading(false);
      },
      () => { setGeoError(true); setGeoLoading(false); }
    );
  }

  function goStep2() {
    setError("");
    if (!email.trim()) { setError("Email is required."); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError("Enter a valid email."); return; }
    if (password.length < 8) { setError("Password must be at least 8 characters."); return; }
    if (password !== confirmPass) { setError("Passwords do not match."); return; }
    setStep(2);
  }

  async function goSubmit() {
    setError("");
    if (!fullName.trim()) { setError("Full name is required."); return; }
    if (!username.trim()) { setError("Username is required."); return; }
    if (!dob.trim()) { setError("Date of birth is required."); return; }
    if (!location.trim()) { setError("Location is required."); return; }
    await handleSubmit();
  }

  async function handleSubmit() {
    setLoading(true);
    setError("");
    try {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/confirm`,
          data: {
            full_name:     fullName,
            username:      username.trim().replace("@", "") || null,
            phone:         phone.trim() || null,
            location:      location.trim() || null,
            date_of_birth: dob.trim() || null,
          },
        },
      });

      if (signUpError) { setError(signUpError.message); setLoading(false); return; }

      if (data.user) {
        setStep(3);
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const stepLabels = ["Account", "Personal", "Verify Identity"];

  const backBtn: React.CSSProperties = {
    flex: 1, padding: "13px", borderRadius: 12, border: "none",
    background: "var(--bg-card-hover)", outline: "1px solid var(--border-default)",
    color: "var(--text-secondary)", fontSize: 14, fontWeight: 600, cursor: "pointer",
  };

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg-primary)", fontFamily: "DM Sans, sans-serif", display: "flex", flexDirection: "column" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:wght@400;500;600;700&display=swap');
        input::placeholder { color: var(--text-placeholder, rgba(128,128,128,0.5)); }
        textarea::placeholder { color: var(--text-placeholder, rgba(128,128,128,0.5)); }
        input:focus { border-color: #D4A820 !important; }
      `}</style>

      {/* Nav */}
      <nav style={{ padding: "20px 24px", borderBottom: "1px solid var(--border-subtle)" }}>
        <Link href="/" style={{ textDecoration: "none" }}>
          <span style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 20, color: "var(--text-primary)" }}>
            Celer<span style={goldText}>ay</span>
          </span>
        </Link>
      </nav>

      <div style={{ flex: 1, display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "40px 24px" }}>
        <div style={{ width: "100%", maxWidth: step === 3 || step === 99 ? 640 : 480 }}>

          {/* ── STEP 99: Check email ── */}
          {step === 99 && (
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: 64, marginBottom: 20 }}>📬</div>
              <h1 style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 28, color: "var(--text-primary)", marginBottom: 12 }}>
                Check your email
              </h1>
              <p style={{ color: "var(--text-muted)", fontSize: 15, lineHeight: 1.8, marginBottom: 8 }}>
                We sent a confirmation link to
              </p>
              <p style={{ color: "#F0C93A", fontWeight: 700, fontSize: 16, marginBottom: 24 }}>{email}</p>
              <p style={{ color: "var(--text-muted)", fontSize: 14, lineHeight: 1.7, maxWidth: 380, margin: "0 auto 24px" }}>
                Click the link in the email to activate your account. Check spam if you don't see it within 2 minutes.
              </p>
              {resendMsg && (
                <div style={{ marginBottom: 12, fontSize: 13, fontWeight: 600, color: resendMsg.ok ? "#22C55E" : "#FCA5A5" }}>
                  {resendMsg.text}
                </div>
              )}
              <button
                disabled={resendLoading || resendCooldown > 0}
                onClick={async () => {
                  setResendLoading(true);
                  setResendMsg(null);
                  const { error: resendErr } = await supabase.auth.resend({
                    type: "signup", email,
                    options: { emailRedirectTo: `${window.location.origin}/auth/confirm` },
                  });
                  setResendLoading(false);
                  if (resendErr) {
                    setResendMsg({ ok: false, text: resendErr.message || "Failed to resend. Please try again." });
                  } else {
                    setResendMsg({ ok: true, text: "Confirmation email sent! Check your inbox." });
                    setResendCooldown(60);
                    const t = setInterval(() => setResendCooldown(c => { if (c <= 1) { clearInterval(t); return 0; } return c - 1; }), 1000);
                  }
                }}
                style={{ background: "none", border: "none", color: resendCooldown > 0 ? "var(--text-disabled)" : "#D4A820", fontSize: 14, fontWeight: 600, cursor: resendLoading || resendCooldown > 0 ? "not-allowed" : "pointer", textDecoration: resendCooldown > 0 ? "none" : "underline" }}
              >
                {resendLoading ? "Sending…" : resendCooldown > 0 ? `Resend available in ${resendCooldown}s` : "Didn't receive it? Resend email"}
              </button>
            </div>
          )}

          {step !== 99 && (
            <>
              {/* Progress stepper */}
              <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 36 }}>
                {[1, 2, 3].map(s => (
                  <div key={s} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <div style={{
                      width: 28, height: 28, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center",
                      background: step > s ? "linear-gradient(135deg,#D4A820,#F0C93A)" : step === s ? "rgba(212,168,32,0.15)" : "var(--bg-card)",
                      border: `2px solid ${step >= s ? "#D4A820" : "var(--border-default)"}`,
                      fontSize: 11, fontWeight: 800,
                      color: step > s ? "#050D18" : step === s ? "#D4A820" : "var(--text-muted)",
                    }}>
                      {step > s ? <CheckCircle size={14} strokeWidth={3} /> : s}
                    </div>
                    <span style={{ fontSize: 12, color: step === s ? "#D4A820" : "var(--text-muted)", fontWeight: step === s ? 700 : 400, display: s === 3 ? "none" : undefined }}>
                      {stepLabels[s - 1]}
                    </span>
                    {s < 3 && <div style={{ width: 24, height: 1, background: step > s ? "#D4A820" : "var(--border-default)", margin: "0 2px" }} />}
                  </div>
                ))}
              </div>

              {/* Title */}
              <div style={{ marginBottom: 28 }}>
                <h1 style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 28, color: "var(--text-primary)", marginBottom: 6 }}>
                  {step === 1 ? <>Create your <span style={goldText}>account</span></> :
                   step === 2 ? <>Personal <span style={goldText}>details</span></> :
                               <>Verify your <span style={goldText}>identity</span></>}
                </h1>
                <p style={{ color: "var(--text-muted)", fontSize: 14 }}>
                  {step === 1 ? "Start earning $CELY from day one." :
                   step === 2 ? "Your birthday determines your payout date." :
                               "Verified members can receive birthday payouts. You can also skip and verify later."}
                </p>
              </div>

              {/* Error */}
              {error && (
                <div style={{ marginBottom: 16, padding: "12px 16px", background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.25)", borderRadius: 10, fontSize: 13, color: "#FCA5A5" }}>
                  {error}
                </div>
              )}

              {/* ── STEP 1 ── */}
              {step === 1 && (
                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                  <div>
                    <label style={LABEL}>Email address</label>
                    <input style={INPUT} type="email" placeholder="you@email.com" value={email} onChange={e => setEmail(e.target.value)} />
                  </div>
                  <div>
                    <label style={LABEL}>Password</label>
                    <div style={{ position: "relative" }}>
                      <input style={{ ...INPUT, paddingRight: 60 }} type={showPass ? "text" : "password"} placeholder="Minimum 8 characters" value={password} onChange={e => setPassword(e.target.value)} />
                      <button onClick={() => setShowPass(s => !s)} type="button" style={{ position: "absolute", right: 14, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", color: "var(--icon-muted)" }}>
                        {showPass ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                    {password.length > 0 && (
                      <div style={{ marginTop: 8 }}>
                        <div style={{ height: 4, background: "var(--border-strong)", borderRadius: 99, overflow: "hidden" }}>
                          <div style={{ height: "100%", borderRadius: 99, transition: "all 0.3s", width: password.length >= 12 ? "100%" : password.length >= 8 ? "60%" : "30%", background: password.length >= 12 ? "#22C55E" : password.length >= 8 ? "#D4A820" : "#EF4444" }} />
                        </div>
                        <p style={{ fontSize: 11, marginTop: 4, color: password.length >= 12 ? "#22C55E" : password.length >= 8 ? "#D4A820" : "#EF4444" }}>
                          {password.length >= 12 ? "Strong" : password.length >= 8 ? "Good" : "Too short"}
                        </p>
                      </div>
                    )}
                  </div>
                  <div>
                    <label style={LABEL}>Confirm password</label>
                    <input style={INPUT} type={showPass ? "text" : "password"} placeholder="Repeat password" value={confirmPass} onChange={e => setConfirmPass(e.target.value)} onKeyDown={e => e.key === "Enter" && goStep2()} />
                    {confirmPass.length > 0 && password !== confirmPass && (
                      <p style={{ fontSize: 12, color: "#EF4444", marginTop: 4 }}>Passwords do not match</p>
                    )}
                  </div>
                  <button onClick={goStep2} style={{ padding: "14px", borderRadius: 12, border: "none", background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 16, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 4 }}>
                    Continue <ArrowRight size={18} strokeWidth={2.5} />
                  </button>
                  <p style={{ textAlign: "center", fontSize: 13, color: "var(--text-disabled)" }}>
                    Already have an account? <Link href="/login" style={{ color: "#D4A820", textDecoration: "none", fontWeight: 600 }}>Log in</Link>
                  </p>
                </div>
              )}

              {/* ── STEP 2 ── */}
              {step === 2 && (
                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                  <div>
                    <label style={LABEL}>Full name <span style={{ color: "#EF4444" }}>*</span></label>
                    <input style={INPUT} type="text" placeholder="As on your government ID" value={fullName} onChange={e => setFullName(e.target.value)} />
                  </div>
                  <div>
                    <label style={LABEL}>Username <span style={{ color: "#EF4444" }}>*</span></label>
                    <div style={{ position: "relative" }}>
                      <span style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", fontSize: 15 }}>@</span>
                      <input style={{ ...INPUT, paddingLeft: 28 }} type="text" placeholder="your_username" value={username} onChange={e => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))} />
                    </div>
                  </div>
                  <div>
                    <label style={LABEL}>Phone number</label>
                    <input style={INPUT} type="tel" placeholder="+234 800 000 0000" value={phone} onChange={e => setPhone(e.target.value)} />
                  </div>
                  <div>
                    <label style={LABEL}>Date of birth <span style={{ color: "#EF4444" }}>*</span></label>
                    <input style={INPUT} type="date" value={dob} onChange={e => setDob(e.target.value)}
                      max={new Date(Date.now() - 18 * 365.25 * 86400000).toISOString().slice(0, 10)} />
                    <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 6 }}>
                      Your birthday determines when your community sends you contributions.
                    </div>
                  </div>
                  <div>
                    <label style={LABEL}>Your location <span style={{ color: "#EF4444" }}>*</span></label>
                    <button
                      type="button"
                      onClick={detectLocation}
                      disabled={geoLoading}
                      style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 14px", marginBottom: 8, borderRadius: 10, border: "1px solid var(--border-default)", background: "var(--bg-card)", color: "var(--text-secondary)", fontSize: 13, fontFamily: "DM Sans, sans-serif", cursor: "pointer", width: "100%", transition: "all 0.15s" }}
                    >
                      <MapPin size={14} color={geoLoading ? "#D4A820" : "var(--icon-muted)"} />
                      {geoLoading ? "Detecting your location…" : "Use my location"}
                    </button>
                    {geoError && (
                      <p style={{ fontSize: 11, color: "#EF4444", marginBottom: 6 }}>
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
                  <div style={{ display: "flex", gap: 10, marginTop: 4 }}>
                    <button onClick={() => setStep(1)} style={backBtn}>Back</button>
                    <button onClick={goSubmit} disabled={loading} style={{ flex: 2, padding: "13px", borderRadius: 12, border: "none", background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 15, cursor: loading ? "not-allowed" : "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, opacity: loading ? 0.7 : 1 }}>
                      {loading ? <><Spinner size={16} color="#050D18" /> Creating account…</> : <>Create Account <ArrowRight size={16} strokeWidth={2.5} /></>}
                    </button>
                  </div>
                </div>
              )}

              {/* ── STEP 3: KYC ── */}
              {step === 3 && (
                <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                  <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 16, padding: "24px" }}>
                    <KYCVerificationForm
                      onSuccess={() => setStep(99)}
                      onCancel={() => setStep(99)}
                    />
                  </div>
                  <button
                    onClick={() => setStep(99)}
                    style={{ background: "none", border: "none", color: "var(--text-muted)", fontSize: 13, cursor: "pointer", textDecoration: "underline", padding: "4px 0" }}
                  >
                    Skip for now — I'll verify later
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

    </div>
  );
}
