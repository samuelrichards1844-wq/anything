"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Money } from "@/components/ui";

const KEY = "celeray-hide-balance";

/** Hides balances everywhere once a member taps the eye, and remembers it. */
export function useHiddenBalance() {
  const [hidden, setHidden] = useState(false);
  useEffect(() => { setHidden(localStorage.getItem(KEY) === "1"); }, []);
  const toggle = () => setHidden(h => {
    localStorage.setItem(KEY, h ? "0" : "1");
    return !h;
  });
  return { hidden, toggle };
}

/** Total balance card. `variant="dark"` is the Wallet tab; `"light"` is Home. */
export default function BalanceCard({ amount, variant, footnote, actions }: {
  amount: number; variant: "dark" | "light"; footnote?: ReactNode; actions?: ReactNode;
}) {
  const { hidden, toggle } = useHiddenBalance();
  const dark = variant === "dark";
  return (
    <section className={`c-card${dark ? " dark" : ""}`} style={{ padding: 22 }}>
      <div className="c-spread" style={{ alignItems: "flex-start" }}>
        <div>
          <button type="button" onClick={toggle} className="c-row c-label" style={{ gap: 8, fontSize: 14 }}
            aria-label={hidden ? "Show balance" : "Hide balance"}>
            Total balance {hidden ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
          <div style={{ marginTop: 10 }}>
            <Money amount={amount} size={dark ? 32 : 30} kobo hidden={hidden} />
          </div>
          {footnote && <div className="c-small" style={{ marginTop: 10, fontSize: 13 }}>{footnote}</div>}
        </div>
        {!dark && (
          <Link href="/wallet/add" className="c-btn lg" style={{ marginTop: 30 }}>Add money</Link>
        )}
      </div>
      {actions && <div style={{ display: "flex", gap: 8, marginTop: 20 }}>{actions}</div>}
    </section>
  );
}
