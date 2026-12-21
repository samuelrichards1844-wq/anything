"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  RefreshCw, Bell, CreditCard,
  Gift, CheckCircle, AlertCircle, Zap, TrendingUp, Unlock,
} from "lucide-react";
import { Spinner } from "@/components/loading/Spinner";

type PayoutRecord = {
  id: string;
  recipient_id: string;
  birthday_date: string;
  total_payout: number;
  contributors_count: number;
  defaulters_count: number;
  status: string;
  processed_at: string;
  profiles?: { full_name: string; tier: string; role: string };
};

type PendingPayout = {
  id: string;
  full_name: string;
  role: string;
  tier: string;
  avatar_url: string | null;
  balance_locked: number;
  birthday_date: string;
  days_overdue: number;
};

export default function AdminPayoutsPage() {
  const supabase = createClient();
  const [payouts,         setPayouts]         = useState<PayoutRecord[]>([]);
  const [pendingPayouts,  setPendingPayouts]   = useState<PendingPayout[]>([]);
  const [running,         setRunning]          = useState<string | null>(null);
  const [result,          setResult]           = useState<any | null>(null);
  const [loading,         setLoading]          = useState(true);
  const [pendingLoading,  setPendingLoading]   = useState(true);
  const [stats,           setStats]            = useState({
    totalPaidOut: 0, totalPayouts: 0,
    pendingToday: 0, defaultRate: 0,
  });

  useEffect(() => {
    loadPayouts();
    loadPendingPayouts();
  }, []);

  async function loadPendingPayouts() {
    setPendingLoading(true);
    const today = new Date().toISOString().split("T")[0];
    const { data: progress } = await supabase
      .from("birthday_progress")
      .select("user_id, birthday_date")
      .eq("payout_processed", false)
      .lte("birthday_date", today);

    if (!progress || progress.length === 0) {
      setPendingPayouts([]);
      setPendingLoading(false);
      return;
    }

    const userIds = progress.map(p => p.user_id);
    const bdayMap: Record<string, string> = Object.fromEntries(progress.map(p => [p.user_id, p.birthday_date]));

    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, full_name, role, tier, avatar_url, balance_locked")
      .in("id", userIds)
      .gt("balance_locked", 0);

    if (!profiles) { setPendingLoading(false); return; }

    const now = new Date();
    const pending: PendingPayout[] = profiles.map(p => {
      const bday = new Date(bdayMap[p.id]);
      const daysOverdue = Math.floor((now.getTime() - bday.getTime()) / 86400000);
      return {
        id:            p.id,
        full_name:     p.full_name,
        role:          p.role,
        tier:          p.tier,
        avatar_url:    p.avatar_url,
        balance_locked: Number(p.balance_locked),
        birthday_date: bdayMap[p.id],
        days_overdue:  Math.max(0, daysOverdue),
      };
    });

    setPendingPayouts(pending);
    setPendingLoading(false);
  }

  async function loadPayouts() {
    setLoading(true);
    const { data } = await supabase
      .from("birthday_payouts")
      .select("*, profiles!recipient_id(full_name, tier, role)")
      .order("birthday_date", { ascending: false })
      .limit(50);

    if (data) {
      setPayouts(data as PayoutRecord[]);
      setStats({
        totalPaidOut:  data.reduce((s, p) => s + Number(p.total_payout || 0), 0),
        totalPayouts:  data.length,
        pendingToday:  data.filter(p => p.status === "pending").length,
        defaultRate:   data.length > 0
          ? Math.round((data.reduce((s, p) => s + (p.defaulters_count || 0), 0) /
              Math.max(data.reduce((s, p) => s + (p.contributors_count || 1), 0), 1)) * 100)
          : 0,
      });
    }
    setLoading(false);
  }

  async function runAction(action: string, extraBody?: Record<string, string>) {
    setRunning(action);
    setResult(null);
    try {
      const res = await fetch("/api/payout/trigger", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ action, ...extraBody }),
      });
      const data = await res.json();
      setResult({ action, ...data });
      await Promise.all([loadPayouts(), loadPendingPayouts()]);
    } catch (e) {
      setResult({ error: String(e) });
    } finally {
      setRunning(null);
    }
  }

  const goldText = {
    background: "linear-gradient(135deg,#D4A820,#F0C93A)",
    WebkitBackgroundClip: "text" as const,
    WebkitTextFillColor: "transparent" as const,
    backgroundClip: "text" as const,
  };

  const ACTIONS = [
    { id: "reminders",       Icon: Bell,       color: "#1A8FBF", label: "Send Reminders",         desc: "Send 48h and 24h alerts for upcoming birthday contributions" },
    { id: "contributions",   Icon: CreditCard, color: "#D4A820", label: "Process Contributions",   desc: "Auto-debit today's birthday contributions from member wallets" },
    { id: "payouts",         Icon: Gift,       color: "#22C55E", label: "Process Payouts",         desc: "Calculate and credit birthday payouts to today's celebrants" },
    { id: "birthday_engine", Icon: Zap,        color: "#8B5CF6", label: "Run Birthday Engine",     desc: "Run the full daily birthday engine: open windows, process payouts, health updates, role checks" },
    { id: "birthday_alerts", Icon: Bell,       color: "#F97316", label: "Send Birthday Alerts",    desc: "Send 3-day (or 5-day for high-standing) window-open notifications to all community members" },
    { id: "role_upgrades",   Icon: TrendingUp, color: "#22C55E", label: "Check Role Upgrades",     desc: "Evaluate all verified members for role upgrades (Newcomer → Contributor → … → Odogwu)" },
  ];

  return (
    <div style={{ color: "white" }}>
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 26, color: "white", marginBottom: 4 }}>
          Birthday <span style={goldText}>Payout Engine</span>
        </h1>
        <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 14 }}>
          Monitor and manually trigger the birthday contribution and payout system.
          Runs automatically at midnight WAT every day.
        </p>
      </div>

      {/* Pending Payouts */}
      <div style={{ background: "rgba(212,168,32,0.05)", border: "1px solid rgba(212,168,32,0.2)", borderRadius: 16, overflow: "hidden", marginBottom: 24 }}>
        <div style={{ padding: "18px 20px", borderBottom: "1px solid rgba(212,168,32,0.12)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#D4A820", textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Pending Payouts {pendingPayouts.length > 0 && <span style={{ background: "rgba(212,168,32,0.2)", borderRadius: 99, padding: "1px 8px", marginLeft: 6 }}>{pendingPayouts.length}</span>}
            </div>
            <div style={{ fontSize: 12, color: "rgba(255,255,255,0.35)", marginTop: 2 }}>
              Birthday has passed — funds locked, awaiting admin release
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              onClick={() => { loadPendingPayouts(); }}
              style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 8, border: "none", cursor: "pointer", background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.5)", fontSize: 12, fontWeight: 600 }}
            >
              {pendingLoading ? <Spinner size={12} color="rgba(255,255,255,0.5)" /> : <RefreshCw size={12} />}
              Refresh
            </button>
            {pendingPayouts.length > 0 && (
              <button
                onClick={() => runAction("unlock_payouts")}
                disabled={!!running}
                style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 14px", borderRadius: 8, border: "1px solid rgba(212,168,32,0.4)", cursor: running ? "not-allowed" : "pointer", background: "rgba(212,168,32,0.12)", color: "#D4A820", fontSize: 12, fontWeight: 700 }}
              >
                {running === "unlock_payouts" ? <Spinner size={12} color="#D4A820" /> : <Unlock size={12} />}
                Release All ({pendingPayouts.length})
              </button>
            )}
          </div>
        </div>

        {pendingLoading ? (
          <div style={{ padding: "32px", textAlign: "center", color: "rgba(255,255,255,0.3)", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
            <Spinner size={14} /> Loading…
          </div>
        ) : pendingPayouts.length === 0 ? (
          <div style={{ padding: "32px", textAlign: "center", color: "rgba(255,255,255,0.3)", fontSize: 13 }}>
            No pending payouts — all birthdays have been settled.
          </div>
        ) : (
          <div>
            {pendingPayouts.map((p, i) => (
              <div
                key={p.id}
                style={{
                  display: "grid", gridTemplateColumns: "1fr 130px 140px 110px 110px",
                  gap: 8, padding: "14px 20px", alignItems: "center",
                  borderBottom: i < pendingPayouts.length - 1 ? "1px solid rgba(212,168,32,0.08)" : "none",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={{ width: 32, height: 32, borderRadius: "50%", background: "rgba(212,168,32,0.15)", border: "1px solid rgba(212,168,32,0.3)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 800, color: "#D4A820", flexShrink: 0 }}>
                    {p.full_name[0]?.toUpperCase()}
                  </div>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "white" }}>{p.full_name}</div>
                    <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", textTransform: "capitalize" }}>{p.tier} · {p.role}</div>
                  </div>
                </div>
                <div style={{ fontSize: 12, color: "rgba(255,255,255,0.5)" }}>
                  {new Date(p.birthday_date).toLocaleDateString("en-NG", { day: "numeric", month: "short" })}
                </div>
                <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 15, color: "#D4A820" }}>
                  ₦{p.balance_locked.toLocaleString("en-NG")}
                </div>
                <div style={{ fontSize: 12, color: p.days_overdue > 2 ? "#EF4444" : "#F97316", fontWeight: 600 }}>
                  {p.days_overdue === 0 ? "Today" : `${p.days_overdue}d overdue`}
                </div>
                <div>
                  <button
                    onClick={() => runAction("release_one", { user_id: p.id })}
                    disabled={!!running}
                    style={{
                      padding: "6px 14px", borderRadius: 8, fontSize: 12, fontWeight: 700,
                      border: "1px solid rgba(34,197,94,0.35)", background: "rgba(34,197,94,0.1)",
                      color: "#22C55E", cursor: running ? "not-allowed" : "pointer",
                      display: "flex", alignItems: "center", gap: 5,
                    }}
                  >
                    {running === `release_one` ? <Spinner size={11} color="#22C55E" /> : <Unlock size={11} />}
                    Pay Now
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Stats */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, marginBottom: 24 }}>
        {[
          { label: "Total Paid Out",  val: `₦${stats.totalPaidOut.toLocaleString("en-NG")}`, color: "#22C55E" },
          { label: "Total Payouts",   val: stats.totalPayouts,                                color: "#D4A820" },
          { label: "Pending Today",   val: stats.pendingToday,                                color: "#F97316" },
          { label: "Default Rate",    val: `${stats.defaultRate}%`,                           color: stats.defaultRate > 10 ? "#EF4444" : "#22C55E" },
        ].map(s => (
          <div key={s.label} style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 14, padding: "16px" }}>
            <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 22, color: s.color, marginBottom: 4 }}>{s.val}</div>
            <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.05em" }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Manual triggers */}
      <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "22px", marginBottom: 20 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 16 }}>
          Manual Engine Controls
        </div>
        <p style={{ fontSize: 13, color: "rgba(255,255,255,0.45)", lineHeight: 1.7, marginBottom: 20 }}>
          The engine runs automatically every night. Use these controls to manually trigger each step during testing or if the automatic job fails.
          Legacy order: Reminders → Contributions → Payouts. New system: use <strong style={{ color: "#8B5CF6" }}>Run Birthday Engine</strong> to run all steps at once.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12, marginBottom: 16 }}>
          {ACTIONS.map(a => (
            <button
              key={a.id}
              onClick={() => runAction(a.id)}
              disabled={!!running}
              style={{
                padding: "16px", borderRadius: 14, border: "none", cursor: running ? "not-allowed" : "pointer",
                background: `${a.color}12`, outline: `1px solid ${a.color}33`,
                textAlign: "left", transition: "all 0.2s", opacity: running && running !== a.id ? 0.5 : 1,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                {running === a.id
                  ? <Spinner size={20} color={a.color} />
                  : <a.Icon size={20} color={a.color} strokeWidth={1.8} />}
                <span style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 15, color: a.color }}>
                  {running === a.id ? "Running…" : a.label}
                </span>
              </div>
              <p style={{ fontSize: 12, color: "rgba(255,255,255,0.45)", lineHeight: 1.5, margin: 0 }}>{a.desc}</p>
            </button>
          ))}
        </div>

        {/* Result display */}
        {result && (
          <div style={{
            padding: "16px", borderRadius: 12,
            background: result.error ? "rgba(239,68,68,0.08)" : "rgba(34,197,94,0.08)",
            border: `1px solid ${result.error ? "rgba(239,68,68,0.2)" : "rgba(34,197,94,0.2)"}`,
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
              {result.error
                ? <AlertCircle size={16} color="#EF4444" />
                : <CheckCircle size={16} color="#22C55E" />}
              <span style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 14, color: result.error ? "#FCA5A5" : "#86EFAC" }}>
                {result.error ? "Error" : "Completed"}
              </span>
            </div>
            <pre style={{ fontSize: 12, color: "rgba(255,255,255,0.6)", overflow: "auto", margin: 0, fontFamily: "monospace", lineHeight: 1.6 }}>
              {JSON.stringify(result, null, 2)}
            </pre>
          </div>
        )}
      </div>

      {/* Payout history */}
      <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, overflow: "hidden" }}>
        <div style={{ padding: "18px 20px", borderBottom: "1px solid rgba(255,255,255,0.06)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
            Payout History
          </div>
          <button onClick={loadPayouts} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 8, border: "none", cursor: "pointer", background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.5)", fontSize: 12, fontWeight: 600 }}>
            {loading ? <Spinner size={12} color="rgba(255,255,255,0.5)" /> : <RefreshCw size={12} />}
            Refresh
          </button>
        </div>

        {payouts.length === 0 ? (
          <div style={{ padding: "60px", textAlign: "center", color: "rgba(255,255,255,0.3)" }}>
            {loading
              ? <span style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}><Spinner size={14} />Loading…</span>
              : "No payouts processed yet. The engine runs at midnight WAT."}
          </div>
        ) : (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 120px 140px 100px 90px 90px", gap: 8, padding: "11px 16px", borderBottom: "1px solid rgba(255,255,255,0.06)", fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,0.35)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
              <div>Recipient</div>
              <div>Date</div>
              <div>Total Payout</div>
              <div>Contributors</div>
              <div>Defaulters</div>
              <div>Status</div>
            </div>
            {payouts.map((p, i) => (
              <div
                key={p.id}
                style={{
                  display: "grid", gridTemplateColumns: "1fr 120px 140px 100px 90px 90px",
                  gap: 8, padding: "12px 16px", alignItems: "center",
                  borderBottom: i < payouts.length - 1 ? "1px solid rgba(255,255,255,0.04)" : "none",
                  transition: "background 0.15s",
                }}
                onMouseOver={e => e.currentTarget.style.background = "rgba(255,255,255,0.02)"}
                onMouseOut={e => e.currentTarget.style.background = "transparent"}
              >
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "white" }}>
                    {(p.profiles as any)?.full_name || "Unknown"}
                  </div>
                  <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", textTransform: "capitalize" }}>
                    {(p.profiles as any)?.tier} · {(p.profiles as any)?.role}
                  </div>
                </div>
                <div style={{ fontSize: 12, color: "rgba(255,255,255,0.6)" }}>
                  {new Date(p.birthday_date).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}
                </div>
                <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 15, color: "#22C55E" }}>
                  ₦{Number(p.total_payout).toLocaleString("en-NG")}
                </div>
                <div style={{ fontSize: 13, color: "white", fontWeight: 600 }}>
                  {p.contributors_count}
                </div>
                <div style={{ fontSize: 13, color: p.defaulters_count > 0 ? "#F97316" : "#22C55E", fontWeight: 600 }}>
                  {p.defaulters_count}
                </div>
                <div>
                  <span style={{
                    fontSize: 11, fontWeight: 700, padding: "2px 10px", borderRadius: 99,
                    background: p.status === "completed" ? "rgba(34,197,94,0.12)" : "rgba(249,115,22,0.12)",
                    color: p.status === "completed" ? "#22C55E" : "#F97316",
                    border: `1px solid ${p.status === "completed" ? "rgba(34,197,94,0.25)" : "rgba(249,115,22,0.25)"}`,
                    textTransform: "capitalize",
                  }}>
                    {p.status}
                  </span>
                </div>
              </div>
            ))}
          </>
        )}
      </div>

    </div>
  );
}