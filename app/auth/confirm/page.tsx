"use client";
export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";


import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";

export default function ConfirmPage() {
  const router       = useRouter();
  const searchParams = useSearchParams();
  const supabase     = createClient();

  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("");

  useEffect(() => {
    async function confirm() {
      const token_hash = searchParams.get("token_hash");
      const type       = searchParams.get("type") as "signup" | "recovery" | null;

      if (!token_hash || !type) {
        setStatus("error");
        setMessage("Invalid confirmation link. Please try signing up again.");
        return;
      }

      const { error } = await supabase.auth.verifyOtp({ token_hash, type });

      if (error) {
        setStatus("error");
        setMessage(error.message.includes("expired")
          ? "This link has expired. Please sign up again to get a new confirmation email."
          : "Confirmation failed. Please try again or contact support.");
        return;
      }

      setStatus("success");

      // Redirect after short delay
      setTimeout(() => {
        if (type === "recovery") {
          router.push("/auth/reset-password");
        } else {
          router.push("/onboarding");
        }
      }, 2000);
    }

    confirm();
  }, []);

  const goldText = {
    background: "linear-gradient(135deg,#D4A820,#F0C93A)",
    WebkitBackgroundClip: "text" as const,
    WebkitTextFillColor: "transparent" as const,
    backgroundClip: "text" as const,
  };

  return (
    <div style={{ minHeight: "100vh", background: "#050D18", display: "flex", alignItems: "center", justifyContent: "center", padding: "24px", fontFamily: "DM Sans, sans-serif" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:wght@400;500;600;700&display=swap');`}</style>

      <div style={{ width: "100%", maxWidth: 440, textAlign: "center" }}>

        {/* Logo */}
        <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 28, color: "white", marginBottom: 40 }}>
          Celer<span style={goldText}>ay</span>
        </div>

        {/* Loading */}
        {status === "loading" && (
          <div>
            <div style={{ width: 64, height: 64, borderRadius: "50%", border: "3px solid rgba(212,168,32,0.2)", borderTopColor: "#D4A820", animation: "spin 1s linear infinite", margin: "0 auto 24px" }} />
            <h2 style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 22, color: "white", marginBottom: 8 }}>
              Confirming your email…
            </h2>
            <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 14 }}>Just a second</p>
          </div>
        )}

        {/* Success */}
        {status === "success" && (
          <div>
            <div style={{ width: 72, height: 72, borderRadius: "50%", background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.3)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 24px", fontSize: 32 }}>
              ✅
            </div>
            <h2 style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 24, color: "white", marginBottom: 8 }}>
              Email confirmed!
            </h2>
            <p style={{ color: "rgba(255,255,255,0.5)", fontSize: 15, lineHeight: 1.7, marginBottom: 6 }}>
              Your account is now active. Taking you to your dashboard…
            </p>
            <p style={{ color: "#D4A820", fontSize: 13, fontWeight: 600 }}>Redirecting in 2 seconds</p>
          </div>
        )}

        {/* Error */}
        {status === "error" && (
          <div>
            <div style={{ width: 72, height: 72, borderRadius: "50%", background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 24px", fontSize: 32 }}>
              ❌
            </div>
            <h2 style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 24, color: "white", marginBottom: 12 }}>
              Confirmation failed
            </h2>
            <p style={{ color: "rgba(255,255,255,0.5)", fontSize: 14, lineHeight: 1.7, marginBottom: 28 }}>
              {message}
            </p>
            <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
              <Link href="/signup" style={{ padding: "11px 24px", borderRadius: 12, background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 14, textDecoration: "none" }}>
                Sign up again
              </Link>
              <Link href="/login" style={{ padding: "11px 24px", borderRadius: 12, background: "rgba(255,255,255,0.06)", outline: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.7)", fontFamily: "DM Sans, sans-serif", fontWeight: 600, fontSize: 14, textDecoration: "none" }}>
                Log in
              </Link>
            </div>
          </div>
        )}
      </div>

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}