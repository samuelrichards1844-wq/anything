"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const Arrow = () => <span style={{ fontSize: 18 }}>→</span>;

const STEPS = ["Account", "Personal", "Your Tier"];

const TIERS = [
  {
    id: "starter",
    name: "Starter",
    emoji: "🌱",
    range: "₦1,000 – ₦4,999",
    qtr: "₦12,000 min/qtr",
    monthly: "~₦4,000–₦12,000/mo",
    color: "#1A8FBF",
    desc: "Perfect if you're starting out. Small consistent contributions, real birthday rewards.",
  },
  {
    id: "standard",
    name: "Standard",
    emoji: "⭐",
    range: "₦5,000 – ₦9,999",
    qtr: "₦40,000 min/qtr",
    monthly: "~₦13,000–₦25,000/mo",
    color: "#D4A820",
    desc: "Our most popular tier. Meaningful contributions and significantly higher birthday payouts.",
    popular: true,
  },
  {
    id: "premium",
    name: "Premium",
    emoji: "💎",
    range: "₦10,000 – ₦24,999",
    qtr: "₦80,000 min/qtr",
    monthly: "~₦27,000–₦60,000/mo",
    color: "#8B5CF6",
    desc: "For those who want to give big and earn bigger. Premium sub-community, higher payouts.",
  },
  {
    id: "elite",
    name: "Elite",
    emoji: "👑",
    range: "₦25,000+",
    qtr: "₦180,000 min/qtr",
    monthly: "₦60,000+/mo",
    color: "#EF4444",
    desc: "The highest tier. Maximum payout potential, exclusive community, and full platform access.",
  },
];

