"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  CheckCircle, XCircle, UserPlus,
  Shield, Search, ChevronDown,
} from "lucide-react";
import { Spinner } from "@/components/loading/Spinner";

type User = {
  id:                   string;
  full_name:            string;
  username?:            string;
  tier:                 string;
  role:                 string;
  cely_balance:         number;
  wallet_balance:       number;
  wallet_address?:      string;
  account_health: number;
  engagement_score:     number;
  is_verified:          boolean;
  is_admin:             boolean;
  community_id?:        string;
  date_of_birth?:       string;
  created_at:           string;
};

type Community = {
  id:             string;
  name:           string;
  community_code: string;
  member_count:   number;
  max_members:    number;
  tier:           string;
};

const TIER_COLORS: Record<string, string> = {
  starter:"#1A8FBF", standard:"#D4A820", premium:"#8B5CF6", elite:"#EF4444",
};
const ROLE_COLORS: Record<string, string> = {
  newcomer:"#888", contributor:"#1A8FBF",
  reliable:"#22C55E", champion:"#D4A820", odogwu:"#8B5CF6",
};
const ROLES = ["newcomer","contributor","reliable","champion","odogwu"];

function fmt(n: number) { return n.toLocaleString("en-NG"); }
function timeAgo(d: string) {
  const days = Math.floor((Date.now() - new Date(d).getTime()) / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days}d ago`;
}

export default function AdminUsers() {
  const supabase = createClient();

  const [users,       setUsers]       = useState<User[]>([]);
  const [communities, setCommunities] = useState<Community[]>([]);
  const [loading,     setLoading]     = useState(true);
  const [search,      setSearch]      = useState("");
  const [filterTier,  setFilterTier]  = useState("all");
  const [filterVerif, setFilterVerif] = useState("all");
  const [selected,    setSelected]    = useState<User | null>(null);
  const [acting,      setActing]      = useState<string | null>(null);
  const [toast,       setToast]       = useState<{ msg: string; ok: boolean } | null>(null);
  const [showCommPicker, setShowCommPicker] = useState(false);
  const [commSearch,  setCommSearch]  = useState("");

  useEffect(() => {
    loadUsers();
    loadCommunities();
  }, []);

  async function loadUsers() {
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: false });
    if (data) setUsers(data as User[]);
    setLoading(false);
  }

  async function loadCommunities() {
    const { data } = await supabase
      .from("sub_communities")
      .select("id, name, community_code, member_count, max_members, tier")
      .eq("is_active", true)
      .order("member_count", { ascending: false });
    if (data) setCommunities(data as Community[]);
  }

  function showToast(msg: string, ok = true) {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 4000);
  }

  // ── VERIFY USER ──
  async function verifyUser(u: User) {
    setActing(u.id + "-verify");
    const res = await fetch("/api/admin/verify", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ user_id: u.id, action: "verify" }),
    });
    const data = await res.json();

    if (!res.ok) {
      showToast(data.error || "Verification failed", false);
    } else {
      setUsers(prev => prev.map(p => p.id === u.id ? { ...p, is_verified: true } : p));
      if (selected?.id === u.id) setSelected(s => s ? { ...s, is_verified: true } : s);
      showToast(data.message || `${u.full_name} verified successfully ✓`);
    }
    setActing(null);
  }

  // ── UNVERIFY USER ──
  async function unverifyUser(u: User) {
    if (!window.confirm(`Remove verification from ${u.full_name}?`)) return;
    setActing(u.id + "-unverify");
    const res = await fetch("/api/admin/verify", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ user_id: u.id, action: "unverify" }),
    });
    const data = await res.json();
    if (res.ok) {
      setUsers(prev => prev.map(p => p.id === u.id ? { ...p, is_verified: false } : p));
      if (selected?.id === u.id) setSelected(s => s ? { ...s, is_verified: false } : s);
      showToast("Verification removed");
    } else {
      showToast(data.error || "Failed", false);
    }
    setActing(null);
  }

  // ── CHANGE ROLE ──
  async function changeRole(u: User, role: string) {
    setActing(u.id + "-role");
    const res = await fetch("/api/admin/verify", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ user_id: u.id, action: "role", role }),
    });

    const j = await res.json().catch(() => ({}));
    const error = res.ok ? null : { message: j.error || "Couldn't change the role" };

    if (!error) {
      setUsers(prev => prev.map(p => p.id === u.id ? { ...p, role } : p));
      if (selected?.id === u.id) setSelected(s => s ? { ...s, role } : s);
      showToast(`Role updated to ${role}`);
    } else {
      showToast(`Failed: ${error.message}`, false);
    }
    setActing(null);
  }

  // ── ADD TO COMMUNITY ──
  async function addToCommunity(u: User, communityId: string) {
    setActing(u.id + "-community");
    setShowCommPicker(false);
    const res = await fetch("/api/admin/add-to-community", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ user_id: u.id, community_id: communityId }),
    });
    const data = await res.json();
    if (res.ok) {
      setUsers(prev => prev.map(p => p.id === u.id ? { ...p, community_id: communityId } : p));
      if (selected?.id === u.id) setSelected(s => s ? { ...s, community_id: communityId } : s);
      showToast(`${u.full_name} added to ${data.community_name}`);
    } else {
      showToast(data.error || "Failed to add to community", false);
    }
    setActing(null);
  }

  const isActing = (id: string) => acting?.startsWith(id);

  const filtered = users.filter(u => {
    if (search && !u.full_name.toLowerCase().includes(search.toLowerCase()) && !(u.username||"").includes(search.toLowerCase()) && !(u.wallet_address||"").includes(search)) return false;
    if (filterTier !== "all" && u.tier !== filterTier) return false;
    if (filterVerif === "verified"   && !u.is_verified) return false;
    if (filterVerif === "unverified" && u.is_verified)  return false;
    return true;
  });

  const filteredComms = communities.filter(c =>
    !commSearch || c.name.toLowerCase().includes(commSearch.toLowerCase()) || c.community_code.includes(commSearch.toUpperCase())
  );

  const INPUT: React.CSSProperties = {
    padding: "8px 12px", background: "rgba(255,255,255,0.05)",
    border: "1px solid rgba(255,255,255,0.1)", borderRadius: 9,
    color: "white", fontSize: 13, outline: "none", fontFamily: "system-ui, -apple-system, sans-serif",
  };

  return (
    <div style={{ color: "white" }}>

      {/* Toast */}
      {toast && (
        <div style={{
          position: "fixed", top: 20, right: 20, zIndex: 9999,
          padding: "12px 18px", borderRadius: 12, fontSize: 13, fontWeight: 600,
          background: toast.ok ? "rgba(34,197,94,0.15)" : "rgba(239,68,68,0.15)",
          border: `1px solid ${toast.ok ? "rgba(34,197,94,0.3)" : "rgba(239,68,68,0.3)"}`,
          color: toast.ok ? "#86EFAC" : "#FCA5A5",
          display: "flex", alignItems: "center", gap: 8,
          boxShadow: "0 8px 24px rgba(0,0,0,0.4)",
        }}>
          {toast.ok ? <CheckCircle size={14} /> : <XCircle size={14} />}
          {toast.msg}
        </div>
      )}

      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 24, flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 26, color: "white", marginBottom: 4 }}>
            User Management
          </h1>
          <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 14 }}>
            {users.length} total · {users.filter(u => u.is_verified).length} verified · {users.filter(u => !u.is_verified).length} pending
          </p>
        </div>
      </div>

      {/* Stats */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12, marginBottom: 20 }}>
        {[
          { label: "Total users",    val: users.length,                             color: "#1A8FBF" },
          { label: "Verified",       val: users.filter(u => u.is_verified).length,  color: "#22C55E" },
          { label: "Unverified",     val: users.filter(u => !u.is_verified).length, color: "#F97316" },
          { label: "No community",   val: users.filter(u => !u.community_id).length,color: "#888"    },
        ].map(s => (
          <div key={s.label} style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 14, padding: "14px 16px" }}>
            <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 22, color: s.color, marginBottom: 2 }}>{s.val}</div>
            <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.05em" }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div style={{ display: "flex", gap: 10, marginBottom: 20, flexWrap: "wrap" }}>
        <div style={{ position: "relative", flex: 1, minWidth: 200 }}>
          <Search size={14} color="rgba(255,255,255,0.3)" style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }} />
          <input style={{ ...INPUT, width: "100%", paddingLeft: 30 }} placeholder="Search name, username, wallet address…" value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <select style={INPUT} value={filterTier} onChange={e => setFilterTier(e.target.value)}>
          <option value="all">All tiers</option>
          {["starter","standard","premium","elite"].map(t => <option key={t} value={t}>{t}</option>)}
        </select>
        <select style={INPUT} value={filterVerif} onChange={e => setFilterVerif(e.target.value)}>
          <option value="all">All users</option>
          <option value="verified">Verified only</option>
          <option value="unverified">Unverified only</option>
        </select>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: selected ? "1fr 360px" : "1fr", gap: 16 }}>

        {/* Table */}
        <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, overflow: "hidden" }}>
          {loading ? (
            <div style={{ padding: "60px", display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
              <Spinner size={16} />
              <div style={{ color: "rgba(255,255,255,0.4)", fontSize: 13, fontFamily: "system-ui, -apple-system, sans-serif" }}>Loading users…</div>
            </div>
          ) : (
            <>
              {/* Header */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 90px 90px 80px 80px 80px", gap: 8, padding: "11px 16px", borderBottom: "1px solid rgba(255,255,255,0.06)", fontSize: 10, fontWeight: 700, color: "rgba(255,255,255,0.35)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                <div>User</div>
                <div>Tier</div>
                <div>Role</div>
                <div>Wallet</div>
                <div>Verified</div>
                <div>Joined</div>
              </div>

              {filtered.length === 0 ? (
                <div style={{ padding: "40px", textAlign: "center", color: "rgba(255,255,255,0.3)", fontSize: 13 }}>No users match filters</div>
              ) : filtered.map((u, i) => (
                <div
                  key={u.id}
                  onClick={() => setSelected(selected?.id === u.id ? null : u)}
                  style={{
                    display: "grid", gridTemplateColumns: "1fr 90px 90px 80px 80px 80px",
                    gap: 8, padding: "11px 16px", cursor: "pointer",
                    borderBottom: i < filtered.length - 1 ? "1px solid rgba(255,255,255,0.04)" : "none",
                    background: selected?.id === u.id ? "rgba(212,168,32,0.06)" : "transparent",
                    transition: "background 0.15s",
                  }}
                  onMouseOver={e => { if (selected?.id !== u.id) e.currentTarget.style.background = "rgba(255,255,255,0.02)"; }}
                  onMouseOut={e => { if (selected?.id !== u.id) e.currentTarget.style.background = "transparent"; }}
                >
                  {/* Name */}
                  <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                    <div style={{ width: 30, height: 30, borderRadius: "50%", background: `${ROLE_COLORS[u.role] || "#888"}22`, border: `1px solid ${ROLE_COLORS[u.role] || "#888"}44`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, color: ROLE_COLORS[u.role] || "#888", flexShrink: 0 }}>
                      {u.full_name?.[0]?.toUpperCase()}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: "white", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{u.full_name}</div>
                      <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)" }}>@{u.username || "—"}</div>
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center" }}>
                    <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 7px", borderRadius: 99, background: `${TIER_COLORS[u.tier] || "#888"}18`, color: TIER_COLORS[u.tier] || "#888", border: `1px solid ${TIER_COLORS[u.tier] || "#888"}33`, textTransform: "capitalize" }}>{u.tier}</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center" }}>
                    <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 7px", borderRadius: 99, background: `${ROLE_COLORS[u.role] || "#888"}18`, color: ROLE_COLORS[u.role] || "#888", border: `1px solid ${ROLE_COLORS[u.role] || "#888"}33`, textTransform: "capitalize" }}>{u.role}</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", fontSize: 12, color: "#22C55E", fontWeight: 700 }}>₦{fmt(u.wallet_balance || 0)}</div>
                  <div style={{ display: "flex", alignItems: "center" }}>
                    {u.is_verified
                      ? <CheckCircle size={16} color="#22C55E" strokeWidth={2} />
                      : <XCircle size={16} color="rgba(255,255,255,0.2)" strokeWidth={2} />}
                  </div>
                  <div style={{ display: "flex", alignItems: "center", fontSize: 11, color: "rgba(255,255,255,0.35)" }}>{timeAgo(u.created_at)}</div>
                </div>
              ))}
            </>
          )}
        </div>

        {/* Detail panel */}
        {selected && (
          <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "20px", height: "fit-content", position: "sticky", top: 80 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 16, color: "white" }}>
                {selected.full_name}
              </div>
              <button onClick={() => setSelected(null)} style={{ background: "none", border: "none", color: "rgba(255,255,255,0.4)", fontSize: 18, cursor: "pointer" }}>✕</button>
            </div>

            {/* Info rows */}
            {[
              { label: "User ID",      val: selected.id.slice(0,12) + "…" },
              { label: "Username",     val: `@${selected.username || "none"}` },
              { label: "Tier",         val: selected.tier },
              { label: "Role",         val: selected.role },
              { label: "Wallet",       val: `₦${fmt(selected.wallet_balance || 0)}` },
              { label: "Wallet addr",  val: selected.wallet_address ? selected.wallet_address.slice(0,14) + "…" : "Not generated" },
              { label: "$CELY",        val: fmt(selected.cely_balance || 0) },
              { label: "AHS",          val: `${selected.account_health || 0}/100` },
              { label: "Community",    val: selected.community_id ? "Assigned ✓" : "None" },
              { label: "Verified",     val: selected.is_verified ? "Yes ✅" : "No ❌" },
              { label: "Joined",       val: new Date(selected.created_at).toLocaleDateString("en-NG") },
            ].map(r => (
              <div key={r.label} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid rgba(255,255,255,0.04)", fontSize: 12 }}>
                <span style={{ color: "rgba(255,255,255,0.4)" }}>{r.label}</span>
                <span style={{ color: "white", fontWeight: 600, textTransform: "capitalize" }}>{r.val}</span>
              </div>
            ))}

            {/* ADMIN ACTIONS */}
            <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: "rgba(255,255,255,0.3)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 2 }}>
                Admin Actions
              </div>

              {/* Verify / Unverify */}
              {!selected.is_verified ? (
                <button
                  onClick={() => verifyUser(selected)}
                  disabled={isActing(selected.id)}
                  style={{ padding: "10px 14px", borderRadius: 10, border: "none", cursor: "pointer", background: "rgba(34,197,94,0.1)", outline: "1px solid rgba(34,197,94,0.25)", color: "#86EFAC", fontSize: 13, fontWeight: 700, display: "flex", alignItems: "center", gap: 8, justifyContent: "center" }}
                >
                  {isActing(selected.id + "-verify")
                    ? <><Spinner size={14} color="#86EFAC" /> Verifying…</>
                    : <><CheckCircle size={14} strokeWidth={2.5} /> Verify account — Override KYC</>}
                </button>
              ) : (
                <button
                  onClick={() => unverifyUser(selected)}
                  disabled={isActing(selected.id)}
                  style={{ padding: "10px 14px", borderRadius: 10, border: "none", cursor: "pointer", background: "rgba(239,68,68,0.08)", outline: "1px solid rgba(239,68,68,0.15)", color: "#FCA5A5", fontSize: 13, fontWeight: 700, display: "flex", alignItems: "center", gap: 8, justifyContent: "center" }}
                >
                  <XCircle size={14} strokeWidth={2.5} /> Remove verification
                </button>
              )}

              {/* Add to community */}
              <div style={{ position: "relative" }}>
                <button
                  onClick={() => setShowCommPicker(s => !s)}
                  style={{ width: "100%", padding: "10px 14px", borderRadius: 10, border: "none", cursor: "pointer", background: "rgba(26,143,191,0.1)", outline: "1px solid rgba(26,143,191,0.25)", color: "#60C4E8", fontSize: 13, fontWeight: 700, display: "flex", alignItems: "center", gap: 8, justifyContent: "center" }}
                >
                  {isActing(selected.id + "-community")
                    ? <><Spinner size={14} color="#60C4E8" /> Adding…</>
                    : <><UserPlus size={14} strokeWidth={2.5} /> {selected.community_id ? "Move to community" : "Add to community"}</>}
                  <ChevronDown size={14} style={{ marginLeft: "auto" }} />
                </button>

                {showCommPicker && (
                  <div style={{ position: "absolute", top: "calc(100% + 4px)", left: 0, right: 0, zIndex: 100, background: "#0A1628", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 12, overflow: "hidden", boxShadow: "0 12px 32px rgba(0,0,0,0.5)" }}>
                    <div style={{ padding: "8px" }}>
                      <input
                        style={{ ...INPUT, width: "100%", fontSize: 12 }}
                        placeholder="Search communities…"
                        value={commSearch}
                        onChange={e => setCommSearch(e.target.value)}
                        autoFocus
                      />
                    </div>
                    <div style={{ maxHeight: 200, overflowY: "auto" }}>
                      {filteredComms.length === 0 ? (
                        <div style={{ padding: "16px", textAlign: "center", fontSize: 12, color: "rgba(255,255,255,0.3)" }}>No communities found</div>
                      ) : filteredComms.map(c => {
                        const spotsLeft = (c.max_members || 150) - (c.member_count || 0);
                        const isFull = spotsLeft <= 0;
                        return (
                          <button
                            key={c.id}
                            onClick={() => !isFull && addToCommunity(selected, c.id)}
                            disabled={isFull}
                            style={{ width: "100%", padding: "10px 12px", background: "transparent", border: "none", cursor: isFull ? "not-allowed" : "pointer", textAlign: "left", borderBottom: "1px solid rgba(255,255,255,0.04)", display: "flex", justifyContent: "space-between", alignItems: "center", opacity: isFull ? 0.5 : 1 }}
                            onMouseOver={e => { if (!isFull) e.currentTarget.style.background = "rgba(255,255,255,0.04)"; }}
                            onMouseOut={e => e.currentTarget.style.background = "transparent"}
                          >
                            <div>
                              <div style={{ fontSize: 13, fontWeight: 600, color: "white" }}>{c.name}</div>
                              <div style={{ fontSize: 10, color: "rgba(255,255,255,0.35)", fontFamily: "monospace" }}>{c.community_code}</div>
                            </div>
                            <div style={{ textAlign: "right" }}>
                              <div style={{ fontSize: 12, color: isFull ? "#EF4444" : "#22C55E", fontWeight: 700 }}>{spotsLeft} spots</div>
                              <div style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", textTransform: "capitalize" }}>{c.tier}</div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Change role */}
              <div>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", marginBottom: 6 }}>Change role</div>
                <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                  {ROLES.map(r => (
                    <button
                      key={r}
                      onClick={() => selected.role !== r && changeRole(selected, r)}
                      disabled={selected.role === r || isActing(selected.id)}
                      style={{ padding: "4px 10px", borderRadius: 8, border: "none", cursor: selected.role === r ? "default" : "pointer", fontSize: 11, fontWeight: 700, textTransform: "capitalize", transition: "all 0.2s", background: selected.role === r ? `${ROLE_COLORS[r]}22` : "rgba(255,255,255,0.04)", color: selected.role === r ? ROLE_COLORS[r] : "rgba(255,255,255,0.4)", outline: selected.role === r ? `1px solid ${ROLE_COLORS[r]}44` : "1px solid rgba(255,255,255,0.08)" }}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              {/* Admin flag */}
              <button
                onClick={async () => {
                  const res = await fetch("/api/admin/verify", {
                    method: "POST", headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ user_id: selected.id, action: "admin", is_admin: !selected.is_admin }),
                  });
                  if (!res.ok) { const j = await res.json().catch(() => ({})); showToast(j.error || "Couldn't change admin access", false); return; }
                  setUsers(prev => prev.map(u => u.id === selected.id ? { ...u, is_admin: !u.is_admin } : u));
                  setSelected(s => s ? { ...s, is_admin: !s.is_admin } : s);
                  showToast(selected.is_admin ? "Admin removed" : "Admin granted");
                }}
                style={{ padding: "9px 14px", borderRadius: 9, border: "none", cursor: "pointer", background: selected.is_admin ? "rgba(239,68,68,0.08)" : "rgba(212,168,32,0.08)", outline: `1px solid ${selected.is_admin ? "rgba(239,68,68,0.2)" : "rgba(212,168,32,0.2)"}`, color: selected.is_admin ? "#FCA5A5" : "#F0C93A", fontSize: 12, fontWeight: 700, display: "flex", alignItems: "center", gap: 6, justifyContent: "center" }}
              >
                <Shield size={13} strokeWidth={2} />
                {selected.is_admin ? "Remove admin" : "Make admin"}
              </button>
            </div>
          </div>
        )}
      </div>

    </div>
  );
}