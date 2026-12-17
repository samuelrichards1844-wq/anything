"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, nextRouteFor, type Me } from "@/lib/api";
import { CodeStep } from "./CodeStep";
import { PhoneStep, type CodeSent } from "./PhoneStep";
import { Screen } from "./ui";

export function LoginFlow() {
  const router = useRouter();
  const params = useSearchParams();
  const [sent, setSent] = useState<CodeSent | null>(null);

  const finish = (me: Me) => {
    const route = nextRouteFor(me);
    const wanted = params.get("next");
    // Only same-site paths, never an absolute URL.
    const safeNext = wanted && wanted.startsWith("/") && !wanted.startsWith("//") ? wanted : null;
    router.replace(route === "/dashboard" && safeNext ? safeNext : route);
  };

  // Already signed in: skip the form.
  useEffect(() => {
    api<Me>("/me").then(finish).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Screen>
      {sent ? (
        <CodeStep sent={sent} purpose="login" onBack={() => setSent(null)} onResent={setSent} onVerified={finish} />
      ) : (
        <PhoneStep purpose="login" onBack={() => router.push("/")} onSent={setSent} />
      )}
    </Screen>
  );
}