export default function SignupPage() {
  const router = useRouter();
  const supabase = createClient();

  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Step 0 — Account
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPass, setShowPass] = useState(false);

  // Step 1 — Personal
  const [fullName, setFullName] = useState("");
  const [dob, setDob] = useState("");
  const [phone, setPhone] = useState("");
  const [username, setUsername] = useState("");

  // Step 2 — Tier
  const [tier, setTier] = useState("standard");

  const progress = ((step + 1) / STEPS.length) * 100;

  /* ── STEP 0 VALIDATION ── */
  function validateStep0() {
    if (!email || !email.includes("@")) return "Enter a valid email address.";
    if (password.length < 8) return "Password must be at least 8 characters.";
    if (password !== confirmPassword) return "Passwords do not match.";
    return "";
  }

  /* ── STEP 1 VALIDATION ── */
  function validateStep1() {
    if (!fullName.trim()) return "Enter your full name.";
    if (!dob) return "Date of birth is required.";
    const age = Math.floor((Date.now() - new Date(dob).getTime()) / 3.154e10);
    if (age < 18) return "You must be at least 18 years old to join.";
    if (!phone.trim()) return "Phone number is required.";
    return "";
  }

  function nextStep() {
    setError("");
    if (step === 0) {
      const err = validateStep0();
      if (err) { setError(err); return; }
    }
    if (step === 1) {
      const err = validateStep1();
      if (err) { setError(err); return; }
    }
    setStep((s) => s + 1);
  }

  /* ── FINAL SUBMIT ── */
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
          full_name: fullName,
          date_of_birth: dob,
          tier: tier,
        },
      },
    });

    if (signUpError) {
      setError(signUpError.message);
      setLoading(false);
      return;
    }

    if (data.user) {
      // Update profile with extra fields
      await supabase.from("profiles").update({
        phone,
        username: username || null,
        cely_balance: 500,
      }).eq("id", data.user.id);

      // Show email confirmation screen instead of redirecting
      setStep(99); // special "check email" step
    }
  } catch {
    setError("Something went wrong. Please try again.");
  } finally {
    setLoading(false);
  }
}

  return (
    <div style={{ minHeight: "100vh", background: "#050D18", display: "flex", flexDirection: "column" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:wght@400;500;600;700&display=swap');
      `}</style>

      {/* NAV */}
      <nav style={{ padding: "20px 24px", display: "flex", alignItems: "center", justifyContent: "space-between",
        borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
        <Link href="/" style={{ textDecoration: "none" }}>
          <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 20, color: "white" }}>
            Celer<span style={{ background: "linear-gradient(135deg,#D4A820,#F0C93A)", WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent", backgroundClip: "text" }}>ay</span>
          </div>
        </Link>
        <div style={{ fontSize: 13, color: "rgba(255,255,255,0.4)" }}>
          Already have an account?{" "}
          <Link href="/login" style={{ color: "#D4A820", textDecoration: "none", fontWeight: 600 }}>Log in</Link>
        </div>
      </nav>

      {/* PROGRESS BAR */}
      <div style={{ height: 3, background: "rgba(255,255,255,0.06)" }}>
        <div style={{ height: "100%", width: `${progress}%`, background: "linear-gradient(90deg,#D4A820,#F0C93A)",
          transition: "width 0.4s ease" }} />
      </div>

      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: "40px 24px" }}>
        <div style={{ width: "100%", maxWidth: step === 2 ? 860 : 480 }}>

          {/* STEP INDICATORS */}
          <div style={{ display: "flex", justifyContent: "center", gap: 8, marginBottom: 40 }}>
            {STEPS.map((s, i) => (
              <div key={s} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div style={{
                  width: 32, height: 32, borderRadius: "50%", display: "flex", alignItems: "center",
                  justifyContent: "center", fontSize: 13, fontWeight: 700, fontFamily: "'Syne', sans-serif",
                  background: i < step ? "#22C55E" : i === step
                    ? "linear-gradient(135deg,#D4A820,#F0C93A)" : "rgba(255,255,255,0.06)",
                  color: i <= step ? "#050D18" : "rgba(255,255,255,0.3)",
                  border: i > step ? "1px solid rgba(255,255,255,0.1)" : "none",
                  transition: "all 0.3s",
                }}>
                  {i < step ? "✓" : i + 1}
                </div>
                <span style={{ fontSize: 12, fontWeight: 600, color: i === step ? "white" : "rgba(255,255,255,0.3)",
                  display: i === 0 || i === STEPS.length - 1 || i === step ? "inline" : "none",
                  fontFamily: "'DM Sans', sans-serif" }}>
                  {s}
                </span>
                {i < STEPS.length - 1 && (
                  <div style={{ width: 32, height: 1, background: i < step ? "#22C55E" : "rgba(255,255,255,0.1)", transition: "all 0.3s" }} />
                )}
              </div>
            ))}
          </div>

          {/* ── STEP 0: ACCOUNT ── */}
          {step === 0 && (
            <div>
              <div style={{ textAlign: "center", marginBottom: 36 }}>
                <h1 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 32, color: "white", marginBottom: 8 }}>
                  Create your account
                </h1>
                <p style={{ color: "rgba(255,255,255,0.45)", fontSize: 15, fontFamily: "'DM Sans', sans-serif" }}>
                  Join the testnet. Start earning $CELY today.
                </p>
              </div>

              {/* Early adopter notice */}
              <div style={{ background: "rgba(212,168,32,0.08)", border: "1px solid rgba(212,168,32,0.2)",
                borderRadius: 12, padding: "14px 18px", marginBottom: 28, display: "flex", alignItems: "center", gap: 12 }}>
                <div style={{ fontSize: 20 }}>⭐</div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "#F0C93A", marginBottom: 2 }}>
                    Early Adopter spots available
                  </div>
                  <div style={{ fontSize: 12, color: "rgba(255,255,255,0.45)", fontFamily: "'DM Sans', sans-serif" }}>
                    First 5,000 verified users get a permanent 1.5× $CELY earning multiplier
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <div>
                  <label className="label">Email address</label>
                  <input
                    className="input-field"
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && nextStep()}
                  />
                </div>
                <div>
                  <label className="label">Password</label>
                  <div style={{ position: "relative" }}>
                    <input
                      className="input-field"
                      type={showPass ? "text" : "password"}
                      placeholder="At least 8 characters"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      style={{ paddingRight: 52 }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass(!showPass)}
                      style={{ position: "absolute", right: 16, top: "50%", transform: "translateY(-50%)",
                        background: "none", border: "none", cursor: "pointer", color: "rgba(255,255,255,0.3)",
                        fontSize: 13, fontFamily: "'DM Sans', sans-serif" }}>
                      {showPass ? "Hide" : "Show"}
                    </button>
                  </div>
                  {/* Password strength */}
                  {password && (
                    <div style={{ marginTop: 8 }}>
                      <div className="progress-bar" style={{ height: 4 }}>
                        <div className="progress-fill" style={{
                          width: password.length >= 12 ? "100%" : password.length >= 8 ? "60%" : "30%",
                          background: password.length >= 12 ? "#22C55E" : password.length >= 8 ? "#D4A820" : "#EF4444",
                        }} />
                      </div>
                      <div style={{ fontSize: 11, color: password.length >= 12 ? "#22C55E" : password.length >= 8 ? "#D4A820" : "#EF4444",
                        marginTop: 4, fontFamily: "'DM Sans', sans-serif" }}>
                        {password.length >= 12 ? "Strong password" : password.length >= 8 ? "Good password" : "Weak — add more characters"}
                      </div>
                    </div>
                  )}
                </div>
                <div>
                  <label className="label">Confirm password</label>
                  <input
                    className="input-field"
                    type={showPass ? "text" : "password"}
                    placeholder="Repeat your password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && nextStep()}
                  />
                  {confirmPassword && password !== confirmPassword && (
                    <div style={{ fontSize: 12, color: "#EF4444", marginTop: 4, fontFamily: "'DM Sans', sans-serif" }}>
                      Passwords don't match
                    </div>
                  )}
                </div>
              </div>

              {error && (
                <div style={{ marginTop: 16, padding: "12px 16px", background: "rgba(239,68,68,0.1)",
                  border: "1px solid rgba(239,68,68,0.2)", borderRadius: 10, fontSize: 13,
                  color: "#FCA5A5", fontFamily: "'DM Sans', sans-serif" }}>
                  {error}
                </div>
              )}

              <button className="btn-gold" onClick={nextStep} style={{ marginTop: 24, width: "100%", justifyContent: "center", fontSize: 16 }}>
                Continue <Arrow />
              </button>

              <p style={{ textAlign: "center", fontSize: 12, color: "rgba(255,255,255,0.25)", marginTop: 20,
                lineHeight: 1.6, fontFamily: "'DM Sans', sans-serif" }}>
                By creating an account you agree to our Terms of Service and Privacy Policy.
                $CELY is a utility token, not an investment product.
              </p>
            </div>
          )}

          {/* ── STEP 1: PERSONAL DETAILS ── */}
          {step === 1 && (
            <div>
              <div style={{ textAlign: "center", marginBottom: 36 }}>
                <h1 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 32, color: "white", marginBottom: 8 }}>
                  Personal details
                </h1>
                <p style={{ color: "rgba(255,255,255,0.45)", fontSize: 15, fontFamily: "'DM Sans', sans-serif" }}>
                  Your date of birth determines your birthday payout date. It must match your ID.
                </p>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <div>
                  <label className="label">Full legal name</label>
                  <input
                    className="input-field"
                    type="text"
                    placeholder="As it appears on your ID"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>

                <div>
                  <label className="label">Username (optional)</label>
                  <div style={{ position: "relative" }}>
                    <span style={{ position: "absolute", left: 16, top: "50%", transform: "translateY(-50%)",
                      color: "rgba(255,255,255,0.3)", fontSize: 15 }}>@</span>
                    <input
                      className="input-field"
                      type="text"
                      placeholder="your_username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s/g, "_"))}
                      style={{ paddingLeft: 34 }}
                    />
                  </div>
                </div>

                <div>
                  <label className="label">Date of birth</label>
                  <input
                    className="input-field"
                    type="date"
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    max={new Date(Date.now() - 18 * 3.154e10).toISOString().split("T")[0]}
                    style={{ colorScheme: "dark" }}
                  />
                  <p style={{ fontSize: 11, color: "rgba(255,255,255,0.3)", marginTop: 6, fontFamily: "'DM Sans', sans-serif" }}>
                    This is your birthday payout date. Must be verifiable with a government ID or BVN.
                  </p>
                </div>

                <div>
                  <label className="label">Phone number</label>
                  <input
                    className="input-field"
                    type="tel"
                    placeholder="+234 800 000 0000"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
              </div>

              {/* DOB info callout */}
              <div style={{ marginTop: 20, background: "rgba(26,143,191,0.08)", border: "1px solid rgba(26,143,191,0.2)",
                borderRadius: 12, padding: "14px 18px" }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#60C4E8", marginBottom: 4 }}>
                  🔐 Why we need this
                </div>
                <p style={{ fontSize: 12, color: "rgba(255,255,255,0.45)", lineHeight: 1.7, fontFamily: "'DM Sans', sans-serif" }}>
                  Your verified DOB is the trigger for your birthday payout. We cross-reference it with your BVN or government ID during verification. One account per identity — no exceptions.
                </p>
              </div>

              {error && (
                <div style={{ marginTop: 16, padding: "12px 16px", background: "rgba(239,68,68,0.1)",
                  border: "1px solid rgba(239,68,68,0.2)", borderRadius: 10, fontSize: 13, color: "#FCA5A5" }}>
                  {error}
                </div>
              )}

              <div style={{ display: "flex", gap: 12, marginTop: 24 }}>
                <button className="btn-outline" onClick={() => setStep(0)} style={{ flex: 1, justifyContent: "center" }}>
                  ← Back
                </button>
                <button className="btn-gold" onClick={nextStep} style={{ flex: 2, justifyContent: "center", fontSize: 16 }}>
                  Continue <Arrow />
                </button>
              </div>
            </div>
          )}

          {/* ── STEP 2: TIER SELECTION ── */}
          {step === 2 && (
            <div>
              <div style={{ textAlign: "center", marginBottom: 36 }}>
                <h1 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 32, color: "white", marginBottom: 8 }}>
                  Choose your tier
                </h1>
                <p style={{ color: "rgba(255,255,255,0.45)", fontSize: 15, fontFamily: "'DM Sans', sans-serif" }}>
                  Your tier sets your contribution range, your sub-community, and your potential birthday payout.
                </p>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14, marginBottom: 24 }}>
                {TIERS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTier(t.id)}
                    style={{
                      background: tier === t.id ? `${t.color}14` : "rgba(255,255,255,0.03)",
                      border: `2px solid ${tier === t.id ? t.color : "rgba(255,255,255,0.08)"}`,
                      borderRadius: 16, padding: "22px 18px", cursor: "pointer", textAlign: "left",
                      transition: "all 0.2s", position: "relative",
                      transform: tier === t.id ? "translateY(-2px)" : "none",
                      boxShadow: tier === t.id ? `0 8px 24px ${t.color}22` : "none",
                    }}
                  >
                    {t.popular && (
                      <div style={{ position: "absolute", top: -10, left: "50%", transform: "translateX(-50%)",
                        background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18",
                        fontSize: 9, fontWeight: 800, letterSpacing: "0.1em", textTransform: "uppercase",
                        padding: "3px 12px", borderRadius: 99, whiteSpace: "nowrap" }}>
                        Most Popular
                      </div>
                    )}
                    <div style={{ fontSize: 28, marginBottom: 10 }}>{t.emoji}</div>
                    <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 17,
                      color: tier === t.id ? t.color : "white", marginBottom: 4 }}>
                      {t.name}
                    </div>
                    <div style={{ fontSize: 13, color: "rgba(255,255,255,0.7)", fontWeight: 600, marginBottom: 2 }}>
                      {t.range}
                    </div>
                    <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", marginBottom: 12 }}>
                      per birthday
                    </div>
                    <div style={{ height: 1, background: "rgba(255,255,255,0.06)", marginBottom: 12 }} />
                    <div style={{ fontSize: 12, color: "rgba(255,255,255,0.5)", lineHeight: 1.6, fontFamily: "'DM Sans', sans-serif" }}>
                      {t.desc}
                    </div>
                    <div style={{ marginTop: 12, fontSize: 11, color: tier === t.id ? t.color : "rgba(255,255,255,0.25)",
                      fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                      {t.monthly}
                    </div>
                    {tier === t.id && (
                      <div style={{ position: "absolute", top: 14, right: 14, width: 20, height: 20,
                        borderRadius: "50%", background: t.color, display: "flex", alignItems: "center",
                        justifyContent: "center", fontSize: 11, color: "#050D18", fontWeight: 800 }}>
                        ✓
                      </div>
                    )}
                  </button>
                ))}
              </div>

              {/* Selected tier summary */}
              {tier && (
                <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)",
                  borderRadius: 12, padding: "18px 20px", marginBottom: 20 }}>
                  <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)", textTransform: "uppercase",
                    letterSpacing: "0.08em", marginBottom: 12, fontWeight: 700 }}>
                    Your {TIERS.find(t2 => t2.id === tier)?.name} tier commitment
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
                    {[
                      { label: "Per birthday", val: TIERS.find(t2 => t2.id === tier)?.range || "" },
                      { label: "Min quarterly", val: TIERS.find(t2 => t2.id === tier)?.qtr || "" },
                      { label: "Sub-community", val: "25–30 members" },
                    ].map(s => (
                      <div key={s.label} style={{ textAlign: "center" }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: "white", marginBottom: 2 }}>{s.val}</div>
                        <div style={{ fontSize: 11, color: "rgba(255,255,255,0.3)" }}>{s.label}</div>
                      </div>
                    ))}
                  </div>
                  <div style={{ marginTop: 12, fontSize: 12, color: "rgba(255,255,255,0.35)", lineHeight: 1.6 }}>
                    You can change your tier after your first full quarter. A 4% reserve is withheld from every contribution to protect your community against defaults.
                  </div>
                </div>
              )}

              {error && (
                <div style={{ marginBottom: 16, padding: "12px 16px", background: "rgba(239,68,68,0.1)",
                  border: "1px solid rgba(239,68,68,0.2)", borderRadius: 10, fontSize: 13, color: "#FCA5A5" }}>
                  {error}
                </div>
              )}

              <div style={{ display: "flex", gap: 12 }}>
                <button className="btn-outline" onClick={() => setStep(1)} style={{ flex: 1, justifyContent: "center" }}>
                  ← Back
                </button>
                <button
                  className="btn-gold"
                  onClick={handleSubmit}
                  disabled={loading}
                  style={{ flex: 2, justifyContent: "center", fontSize: 16, opacity: loading ? 0.7 : 1 }}
                >
                  {loading ? "Creating account…" : "Create Account →"}
                </button>
              </div>
            </div>
          )}

        </div>
      </div>
      {/* ── STEP 99: CHECK EMAIL ── */}
{step === 99 && (
  <div style={{ textAlign: "center" }}>
    <div style={{ fontSize: 64, marginBottom: 20 }}>📬</div>
    <h1 style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 28, color: "white", marginBottom: 12 }}>
      Check your email
    </h1>
    <p style={{ color: "rgba(255,255,255,0.5)", fontSize: 15, lineHeight: 1.8, maxWidth: 380, margin: "0 auto 8px" }}>
      We sent a confirmation link to
    </p>
    <p style={{ color: "#F0C93A", fontWeight: 700, fontSize: 16, marginBottom: 24 }}>
      {email}
    </p>
    <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 14, lineHeight: 1.7, maxWidth: 380, margin: "0 auto 32px" }}>
      Click the link in the email to activate your account. Check your spam folder if you don't see it within 2 minutes.
    </p>
    <div style={{ padding: "16px 20px", background: "rgba(212,168,32,0.06)", border: "1px solid rgba(212,168,32,0.15)", borderRadius: 12, marginBottom: 24, fontSize: 13, color: "rgba(255,255,255,0.5)", lineHeight: 1.7 }}>
      You're joining as a <span style={{ color: "#F0C93A", fontWeight: 700, textTransform: "capitalize" }}>{tier}</span> tier member with an initial <span style={{ color: "#F0C93A", fontWeight: 700 }}>500 $CELY</span> bonus waiting in your account.
    </div>
    <button
      onClick={async () => {
        await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: `${window.location.origin}/auth/confirm` } });
        alert("Confirmation email resent!");
      }}
      style={{ background: "none", border: "none", color: "#D4A820", fontSize: 14, fontWeight: 600, cursor: "pointer", textDecoration: "underline" }}
    >
      Didn't receive it? Resend email
    </button>
  </div>
)}
    </div>
  );
}