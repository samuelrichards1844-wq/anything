"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, nextRouteFor, type Me } from "@/lib/api";
import { AboutStep } from "./AboutStep";
import { CodeStep } from "./CodeStep";
import { CommunityStep } from "./CommunityStep";
import { CelebrateIllustration, CommunitiesIllustration, MarketIllustration } from "./IntroIllustrations";
import { PhoneStep, type CodeSent } from "./PhoneStep";
import { RoleStep } from "./RoleStep";
import { Header, s, Screen } from "./ui";

type Step = "intro1" | "intro2" | "intro3" | "phone" | "code" | "about" | "community" | "role";
const STEPS: Step[] = ["intro1", "intro2", "intro3", "phone", "code", "about", "community", "role"];
const NEEDS_SESSION: Step[] = ["about", "community", "role"];

type IntroStep = "intro1" | "intro2" | "intro3";
const INTRO_ORDER: IntroStep[] = ["intro1", "intro2", "intro3"];
const INTRO: Record<IntroStep, { art: React.ReactNode; title: string; text: string }> = {
  intro1: {
    art: <CommunitiesIllustration />,
    title: "Your communities, in one place",
    text: "Join your street, church, school or workplace. Talk in rooms, send voice notes, share announcements and raise tickets, all with people you actually know.",
  },
  intro2: {
    art: <CelebrateIllustration />,
    title: "Celebrate everyone, together",
    text: "Never miss a birthday. Chip in to birthday pools, gift from wishlists, play games with your neighbours and earn CELY rewards for showing up.",
  },
  intro3: {
    art: <MarketIllustration />,
    title: "Money that works with your people",
    text: "Run ajo and community dues with receipts everyone can see. When you need a hand, borrow from lenders whose health and history you can check.",
  },
};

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
      {INTRO[step as IntroStep] ? (() => {
        const i = INTRO_ORDER.indexOf(step as IntroStep);
        const slide = INTRO[step as IntroStep];
        const last = i === INTRO_ORDER.length - 1;
        return (
          <>
            <Header right={<button type="button" className={s.textButton} onClick={() => go("phone")}>Skip</button>} />
            {slide.art}
            <h1 className={s.title}>{slide.title}</h1>
            <p className={s.lead}>{slide.text}</p>
            <div className={s.spacer} />
            <div className={s.introFooter}>
              <div className={s.dots} aria-label={`Slide ${i + 1} of ${INTRO_ORDER.length}`}>
                {INTRO_ORDER.map((k) => <span key={k} className={`${s.dot} ${step === k ? s.dotActive : ""}`} />)}
              </div>
              <button type="button" className={s.primary} onClick={() => go(last ? "phone" : INTRO_ORDER[i + 1])}>
                {last ? "Get started" : "Next"}
              </button>
            </div>
          </>
        );
      })() : null}

      {step === "phone" ? (
        <PhoneStep
          purpose="signup"
          initialPhone={sent?.phone}
          onBack={() => (window.history.length > 1 ? go("intro3") : router.push("/"))}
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
