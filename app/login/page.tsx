"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Spinner } from "@/components/loading/Spinner";

export default function LoginPage() {
  const router = useRouter();
  const supabase = createClient();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [showResend, setShowResend] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [resendMsg, setResendMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  async function handleLogin() {
    if (!email || !password) { setError("Please fill in all fields."); return; }
    setLoading(true);
    setError("");
    setShowResend(false);
    try {
      const { error: loginError } = await supabase.auth.signInWithPassword({ email, password });
      if (loginError) throw loginError;
      try { sessionStorage.setItem("celeray_open", "1"); } catch {}
      router.push("/dashboard");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Invalid email or password.";
      setError(message);
      if (message.toLowerCase().includes("email not confirmed")) setShowResend(true);
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    if (!email) { setResendMsg({ ok: false, text: "Enter your email address above first." }); return; }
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
      setResendMsg({ ok: true, text: "Confirmation email sent! Check your inbox and spam folder." });
      setResendCooldown(60);
      const t = setInterval(() => setResendCooldown(c => { if (c <= 1) { clearInterval(t); return 0; } return c - 1; }), 1000);
    }
  }

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg-primary, #050D18)", display: "flex", flexDirection: "column" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:wght@400;500;600;700&display=swap');`}</style>

      <nav style={{ padding: "20px 24px", display: "flex", alignItems: "center", justifyContent: "space-between",
        borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
        <Link href="/" style={{ textDecoration: "none" }}>
          <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 20, color: "white" }}>
            Celer<span style={{ background: "linear-gradient(135deg,#D4A820,#F0C93A)", WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent", backgroundClip: "text" }}>ay</span>
          </div>
        </Link>
        <div style={{ fontSize: 13, color: "rgba(255,255,255,0.4)" }}>
          No account?{" "}
          <Link href="/signup" style={{ color: "#D4A820", textDecoration: "none", fontWeight: 600 }}>Join the testnet</Link>
        </div>
      </nav>

      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: "40px 24px" }}>
        <div style={{ width: "100%", maxWidth: 440 }}>

          <div style={{ textAlign: "center", marginBottom: 36 }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>🎂</div>
            <h1 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 32, color: "white", marginBottom: 8 }}>
              Welcome back
            </h1>
            <p style={{ color: "rgba(255,255,255,0.45)", fontSize: 15, fontFamily: "'DM Sans', sans-serif" }}>
              Log in to track your $CELY, contributions, and birthday countdown.
            </p>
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
                onKeyDown={(e) => e.key === "Enter" && handleLogin()}
              />
            </div>
            <div>
              <label className="label">Password</label>
              <div style={{ position: "relative" }}>
                <input
                  className="input-field"
                  type={showPass ? "text" : "password"}
                  placeholder="Your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleLogin()}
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
            </div>
          </div>

          {error && (
            <div style={{ marginTop: 16, padding: "12px 16px", background: "rgba(239,68,68,0.1)",
              border: "1px solid rgba(239,68,68,0.2)", borderRadius: 10, fontSize: 13, color: "#FCA5A5" }}>
              {error}
            </div>
          )}

          {/* Resend confirmation — shown when login fails with "email not confirmed" */}
          {showResend && (
            <div style={{ marginTop: 12, padding: "14px 16px", background: "rgba(212,168,32,0.08)", border: "1px solid rgba(212,168,32,0.25)", borderRadius: 10 }}>
              <div style={{ fontSize: 13, color: "#F0C93A", fontWeight: 600, marginBottom: 8 }}>
                Your email isn't confirmed yet.
              </div>
              {resendMsg && (
                <div style={{ fontSize: 12, color: resendMsg.ok ? "#86EFAC" : "#FCA5A5", marginBottom: 8 }}>
                  {resendMsg.text}
                </div>
              )}
              <button
                disabled={resendLoading || resendCooldown > 0}
                onClick={handleResend}
                style={{ background: "none", border: "none", padding: 0, color: resendCooldown > 0 ? "rgba(255,255,255,0.3)" : "#D4A820", fontSize: 13, fontWeight: 600, cursor: resendLoading || resendCooldown > 0 ? "not-allowed" : "pointer", textDecoration: resendCooldown > 0 ? "none" : "underline" }}
              >
                {resendLoading ? "Sending…" : resendCooldown > 0 ? `Resend available in ${resendCooldown}s` : "Resend confirmation email →"}
              </button>
            </div>
          )}

          <button
            className="btn-gold"
            onClick={handleLogin}
            disabled={loading}
            style={{ marginTop: 24, width: "100%", justifyContent: "center", fontSize: 16, opacity: loading ? 0.7 : 1 }}
          >
            {loading ? <><Spinner size={14} color="#050D18" /> Logging in…</> : "Log In →"}
          </button>

          <div style={{ display: "flex", alignItems: "center", gap: 12, margin: "24px 0" }}>
            <div style={{ flex: 1, height: 1, background: "rgba(255,255,255,0.06)" }} />
            <span style={{ fontSize: 12, color: "rgba(255,255,255,0.25)" }}>or</span>
            <div style={{ flex: 1, height: 1, background: "rgba(255,255,255,0.06)" }} />
          </div>

          <Link href="/signup" className="btn-outline" style={{ justifyContent: "center", fontSize: 15 }}>
            Create a new account
          </Link>
        </div>
      </div>
    </div>
  );
}
