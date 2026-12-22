import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { getMe } from "@/lib/data/me";
import { Empty, HealthRing, SubHeader } from "@/components/ui";
import { HEALTH_RULES, healthBand, healthReason } from "@/lib/money/health";
import { TIER_LIMIT, asTier, tierName } from "@/lib/money/tiers";
import { naira } from "@/lib/format";

export const metadata = { title: "Account health — Celeray" };

export default async function HealthPage() {
  const { supabase, me } = await getMe();
  if (!me) redirect("/login");
  const health = Math.round(me.account_health);
  const band = healthBand(health);
  const tier = asTier(me.role);

  const { data: log } = await supabase.from("account_health_log")
    .select("id,change_amount,reason,created_at").eq("user_id", me.id)
    .order("created_at", { ascending: false }).limit(40);

  return (
    <main className="c-screen">
      <SubHeader title="Account health" backHref="/profile" />

      <section className="c-card c-row" style={{ gap: 16 }}>
        <HealthRing value={health} size={84} stroke={9} />
        <div className="c-grow">
          <div className="c-h3" style={{ color: band.colour }}>{band.word}</div>
          <div className="c-small">Lenders see this score. With it, as a {tierName(tier)} you can borrow up to {naira(TIER_LIMIT[tier])}.</div>
          {health < 45 && <div className="c-small" style={{ marginTop: 4 }}>Below 45, most lenders won&apos;t approve a loan.</div>}
        </div>
      </section>

      <div className="c-section-label">Recent changes</div>
      {log && log.length > 0 ? (
        <section className="c-list">
          {log.map(x => {
            const up = Number(x.change_amount) > 0;
            return (
              <div key={x.id} className="c-item">
                <span className="c-icon-tile sm" style={{ background: up ? "var(--c-mint)" : "var(--c-red-tint)", color: up ? "var(--c-green)" : "var(--c-red)" }}>
                  {up ? <ArrowUpRight size={16} /> : <ArrowDownRight size={16} />}
                </span>
                <div className="c-grow">
                  <div className="title">{healthReason(x.reason)}</div>
                  <div className="sub">{new Date(x.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</div>
                </div>
                <div className="meta c-strong" style={{ color: up ? "var(--c-green)" : "var(--c-red)" }}>
                  {up ? "+" : ""}{x.change_amount}
                </div>
              </div>
            );
          })}
        </section>
      ) : (
        <Empty title="No changes yet" body="Pay your contributions, ajo and dues on time and your score goes up." />
      )}

      <div className="c-section-label">What changes it</div>
      <section className="c-list">
        {HEALTH_RULES.map(r => (
          <div key={r.what} className="c-item" style={{ alignItems: "flex-start" }}>
            <div className="c-grow">
              <div className="title">{r.what}</div>
              <div className="sub">
                {r.up && <span style={{ color: "var(--c-green)" }}>{r.up}</span>}
                {r.up && r.down && " · "}
                {r.down && <span>{r.down}</span>}
              </div>
            </div>
          </div>
        ))}
      </section>
      <p className="c-small" style={{ textAlign: "center" }}>
        Points are separate: they reward activity and never affect borrowing. <Link href="/profile/points" className="c-green-text">See points</Link>
      </p>
    </main>
  );
}
