"use client";

import { AlertCircle, ArrowDownToLine, ArrowUpFromLine, Landmark } from "lucide-react";
import { useState } from "react";
import { api, ApiError, type Me } from "@/lib/api";
import { ErrorNote, Header, s } from "./ui";

type Role = "borrower" | "lender" | "business_lender";

const ROLES: { id: Role; title: string; text: string; icon: React.ReactNode; label: string }[] = [
  { id: "borrower", title: "Borrower", text: "Find offers, chat with lenders and request loans.", icon: <ArrowDownToLine size={24} />, label: "borrower" },
  { id: "lender", title: "Lender", text: "Post loan offers with your own terms and approve requests.", icon: <ArrowUpFromLine size={24} />, label: "lender" },
  { id: "business_lender", title: "Business lender", text: "For registered companies. Needs CAC, TIN and director checks.", icon: <Landmark size={24} />, label: "business lender" },
];

const TIERS = [
  ["Newcomer", "₦5k–₦50k"], ["Contributor", "₦5k–₦150k"], ["Reliable", "₦5k–₦300k"],
  ["Champion", "₦5k–₦450k"], ["Odogwu", "₦5k–₦1M"], ["Business", "₦5k–₦5M"],
];

export function RoleStep({ me, onDone }: { me: Me | null; onDone: (me: Me) => void }) {
  const [role, setRole] = useState<Role>((me?.user.market_role as Role) ?? "borrower");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(value: Role | null) {
    setBusy(true);
    setError(null);
    try {
      onDone(await api<Me>("/me/market-role", { method: "PUT", body: { role: value } }));
    } catch (err) {
      setError((err as ApiError).message);
      setBusy(false);
    }
  }

  return (
    <>
      <Header onBack={() => save(null)} close />
      <h1 className={s.title}>Will you use Market too?</h1>
      <p className={s.lead} style={{ marginBottom: 22 }}>
        Your community, birthdays, ajo and dues are ready either way. Market is optional: borrow from or lend to other members. Your account can hold one role.
      </p>

      <div className={s.stack} role="radiogroup" aria-label="Market role">
        {ROLES.map((r) => (
          <button key={r.id} type="button" role="radio" aria-checked={role === r.id} className={s.optionCard} onClick={() => setRole(r.id)}>
            <span className={s.optionIcon} aria-hidden="true">{r.icon}</span>
            <span>
              <p className={s.optionTitle}>{r.title}</p>
              <p className={s.optionText}>{r.text}</p>
            </span>
          </button>
        ))}
      </div>

      <div className={s.card} style={{ marginTop: 12 }}>
        <p style={{ fontWeight: 700, fontSize: 15.5, margin: "4px 0 12px" }}>Borrowing range grows with your tier</p>
        <div className={s.tierGrid}>
          {TIERS.map(([name, range]) => (
            <div key={name} className={s.tier}>
              <b>{name}</b>
              <span>{range}</span>
            </div>
          ))}
        </div>
      </div>

      <div className={s.warn} style={{ marginTop: 12 }}>
        <AlertCircle size={19} aria-hidden="true" style={{ flex: "0 0 auto", marginTop: 1 }} />
        You can pick a role later from the Market tab. Once chosen, changing it goes through support.
      </div>

      <div className={s.spacer} />
      <ErrorNote message={error} />
      <button className={s.primary} type="button" disabled={busy} onClick={() => save(role)}>
        {busy ? "Saving…" : `Continue as ${ROLES.find((r) => r.id === role)!.label}`}
      </button>
      <button className={s.textButton} type="button" disabled={busy} onClick={() => save(null)} style={{ marginTop: 14, alignSelf: "center" }}>
        Not now, take me to my community
      </button>
    </>
  );
}
