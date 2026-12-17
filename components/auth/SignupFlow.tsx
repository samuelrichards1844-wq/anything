"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, nextRouteFor, type Me } from "@/lib/api";
import { AboutStep } from "./AboutStep";
import { CodeStep } from "./CodeStep";
import { CommunityStep } from "./CommunityStep";
import { CommunitiesIllustration, MarketIllustration } from "./IntroIllustrations";
import { PhoneStep, type CodeSent } from "./PhoneStep";
import { RoleStep } from "./RoleStep";
import { Header, s, Screen } from "./ui";

type Step = "intro1" | "intro2" | "phone" | "code" | "about" | "community" | "role";
const STEPS: Step[] = ["intro1", "intro2", "phone", "code", "about", "community", "role"];
const NEEDS_SESSION: Step[] = ["about", "community", "role"];

export function SignupFlow() {
  const router = useRouter();
  const params = useSearchParams();
  const requested = params.get("step") as Step | null;
  const [step, setStep] = useState<Step>(requested && STEPS.includes(requested) ? requested : "intro1");
  const [sent, setSent] = useState<CodeSent | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [checking, setChecking] = useState(true);

  const go = useCallback(
    (next: Step) => {
      setStep(next);
      router.replace(next === "intro1" ? "/signup" : `/signup?step=${next}`, { scroll: false });
      window.scrollTo(0, 0);
    },
    [router],
  );

  // Resume where a signed-in user left off; send finished accounts to the dashboard.
  useEffect(() => {
    let cancelled = false;
    api<Me>("/me")
      .then((current) => {
        if (cancelled) return;
        setMe(current);
        const route = nextRouteFor(current);
        if (route === "/dashboard") router.replace("/dashboard");
        else if (!NEEDS_SESSION.includes(step) || route !== `/signup?step=${step}`) go(new URLSearchParams(route.split("?")[1]).get("step") as Step);
      })
      .catch(() => {
        if (!cancelled && (NEEDS_SESSION.includes(step) || (step === "code" && !sent))) go("phone");
      })
      .finally(() => !cancelled && setChecking(false));
    return () => {
      cancelled = true;
    };
    // Only on first load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const afterAuth = (current: Me) => {
    setMe(current);
    const route = nextRouteFor(current);
    if (route === "/dashboard") router.replace("/dashboard");
    else go(new URLSearchParams(route.split("?")[1]).get("step") as Step);
  };

  if (checking && NEEDS_SESSION.includes(step)) return <Screen>{null}</Screen>;

  return (
    <Screen>
      {step === "intro1" || step === "intro2" ? (
        <>
          <Header right={<button type="button" className={s.textButton} onClick={() => go("phone")}>Skip</button>} />
          {step === "intro1" ? <CommunitiesIllustration /> : <MarketIllustration />}
          <h1 className={s.title}>{step === "intro1" ? "Your communities, in one place" : "Borrow and lend with people you can check"}</h1>
          <p className={s.lead}>
            {step === "intro1"
              ? "Celebrate birthdays, run ajo and dues, and talk in rooms with the people on your street, in your church or from your school."
              : "See account health, history and ratings before you agree. Chat, settle the terms together, and track every repayment."}
          </p>
          <div className={s.spacer} />
          <div className={s.introFooter}>
            <div className={s.dots} aria-label={`Slide ${step === "intro1" ? 1 : 2} of 2`}>
              <span className={`${s.dot} ${step === "intro1" ? s.dotActive : ""}`} />
              <span className={`${s.dot} ${step === "intro2" ? s.dotActive : ""}`} />
            </div>
            <button type="button" className={s.primary} onClick={() => go(step === "intro1" ? "intro2" : "phone")}>
              {step === "intro1" ? "Next" : "Get started"}
            </button>
          </div>
        </>
      ) : null}

      {step === "phone" ? (
        <PhoneStep
          purpose="signup"
          initialPhone={sent?.phone}
          onBack={() => (window.history.length > 1 ? go("intro2") : router.push("/"))}
          onSent={(r) => {
            setSent(r);
            go("code");
          }}
        />
      ) : null}

      {step === "code" && sent ? (
        <CodeStep sent={sent} purpose="signup" onBack={() => go("phone")} onResent={setSent} onVerified={afterAuth} />
      ) : null}

      {step === "about" ? <AboutStep me={me} onBack={() => go("phone")} onDone={afterAuth} /> : null}
      {step === "community" ? <CommunityStep me={me} onBack={() => go("about")} onDone={afterAuth} /> : null}
      {step === "role" ? <RoleStep me={me} onDone={() => router.replace("/dashboard")} /> : null}
    </Screen>
  );
}
