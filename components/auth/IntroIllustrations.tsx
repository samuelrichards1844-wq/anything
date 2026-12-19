import s from "./auth.module.css";

const card: React.CSSProperties = { position: "absolute", background: "#fff", borderRadius: 16, boxShadow: "0 8px 24px rgba(20,40,28,0.08)" };

/** Page 6: a community card with rooms, a birthday and an ajo payout. */
export function CommunitiesIllustration() {
  return (
    <div className={`${s.illustration} ${s.illustrationLight}`} aria-hidden="true">
      <div style={{ ...card, left: 18, right: 18, top: 20, padding: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
          <div style={{ width: 38, height: 38, borderRadius: 10, background: "#1d2520", color: "#fff", display: "grid", placeItems: "center", fontWeight: 700, fontSize: 13 }}>AA</div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>Allen Avenue Residents</div>
            <div style={{ fontSize: 12.5, color: "#6b716d" }}>248 members</div>
          </div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {["General chat", "Announcements", "Contributions", "Ajo", "Games", "Tickets"].map((r) => (
            <span key={r} className={s.chip}># {r}</span>
          ))}
        </div>
      </div>
      <div style={{ ...card, left: 34, top: 178, width: 200, padding: "12px 14px", background: "#fbf0e1", transform: "rotate(-3deg)" }}>
        <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: "0.06em", color: "#8a5a1e" }}>BIRTHDAY TODAY</div>
        <div style={{ fontWeight: 700, fontSize: 15, margin: "2px 0" }}>@tunde.b turns 30</div>
        <div style={{ fontSize: 12, color: "#6b716d" }}>41 wishes · ₦62,000 in gifts</div>
      </div>
      <div style={{ ...card, right: 30, top: 196, width: 140, padding: "12px 14px", background: "#39774f", color: "#fff", transform: "rotate(3deg)" }}>
        <div style={{ fontSize: 12, opacity: 0.85 }}>Ajo payout</div>
        <div style={{ fontWeight: 700, fontSize: 21, margin: "2px 0" }}>₦120,000</div>
        <div style={{ fontSize: 12, opacity: 0.85 }}>Friday · slot 4</div>
      </div>
    </div>
  );
}

/** Celebrations: a birthday pool, a wishlist gift, games and reward points. */
export function CelebrateIllustration() {
  return (
    <div className={`${s.illustration} ${s.illustrationLight}`} style={{ background: "#f6ead8" }} aria-hidden="true">
      <div style={{ ...card, left: 18, right: 18, top: 20, padding: 14 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
          <div style={{ fontWeight: 700, fontSize: 15 }}>🎂 Ngozi&apos;s birthday pool</div>
          <span style={{ fontSize: 11.5, fontWeight: 700, color: "#8a5a1e", background: "#fbf0e1", padding: "4px 8px", borderRadius: 8 }}>In 3 days</span>
        </div>
        <div style={{ height: 8, borderRadius: 99, background: "#efe6d8", overflow: "hidden" }}>
          <div style={{ width: "72%", height: "100%", background: "#d4a820" }} />
        </div>
        <div style={{ fontSize: 12.5, color: "#6b716d", marginTop: 6 }}>36 of 50 neighbours chipped in · ₦72,000</div>
      </div>
      <div style={{ ...card, left: 26, top: 150, width: 150, padding: "12px 14px", transform: "rotate(-3deg)" }}>
        <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: "0.06em", color: "#6b716d" }}>WISHLIST GIFT</div>
        <div style={{ fontWeight: 700, fontSize: 14.5, margin: "2px 0" }}>🎧 Headphones</div>
        <div style={{ fontSize: 12, color: "#39774f", fontWeight: 600 }}>Sent by 4 friends</div>
      </div>
      <div style={{ ...card, right: 24, top: 160, width: 130, padding: "12px 14px", background: "#1d2520", color: "#fff", transform: "rotate(3deg)" }}>
        <div style={{ fontSize: 12, opacity: 0.8 }}>Games room</div>
        <div style={{ fontWeight: 700, fontSize: 15, margin: "2px 0" }}>♟️ Trivia night</div>
        <div style={{ fontSize: 12, color: "#f0c93a", fontWeight: 600 }}>+50 CELY</div>
      </div>
    </div>
  );
}

/** Page 7: a lender card, an account-health ring and a terms chat. */
export function MarketIllustration() {
  const pct = 0.78;
  const r = 30;
  const c = 2 * Math.PI * r;
  return (
    <div className={`${s.illustration} ${s.illustrationDark}`} aria-hidden="true">
      <div style={{ ...card, left: 18, right: 18, top: 20, padding: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
          <div style={{ width: 38, height: 38, borderRadius: 99, background: "#e4efe7", color: "#39774f", display: "grid", placeItems: "center", fontWeight: 700, fontSize: 13 }}>AF</div>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700, fontSize: 15 }}>@adafunds</div>
            <div style={{ fontSize: 12.5, color: "#6b716d" }}>312 loans · rated 4.9</div>
          </div>
          <span style={{ fontSize: 11.5, fontWeight: 700, color: "#39774f", background: "#e4efe7", padding: "4px 8px", borderRadius: 8 }}>Champion</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
          {[["Rate", "9% flat"], ["Length", "60 days"], ["Repay", "4 parts"]].map(([k, v]) => (
            <div key={k}>
              <div style={{ fontSize: 12, color: "#6b716d" }}>{k}</div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>{v}</div>
            </div>
          ))}
        </div>
      </div>
      <div style={{ ...card, left: 30, top: 160, width: 112, height: 112, display: "grid", placeItems: "center", alignContent: "center" }}>
        <svg width="74" height="74" viewBox="0 0 74 74">
          <circle cx="37" cy="37" r={r} fill="none" stroke="#e8e9e6" strokeWidth="7" />
          <circle cx="37" cy="37" r={r} fill="none" stroke="#39774f" strokeWidth="7" strokeLinecap="round" strokeDasharray={`${c * pct} ${c}`} transform="rotate(-90 37 37)" />
          <text x="37" y="43" textAnchor="middle" fontSize="18" fontWeight="700" fill="#1d2520">78</text>
        </svg>
        <div style={{ fontSize: 11.5, fontWeight: 600 }}>Account health</div>
      </div>
      <div style={{ position: "absolute", left: 160, right: 18, top: 168, padding: "10px 12px", borderRadius: "14px 14px 14px 4px", background: "#323d36", color: "#fff", fontSize: 13 }}>
        Can we do 3 parts instead of 4?
      </div>
      <div style={{ position: "absolute", left: 150, right: 34, top: 226, padding: "10px 12px", borderRadius: "14px 14px 4px 14px", background: "#39774f", color: "#fff", fontSize: 13 }}>
        Okay, updating the terms now
      </div>
    </div>
  );
}
