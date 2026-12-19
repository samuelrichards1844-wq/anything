"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { api, nextRouteFor, type Me } from "@/lib/api";
import { AuthRoot, Logo, s } from "./ui";

export function Welcome() {
  const router = useRouter();

  // Signed-in people go straight to the app (or back to their sign-up step).
  useEffect(() => {
    api<Me>("/me")
      .then((me) => router.replace(nextRouteFor(me)))
      .catch(() => {});
  }, [router]);

  return (
    <AuthRoot>
      <main className={s.welcome}>
        <div className={s.welcomeInner}>
          <div className={s.welcomeBrand}>
            <Logo size={64} />
            <p className={s.wordmark}>celeray</p>
            <p className={s.tagline}>Your communities, your contributions and your money, together.</p>
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 6, marginTop: 16 }}>
              {["Community rooms", "Birthdays & gifts", "Games & rewards", "Ajo & dues", "Wallet", "Market"].map((f) => (
                <span key={f} className={s.chip}>{f}</span>
              ))}
            </div>
          </div>
          <div className={s.stack}>
            <Link href="/signup" className={`${s.primary} ${s.welcomePrimary}`} style={{ textDecoration: "none" }}>
              Get started
            </Link>
            <Link href="/login" className={`${s.primary} ${s.welcomeSecondary}`} style={{ textDecoration: "none" }}>
              I already have an account
            </Link>
          </div>
        </div>
      </main>
    </AuthRoot>
  );
}
