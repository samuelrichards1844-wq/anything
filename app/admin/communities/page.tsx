"use client";

import Verifications from "./Verifications";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  Plus, Users, Copy, CheckCircle,
  Eye, EyeOff, X,
} from "lucide-react";
import { Spinner } from "@/components/loading/Spinner";

type Community = {
  id:             string;
  name:           string;
  community_code: string;
  description?:   string;
  tier:           string;
  member_count:   number;
  max_members:    number;
  is_public:      boolean;
  is_active:      boolean;
  banner_color:   string;
  reserve_balance: number;
  created_at:     string;
};

type UserRow = {
  id:                   string;
  full_name:            string;
  tier:                 string;
  role:                 string;
  account_health: number;
  wallet_balance:       number;
  is_verified:          boolean;
  date_of_birth?:       string;
};

const TIER_COLORS: Record<string, string> = {
  starter: "#1A8FBF", standard: "#D4A820", premium: "#8B5CF6", elite: "#EF4444",
};
const BANNER_COLORS = [
  "#D4A820", "#1A8FBF", "#22C55E", "#8B5CF6",
  "#EF4444", "#F97316", "#EC4899", "#06B6D4",
];

function daysUntil(dob?: string): number | null {
  if (!dob) return null;
  const today = new Date();
  const b     = new Date(dob);
  const next  = new Date(today.getFullYear(), b.getMonth(), b.getDate());
  if (next <= today) next.setFullYear(today.getFullYear() + 1);
  return Math.ceil((next.getTime() - today.getTime()) / 86400000);
}

function fmt(n: number) {
  return n.toLocaleString("en-NG");
}

