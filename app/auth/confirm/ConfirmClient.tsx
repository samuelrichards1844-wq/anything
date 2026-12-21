"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, XCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { markSessionOpen } from "@/lib/session";
import { LogoMark } from "@/components/ui/Brand";

type OtpType = "signup" | "recovery" | "email" | "invite" | "magiclink" | "email_change";

export default function ConfirmClient() {
  const router = useRouter();
  const params = useSearchParams();
  const supabase = createClient();
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("");
  const [recovery, setRecovery] = useState(false);

  useEffect(() => {
    function done(isRecovery: boolean) {
      markSessionOpen();
      setRecovery(isRecovery);
      setStatus("success");
      setTimeout(() => router.replace(isRecovery ? "/auth/reset-password" : "/onboarding"), 1500);
    }
    function fail(msg?: string) {
      setStatus("error");
      setMessage(msg && msg.includes("expired")
        ? "This link has expired. Ask for a new one from the login screen."
        : "This link didn't work. Ask for a new one from the login screen.");
    }

    (async () => {
      const tokenHash = params.get("token_hash");
      const type = params.get("type") as OtpType | null;
      const code = params.get("code");
      const isRecovery = type === "recovery";

      // 1. token_hash links (custom email template)
      if (tokenHash && type) {
        const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
        return error ? fail(error.message) : done(isRecovery);
      }
      // 2. PKCE code. @supabase/ssr may already have exchanged it, so a failed
      //    exchange still counts if a session now exists.
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (!error) return done(isRecovery);
        const { data: { session } } = await supabase.auth.getSession();
        return session ? done(isRecovery) : fail(error.message);
      }
      // 3. Implicit flow: tokens in the hash
      const hash = new URLSearchParams(window.location.hash.slice(1));
      const access = hash.get("access_token");
      if (access) {
        const { error } = await supabase.auth.setSession({ access_token: access, refresh_token: hash.get("refresh_token") || "" });
        return error ? fail(error.message) : done(hash.get("type") === "recovery");
      }
      // 4. Nothing in the URL: give the client a moment to finish its own exchange.
      await new Promise(r => setTimeout(r, 1000));
      const { data: { session } } = await supabase.auth.getSession();
      return session ? done(isRecovery) : fail();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="c-app">
      <main style={{ minHeight: "100dvh", maxWidth: 440, margin: "0 auto", padding: 24,
        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, textAlign: "center" }}>
        <LogoMark size={36} />
        {status === "loading" && <>
          <div className="c-h2">Checking your link…</div>
          <div className="c-small">This takes a second.</div>
        </>}
        {status === "success" && <>
          <CheckCircle2 size={44} color="var(--c-green)" />
          <div className="c-h2">{recovery ? "Link confirmed" : "Email confirmed"}</div>
          <div className="c-small">{recovery ? "Taking you to set a new password." : "Welcome to Celeray. Setting things up…"}</div>
        </>}
        {status === "error" && <>
          <XCircle size={44} color="var(--c-red)" />
          <div className="c-h2">Link not valid</div>
          <div className="c-small">{message}</div>
          <Link href="/login" className="c-btn block" style={{ marginTop: 8 }}>Go to login</Link>
        </>}
      </main>
    </div>
  );
}
