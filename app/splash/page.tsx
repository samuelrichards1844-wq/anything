"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogoMark, Wordmark } from "@/components/ui/Brand";
import { HealthRing } from "@/components/ui";

const SEEN = "celeray_splash_seen";

export default function WelcomePage() {
  const router = useRouter();
  const [slide, setSlide] = useState<number | null>(null);

  function finish(to: string) {
    try { localStorage.setItem(SEEN, "1"); } catch { /* ignore */ }
    router.push(to);
  }

  if (slide === null) {
    return (
      <div className="c-app" style={{ background: "var(--c-green)" }}>
        <main style={{
          minHeight: "100dvh", maxWidth: "var(--c-max)", margin: "0 auto", padding: "24px 20px 32px",
          display: "flex", flexDirection: "column", color: "#fff",
        }}>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 18, textAlign: "center" }}>
            <LogoMark size={46} onDark />
            <Wordmark size={44} color="#fff" />
            <p style={{ fontSize: 15.5, lineHeight: 1.5, opacity: 0.92, maxWidth: 290, margin: 0 }}>
              Your communities, your contributions and your money, together.
            </p>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <button type="button" className="c-btn block lg light" onClick={() => setSlide(0)}>Get started</button>
            <button type="button" className="c-btn block lg ghost-dark" style={{ background: "transparent", border: "1.5px solid rgba(255,255,255,.55)" }} onClick={() => finish("/login")}>I already have an account</button>
          </div>
        </main>
      </div>
    );
  }

  const last = slide === 1;
  return (
    <div className="c-app">
      <main style={{
        minHeight: "100dvh", maxWidth: "var(--c-max)", margin: "0 auto", padding: "16px 20px 28px",
        display: "flex", flexDirection: "column", gap: 22,
      }}>
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button type="button" className="c-btn link" onClick={() => finish("/signup")}
            style={{ color: "var(--c-text-2)" }}>Skip</button>
        </div>

        <div style={{
          background: "var(--c-mint)", borderRadius: 28, padding: 22, minHeight: 300,
          display: "flex", flexDirection: "column", justifyContent: "center", gap: 12, position: "relative",
        }}>
          {slide === 0 ? <CommunityArt /> : <MarketArt />}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <h1 className="c-h1" style={{ fontSize: 28, lineHeight: 1.15 }}>
            {slide === 0 ? "Your communities, in one place" : "Borrow and lend with people you can check"}
          </h1>
          <p className="c-small" style={{ fontSize: 15, lineHeight: 1.55, margin: 0 }}>
            {slide === 0
              ? "Celebrate birthdays, run ajo and dues, and talk in rooms with the people on your street, in your church or from your school."
              : "See account health, history and ratings before you agree. Chat, settle the terms, and track every repayment."}
          </p>
        </div>

        <div style={{ flex: 1 }} />
        <div className="c-spread">
          <div className="c-row" style={{ gap: 6 }}>
            {[0, 1].map(i => (
              <span key={i} style={{
                height: 6, width: i === slide ? 26 : 6, borderRadius: 3,
                background: i === slide ? "var(--c-green)" : "#CFD3CC", transition: "width .2s",
              }} />
            ))}
          </div>
          <button type="button" className="c-btn lg" style={{ minWidth: 130 }}
            onClick={() => (last ? finish("/signup") : setSlide(1))}>
            {last ? "Get started" : "Next"}
          </button>
        </div>
        <div className="c-small" style={{ textAlign: "center" }}>
          Already have an account? <Link href="/login" onClick={() => finish("/login")} style={{ color: "var(--c-green)", fontWeight: 600 }}>Log in</Link>
        </div>
      </main>
    </div>
  );
}

function CommunityArt() {
  const rooms = ["General chat", "Announcements", "Contributions", "Ajo", "Games", "Tickets"];
  return (
    <>
      <div className="c-card" style={{ boxShadow: "0 6px 20px rgba(0,0,0,.06)" }}>
        <div className="c-row" style={{ gap: 10, marginBottom: 12 }}>
          <span className="c-avatar square dark">AA</span>
          <div>
            <div className="c-h3">Allen Avenue Residents</div>
            <div className="c-tiny">248 members</div>
          </div>
        </div>
        <div className="c-chips">
          {rooms.map(r => <span key={r} className="c-pill grey" style={{ fontWeight: 600 }}># {r}</span>)}
        </div>
      </div>
      <div className="c-row" style={{ alignItems: "flex-start" }}>
        <div className="c-card cream" style={{ transform: "rotate(-3deg)", flex: 1 }}>
          <div className="c-eyebrow" style={{ color: "var(--c-brown)" }}>Birthday today</div>
          <div className="c-h3">@tunde.b turns 30</div>
          <div className="c-tiny">41 wishes</div>
        </div>
        <div className="c-card green" style={{ transform: "rotate(3deg) translateY(18px)", flex: 1 }}>
          <div className="c-small" style={{ color: "rgba(255,255,255,.85)" }}>Ajo payout</div>
          <div className="c-h2" style={{ color: "#fff" }}>₦120,000</div>
          <div className="c-tiny" style={{ color: "rgba(255,255,255,.85)" }}>Friday · slot 4</div>
        </div>
      </div>
    </>
  );
}

function MarketArt() {
  return (
    <>
      <div className="c-card" style={{ boxShadow: "0 6px 20px rgba(0,0,0,.06)" }}>
        <div className="c-row" style={{ gap: 10, marginBottom: 12 }}>
          <span className="c-avatar">AF</span>
          <div className="c-grow">
            <div className="c-h3">@adafunds</div>
            <div className="c-tiny">312 loans · rated 4.9</div>
          </div>
          <span className="c-pill">Champion</span>
        </div>
        <div className="c-grid3">
          <div><div className="c-tiny">Rate</div><b>9% flat</b></div>
          <div><div className="c-tiny">Length</div><b>60 days</b></div>
          <div><div className="c-tiny">Repay</div><b>4 parts</b></div>
        </div>
      </div>
      <div className="c-row" style={{ alignItems: "flex-end", gap: 10 }}>
        <div className="c-card" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
          <HealthRing value={78} size={70} stroke={7} />
          <div className="c-tiny">Account health</div>
        </div>
        <div className="c-col" style={{ gap: 8, flex: 1 }}>
          <div className="c-card dark tight" style={{ borderRadius: 16 }}>Can we do 3 parts instead of 4?</div>
          <div className="c-card green tight" style={{ borderRadius: 16 }}>Okay, updating the terms now</div>
        </div>
      </div>
    </>
  );
}
