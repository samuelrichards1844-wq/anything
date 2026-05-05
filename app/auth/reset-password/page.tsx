"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";

export default function ResetPasswordPage() {
  const router   = useRouter();
  const supabase = createClient();

  const [password,  setPassword]  = useState("");
  const [confirm,   setConfirm]   = useState("");
  const [loading,   setLoading]   = useState(false);
  const [done,      setDone]      = useState(false);
  const [error,     setError]     = useState("");
  const [showPass,  setShowPass]  = useState(false);

  async function handleReset() {
    setError("");
    if (password.length < 8) { setError("Password must be at least 8 characters."); return; }
    if (password !== confirm) { setError("Passwords do not match."); return; }

    setLoading(true);
    const { error: err } = await supabase.auth.updateUser({ password });

    if (err) {
      setError(err.message);
      setLoading(false);
      return;
    }

    setDone(true);
    setTimeout(() => router.push("/dashboard"), 2500);
  }

  const goldText = {
    background: "linear-gradient(135deg,#D4A820,#F0C93A)",
    WebkitBackgroundClip: "text" as const,
    WebkitTextFillColor: "transparent" as const,
    backgroundClip: "text" as const,
  };

  const INPUT: React.CSSProperties = {
    width: "100%", padding: "14px 16px",
    background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
    borderRadius: 12, fontSize: 15, color: "white", outline: "none",
    fontFamily: "DM Sans, sans-serif", transition: "border-color 0.2s",
  };

  return (
    <div style={{ minHeight: "100vh", background: "#050D18", display: "flex", flexDirection: "column", fontFamily: "DM Sans, sans-serif" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:wght@400;500;600;700&display=swap');`}</style>

      <nav style={{ padding: "20px 24px", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
        <Link href="/" style={{ textDecoration: "none" }}>
          <span style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 20, color: "white" }}>
            Celer<span style={goldText}>ay</span>
          </span>
        </Link>
      </nav>

      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: "40px 24px" }}>
        <div style={{ width: "100%", maxWidth: 440 }}>

          {done ? (
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: 56, marginBottom: 16 }}>✅</div>
              <h2 style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 26, color: "white", marginBottom: 8 }}>
                Password updated!
              </h2>
              <p style={{ color: "rgba(255,255,255,0.5)", fontSize: 15 }}>Taking you to your dashboard…</p>
            </div>
          ) : (
            <div>
              <div style={{ textAlign: "center", marginBottom: 36 }}>
                <div style={{ fontSize: 40, marginBottom: 12 }}>🔐</div>
                <h1 style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 28, color: "white", marginBottom: 8 }}>
                  Set new password
                </h1>
                <p style={{ color: "rgba(255,255,255,0.45)", fontSize: 15 }}>
                  Choose a strong password for your Celeray account.
                </p>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, color: "rgba(255,255,255,0.45)", display: "block", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                    New password
                  </label>
                  <div style={{ position: "relative" }}>
                    <input
                      style={{ ...INPUT, paddingRight: 60 }}
                      type={showPass ? "text" : "password"}
                      placeholder="At least 8 characters"
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                    />
                    <button onClick={() => setShowPass(s => !s)} type="button" style={{ position: "absolute", right: 14, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", color: "rgba(255,255,255,0.3)", fontSize: 13 }}>
                      {showPass ? "Hide" : "Show"}
                    </button>
                  </div>
                  {password.length > 0 && (
                    <div style={{ marginTop: 8 }}>
                      <div style={{ height: 4, background: "rgba(255,255,255,0.08)", borderRadius: 99, overflow: "hidden" }}>
                        <div style={{ height: "100%", borderRadius: 99, transition: "all 0.3s", width: password.length >= 12 ? "100%" : password.length >= 8 ? "60%" : "30%", background: password.length >= 12 ? "#22C55E" : password.length >= 8 ? "#D4A820" : "#EF4444" }} />
                      </div>
                      <p style={{ fontSize: 11, marginTop: 4, color: password.length >= 12 ? "#22C55E" : password.length >= 8 ? "#D4A820" : "#EF4444" }}>
                        {password.length >= 12 ? "Strong" : password.length >= 8 ? "Good" : "Too short"}
                      </p>
                    </div>
                  )}
                </div>

                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, color: "rgba(255,255,255,0.45)", display: "block", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                    Confirm password
                  </label>
                  <input
                    style={INPUT}
                    type={showPass ? "text" : "password"}
                    placeholder="Repeat new password"
                    value={confirm}
                    onChange={e => setConfirm(e.target.value)}
                    onKeyDown={e => e.key === "Enter" && handleReset()}
                  />
                  {confirm.length > 0 && password !== confirm && (
                    <p style={{ fontSize: 12, color: "#EF4444", marginTop: 4 }}>Passwords do not match</p>
                  )}
                </div>
              </div>

              {error && (
                <div style={{ marginTop: 16, padding: "12px 16px", background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.25)", borderRadius: 10, fontSize: 13, color: "#FCA5A5" }}>
                  {error}
                </div>
              )}

              <button
                onClick={handleReset}
                disabled={loading || password.length < 8 || password !== confirm}
                style={{
                  marginTop: 24, width: "100%", padding: "14px", borderRadius: 12, border: "none",
                  background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18",
                  fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 16,
                  cursor: loading ? "not-allowed" : "pointer",
                  opacity: loading || password.length < 8 || password !== confirm ? 0.6 : 1,
                }}
              >
                {loading ? "Updating password…" : "Set new password →"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}