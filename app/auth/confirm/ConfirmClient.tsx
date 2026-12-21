"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";
import { Spinner } from "@/components/loading/Spinner";

export default function ConfirmClient() {
  const router       = useRouter();
  const searchParams = useSearchParams();
  const supabase     = createClient();

  const [status,  setStatus]  = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("");

  useEffect(() => {
    async function confirm() {
      const token_hash = searchParams.get("token_hash");
      const type       = searchParams.get("type") as "signup" | "recovery" | null;
      const code       = searchParams.get("code");

      // Case 1: token_hash flow (email template uses {{ .TokenHash }})
      if (token_hash && type) {
        const { error } = await supabase.auth.verifyOtp({ token_hash, type });
        if (error) {
          setStatus("error");
          setMessage(
            error.message.includes("expired")
              ? "This link has expired. Please sign up again to get a new confirmation email."
              : "Confirmation failed. Please try again or contact support."
          );
          return;
        }
        setStatus("success");
        setTimeout(() => router.push(type === "recovery" ? "/auth/reset-password" : "/dashboard"), 2000);
        return;
      }

      // Case 2: PKCE code exchange (default Supabase redirect via supabase.co/auth/v1/verify)
      // @supabase/ssr's detectSessionInUrl may auto-exchange the code before this runs.
      // If that race completes first, exchangeCodeForSession returns "invalid_grant" but the
      // session is already set — so fall through to the session check on failure.
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) {
          const { data: { session } } = await supabase.auth.getSession();
          if (session) {
            setStatus("success");
            setTimeout(() => router.push("/dashboard"), 2000);
            return;
          }
          setStatus("error");
          setMessage(
            error.message.includes("expired")
              ? "This link has expired. Please sign up again to get a new confirmation email."
              : "Confirmation failed. Please try again or contact support."
          );
          return;
        }
        setStatus("success");
        setTimeout(() => router.push("/dashboard"), 2000);
        return;
      }

      // Case 3: implicit flow — access_token in URL hash fragment
      const hash = typeof window !== "undefined" ? window.location.hash : "";
      if (hash) {
        const params       = new URLSearchParams(hash.substring(1));
        const access_token  = params.get("access_token");
        const refresh_token = params.get("refresh_token") || "";
        const hashType      = params.get("type");
        if (access_token) {
          const { error } = await supabase.auth.setSession({ access_token, refresh_token });
          if (error) {
            setStatus("error");
            setMessage("Confirmation failed. Please try again or contact support.");
            return;
          }
          setStatus("success");
          setTimeout(() => router.push(hashType === "recovery" ? "/auth/reset-password" : "/dashboard"), 2000);
          return;
        }
      }

      // Fallback: no params in URL — @supabase/ssr's detectSessionInUrl may still be
      // exchanging the PKCE code async. Give it a moment then check for a session.
      await new Promise<void>(r => setTimeout(r, 1000));
      const { data: { session: fallbackSession } } = await supabase.auth.getSession();
      if (fallbackSession) {
        setStatus("success");
        setTimeout(() => router.push("/dashboard"), 2000);
        return;
      }

      setStatus("error");
      setMessage("Invalid confirmation link. Please try signing up again.");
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
    <div style={{ minHeight: "100vh", background: "#050D18", display: "flex", alignItems: "center", justifyContent: "center", padding: "24px", fontFamily: "system-ui, -apple-system, sans-serif" }}>

      <div style={{ width: "100%", maxWidth: 440, textAlign: "center" }}>

        <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 28, color: "white", marginBottom: 40 }}>
          Celer<span style={goldText}>ay</span>
        </div>

        {status === "loading" && (
          <div>
            <div style={{ display: "flex", justifyContent: "center", margin: "0 auto 24px" }}>
              <Spinner size={48} thickness={3} />
            </div>
            <h2 style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 22, color: "white", marginBottom: 8 }}>
              Confirming your email…
            </h2>
            <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 14 }}>Just a second</p>
          </div>
        )}

        {status === "success" && (
          <div>
            <div style={{ width: 72, height: 72, borderRadius: "50%", background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.3)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 24px", fontSize: 32 }}>
              ✅
            </div>
            <h2 style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 24, color: "white", marginBottom: 8 }}>
              Email confirmed!
            </h2>
            <p style={{ color: "rgba(255,255,255,0.5)", fontSize: 15, lineHeight: 1.7, marginBottom: 6 }}>
              Your account is now active. Taking you to your dashboard…
            </p>
            <p style={{ color: "#D4A820", fontSize: 13, fontWeight: 600 }}>Redirecting in 2 seconds</p>
          </div>
        )}

        {status === "error" && (
          <div>
            <div style={{ width: 72, height: 72, borderRadius: "50%", background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 24px", fontSize: 32 }}>
              ❌
            </div>
            <h2 style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 24, color: "white", marginBottom: 12 }}>
              Confirmation failed
            </h2>
            <p style={{ color: "rgba(255,255,255,0.5)", fontSize: 14, lineHeight: 1.7, marginBottom: 28 }}>
              {message}
            </p>
            <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
              <Link href="/signup" style={{ padding: "11px 24px", borderRadius: 12, background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 14, textDecoration: "none" }}>
                Sign up again
              </Link>
              <Link href="/login" style={{ padding: "11px 24px", borderRadius: 12, background: "rgba(255,255,255,0.06)", outline: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.7)", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 600, fontSize: 14, textDecoration: "none" }}>
                Log in
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}