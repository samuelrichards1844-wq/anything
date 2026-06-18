"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import TwoTonePage from "@/components/layout/TwoTonePage";
import { ArrowLeft, Users, Cake, TrendingUp, Gift } from "lucide-react";

const AVATAR_PALETTE = ["#D4A820","#1A8FBF","#22C55E","#8B5CF6","#EF4444","#F97316","#EC4899","#14B8A6","#6366F1","#F59E0B"];
function avatarColor(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h << 5) - h + name.charCodeAt(i);
  return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length];
}

function fmt(n: number) {
  return n.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

type Contributor = {
  id: string;
  amount: number;
  contribution_date: string;
  message: string | null;
  days_early: number;
  source?: "direct" | "scheduled";
  contributor: {
    full_name: string;
    username?: string;
    role: string;
  } | null;
};

type Payout = {
  id: string;
  birthday_date: string;
  total_payout: number;
  base_pool_amount: number;
  net_base_pool: number;
  reputation_multiplier: number;
  reputation_bonus: number;
  voluntary_boosts: number;
  escrow_gifts: number;
  reserve_deduction: number;
  reserve_used: number;
  contributors_count: number;
  defaulters_count: number;
  status: string;
  processed_at: string | null;
};

const ROLE_COLORS: Record<string, string> = {
  newcomer: "#3B82F6", contributor: "#1A8FBF",
  reliable: "#22C55E",  champion: "#D4A820", odogwu: "#8B5CF6",
};

export default function PayoutDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router  = useRouter();
  const supabase = createClient();

  const [payout,       setPayout]       = useState<Payout | null>(null);
  const [contributors, setContributors] = useState<Contributor[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [notFound,     setNotFound]     = useState(false);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.replace("/login"); return; }

      const { data: p, error } = await supabase
        .from("birthday_payouts")
        .select("*")
        .eq("id", id)
        .eq("recipient_id", user.id)
        .single();

      if (error || !p) { setNotFound(true); setLoading(false); return; }
      setPayout(p as Payout);

      // Fetch both direct contributions and scheduled contributions in parallel
      const [{ data: directContribs }, { data: scheduledContribs }] = await Promise.all([
        supabase
          .from("birthday_contributions")
          .select("id, amount, contribution_date, message, days_early, contributor:contributor_id(full_name, username, role)")
          .eq("recipient_id", user.id)
          .eq("due_date", p.birthday_date)
          .eq("status", "paid")
          .order("contribution_date", { ascending: true }),
        supabase
          .from("scheduled_contributions")
          .select("id, amount, due_date, contributor:contributor_id(full_name, username, role)")
          .eq("recipient_id", user.id)
          .eq("due_date", p.birthday_date)
          .in("status", ["paid", "covered_by_reserve"])
          .order("due_date", { ascending: true }),
      ]);

      const direct = (directContribs ?? []).map((c: any) => ({
        id:                c.id,
        amount:            c.amount,
        contribution_date: c.contribution_date,
        message:           c.message,
        days_early:        c.days_early,
        contributor:       c.contributor,
        source:            "direct" as const,
      }));

      const scheduled = (scheduledContribs ?? []).map((c: any) => ({
        id:                c.id,
        amount:            c.amount,
        contribution_date: c.due_date,
        message:           null,
        days_early:        0,
        contributor:       c.contributor,
        source:            "scheduled" as const,
      }));

      // Merge, sorted by amount descending so largest contributors appear first
      const merged = [...direct, ...scheduled].sort((a, b) => Number(b.amount) - Number(a.amount));
      setContributors(merged as unknown as Contributor[]);
      setLoading(false);
    }
    load();
  }, [id]);

  if (loading) {
    return (
      <TwoTonePage hero={
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ width: 180, height: 26, borderRadius: 8 }} className="shimmer" />
          <div style={{ width: 240, height: 14, borderRadius: 6 }} className="shimmer" />
        </div>
      }>
        <div style={{ padding: "0 18px", display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ height: 120, borderRadius: 16 }} className="shimmer" />
          <div style={{ height: 80, borderRadius: 16 }} className="shimmer" />
          {[...Array(5)].map((_, i) => (
            <div key={i} style={{ height: 60, borderRadius: 12 }} className="shimmer" />
          ))}
        </div>
      </TwoTonePage>
    );
  }

  if (notFound || !payout) {
    return (
      <TwoTonePage hero={<div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 22, color: "var(--hero-text)" }}>Payout not found</div>}>
        <div style={{ padding: "40px 18px", textAlign: "center" }}>
          <div style={{ fontSize: 44, marginBottom: 12 }}>🎂</div>
          <div style={{ fontSize: 14, color: "var(--text-muted)", marginBottom: 20 }}>
            This payout doesn't exist or doesn't belong to your account.
          </div>
          <button
            onClick={() => router.back()}
            style={{ padding: "11px 24px", borderRadius: 12, border: "none", background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 14, cursor: "pointer" }}
          >
            ← Go back
          </button>
        </div>
      </TwoTonePage>
    );
  }

  const isPaid    = payout.status === "completed" || payout.status === "paid";
  const bdYear    = new Date(payout.birthday_date).getFullYear();
  const mult      = `×${Number(payout.reputation_multiplier ?? 1).toFixed(2)}`;
  const bdDisplay = new Date(payout.birthday_date).toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric" });

  const breakdown = [
    { label: "Base pool",           val: payout.base_pool_amount,   color: "var(--text-primary)" },
    { label: "4% reserve deducted", val: -(payout.reserve_deduction ?? 0), color: "#EF4444" },
    { label: "Net base pool",       val: payout.net_base_pool,      color: "var(--text-primary)" },
    { label: `Reputation bonus (${mult})`, val: payout.reputation_bonus ?? 0, color: "#D4A820" },
    { label: "Voluntary boosts",    val: payout.voluntary_boosts ?? 0,  color: "#1A8FBF" },
    { label: "Escrow contributions",val: payout.escrow_gifts ?? 0,     color: "#8B5CF6" },
    { label: "Reserve used",        val: payout.reserve_used ?? 0,    color: "#22C55E" },
  ].filter(b => b.val !== 0);

  return (
    <TwoTonePage
      hero={
        <>
          <button
            onClick={() => router.back()}
            style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", cursor: "pointer", color: "var(--hero-muted)", fontSize: 13, fontWeight: 600, padding: 0, marginBottom: 10 }}
          >
            <ArrowLeft size={14} /> Back
          </button>
          <h1 style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 22, color: "var(--hero-text)", margin: "0 0 4px" }}>
            🎂 <span style={{ color: "#F0C93A" }}>{bdYear} Birthday Payout</span>
          </h1>
          <p style={{ fontSize: 13, color: "var(--hero-muted)", margin: 0 }}>{bdDisplay}</p>
        </>
      }
      heroPaddingBottom={36}
    >
      <div style={{ padding: "0 18px", display: "flex", flexDirection: "column", gap: 14, color: "var(--text-primary)" }}>

        {/* Total payout hero */}
        <div style={{ background: isPaid ? "rgba(34,197,94,0.06)" : "rgba(212,168,32,0.06)", border: `1px solid ${isPaid ? "rgba(34,197,94,0.2)" : "rgba(212,168,32,0.2)"}`, borderRadius: 20, padding: "24px", textAlign: "center" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>Total Payout</div>
          <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: "clamp(32px,6vw,48px)", color: isPaid ? "#22C55E" : "#F0C93A", marginBottom: 10 }}>
            ₦{fmt(payout.total_payout ?? 0)}
          </div>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 14px", borderRadius: 99, background: isPaid ? "rgba(34,197,94,0.12)" : "rgba(212,168,32,0.12)", color: isPaid ? "#22C55E" : "#F0C93A", fontWeight: 700, fontSize: 12 }}>
            {isPaid ? "✓ Received" : "⏳ Pending"}
            {isPaid && payout.processed_at && (
              <span style={{ color: isPaid ? "#86EFAC" : "#FDE68A", fontWeight: 400 }}>
                &nbsp;· {new Date(payout.processed_at).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}
              </span>
            )}
          </div>
        </div>

        {/* Quick stats */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
          {[
            { Icon: Users,    label: "Contributors",  val: String(payout.contributors_count ?? 0), color: "#1A8FBF" },
            { Icon: TrendingUp, label: "Multiplier",  val: mult,                                   color: "#D4A820" },
            { Icon: Cake,     label: "Defaulters",    val: String(payout.defaulters_count ?? 0),   color: "#EF4444" },
          ].map(s => (
            <div key={s.label} style={{ background: "var(--bg-secondary)", border: "1px solid var(--border-default)", borderRadius: 14, padding: "14px 10px", textAlign: "center" }}>
              <s.Icon size={18} color={s.color} strokeWidth={1.8} style={{ marginBottom: 6 }} />
              <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 18, color: s.color, marginBottom: 2 }}>{s.val}</div>
              <div style={{ fontSize: 10, fontWeight: 600, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.05em" }}>{s.label}</div>
            </div>
          ))}
        </div>

        {/* Breakdown */}
        {breakdown.length > 0 && (
          <div style={{ background: "var(--bg-secondary)", border: "1px solid var(--border-default)", borderRadius: 16, padding: "18px 20px" }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 14 }}>
              Breakdown
            </div>
            {breakdown.map((b, i) => (
              <div key={b.label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "9px 0", borderBottom: i < breakdown.length - 1 ? "1px solid var(--border-subtle)" : "none" }}>
                <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>{b.label}</span>
                <span style={{ fontSize: 13, fontWeight: 700, color: b.val < 0 ? "#EF4444" : b.color }}>
                  {b.val < 0 ? "-" : "+"}₦{fmt(Math.abs(b.val))}
                </span>
              </div>
            ))}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 12, paddingTop: 12, borderTop: "1px solid var(--border-default)" }}>
              <span style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 14, color: "var(--text-primary)" }}>Total</span>
              <span style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 16, color: isPaid ? "#22C55E" : "#F0C93A" }}>₦{fmt(payout.total_payout ?? 0)}</span>
            </div>
          </div>
        )}

        {/* Contributor list */}
        <div style={{ background: "var(--bg-secondary)", border: "1px solid var(--border-default)", borderRadius: 16, padding: "18px 20px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
            <Gift size={14} color="#D4A820" strokeWidth={2} />
            <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Contributors ({contributors.length})
            </span>
          </div>

          {contributors.length === 0 ? (
            <div style={{ textAlign: "center", padding: "28px 0" }}>
              <div style={{ fontSize: 36, marginBottom: 10 }}>📭</div>
              <div style={{ fontSize: 13, color: "var(--text-muted)" }}>No contributor details on record.</div>
            </div>
          ) : contributors.map((c, i) => {
            const name  = c.contributor?.full_name ?? "Community member";
            const role  = c.contributor?.role ?? "newcomer";
            const ac    = avatarColor(name);
            const early = c.days_early > 0 ? `${c.days_early}d early` : "On time";
            return (
              <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 0", borderBottom: i < contributors.length - 1 ? "1px solid var(--border-subtle)" : "none" }}>
                <div style={{ width: 38, height: 38, borderRadius: "50%", background: `linear-gradient(135deg,${ac},${ac}bb)`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 14, color: "white", flexShrink: 0 }}>
                  {name[0]?.toUpperCase()}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 2, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 10, fontWeight: 700, color: ROLE_COLORS[role] ?? "#888", textTransform: "capitalize" }}>{role}</span>
                    <span style={{ fontSize: 10, color: "var(--text-disabled)" }}>·</span>
                    <span style={{ fontSize: 10, color: "var(--text-muted)" }}>
                      {new Date(c.contribution_date).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}
                    </span>
                    {c.source === "direct" && (
                      <>
                        <span style={{ fontSize: 10, color: "var(--text-disabled)" }}>·</span>
                        <span style={{ fontSize: 10, color: c.days_early > 0 ? "#22C55E" : "var(--text-muted)", fontWeight: 600 }}>{early}</span>
                      </>
                    )}
                    <span style={{ fontSize: 9, padding: "1px 6px", borderRadius: 99, fontWeight: 700, background: c.source === "direct" ? "rgba(139,92,246,0.12)" : "rgba(26,143,191,0.12)", color: c.source === "direct" ? "#8B5CF6" : "#1A8FBF" }}>
                      {c.source === "direct" ? "Direct" : "Scheduled"}
                    </span>
                  </div>
                  {c.message && (
                    <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 4, fontStyle: "italic" }}>"{c.message}"</div>
                  )}
                </div>
                <div style={{ textAlign: "right", flexShrink: 0 }}>
                  <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 14, color: "#22C55E" }}>
                    ₦{fmt(Number(c.amount))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

      </div>
    </TwoTonePage>
  );
}
