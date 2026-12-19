"use client";

import { useEffect, useState } from "react";
import s from "./money.module.css";
import { createClient } from "@/lib/db/client";
import { naira, TIERS, tierName, type TierProgress as Progress } from "@/lib/money";

/** Activity tier ladder: where you are, what the next tier unlocks, and what's left to get there. */
export default function TierProgress() {
  const [p, setP] = useState<Progress | null>(null);
  useEffect(() => {
    createClient().rpc("get_tier_progress", {}).then(({ data }) => setP(data as Progress | null));
  }, []);
  if (!p) return null;
  const at = TIERS.indexOf(p.tier as (typeof TIERS)[number]);
  return (
    <div className={s.card}>
      <div className={s.row}>
        <span className={s.label}>{tierName(p.tier)} tier · borrow up to {naira(p.limit)}</span>
        <span className={s.badge}>Health {p.health}</span>
      </div>
      <div className={s.chips} style={{ marginTop: 10 }}>
        {TIERS.map((t, i) => <span key={t} className={`${s.chip} ${i <= at ? s.chipOn : ""}`}>{tierName(t)}</span>)}
      </div>
      {p.next_tier ? (
        <>
          <div className={s.mid}>Next tier: {tierName(p.next_tier)} · borrow up to {naira(p.next_limit)}</div>
          <div className={s.list}>
            {p.checks.map((c) => (
              <div key={c.label} className={s.listItem}><span>{c.met ? "✓" : "○"} {c.label}</span><b className={s.small}>{c.have}</b></div>
            ))}
          </div>
        </>
      ) : <div className={s.mid}>You're at the top tier.</div>}
      <p className={s.note}>You move up by keeping a good account health score and staying active: repaying on time, keeping up with ajo and dues, and taking part in your community. Tiers are reviewed every night.</p>
    </div>
  );
}
