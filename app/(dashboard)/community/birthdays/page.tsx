"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { getCachedProfile } from "@/lib/profile-cache";
import BirthdayProgressBar from "@/components/BirthdayProgressBar";
import RoleBadge from "@/components/RoleBadge";
import Link from "next/link";
import { Search, Calendar, Gift, RefreshCw } from "lucide-react";
import { Spinner } from "@/components/loading/Spinner";

interface BirthdayEntry {
  user_id:         string;
  full_name:       string;
  role:            string;
  account_health:  number;
  date_of_birth:   string;
  is_active:       boolean;
  birthday_date:   string | null;
  collected_amount: number;
  target_amount:   number;
  window_opens_at: string | null;
}

function daysUntilBirthday(dob: string): number {
  if (!dob) return 365;
  const today = new Date();
  const b     = new Date(dob);
  const next  = new Date(today.getFullYear(), b.getMonth(), b.getDate());
  if (next <= today) next.setFullYear(today.getFullYear() + 1);
  return Math.ceil((next.getTime() - today.getTime()) / 86400000);
}

export default function CommunityBirthdaysPage() {
  const supabase                        = createClient();
  const [entries, setEntries]           = useState<BirthdayEntry[]>([]);
  const [loading, setLoading]           = useState(true);
  const [search, setSearch]             = useState("");
  const [filter, setFilter]             = useState<"active" | "upcoming" | "all">("active");
  const [communityId, setCommunityId]   = useState<string | null>(null);

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setLoading(false); return; }

    const prof = await getCachedProfile(supabase, user.id);

    if (!prof?.community_id) { setLoading(false); return; }
    setCommunityId(prof.community_id);
    setLoading(false); // page skeleton renders; data loads below

    // Get all verified community members
    const { data: members } = await supabase
      .from("community_members")
      .select(`
        user_id,
        profiles!user_id (full_name, role, account_health, date_of_birth)
      `)
      .eq("community_id", prof.community_id);

    if (!members) { setLoading(false); return; }

    const userIds = members.map((m: any) => m.user_id);

    // Get active birthday progress
    const { data: progresses } = await supabase
      .from("birthday_progress")
      .select("user_id,target_amount,collected_amount,voluntary_gifts,is_active,birthday_date,window_opens_at")
      .in("user_id", userIds)
      .eq("birthday_year", new Date().getFullYear());

    const progressMap: Record<string, any> = {};
    (progresses || []).forEach((p: any) => { progressMap[p.user_id] = p; });

    const results: BirthdayEntry[] = members.map((m: any) => {
      const p   = m.profiles;
      const bp  = progressMap[m.user_id] || {};
      return {
        user_id:         m.user_id,
        full_name:       p?.full_name  || "Unknown",
        role:            p?.role       || "newcomer",
        account_health:  p?.account_health || 60,
        date_of_birth:   p?.date_of_birth  || "",
        is_active:       bp.is_active       || false,
        birthday_date:   bp.birthday_date   || null,
        collected_amount: Number(bp.collected_amount || 0) + Number(bp.voluntary_gifts || 0),
        target_amount:   Number(bp.target_amount      || 0),
        window_opens_at: bp.window_opens_at || null,
      };
    });

    // Sort: high-standing active first, then other active, then upcoming
    results.sort((a, b) => {
      if (a.is_active && !b.is_active) return -1;
      if (!a.is_active && b.is_active) return 1;
      if (a.is_active && b.is_active) {
        if (a.account_health >= 95 && b.account_health < 95) return -1;
        if (b.account_health >= 95 && a.account_health < 95) return 1;
      }
      return daysUntilBirthday(a.date_of_birth) - daysUntilBirthday(b.date_of_birth);
    });

    setEntries(results);
  }

  const filtered = entries.filter(e => {
    const matchSearch = !search || e.full_name.toLowerCase().includes(search.toLowerCase());
    if (!matchSearch) return false;
    if (filter === "active")   return e.is_active;
    if (filter === "upcoming") return !e.is_active && daysUntilBirthday(e.date_of_birth) <= 30;
    return true;
  });

  const activeCount   = entries.filter(e => e.is_active).length;
  const upcomingCount = entries.filter(e => !e.is_active && daysUntilBirthday(e.date_of_birth) <= 30).length;

  const goldText: React.CSSProperties = {
    background: "linear-gradient(135deg,#D4A820,#F0C93A)",
    WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text",
  };

  return (
    <div style={{ color: "var(--text-primary, white)" }}>
      <style>{`
        .bday-card { transition: background 0.2s; }
        .bday-card:hover { background: rgba(255,255,255,0.025) !important; }
        [data-theme="light"] .bday-card { border-color: var(--border-default) !important; background: var(--bg-card) !important; }
        [data-theme="light"] .bday-card:hover { background: var(--bg-card-hover) !important; }
        [data-theme="light"] .bday-search { background: var(--bg-input) !important; border-color: var(--border-input) !important; color: var(--text-primary) !important; }
        [data-theme="light"] .bday-filter-btn { background: var(--bg-input) !important; color: var(--text-muted) !important; }
      `}</style>

      {/* Header */}
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: "clamp(22px,3vw,28px)", marginBottom: 4 }}>
          🎂 Community <span style={goldText}>Birthdays</span>
        </h1>
        <p style={{ fontSize: 14, color: "rgba(255,255,255,0.4)" }}>
          Contribute to active birthday payouts and see who's celebrating soon.
        </p>
      </div>

      {/* Stats row */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))", gap: 12, marginBottom: 24 }}>
        {[
          { label: "Active Windows", val: activeCount,   color: "#22C55E", icon: "🟢" },
          { label: "Upcoming (30d)", val: upcomingCount, color: "#D4A820", icon: "📅" },
          { label: "Total Members",  val: entries.length, color: "#1A8FBF", icon: "👥" },
        ].map(s => (
          <div key={s.label} className="bday-card" style={{
            background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)",
            borderRadius: 14, padding: "16px",
          }}>
            <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 22, color: s.color, marginBottom: 2 }}>
              {s.icon} {s.val}
            </div>
            <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
              {s.label}
            </div>
          </div>
        ))}
      </div>

      {/* Search + filter */}
      <div style={{ display: "flex", gap: 10, marginBottom: 20, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 180, position: "relative" }}>
          <Search size={14} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "rgba(255,255,255,0.35)" }} />
          <input
            className="bday-search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search members…"
            style={{
              width: "100%", padding: "10px 12px 10px 34px", borderRadius: 10,
              background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
              color: "var(--text-primary, white)", fontSize: 14, outline: "none",
              boxSizing: "border-box",
            }}
          />
        </div>
        {(["active","upcoming","all"] as const).map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className="bday-filter-btn"
            style={{
              padding: "10px 16px", borderRadius: 10, border: "none", cursor: "pointer",
              background: filter === f ? "rgba(212,168,32,0.12)" : "rgba(255,255,255,0.05)",
              color:      filter === f ? "#F0C93A" : "rgba(255,255,255,0.45)",
              outline:    filter === f ? "1px solid rgba(212,168,32,0.25)" : "1px solid transparent",
              fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 600, fontSize: 13,
              textTransform: "capitalize",
            }}
          >
            {f}
          </button>
        ))}
        <button onClick={load} style={{
          padding: "10px 12px", borderRadius: 10, border: "none", cursor: "pointer",
          background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.4)", display: "flex", alignItems: "center", gap: 6,
        }}>
          {loading ? <Spinner size={14} color="rgba(255,255,255,0.5)" /> : <RefreshCw size={14} />}
        </button>
      </div>

      {/* List */}
      {loading ? (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: "60px 0", gap: 10 }}>
          <Spinner size={16} />
          <div style={{ color: "rgba(255,255,255,0.4)", fontSize: 13, fontFamily: "system-ui, -apple-system, sans-serif" }}>Loading…</div>
        </div>
      ) : filtered.length === 0 ? (
        <div style={{ textAlign: "center", padding: "60px 0" }}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>🎂</div>
          <div style={{ color: "rgba(255,255,255,0.35)", fontSize: 14 }}>
            {filter === "active" ? "No active birthday windows right now." : "No birthdays matching your filter."}
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {filtered.map(e => {
            const daysLeft = daysUntilBirthday(e.date_of_birth);
            return (
              <div
                key={e.user_id}
                className="bday-card"
                style={{
                  background: "rgba(255,255,255,0.02)",
                  border: e.account_health >= 95 && e.is_active
                    ? "1px solid rgba(212,168,32,0.4)"
                    : "1px solid rgba(255,255,255,0.07)",
                  borderRadius: 16,
                  padding: "20px",
                  order: e.account_health >= 95 ? -1 : 0,
                }}
              >
                {/* Top row */}
                <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: e.is_active ? 14 : 0 }}>
                  <div style={{ width: 44, height: 44, borderRadius: "50%",
                    background: `linear-gradient(135deg, #D4A820, #F0C93A)`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 18, color: "#0A1628",
                    flexShrink: 0,
                  }}>
                    {e.full_name[0]?.toUpperCase()}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary, white)", fontFamily: "system-ui, -apple-system, sans-serif" }}>
                        {e.full_name}
                      </span>
                      <RoleBadge role={e.role} size="sm" />
                      {e.account_health >= 95 && (
                        <span style={{ fontSize: 10, padding: "2px 8px", borderRadius: 99,
                          background: "rgba(212,168,32,0.15)", color: "#F0C93A",
                          border: "1px solid rgba(212,168,32,0.3)", fontWeight: 700 }}>
                          ⭐ High Standing
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)", marginTop: 2 }}>
                      {e.is_active ? "🟢 Window open" : daysLeft === 0 ? "🎉 Today!" : `📅 In ${daysLeft} day${daysLeft === 1 ? "" : "s"}`}
                    </div>
                  </div>

                  {!e.is_active && (
                    <div style={{ textAlign: "right", flexShrink: 0 }}>
                      <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 20,
                        color: daysLeft <= 7 ? "#D4A820" : "rgba(255,255,255,0.4)" }}>
                        {daysLeft}d
                      </div>
                      <div style={{ fontSize: 10, color: "rgba(255,255,255,0.3)" }}>away</div>
                    </div>
                  )}
                </div>

                {/* Progress bar (only when window is open) */}
                {e.is_active && (
                  <BirthdayProgressBar
                    userId={e.user_id}
                    userName={e.full_name}
                    userHealth={e.account_health}
                    compact
                  />
                )}
              </div>
            );
          })}
        </div>
      )}

    </div>
  );
}
