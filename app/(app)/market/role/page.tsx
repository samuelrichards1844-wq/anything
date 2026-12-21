"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowDownToLine, ArrowUpFromLine, Building2, X } from "lucide-react";
import { useMoney } from "@/components/money/useMoney";
import { nairaShort } from "@/lib/format";
import { TIER_LIMIT, TIERS, tierName } from "@/lib/money/tiers";

type Role = "borrower" | "lender" | "business_lender";

const ROLES: { value: Role; title: string; body: string; Icon: typeof ArrowDownToLine }[] = [
  { value: "borrower", title: "Borrower", body: "Find offers, chat with lenders and request loans.", Icon: ArrowDownToLine },
  { value: "lender", title: "Lender", body: "Post loan offers with your own terms and approve requests.", Icon: ArrowUpFromLine },
  { value: "business_lender", title: "Business lender", body: "For registered companies. Needs CAC, TIN and director checks.", Icon: Building2 },
];

export default function MarketRolePage() {
  return <Suspense><RoleChooser /></Suspense>;
}

function RoleChooser() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const { run, busy, toast } = useMoney();
  const [role, setRole] = useState<Role>("borrower");

  async function go() {
    if (role === "business_lender") { router.push("/community/tickets?topic=business-lender"); return; }
    const res = await run("market_set_role", { p_role: role }, { refresh: false });
    if (res.ok) router.replace(next && next.startsWith("/market") ? next : role === "lender" ? "/market?side=lend" : "/market");
  }

  return (
    <main className="c-screen" style={{ paddingBottom: 110 }}>
      <button type="button" className="c-icon-btn plain" aria-label="Close" onClick={() => router.back()}><X size={22} /></button>
      <div>
        <h1 className="c-h1" style={{ fontSize: 28 }}>How will you use Market?</h1>
        <p className="c-small" style={{ fontSize: 15, marginTop: 6 }}>Pick one. Your account can only hold one role.</p>
      </div>

      {ROLES.map(r => (
        <button key={r.value} type="button" onClick={() => setRole(r.value)} className="c-card c-row"
          aria-pressed={role === r.value}
          style={{ gap: 14, textAlign: "left", width: "100%", alignItems: "flex-start",
            border: role === r.value ? "1.5px solid var(--c-green)" : "1.5px solid transparent" }}>
          <span className="c-icon-tile" style={role === r.value ? { background: "var(--c-green)", color: "#fff" } : undefined}><r.Icon size={20} /></span>
          <span>
            <span className="c-h3" style={{ display: "block" }}>{r.title}</span>
            <span className="c-small" style={{ display: "block", marginTop: 2 }}>{r.body}</span>
          </span>
        </button>
      ))}

      <section className="c-card">
        <div className="c-strong" style={{ marginBottom: 10 }}>Borrowing range grows with your tier</div>
        <div className="c-grid3">
          {[...TIERS, "business" as const].map(t => (
            <div key={t} className="c-card tight" style={{ background: "var(--c-bg)" }}>
              <div className="c-strong" style={{ fontSize: 13.5 }}>{t === "business" ? "Business" : tierName(t)}</div>
              <div className="c-tiny">₦5k–{nairaShort(TIER_LIMIT[t])}</div>
            </div>
          ))}
        </div>
      </section>

      <div className="c-note c-row" style={{ gap: 10, background: "var(--c-cream)", color: "var(--c-brown)" }}>
        <AlertCircle size={18} style={{ flexShrink: 0 }} /> Changing your role later can only be done through support.
      </div>

      <div className="c-bottom-bar"><div><div className="buttons">
        <button type="button" className="c-btn block lg" disabled={busy !== null} onClick={go}>
          {role === "business_lender" ? "Contact support to apply" : `Continue as ${role}`}
        </button>
      </div></div></div>
      {toast}
    </main>
  );
}
