"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type User = {
  id: string;
  full_name: string;
  username?: string;
  tier: string;
  role: string;
  cely_balance: number;
  wallet_balance: number;
  account_health_score: number;
  engagement_score: number;
  is_verified: boolean;
  is_admin: boolean;
  date_of_birth?: string;
  phone?: string;
  created_at: string;
};

const TIER_COLORS: Record<string, string> = {
  starter: "#1A8FBF", standard: "#D4A820", premium: "#8B5CF6", elite: "#EF4444",
};
const ROLE_COLORS: Record<string, string> = {
  newcomer: "#888888", contributor: "#1A8FBF",
  reliable: "#22C55E", champion: "#D4A820", legend: "#8B5CF6",
};
const ROLES = ["newcomer","contributor","reliable","champion","legend"];

function fmt(n: number) { return n.toLocaleString("en-NG"); }
function timeAgo(d: string) {
  const diff = Date.now() - new Date(d).getTime();
  const days = Math.floor(diff / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days}d ago`;
}

export default function AdminUsers() {
  const supabase = createClient();
  const [users,      setUsers]      = useState<User[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [search,     setSearch]     = useState("");
  const [filterTier, setFilterTier] = useState("all");
  const [filterRole, setFilterRole] = useState("all");
  const [filterVerif,setFilterVerif]= useState("all");
  const [selected,   setSelected]   = useState<User | null>(null);
  const [saving,     setSaving]     = useState(false);
  const [toast,      setToast]      = useState("");

  useEffect(() => { loadUsers(); }, []);

  async function loadUsers() {
    const { data } = await supabase.from("profiles").select("*").order("created_at", { ascending: false });
    if (data) setUsers(data as User[]);
    setLoading(false);
  }

  async function updateUser(id: string, updates: Partial<User>) {
    setSaving(true);
    await supabase.from("profiles").update(updates).eq("id", id);
    setUsers(prev => prev.map(u => u.id === id ? { ...u, ...updates } : u));
    if (selected?.id === id) setSelected(s => s ? { ...s, ...updates } : s);
    setSaving(false);
    setToast("User updated successfully");
    setTimeout(() => setToast(""), 3000);
  }

  async function verifyUser(u: User) {
    await updateUser(u.id, {
      is_verified: true,
      cely_balance: (u.cely_balance || 0) + 800,
      account_health_score: Math.min((u.account_health_score || 0) + 20, 100),
    });
    await supabase.from("notifications").insert({
      user_id: u.id,
      title: "Identity Verified ✅",
      message: "An admin has verified your identity. +800 $CELY added. Your Early Adopter badge is now active.",
      type: "success",
    });
  }

  const filtered = users.filter(u => {
    if (search && !u.full_name.toLowerCase().includes(search.toLowerCase()) && !(u.username || "").includes(search.toLowerCase())) return false;
    if (filterTier !== "all" && u.tier !== filterTier) return false;
    if (filterRole !== "all" && u.role !== filterRole) return false;
    if (filterVerif === "verified"   && !u.is_verified) return false;
    if (filterVerif === "unverified" && u.is_verified)  return false;
    return true;
  });

  const INPUT: React.CSSProperties = {
    padding: "8px 12px", background: "rgba(255,255,255,0.05)",
    border: "1px solid rgba(255,255,255,0.1)", borderRadius: 9,
    color: "white", fontSize: 13, outline: "none", fontFamily: "DM Sans, sans-serif",
  };

  return (
    <div style={{ color: "white" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 24, flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 26, color: "white", marginBottom: 4 }}>User Management</h1>
          <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 14 }}>{users.length} total users · {users.filter(u => u.is_verified).length} verified</p>
        </div>
      </div>

      {toast && (
        <div style={{ marginBottom: 16, padding: "12px 16px", background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.25)", borderRadius: 10, fontSize: 13, color: "#86EFAC" }}>
          ✅ {toast}
        </div>
      )}

      {/* Filters */}
      <div style={{ display: "flex", gap: 10, marginBottom: 20, flexWrap: "wrap" }}>
        <div style={{ position: "relative", flex: 1, minWidth: 200 }}>
          <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "rgba(255,255,255,0.3)", pointerEvents: "none", fontSize: 13 }}>🔍</span>
          <input style={{ ...INPUT, width: "100%", paddingLeft: 30 }} placeholder="Search by name or username…" value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <select style={{ ...INPUT }} value={filterTier} onChange={e => setFilterTier(e.target.value)}>
          <option value="all">All tiers</option>
          {["starter","standard","premium","elite"].map(t => <option key={t} value={t}>{t}</option>)}
        </select>
        <select style={{ ...INPUT }} value={filterRole} onChange={e => setFilterRole(e.target.value)}>
          <option value="all">All roles</option>
          {ROLES.map(r => <option key={r} value={r}>{r}</option>)}
        </select>
        <select style={{ ...INPUT }} value={filterVerif} onChange={e => setFilterVerif(e.target.value)}>
          <option value="all">All verification</option>
          <option value="verified">Verified only</option>
          <option value="unverified">Unverified only</option>
        </select>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: selected ? "1fr 360px" : "1fr", gap: 16 }}>

        {/* Table */}
        <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, overflow: "hidden" }}>
          {loading ? (
            <div style={{ padding: "60px", textAlign: "center", color: "rgba(255,255,255,0.3)", fontSize: 14 }}>Loading users…</div>
          ) : filtered.length === 0 ? (
            <div style={{ padding: "60px", textAlign: "center", color: "rgba(255,255,255,0.3)", fontSize: 14 }}>No users match your filters</div>
          ) : (
            <>
              {/* Table header */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 100px 100px 90px 90px 80px 100px", gap: 8, padding: "12px 16px", borderBottom: "1px solid rgba(255,255,255,0.06)", fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,0.35)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                <div>User</div>
                <div>Tier</div>
                <div>Role</div>
                <div>$CELY</div>
                <div>Wallet</div>
                <div>Verified</div>
                <div>Joined</div>
              </div>

              {filtered.map((u, i) => (
                <div
                  key={u.id}
                  onClick={() => setSelected(selected?.id === u.id ? null : u)}
                  style={{
                    display: "grid", gridTemplateColumns: "1fr 100px 100px 90px 90px 80px 100px",
                    gap: 8, padding: "12px 16px", cursor: "pointer",
                    borderBottom: i < filtered.length - 1 ? "1px solid rgba(255,255,255,0.04)" : "none",
                    background: selected?.id === u.id ? "rgba(212,168,32,0.06)" : "transparent",
                    transition: "background 0.15s",
                  }}
                  onMouseOver={e => { if (selected?.id !== u.id) e.currentTarget.style.background = "rgba(255,255,255,0.02)"; }}
                  onMouseOut={e => { if (selected?.id !== u.id) e.currentTarget.style.background = "transparent"; }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                    <div style={{ width: 30, height: 30, borderRadius: "50%", background: `${ROLE_COLORS[u.role]}22`, border: `1px solid ${ROLE_COLORS[u.role]}44`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontFamily: "Syne, sans-serif", fontWeight: 800, color: ROLE_COLORS[u.role], flexShrink: 0 }}>
                      {u.full_name?.[0]?.toUpperCase()}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: "white", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{u.full_name}</div>
                      <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)" }}>@{u.username || "no handle"}</div>
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center" }}>
                    <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 99, background: `${TIER_COLORS[u.tier]}18`, color: TIER_COLORS[u.tier], border: `1px solid ${TIER_COLORS[u.tier]}33`, textTransform: "capitalize" }}>{u.tier}</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center" }}>
                    <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 99, background: `${ROLE_COLORS[u.role]}18`, color: ROLE_COLORS[u.role], border: `1px solid ${ROLE_COLORS[u.role]}33`, textTransform: "capitalize" }}>{u.role}</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", fontSize: 12, color: "#F0C93A", fontWeight: 700 }}>{fmt(u.cely_balance || 0)}</div>
                  <div style={{ display: "flex", alignItems: "center", fontSize: 12, color: "#22C55E", fontWeight: 600 }}>₦{fmt(u.wallet_balance || 0)}</div>
                  <div style={{ display: "flex", alignItems: "center", fontSize: 14 }}>{u.is_verified ? "✅" : "⭕"}</div>
                  <div style={{ display: "flex", alignItems: "center", fontSize: 11, color: "rgba(255,255,255,0.35)" }}>{timeAgo(u.created_at)}</div>
                </div>
              ))}
            </>
          )}
        </div>

        {/* User detail panel */}
        {selected && (
          <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "22px", height: "fit-content" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
              <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 16, color: "white" }}>
                {selected.full_name}
              </div>
              <button onClick={() => setSelected(null)} style={{ background: "none", border: "none", color: "rgba(255,255,255,0.4)", fontSize: 18, cursor: "pointer" }}>✕</button>
            </div>

            {/* Details */}
            {[
              { label: "User ID",    val: selected.id.slice(0, 8) + "…" },
              { label: "Username",   val: `@${selected.username || "none"}` },
              { label: "Tier",       val: selected.tier },
              { label: "Role",       val: selected.role },
              { label: "$CELY",      val: fmt(selected.cely_balance || 0) },
              { label: "Wallet",     val: `₦${fmt(selected.wallet_balance || 0)}` },
              { label: "AHS",        val: `${selected.account_health_score || 0}/100` },
              { label: "ES",         val: `${selected.engagement_score || 0}/100` },
              { label: "Verified",   val: selected.is_verified ? "Yes ✅" : "No ⭕" },
              { label: "Admin",      val: selected.is_admin ? "Yes 🔴" : "No" },
              { label: "Joined",     val: new Date(selected.created_at).toLocaleDateString("en-NG") },
            ].map(r => (
              <div key={r.label} style={{ display: "flex", justifyContent: "space-between", padding: "7px 0", borderBottom: "1px solid rgba(255,255,255,0.05)", fontSize: 12 }}>
                <span style={{ color: "rgba(255,255,255,0.4)" }}>{r.label}</span>
                <span style={{ color: "white", fontWeight: 600 }}>{r.val}</span>
              </div>
            ))}

            {/* Actions */}
            <div style={{ marginTop: 18, display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,0.35)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 4 }}>
                Admin Actions
              </div>

              {!selected.is_verified && (
                <button
                  onClick={() => verifyUser(selected)}
                  disabled={saving}
                  style={{ padding: "9px 14px", borderRadius: 9, border: "none", cursor: "pointer", background: "rgba(34,197,94,0.1)", outline: "1px solid rgba(34,197,94,0.25)", color: "#86EFAC", fontSize: 13, fontWeight: 700, textAlign: "left" }}
                >
                  ✅ Verify identity (+800 $CELY)
                </button>
              )}

              {/* Promote/demote role */}
              <div>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", marginBottom: 6 }}>Change role</div>
                <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                  {ROLES.map(r => (
                    <button
                      key={r}
                      onClick={() => updateUser(selected.id, { role: r })}
                      disabled={saving || selected.role === r}
                      style={{
                        padding: "4px 10px", borderRadius: 8, border: "none", cursor: selected.role === r ? "default" : "pointer",
                        fontSize: 11, fontWeight: 700, textTransform: "capitalize", transition: "all 0.2s",
                        background: selected.role === r ? `${ROLE_COLORS[r]}22` : "rgba(255,255,255,0.04)",
                        color: selected.role === r ? ROLE_COLORS[r] : "rgba(255,255,255,0.4)",
                        outline: selected.role === r ? `1px solid ${ROLE_COLORS[r]}44` : "1px solid rgba(255,255,255,0.08)",
                      }}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              {/* Change tier */}
              <div>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", marginBottom: 6 }}>Change tier</div>
                <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                  {["starter","standard","premium","elite"].map(t => (
                    <button
                      key={t}
                      onClick={() => updateUser(selected.id, { tier: t })}
                      disabled={saving || selected.tier === t}
                      style={{
                        padding: "4px 10px", borderRadius: 8, border: "none", cursor: selected.tier === t ? "default" : "pointer",
                        fontSize: 11, fontWeight: 700, textTransform: "capitalize", transition: "all 0.2s",
                        background: selected.tier === t ? `${TIER_COLORS[t]}22` : "rgba(255,255,255,0.04)",
                        color: selected.tier === t ? TIER_COLORS[t] : "rgba(255,255,255,0.4)",
                        outline: selected.tier === t ? `1px solid ${TIER_COLORS[t]}44` : "1px solid rgba(255,255,255,0.08)",
                      }}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <button
                style={{ padding: "9px 14px", borderRadius: 9, border: "none", cursor: "pointer", background: "rgba(239,68,68,0.1)", outline: "1px solid rgba(239,68,68,0.2)", color: "#FCA5A5", fontSize: 13, fontWeight: 700, textAlign: "left", marginTop: 4 }}
              >
                🚩 Flag this account
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}