export default function AdminCommunities() {
  const supabase = createClient();

  const [communities,  setCommunities]  = useState<Community[]>([]);
  const [activeCom,    setActiveCom]    = useState<Community | null>(null);
  const [members,      setMembers]      = useState<UserRow[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [showCreate,   setShowCreate]   = useState(false);
  const [creating,     setCreating]     = useState(false);
  const [createError,  setCreateError]  = useState("");
  const [copiedId,     setCopiedId]     = useState<string | null>(null);

  // Create form state
  const [newName,        setNewName]        = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newTier,        setNewTier]        = useState("standard");
  const [newMax,         setNewMax]         = useState("150");
  const [newPublic,      setNewPublic]      = useState(true);
  const [newColor,       setNewColor]       = useState("#D4A820");

  useEffect(() => { loadCommunities(); }, []);

  async function loadCommunities() {
    setLoading(true);
    const { data } = await supabase
      .from("sub_communities")
      .select("*")
      .order("created_at", { ascending: false });
    if (data) setCommunities(data as Community[]);
    setLoading(false);
  }

  async function loadMembers(communityId: string) {
    const { data } = await supabase
      .from("community_members")
      .select(`
        profiles (
          id, full_name, tier, role,
          account_health, wallet_balance,
          is_verified, date_of_birth
        )
      `)
      .eq("community_id", communityId);

    const rows = (data || []).map((r: any) => r.profiles).filter(Boolean);
    setMembers(rows as UserRow[]);
  }

  function selectCommunity(c: Community) {
    setActiveCom(c);
    loadMembers(c.id);
  }

  async function copyCode(code: string, id: string) {
    await navigator.clipboard.writeText(code);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  async function togglePublic(c: Community) {
    await supabase
      .from("sub_communities")
      .update({ is_public: !c.is_public })
      .eq("id", c.id);
    setCommunities(prev =>
      prev.map(com => com.id === c.id ? { ...com, is_public: !com.is_public } : com)
    );
    if (activeCom?.id === c.id) {
      setActiveCom(a => a ? { ...a, is_public: !a.is_public } : a);
    }
  }

  async function toggleActive(c: Community) {
    await supabase
      .from("sub_communities")
      .update({ is_active: !c.is_active })
      .eq("id", c.id);
    setCommunities(prev =>
      prev.map(com => com.id === c.id ? { ...com, is_active: !com.is_active } : com)
    );
  }

  async function handleCreate() {
    if (!newName.trim()) { setCreateError("Community name is required."); return; }
    setCreating(true);
    setCreateError("");

    const res = await fetch("/api/admin/communities/create", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name:         newName.trim(),
        description:  newDescription.trim(),
        tier:         newTier,
        max_members:  Number(newMax) || 150,
        is_public:    newPublic,
        banner_color: newColor,
      }),
    });

    const data = await res.json();

    if (!res.ok || !data.success) {
      setCreateError(data.error || "Failed to create community.");
      setCreating(false);
      return;
    }

    // Reset form
    setNewName(""); setNewDescription(""); setNewTier("standard");
    setNewMax("150"); setNewPublic(true); setNewColor("#D4A820");
    setShowCreate(false);
    setCreating(false);
    await loadCommunities();
  }

  const INPUT: React.CSSProperties = {
    width: "100%", padding: "10px 14px",
    background: "rgba(255,255,255,0.05)",
    border: "1px solid rgba(255,255,255,0.1)",
    borderRadius: 10, color: "white", fontSize: 13,
    outline: "none", fontFamily: "system-ui, -apple-system, sans-serif",
  };
  const LABEL: React.CSSProperties = {
    fontSize: 11, fontWeight: 700,
    color: "rgba(255,255,255,0.4)",
    display: "block", marginBottom: 6,
    textTransform: "uppercase", letterSpacing: "0.08em",
  };

  return (
    <div style={{ color: "white" }}>
      <Verifications />

      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 24, flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 26, color: "white", marginBottom: 4 }}>
            Communities
          </h1>
          <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 14 }}>
            {communities.length} communities · {communities.reduce((s, c) => s + (c.member_count || 0), 0)} total members
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 20px", borderRadius: 12, border: "none", cursor: "pointer", background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 14 }}
        >
          <Plus size={16} strokeWidth={2.5} />
          Create Community
        </button>
      </div>

      {/* Create modal */}
      {showCreate && (
        <div style={{ position: "fixed", inset: 0, zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }} onClick={() => setShowCreate(false)}>
          <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.75)", backdropFilter: "blur(8px)" }} />
          <div
            style={{ position: "relative", zIndex: 1, width: "100%", maxWidth: 520, background: "#0A1628", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 20, padding: "32px", boxShadow: "0 32px 80px rgba(0,0,0,0.6)", maxHeight: "92vh", overflowY: "auto" }}
            onClick={e => e.stopPropagation()}
          >
            {/* Modal header */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
              <div>
                <h2 style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 22, color: "white", marginBottom: 4 }}>
                  Create Community
                </h2>
                <p style={{ fontSize: 13, color: "rgba(255,255,255,0.4)" }}>
                  A unique join code is generated automatically.
                </p>
              </div>
              <button onClick={() => setShowCreate(false)} style={{ background: "none", border: "none", color: "rgba(255,255,255,0.4)", cursor: "pointer", padding: 4 }}>
                <X size={22} />
              </button>
            </div>

            {createError && (
              <div style={{ marginBottom: 16, padding: "12px 14px", background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.25)", borderRadius: 10, fontSize: 13, color: "#FCA5A5" }}>
                {createError}
              </div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>

              {/* Name */}
              <div>
                <label style={LABEL}>Community name <span style={{ color: "#EF4444" }}>*</span></label>
                <input style={INPUT} type="text" placeholder="e.g. Lagos Creators Hub" value={newName} onChange={e => setNewName(e.target.value)} />
              </div>

              {/* Description */}
              <div>
                <label style={LABEL}>Description</label>
                <textarea
                  style={{ ...INPUT, minHeight: 80, resize: "vertical" } as React.CSSProperties}
                  placeholder="What is this community about? Who should join?"
                  value={newDescription}
                  onChange={e => setNewDescription(e.target.value)}
                  maxLength={200}
                />
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.25)", textAlign: "right", marginTop: 3 }}>
                  {newDescription.length}/200
                </div>
              </div>

              {/* Tier */}
              <div>
                <label style={LABEL}>Default tier</label>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
                  {["starter","standard","premium","elite"].map(t => (
                    <button
                      key={t}
                      onClick={() => setNewTier(t)}
                      style={{
                        padding: "8px 4px", borderRadius: 10, border: "none", cursor: "pointer",
                        background: newTier === t ? `${TIER_COLORS[t]}18` : "rgba(255,255,255,0.03)",
                        outline: `2px solid ${newTier === t ? TIER_COLORS[t] : "rgba(255,255,255,0.07)"}`,
                        color: newTier === t ? TIER_COLORS[t] : "rgba(255,255,255,0.45)",
                        fontSize: 12, fontWeight: 700, textTransform: "capitalize", transition: "all 0.2s",
                      }}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {/* Max members + visibility */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <label style={LABEL}>Max members</label>
                  <input style={INPUT} type="number" placeholder="150" value={newMax} min={2} max={500} onChange={e => setNewMax(e.target.value)} />
                </div>
                <div>
                  <label style={LABEL}>Visibility</label>
                  <div style={{ display: "flex", gap: 6 }}>
                    {[{ val: true, label: "Public" }, { val: false, label: "Private" }].map(o => (
                      <button
                        key={String(o.val)}
                        onClick={() => setNewPublic(o.val)}
                        style={{
                          flex: 1, padding: "10px 6px", borderRadius: 10, border: "none", cursor: "pointer",
                          background: newPublic === o.val ? "rgba(34,197,94,0.12)" : "rgba(255,255,255,0.03)",
                          outline: `2px solid ${newPublic === o.val ? "rgba(34,197,94,0.4)" : "rgba(255,255,255,0.07)"}`,
                          color: newPublic === o.val ? "#22C55E" : "rgba(255,255,255,0.4)",
                          fontSize: 12, fontWeight: 700, transition: "all 0.2s",
                        }}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Banner colour */}
              <div>
                <label style={LABEL}>Banner colour</label>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {BANNER_COLORS.map(c => (
                    <button
                      key={c}
                      onClick={() => setNewColor(c)}
                      style={{
                        width: 32, height: 32, borderRadius: "50%", border: "none",
                        background: c, cursor: "pointer", flexShrink: 0,
                        outline: newColor === c ? `3px solid white` : `3px solid transparent`,
                        outlineOffset: 2, transition: "all 0.2s",
                      }}
                    />
                  ))}
                </div>
                {/* Preview */}
                <div style={{ marginTop: 10, height: 8, borderRadius: 99, background: `linear-gradient(90deg,${newColor}88,${newColor})` }} />
              </div>

              {/* Submit */}
              <button
                onClick={handleCreate}
                disabled={creating || !newName.trim()}
                style={{
                  padding: "13px", borderRadius: 12, border: "none",
                  background: newName.trim() ? "linear-gradient(135deg,#D4A820,#F0C93A)" : "rgba(255,255,255,0.06)",
                  color: newName.trim() ? "#050D18" : "rgba(255,255,255,0.3)",
                  fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 15,
                  cursor: creating || !newName.trim() ? "not-allowed" : "pointer",
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                }}
              >
                {creating
                  ? <><Spinner size={16} color="#050D18" /> Creating…</>
                  : <><Plus size={16} strokeWidth={2.5} /> Create Community</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main grid */}
      <div style={{ display: "grid", gridTemplateColumns: activeCom ? "1fr 380px" : "1fr", gap: 16 }}>

        {/* Communities list */}
        <div>
          {/* Stats row */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12, marginBottom: 20 }}>
            {[
              { label: "Total communities", val: communities.length,                                                   color: "#D4A820" },
              { label: "Public",            val: communities.filter(c => c.is_public).length,                         color: "#22C55E" },
              { label: "Private",           val: communities.filter(c => !c.is_public).length,                        color: "#888"    },
              { label: "Total members",     val: communities.reduce((s, c) => s + (c.member_count || 0), 0),          color: "#1A8FBF" },
              { label: "Total reserve",     val: `₦${communities.reduce((s, c) => s + (c.reserve_balance || 0), 0).toLocaleString("en-NG")}`, color: "#22C55E" },
            ].map(s => (
              <div key={s.label} style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 14, padding: "14px 16px" }}>
                <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 20, color: s.color, marginBottom: 3 }}>{s.val}</div>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.05em" }}>{s.label}</div>
              </div>
            ))}
          </div>

          {/* Community cards */}
          {loading ? (
            <div style={{ padding: "60px", display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
              <Spinner size={16} />
              <div style={{ color: "rgba(255,255,255,0.4)", fontSize: 13, fontFamily: "system-ui, -apple-system, sans-serif" }}>Loading communities…</div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {communities.map(c => {
                const tierColor  = TIER_COLORS[c.tier] || "#D4A820";
                const pctFull    = Math.round(((c.member_count || 0) / (c.max_members || 150)) * 100);
                const isSelected = activeCom?.id === c.id;

                return (
                  <div
                    key={c.id}
                    onClick={() => selectCommunity(c)}
                    style={{
                      background: isSelected ? "rgba(212,168,32,0.06)" : "rgba(255,255,255,0.03)",
                      border: `1px solid ${isSelected ? "rgba(212,168,32,0.3)" : "rgba(255,255,255,0.07)"}`,
                      borderRadius: 14, padding: "16px 18px", cursor: "pointer",
                      transition: "all 0.2s", opacity: c.is_active ? 1 : 0.5,
                      borderLeft: `4px solid ${c.banner_color || "#D4A820"}`,
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10, flexWrap: "wrap", gap: 8 }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 3 }}>
                          <span style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 15, color: "white", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {c.name}
                          </span>
                          {!c.is_active && (
                            <span style={{ fontSize: 10, padding: "1px 7px", borderRadius: 99, background: "rgba(239,68,68,0.12)", color: "#FCA5A5", fontWeight: 700 }}>Inactive</span>
                          )}
                          {!c.is_public && (
                            <span style={{ fontSize: 10, padding: "1px 7px", borderRadius: 99, background: "rgba(255,255,255,0.06)", color: "rgba(255,255,255,0.4)", fontWeight: 700 }}>Private</span>
                          )}
                        </div>
                        {c.description && (
                          <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {c.description}
                          </div>
                        )}
                      </div>

                      {/* Code copy */}
                      <button
                        onClick={e => { e.stopPropagation(); copyCode(c.community_code, c.id); }}
                        style={{ display: "flex", alignItems: "center", gap: 5, padding: "5px 10px", borderRadius: 8, border: "none", cursor: "pointer", background: copiedId === c.id ? "rgba(34,197,94,0.12)" : "rgba(255,255,255,0.06)", color: copiedId === c.id ? "#22C55E" : "rgba(255,255,255,0.5)", fontSize: 12, fontWeight: 700, fontFamily: "monospace", transition: "all 0.2s", flexShrink: 0 }}
                      >
                        {copiedId === c.id ? <CheckCircle size={12} strokeWidth={2.5} /> : <Copy size={12} strokeWidth={2} />}
                        {c.community_code}
                      </button>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      {/* Progress bar */}
                      <div style={{ flex: 1, height: 5, background: "rgba(255,255,255,0.08)", borderRadius: 99, overflow: "hidden" }}>
                        <div style={{ height: "100%", width: `${pctFull}%`, background: `linear-gradient(90deg,${tierColor}88,${tierColor})`, borderRadius: 99 }} />
                      </div>
                      <span style={{ fontSize: 12, color: "rgba(255,255,255,0.5)", flexShrink: 0, fontWeight: 600 }}>
                        {c.member_count || 0}/{c.max_members || 150}
                      </span>
                      <span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 99, background: `${tierColor}18`, color: tierColor, border: `1px solid ${tierColor}33`, fontWeight: 700, textTransform: "capitalize", flexShrink: 0 }}>
                        {c.tier}
                      </span>
                    </div>
                  </div>
                );
              })}

              {communities.length === 0 && (
                <div style={{ textAlign: "center", padding: "60px", color: "rgba(255,255,255,0.3)" }}>
                  <Users size={40} color="rgba(255,255,255,0.1)" strokeWidth={1} style={{ marginBottom: 12 }} />
                  <div style={{ fontSize: 14, marginBottom: 16 }}>No communities yet.</div>
                  <button
                    onClick={() => setShowCreate(true)}
                    style={{ padding: "10px 20px", borderRadius: 12, border: "none", background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 14, cursor: "pointer" }}
                  >
                    Create your first community
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Community detail panel */}
        {activeCom && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>

            {/* Info card */}
            <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, overflow: "hidden" }}>
              {/* Banner */}
              <div style={{ height: 6, background: `linear-gradient(90deg,${activeCom.banner_color || "#D4A820"}88,${activeCom.banner_color || "#D4A820"})` }} />

              <div style={{ padding: "18px" }}>
                <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 17, color: "white", marginBottom: 4 }}>{activeCom.name}</div>
                {activeCom.description && (
                  <div style={{ fontSize: 13, color: "rgba(255,255,255,0.45)", lineHeight: 1.6, marginBottom: 12 }}>{activeCom.description}</div>
                )}

                {/* Join code */}
                <div style={{ padding: "10px 12px", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 10, display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                  <div>
                    <div style={{ fontSize: 10, color: "rgba(255,255,255,0.35)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 3 }}>Join Code</div>
                    <div style={{ fontFamily: "monospace", fontSize: 16, fontWeight: 700, color: "white", letterSpacing: "0.05em" }}>{activeCom.community_code}</div>
                  </div>
                  <button
                    onClick={() => copyCode(activeCom.community_code, activeCom.id + "-detail")}
                    style={{ display: "flex", alignItems: "center", gap: 5, padding: "6px 12px", borderRadius: 8, border: "none", cursor: "pointer", background: copiedId === activeCom.id + "-detail" ? "rgba(34,197,94,0.12)" : "rgba(255,255,255,0.06)", color: copiedId === activeCom.id + "-detail" ? "#22C55E" : "rgba(255,255,255,0.5)", fontSize: 12, fontWeight: 600 }}
                  >
                    {copiedId === activeCom.id + "-detail" ? <><CheckCircle size={12} /> Copied!</> : <><Copy size={12} /> Copy</>}
                  </button>
                </div>

                {/* Stats */}
                {[
                  { label: "Members",       val: `${activeCom.member_count || 0} / ${activeCom.max_members || 150}` },
                  { label: "Spots left",    val: ((activeCom.max_members || 150) - (activeCom.member_count || 0)).toString() },
                  { label: "Reserve fund",  val: `₦${fmt(activeCom.reserve_balance || 0)}` },
                  { label: "Tier",          val: activeCom.tier, capitalize: true },
                  { label: "Visibility",    val: activeCom.is_public ? "Public ✓" : "Private" },
                  { label: "Status",        val: activeCom.is_active ? "Active" : "Inactive" },
                ].map(r => (
                  <div key={r.label} style={{ display: "flex", justifyContent: "space-between", padding: "7px 0", borderBottom: "1px solid rgba(255,255,255,0.05)", fontSize: 13 }}>
                    <span style={{ color: "rgba(255,255,255,0.4)" }}>{r.label}</span>
                    <span style={{ color: "white", fontWeight: 600, textTransform: r.capitalize ? "capitalize" : "none" }}>{r.val}</span>
                  </div>
                ))}

                {/* Quick actions */}
                <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
                  <button
                    onClick={() => togglePublic(activeCom)}
                    style={{ flex: 1, padding: "8px", borderRadius: 9, border: "none", cursor: "pointer", background: "rgba(255,255,255,0.05)", outline: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.6)", fontSize: 12, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center", gap: 5 }}
                  >
                    {activeCom.is_public ? <><EyeOff size={13} /> Make Private</> : <><Eye size={13} /> Make Public</>}
                  </button>
                  <button
                    onClick={() => toggleActive(activeCom)}
                    style={{ flex: 1, padding: "8px", borderRadius: 9, border: "none", cursor: "pointer", background: activeCom.is_active ? "rgba(239,68,68,0.08)" : "rgba(34,197,94,0.08)", outline: `1px solid ${activeCom.is_active ? "rgba(239,68,68,0.2)" : "rgba(34,197,94,0.2)"}`, color: activeCom.is_active ? "#FCA5A5" : "#86EFAC", fontSize: 12, fontWeight: 600 }}
                  >
                    {activeCom.is_active ? "Deactivate" : "Reactivate"}
                  </button>
                </div>
              </div>
            </div>

            {/* Members list */}
            <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, overflow: "hidden" }}>
              <div style={{ padding: "14px 16px", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                  Members ({members.length})
                </div>
              </div>
              <div style={{ maxHeight: 340, overflowY: "auto" }}>
                {members.length === 0 ? (
                  <div style={{ padding: "32px", textAlign: "center", color: "rgba(255,255,255,0.3)", fontSize: 13 }}>No members yet</div>
                ) : members.map((m, i) => {
                  const days = daysUntil(m.date_of_birth);
                  return (
                    <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", borderBottom: i < members.length - 1 ? "1px solid rgba(255,255,255,0.04)" : "none" }}>
                      <div style={{ width: 30, height: 30, borderRadius: "50%", background: "rgba(255,255,255,0.06)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, color: "white", flexShrink: 0 }}>
                        {m.full_name?.[0]?.toUpperCase()}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: "white", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.full_name}</div>
                        <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", textTransform: "capitalize" }}>{m.role} · {m.tier}</div>
                      </div>
                      <div style={{ textAlign: "right", flexShrink: 0 }}>
                        {days !== null && days <= 30 && (
                          <div style={{ fontSize: 11, color: days <= 7 ? "#F97316" : "#D4A820", fontWeight: 700 }}>
                            🎂 {days === 0 ? "Today!" : `${days}d`}
                          </div>
                        )}
                        <div style={{ fontSize: 11, color: m.is_verified ? "#22C55E" : "rgba(255,255,255,0.3)" }}>
                          {m.is_verified ? "Verified" : "Unverified"}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

    </div>
  );
}