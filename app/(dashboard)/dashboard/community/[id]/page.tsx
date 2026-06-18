"use client";

import { useEffect, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ArrowLeft, Users, Trophy, MapPin, X, Copy, Check, Shield, LogOut, Settings, CheckCircle2 } from "lucide-react";
import TwoTonePage from "@/components/layout/TwoTonePage";

const ROLE_COLORS: Record<string, string> = {
  newcomer: "#888888", contributor: "#1A8FBF",
  reliable: "#22C55E", champion: "#D4A820", odogwu: "#8B5CF6",
};
const ROLE_RANK: Record<string, number> = {
  odogwu: 5, champion: 4, reliable: 3, contributor: 2, newcomer: 1,
};
const ROLE_ICON: Record<string, string> = {
  newcomer: "🏷️", contributor: "⚡", reliable: "🛡️", champion: "🏆", odogwu: "👑",
};
const RANK_MEDALS = ["🥇", "🥈", "🥉"];

type Member = {
  id: string;
  full_name: string;
  username?: string;
  role: string;
  tier: string;
  is_verified: boolean;
  engagement_score: number;
  wallet_balance?: number;
  cely_balance?: number;
};

type ModProfile = {
  id: string;
  full_name: string;
  username?: string;
  role: string;
  tier: string;
  is_verified: boolean;
  bio?: string;
  engagement_score: number;
  account_health?: number;
};

type CommunityInfo = {
  id: string;
  name: string;
  code?: string;
  description?: string;
  address?: string;
  naira_pool?: number;
  cely_pool?: number;
  rank?: number | null;
  memberCount?: number;
  avatarColor?: string;
  mod_id?: string;
  min_contribution_amount?: number;
};

type DonateModal = { open: boolean; currency: "naira" | "cely" };

function Avatar({ name, color, size = 72 }: { name: string; color: string; size?: number }) {
  return (
    <div style={{
      width: size, height: size, borderRadius: "50%", flexShrink: 0,
      background: `linear-gradient(135deg, ${color}, ${color}99)`,
      display: "flex", alignItems: "center", justifyContent: "center",
      fontFamily: "Syne, sans-serif", fontWeight: 800,
      fontSize: size * 0.36, color: "white",
      border: `3px solid ${color}44`,
      boxShadow: `0 0 24px ${color}33`,
    }}>
      {name?.[0]?.toUpperCase() || "?"}
    </div>
  );
}

function MemberAvatar({ name, role, size = 40 }: { name: string; role: string; size?: number }) {
  return (
    <div style={{
      width: size, height: size, borderRadius: "50%", flexShrink: 0,
      background: `linear-gradient(135deg, ${ROLE_COLORS[role] || "#888"}, ${ROLE_COLORS[role] || "#888"}66)`,
      display: "flex", alignItems: "center", justifyContent: "center",
      fontFamily: "Syne, sans-serif", fontWeight: 800,
      fontSize: size * 0.38, color: "white",
      border: `2px solid ${ROLE_COLORS[role] || "#888"}44`,
    }}>
      {name?.[0]?.toUpperCase() || "?"}
    </div>
  );
}

export default function CommunityDetailsPage() {
  const params   = useParams();
  const router   = useRouter();
  const supabase = createClient();
  const id = params.id as string;

  const [community, setCommunity]         = useState<CommunityInfo | null>(null);
  const [members, setMembers]             = useState<Member[]>([]);
  const [activeTab, setActiveTab]         = useState<"role" | "naira">("role");
  const [donate, setDonate]               = useState<DonateModal>({ open: false, currency: "naira" });
  const [donateAmount, setDonateAmount]   = useState("");
  const [donating, setDonating]           = useState(false);
  const [donateSuccess, setDonateSuccess] = useState(false);
  const [loading, setLoading]             = useState(true);
  const [modProfile, setModProfile]       = useState<ModProfile | null>(null);
  const [showModPopup, setShowModPopup]   = useState(false);
  const [isMember, setIsMember]           = useState(false);
  const [leavingComm, setLeavingComm]     = useState(false);
  const [copied, setCopied]               = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [minContrib, setMinContrib]       = useState<number>(1000);
  const [editingMin, setEditingMin]       = useState(false);
  const [minInput, setMinInput]           = useState("");
  const [savingMin, setSavingMin]         = useState(false);
  const [minSaved, setMinSaved]           = useState(false);
  const [minError, setMinError]           = useState("");

  useEffect(() => { load(); }, [id]);

  async function load() {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) setCurrentUserId(user.id);
      console.log("[Community] user:", user?.id, "| community id:", id);

      const [commRes, memRes] = await Promise.all([
        supabase.from("sub_communities").select("*").eq("id", id).single(),
        supabase
          .from("profiles")
          .select("id,full_name,username,role,tier,is_verified,engagement_score,wallet_balance", { count: "exact" })
          .eq("community_id", id)
          .order("engagement_score", { ascending: false }),
      ]);

      console.log("[Community] commRes data:", commRes.data, "| error:", commRes.error);
      console.log("[Community] memRes count:", memRes.count, "| rows:", memRes.data?.length, "| error:", memRes.error);

      const comm     = commRes.data;
      const memData  = (memRes.data || []) as Member[];
      const memCount = memRes.count ?? memData.length;

      setMembers(memData);
      if (user) setIsMember(memData.some(m => m.id === user.id));

      if (comm?.mod_id) {
        const { data: mod } = await supabase
          .from("profiles")
          .select("id,full_name,username,role,tier,is_verified,bio,engagement_score,account_health")
          .eq("id", comm.mod_id)
          .single();
        if (mod) setModProfile(mod as ModProfile);
      }

      if (comm) {
        const communityMin = Number(comm.min_contribution_amount || 1000);
        setMinContrib(communityMin);
        setMinInput(String(communityMin));
        setCommunity({
          id: comm.id,
          name: comm.community_name || comm.name || "Community",
          code: comm.community_code,
          description: comm.description,
          address: comm.address || comm.location || "Nigeria",
          naira_pool: comm.naira_pool || comm.pool_balance || 0,
          cely_pool: comm.cely_pool || 0,
          rank: comm.rank ?? null,
          memberCount: memCount,
          avatarColor: comm.banner_color || "#1A8FBF",
          mod_id: comm.mod_id,
          min_contribution_amount: communityMin,
        });
      } else {
        console.log("[Community] comm is null — using fallback community info");
        setCommunity({
          id, name: "Community", address: "Nigeria",
          naira_pool: 0, cely_pool: 0, rank: null,
          memberCount: memCount, avatarColor: "#8B5CF6",
        });
      }
    } catch (err) {
      console.error("[Community] load() threw:", err);
      setCommunity({ id, name: "Community", address: "Nigeria", naira_pool: 0, cely_pool: 0, rank: 1, memberCount: 0, avatarColor: "#D4A820" });
    }
    setLoading(false);
  }

  async function handleDonate() {
    const amount = parseFloat(donateAmount);
    if (!amount || amount <= 0) return;
    setDonating(true);
    await new Promise(r => setTimeout(r, 1200));
    setDonating(false);
    setDonateSuccess(true);
    setTimeout(() => {
      setDonate({ open: false, currency: "naira" });
      setDonateSuccess(false);
      setDonateAmount("");
    }, 1800);
  }

  async function leaveCommunity() {
    if (leavingComm) return;
    const confirmed = window.confirm("Leave this community? You can rejoin anytime.");
    if (!confirmed) return;
    setLeavingComm(true);
    const res = await fetch("/api/community/leave", { method: "POST" });
    setLeavingComm(false);
    if (res.ok) router.push("/dashboard/search?tab=communities");
  }

  function copyCode() {
    if (!community?.code) return;
    navigator.clipboard.writeText(community.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function saveMinContrib() {
    const val = Number(minInput);
    if (!val || val < 100) { setMinError("Minimum must be at least ₦100."); return; }
    setSavingMin(true);
    setMinError("");
    const res = await fetch("/api/community/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ min_contribution_amount: val }),
    });
    setSavingMin(false);
    if (!res.ok) {
      const d = await res.json();
      setMinError(d.error || "Failed to save.");
      return;
    }
    setMinContrib(val);
    setEditingMin(false);
    setMinSaved(true);
    setTimeout(() => setMinSaved(false), 3000);
  }

  const roleRanked  = [...members].sort((a, b) => (ROLE_RANK[b.role] || 0) - (ROLE_RANK[a.role] || 0));
  const nairaRanked = [...members].sort((a, b) => (b.wallet_balance || 0) - (a.wallet_balance || 0));
  const rankedList  = activeTab === "role" ? roleRanked : nairaRanked;

  const membersListRef = useRef<HTMLDivElement>(null);
  const membersListVirtualizer = useVirtualizer({
    count: rankedList.length,
    getScrollElement: () => membersListRef.current,
    estimateSize: () => 48,
    overscan: 5,
  });

  if (loading) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 300 }}>
        <div style={{ fontSize: 14, color: "var(--text-muted, rgba(255,255,255,0.4))" }}>Loading community…</div>
      </div>
    );
  }

  if (!community) return null;

  return (
    <>
    <TwoTonePage
      heroPaddingBottom={88}
      hero={<>
        {/* Back */}
        <button
          onClick={() => router.back()}
          style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 20, background: "none", border: "none", cursor: "pointer", color: "var(--hero-muted)", fontSize: 13, fontWeight: 600, fontFamily: "DM Sans, sans-serif" }}
        >
          <ArrowLeft size={15} strokeWidth={2} />
        </button>

        {/* Avatar */}
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 14 }}>
          <Avatar name={community.name} color={community.avatarColor!} size={80} />
        </div>

        {/* Name */}
        <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 22, color: "var(--hero-text)", textAlign: "center", marginBottom: 6 }}>
          {community.name}
        </div>

        {/* Code badge */}
        {community.code && (
          <div style={{ textAlign: "center", marginBottom: 10 }}>
            <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 10px", borderRadius: 99, background: "rgba(212,168,32,0.18)", color: "#F0C93A", border: "1px solid rgba(212,168,32,0.3)" }}>
              {community.code}
            </span>
          </div>
        )}

        {/* Stats row */}
        <div style={{ display: "flex", justifyContent: "center", gap: 20, flexWrap: "wrap" }}>
          <span style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 13, color: "var(--hero-muted)" }}>
            <Users size={13} strokeWidth={2} />
            {community.memberCount || members.length} members
          </span>
          <span style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 13, color: "var(--hero-muted)" }}>
            <Trophy size={13} strokeWidth={2} />
            Rank #{community.rank || "—"}
          </span>
        </div>

        {/* Description */}
        {community.description && (
          <p style={{ fontSize: 13, color: "var(--hero-muted)", lineHeight: 1.6, marginTop: 12, textAlign: "center" }}>
            {community.description}
          </p>
        )}
      </>}
      fab={<>
        <button
          onClick={() => { setDonate({ open: true, currency: "naira" }); setDonateAmount(""); }}
          style={{ flex: 1, padding: "12px 16px", borderRadius: 12, border: "none", cursor: "pointer", background: "linear-gradient(135deg,#22C55E,#16A34A)", color: "white", fontFamily: "DM Sans, sans-serif", fontWeight: 700, fontSize: 14, display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}
        >
          ₦ Donate Naira
        </button>
        <button
          onClick={() => { setDonate({ open: true, currency: "cely" }); setDonateAmount(""); }}
          style={{ flex: 1, padding: "12px 16px", borderRadius: 12, border: "none", cursor: "pointer", background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "DM Sans, sans-serif", fontWeight: 700, fontSize: 14, display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}
        >
          Donate $CELY
        </button>
      </>}
    >
      <div style={{ padding: "0 18px", color: "var(--text-primary)" }}>

      {/* ── Balances row ── */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>
        <div style={{
          background: "var(--card-solid, #0A1628)",
          border: "1px solid var(--border-light, rgba(255,255,255,0.1))",
          borderRadius: 16, padding: "20px 18px",
        }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-faint)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>
            Naira Pool
          </div>
          <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 22, color: "#22C55E" }}>
            ₦{(community.naira_pool || 0).toLocaleString()}
          </div>
          <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>Community fund</div>
        </div>
        <div style={{
          background: "var(--card-solid, #0A1628)",
          border: "1px solid var(--border-light, rgba(255,255,255,0.1))",
          borderRadius: 16, padding: "20px 18px",
        }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-faint)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>
            $CELY Pool
          </div>
          <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 22, color: "#F0C93A" }}>
            {(community.cely_pool || 0).toLocaleString()}
          </div>
          <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>Token pool</div>
        </div>
      </div>

      {/* ── Community address ── */}
      <div style={{
        background: "var(--card-solid, #0A1628)",
        border: "1px solid var(--border-light, rgba(255,255,255,0.1))",
        borderRadius: 16, padding: "16px 20px",
        display: "flex", alignItems: "center", gap: 12,
        marginBottom: 10,
      }}>
        <div style={{
          width: 36, height: 36, borderRadius: "50%", flexShrink: 0,
          background: "rgba(212,168,32,0.1)", border: "1px solid rgba(212,168,32,0.2)",
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>
          <MapPin size={16} color="#D4A820" strokeWidth={2} />
        </div>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-faint)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 2 }}>
            Community Address
          </div>
          <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary, white)" }}>
            {community.address || "Nigeria"}
          </div>
        </div>
      </div>

      {/* ── Community code + Leave button (side by side) ── */}
      <div style={{
        background: "var(--card-solid, #0A1628)",
        border: "1px solid var(--border-light, rgba(255,255,255,0.1))",
        borderRadius: 16, padding: "14px 20px",
        display: "flex", alignItems: "center", gap: 12,
        marginBottom: 10,
      }}>
        {/* Community code */}
        <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          <div style={{
            width: 36, height: 36, borderRadius: "50%", flexShrink: 0,
            background: "rgba(26,143,191,0.1)", border: "1px solid rgba(26,143,191,0.2)",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <span style={{ fontSize: 15 }}>🔗</span>
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-faint)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 2 }}>
              Community Code
            </div>
            <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary, white)", fontFamily: "DM Mono, monospace", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {community.code || "—"}
            </div>
          </div>
        </div>

        {/* Divider */}
        <div style={{ width: 1, height: 36, background: "rgba(255,255,255,0.07)", flexShrink: 0 }} />

        {/* Copy button */}
        {community.code && (
          <button
            onClick={copyCode}
            style={{
              display: "flex", alignItems: "center", gap: 6,
              padding: "8px 14px", borderRadius: 10,
              background: copied ? "rgba(34,197,94,0.12)" : "rgba(255,255,255,0.05)",
              border: `1px solid ${copied ? "rgba(34,197,94,0.3)" : "rgba(255,255,255,0.1)"}`,
              color: copied ? "#22C55E" : "var(--text-muted)",
              cursor: "pointer", fontFamily: "DM Sans, sans-serif",
              fontWeight: 600, fontSize: 13, flexShrink: 0,
              transition: "all 0.2s",
            }}
          >
            {copied ? <Check size={13} /> : <Copy size={13} />}
            {copied ? "Copied" : "Copy"}
          </button>
        )}

        {/* Leave button */}
        {isMember && (
          <button
            onClick={leaveCommunity}
            disabled={leavingComm}
            style={{
              display: "flex", alignItems: "center", gap: 6,
              padding: "8px 14px", borderRadius: 10,
              background: "rgba(239,68,68,0.08)",
              border: "1px solid rgba(239,68,68,0.2)",
              color: "#EF4444",
              cursor: leavingComm ? "not-allowed" : "pointer",
              fontFamily: "DM Sans, sans-serif", fontWeight: 600, fontSize: 13,
              flexShrink: 0, opacity: leavingComm ? 0.6 : 1,
              transition: "all 0.2s",
            }}
            onMouseOver={e => { if (!leavingComm) e.currentTarget.style.background = "rgba(239,68,68,0.15)"; }}
            onMouseOut={e => { e.currentTarget.style.background = "rgba(239,68,68,0.08)"; }}
          >
            <LogOut size={13} />
            {leavingComm ? "Leaving…" : "Leave"}
          </button>
        )}
      </div>

      {/* ── Mod contribution settings (mod only) ── */}
      {community.mod_id && currentUserId === community.mod_id && (
        <div style={{
          background: "var(--card-solid, #0A1628)",
          border: "1px solid rgba(139,92,246,0.25)",
          borderRadius: 16, padding: "18px 20px",
          marginBottom: 10,
        }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div style={{
                width: 32, height: 32, borderRadius: "50%", flexShrink: 0,
                background: "rgba(139,92,246,0.12)", border: "1px solid rgba(139,92,246,0.25)",
                display: "flex", alignItems: "center", justifyContent: "center",
              }}>
                <Settings size={14} color="#A78BFA" strokeWidth={2} />
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#A78BFA", textTransform: "uppercase", letterSpacing: "0.07em" }}>
                  Mod Settings
                </div>
                <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 1 }}>Only visible to you</div>
              </div>
            </div>
            {minSaved && (
              <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12, color: "#22C55E" }}>
                <CheckCircle2 size={13} color="#22C55E" strokeWidth={2.5} />
                Saved
              </div>
            )}
          </div>

          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-faint)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 8 }}>
            Minimum contribution per member
          </div>

          {editingMin ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", gap: 8 }}>
                <div style={{ position: "relative", flex: 1 }}>
                  <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", fontSize: 14, pointerEvents: "none" }}>₦</span>
                  <input
                    type="number"
                    value={minInput}
                    onChange={e => { setMinInput(e.target.value); setMinError(""); }}
                    min={100}
                    style={{
                      width: "100%", padding: "10px 12px 10px 28px",
                      background: "rgba(255,255,255,0.05)", border: "1px solid rgba(139,92,246,0.35)",
                      borderRadius: 10, fontSize: 15, fontWeight: 700,
                      color: "var(--text-primary)", outline: "none",
                      fontFamily: "Syne, sans-serif",
                    }}
                    autoFocus
                    onKeyDown={e => { if (e.key === "Enter") saveMinContrib(); if (e.key === "Escape") { setEditingMin(false); setMinInput(String(minContrib)); setMinError(""); } }}
                  />
                </div>
                <button
                  onClick={saveMinContrib}
                  disabled={savingMin}
                  style={{
                    padding: "10px 18px", borderRadius: 10, border: "none", cursor: "pointer",
                    background: "linear-gradient(135deg,#8B5CF6,#A78BFA)",
                    color: "white", fontWeight: 700, fontSize: 13, flexShrink: 0,
                    opacity: savingMin ? 0.6 : 1,
                  }}
                >
                  {savingMin ? "Saving…" : "Save"}
                </button>
                <button
                  onClick={() => { setEditingMin(false); setMinInput(String(minContrib)); setMinError(""); }}
                  style={{
                    padding: "10px 14px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.1)",
                    background: "transparent", color: "var(--text-muted)", cursor: "pointer", fontSize: 13, flexShrink: 0,
                  }}
                >
                  Cancel
                </button>
              </div>
              {minError && <div style={{ fontSize: 12, color: "#EF4444" }}>{minError}</div>}
              <div style={{ fontSize: 11, color: "var(--text-faint)", lineHeight: 1.5 }}>
                Members will not be able to submit a contribution below this amount. Set ₦100 as the floor if you want no practical minimum.
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 22, color: "#A78BFA" }}>
                  ₦{minContrib.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
                <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 2 }}>
                  Members cannot contribute less than this amount
                </div>
              </div>
              <button
                onClick={() => { setEditingMin(true); setMinInput(String(minContrib)); }}
                style={{
                  padding: "8px 16px", borderRadius: 10,
                  background: "rgba(139,92,246,0.1)", border: "1px solid rgba(139,92,246,0.25)",
                  color: "#A78BFA", fontWeight: 700, fontSize: 13, cursor: "pointer", flexShrink: 0,
                }}
              >
                Edit
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── Mod details ── */}
      {modProfile && (
        <div
          onClick={() => setShowModPopup(true)}
          style={{
            background: "var(--card-solid, #0A1628)",
            border: "1px solid var(--border-light, rgba(255,255,255,0.1))",
            borderRadius: 16, padding: "14px 20px",
            display: "flex", alignItems: "center", gap: 12,
            marginBottom: 16, cursor: "pointer",
            transition: "border-color 0.2s",
          }}
          onMouseOver={e => (e.currentTarget.style.borderColor = "rgba(139,92,246,0.35)")}
          onMouseOut={e => (e.currentTarget.style.borderColor = "var(--border-light, rgba(255,255,255,0.1))")}
        >
          <div style={{
            width: 36, height: 36, borderRadius: "50%", flexShrink: 0,
            background: "rgba(139,92,246,0.12)", border: "1px solid rgba(139,92,246,0.25)",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <Shield size={16} color="#8B5CF6" strokeWidth={2} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-faint)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 2 }}>
              Moderator
            </div>
            <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary, white)", display: "flex", alignItems: "center", gap: 6 }}>
              {modProfile.full_name}
              {modProfile.is_verified && <span style={{ fontSize: 11, color: "#22C55E" }}>✓</span>}
              <span style={{ fontSize: 11, fontWeight: 700, padding: "1px 7px", borderRadius: 99, background: `${ROLE_COLORS[modProfile.role] || "#888"}18`, color: ROLE_COLORS[modProfile.role] || "#888", border: `1px solid ${ROLE_COLORS[modProfile.role] || "#888"}33`, textTransform: "capitalize" }}>
                {ROLE_ICON[modProfile.role]} {modProfile.role}
              </span>
            </div>
          </div>
          <span style={{ fontSize: 14, color: "rgba(255,255,255,0.25)" }}>›</span>
        </div>
      )}

      {/* ── Members list ── */}
      <div style={{
        background: "var(--card-solid, #0A1628)",
        border: "1px solid var(--border-light, rgba(255,255,255,0.1))",
        borderRadius: 20, overflow: "hidden",
      }}>
        {/* Tabs */}
        <div style={{ display: "flex", borderBottom: "1px solid var(--border-light, rgba(255,255,255,0.08))" }}>
          {(["role", "naira"] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              style={{
                flex: 1, padding: "14px 16px", border: "none", cursor: "pointer",
                background: activeTab === tab ? "rgba(212,168,32,0.08)" : "transparent",
                borderBottom: activeTab === tab ? "2px solid #D4A820" : "2px solid transparent",
                color: activeTab === tab ? "#D4A820" : "var(--text-muted)",
                fontFamily: "DM Sans, sans-serif", fontWeight: 700, fontSize: 13,
                transition: "all 0.15s",
              }}
            >
              {tab === "role" ? "👑 Role Ranking" : "₦ Naira Ranking"}
            </button>
          ))}
        </div>

        {/* List */}
        {rankedList.length === 0 ? (
          <div style={{ padding: "40px 20px", textAlign: "center", fontSize: 14, color: "var(--text-faint)" }}>
            No members yet
          </div>
        ) : (
          <div
            ref={membersListRef}
            className="scroll-container"
            style={{ maxHeight: 480, overflowY: "auto", padding: "8px 0" }}
          >
            <div style={{ height: membersListVirtualizer.getTotalSize(), position: "relative" }}>
              {membersListVirtualizer.getVirtualItems().map(vItem => {
                const member = rankedList[vItem.index];
                const i = vItem.index;
                return (
                  <div
                    key={member.id}
                    style={{
                      position: "absolute", top: 0, left: 0, width: "100%",
                      transform: `translateY(${vItem.start}px)`,
                      display: "flex", alignItems: "center", gap: 12,
                      padding: "12px 20px",
                      borderBottom: i < rankedList.length - 1
                        ? "1px solid var(--border-color, rgba(255,255,255,0.05))"
                        : "none",
                      transition: "background 0.15s",
                    }}
                    onMouseOver={e => (e.currentTarget.style.background = "rgba(255,255,255,0.03)")}
                    onMouseOut={e => (e.currentTarget.style.background = "transparent")}
                  >
                    <div style={{
                      width: 28, textAlign: "center", flexShrink: 0,
                      fontSize: i < 3 ? 18 : 13, fontWeight: 700,
                      color: i < 3 ? "inherit" : "var(--text-faint)",
                      fontFamily: "Syne, sans-serif",
                    }}>
                      {i < 3 ? RANK_MEDALS[i] : `${i + 1}`}
                    </div>
                    <MemberAvatar name={member.full_name} role={member.role} size={40} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary, white)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {member.full_name}
                        {member.is_verified && <span style={{ marginLeft: 5, fontSize: 11, color: "#22C55E" }}>✓</span>}
                      </div>
                      {member.username && (
                        <div style={{ fontSize: 12, color: "var(--text-faint)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          @{member.username}
                        </div>
                      )}
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4, flexShrink: 0 }}>
                      <span style={{
                        fontSize: 11, fontWeight: 700, padding: "3px 9px", borderRadius: 99,
                        background: `${ROLE_COLORS[member.role] || "#888"}18`,
                        color: ROLE_COLORS[member.role] || "#888",
                        border: `1px solid ${ROLE_COLORS[member.role] || "#888"}33`,
                        textTransform: "capitalize",
                      }}>
                        {ROLE_ICON[member.role]} {member.role}
                      </span>
                      {activeTab === "naira" && (
                        <span style={{ fontSize: 12, fontWeight: 700, color: "#22C55E" }}>
                          ₦{(member.wallet_balance || 0).toLocaleString()}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
      </div>
    </TwoTonePage>

      {/* ── Donation Modal ── */}
      {donate.open && (
        <div
          style={{ position: "fixed", inset: 0, zIndex: 500, display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}
          onClick={() => !donating && setDonate({ open: false, currency: "naira" })}
        >
          <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.7)", backdropFilter: "blur(8px)" }} />
          <div
            style={{
              position: "relative", zIndex: 1, width: "100%", maxWidth: 400,
              background: "var(--card-solid, #0A1628)",
              border: "1px solid var(--border-light, rgba(255,255,255,0.12))",
              borderRadius: 24, overflow: "hidden",
              boxShadow: "0 32px 80px rgba(0,0,0,0.6)",
            }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{
              height: 6,
              background: donate.currency === "naira"
                ? "linear-gradient(90deg,#22C55E,#16A34A)"
                : "linear-gradient(90deg,#D4A820,#F0C93A)",
            }} />
            <div style={{ padding: "24px 24px 28px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20 }}>
                <div>
                  <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 18, color: "var(--text-primary, white)", marginBottom: 4 }}>
                    Donate {donate.currency === "naira" ? "Naira" : "$CELY"}
                  </div>
                  <div style={{ fontSize: 13, color: "var(--text-muted)" }}>to {community.name}</div>
                </div>
                <button
                  onClick={() => setDonate({ open: false, currency: "naira" })}
                  style={{ background: "var(--input-bg, rgba(255,255,255,0.06))", border: "none", borderRadius: "50%", width: 32, height: 32, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-muted)" }}
                >
                  <X size={15} />
                </button>
              </div>

              {donateSuccess ? (
                <div style={{ textAlign: "center", padding: "20px 0" }}>
                  <div style={{ fontSize: 48, marginBottom: 12 }}>🎉</div>
                  <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 18, color: "#22C55E", marginBottom: 6 }}>Donation sent!</div>
                  <div style={{ fontSize: 14, color: "var(--text-muted)" }}>
                    {donate.currency === "naira" ? `₦${parseFloat(donateAmount).toLocaleString()}` : `${parseFloat(donateAmount).toLocaleString()} $CELY`} added to the community pool.
                  </div>
                </div>
              ) : (
                <>
                  <div style={{ marginBottom: 20 }}>
                    <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "var(--text-faint)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 8 }}>
                      Amount ({donate.currency === "naira" ? "₦" : "$CELY"})
                    </label>
                    <div style={{ position: "relative" }}>
                      <span style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", fontSize: 15, color: "var(--text-muted)", fontWeight: 700 }}>
                        {donate.currency === "naira" ? "₦" : "🪙"}
                      </span>
                      <input
                        type="number" min="1"
                        value={donateAmount}
                        onChange={e => setDonateAmount(e.target.value)}
                        placeholder="0.00"
                        style={{
                          width: "100%", padding: "14px 14px 14px 36px",
                          background: "var(--input-bg, rgba(255,255,255,0.06))",
                          border: "1px solid var(--border-light, rgba(255,255,255,0.1))",
                          borderRadius: 12, color: "var(--text-primary, white)",
                          fontSize: 16, outline: "none", fontFamily: "DM Sans, sans-serif", fontWeight: 600,
                        }}
                        onFocus={e => (e.target.style.borderColor = "#D4A820")}
                        onBlur={e => (e.target.style.borderColor = "var(--border-light, rgba(255,255,255,0.1))")}
                      />
                    </div>
                    <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                      {(donate.currency === "naira" ? ["500", "1000", "2000", "5000"] : ["100", "500", "1000", "5000"]).map(v => (
                        <button
                          key={v}
                          onClick={() => setDonateAmount(v)}
                          style={{
                            flex: 1, padding: "7px 4px", borderRadius: 8,
                            background: donateAmount === v ? "rgba(212,168,32,0.15)" : "var(--input-bg, rgba(255,255,255,0.05))",
                            border: `1px solid ${donateAmount === v ? "rgba(212,168,32,0.3)" : "var(--border-light, rgba(255,255,255,0.08))"}`,
                            color: donateAmount === v ? "#D4A820" : "var(--text-muted)",
                            fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "DM Sans, sans-serif",
                          }}
                        >
                          {donate.currency === "naira" ? "₦" : ""}{v}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: 10 }}>
                    <button
                      onClick={() => setDonate({ open: false, currency: "naira" })}
                      style={{
                        flex: 1, padding: "13px", borderRadius: 12,
                        background: "var(--input-bg, rgba(255,255,255,0.06))",
                        border: "1px solid var(--border-light, rgba(255,255,255,0.1))",
                        color: "var(--text-muted)", cursor: "pointer",
                        fontFamily: "DM Sans, sans-serif", fontWeight: 600, fontSize: 14,
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleDonate}
                      disabled={!donateAmount || parseFloat(donateAmount) <= 0 || donating}
                      style={{
                        flex: 2, padding: "13px", borderRadius: 12, border: "none",
                        background: donate.currency === "naira"
                          ? "linear-gradient(135deg,#22C55E,#16A34A)"
                          : "linear-gradient(135deg,#D4A820,#F0C93A)",
                        color: donate.currency === "naira" ? "white" : "#050D18",
                        cursor: !donateAmount || parseFloat(donateAmount) <= 0 || donating ? "not-allowed" : "pointer",
                        fontFamily: "DM Sans, sans-serif", fontWeight: 700, fontSize: 14,
                        opacity: !donateAmount || parseFloat(donateAmount) <= 0 ? 0.5 : 1,
                        transition: "opacity 0.2s",
                      }}
                    >
                      {donating ? "Processing…" : `Pay ${donate.currency === "naira" ? "₦" : "🪙"}${donateAmount || "0"} →`}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Mod Details Popup ── */}
      {showModPopup && modProfile && (
        <div
          style={{ position: "fixed", inset: 0, zIndex: 500, display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}
          onClick={() => setShowModPopup(false)}
        >
          <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.75)", backdropFilter: "blur(8px)" }} />
          <div
            style={{
              position: "relative", zIndex: 1, width: "100%", maxWidth: 360,
              background: "var(--card-solid, #0A1628)",
              border: "1px solid rgba(139,92,246,0.2)",
              borderRadius: 24, overflow: "hidden",
              boxShadow: "0 32px 80px rgba(0,0,0,0.6)",
            }}
            onClick={e => e.stopPropagation()}
          >
            {/* Banner */}
            <div style={{
              height: 80,
              background: `linear-gradient(135deg, ${ROLE_COLORS[modProfile.role] || "#8B5CF6"}33, rgba(139,92,246,0.1))`,
              position: "relative",
            }}>
              <div style={{
                position: "absolute", top: 12, left: 12, display: "flex", alignItems: "center", gap: 6,
                padding: "4px 10px", borderRadius: 99,
                background: "rgba(139,92,246,0.2)", border: "1px solid rgba(139,92,246,0.35)",
              }}>
                <Shield size={11} color="#A78BFA" strokeWidth={2} />
                <span style={{ fontSize: 10, fontWeight: 700, color: "#A78BFA", letterSpacing: "0.06em" }}>MODERATOR</span>
              </div>
              <button
                onClick={() => setShowModPopup(false)}
                style={{ position: "absolute", top: 10, right: 10, width: 28, height: 28, borderRadius: "50%", background: "rgba(0,0,0,0.35)", border: "none", cursor: "pointer", color: "white", display: "flex", alignItems: "center", justifyContent: "center" }}
              >
                <X size={13} />
              </button>
            </div>

            {/* Avatar row */}
            <div style={{ padding: "0 20px", marginTop: -36, display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginBottom: 16 }}>
              <div style={{
                width: 72, height: 72, borderRadius: "50%",
                background: `linear-gradient(135deg, ${ROLE_COLORS[modProfile.role] || "#8B5CF6"}, ${ROLE_COLORS[modProfile.role] || "#8B5CF6"}66)`,
                display: "flex", alignItems: "center", justifyContent: "center",
                fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 28, color: "white",
                border: "4px solid #0A1628",
                boxShadow: `0 0 20px ${ROLE_COLORS[modProfile.role] || "#8B5CF6"}44`,
              }}>
                {modProfile.full_name?.[0]?.toUpperCase()}
              </div>
            </div>

            {/* Info */}
            <div style={{ padding: "0 20px 24px" }}>
              <div style={{ fontFamily: "DM Sans, sans-serif", fontWeight: 700, fontSize: 20, color: "var(--text-primary, white)", marginBottom: 2 }}>
                {modProfile.full_name}
                {modProfile.is_verified && <span style={{ marginLeft: 8, fontSize: 12, color: "#22C55E" }}>✓</span>}
              </div>
              {modProfile.username && (
                <div style={{ fontSize: 13, color: "rgba(255,255,255,0.35)", marginBottom: 12 }}>@{modProfile.username}</div>
              )}

              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 16 }}>
                <span style={{
                  display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 700,
                  padding: "3px 10px", borderRadius: 99,
                  background: `${ROLE_COLORS[modProfile.role] || "#888"}18`,
                  color: ROLE_COLORS[modProfile.role] || "#888",
                  border: `1px solid ${ROLE_COLORS[modProfile.role] || "#888"}44`,
                  textTransform: "capitalize",
                }}>
                  {ROLE_ICON[modProfile.role]} {modProfile.role}
                </span>
                <span style={{
                  display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 700,
                  padding: "3px 10px", borderRadius: 99,
                  background: "rgba(139,92,246,0.12)",
                  color: "#A78BFA",
                  border: "1px solid rgba(139,92,246,0.25)",
                }}>
                  🛡️ Mod
                </span>
              </div>

              {modProfile.bio && (
                <div style={{ fontSize: 13, color: "rgba(255,255,255,0.5)", lineHeight: 1.6, marginBottom: 16 }}>
                  {modProfile.bio}
                </div>
              )}

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <div style={{ padding: "10px 12px", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)", borderRadius: 10 }}>
                  <div style={{ fontSize: 16, fontWeight: 800, color: "#1A8FBF", fontFamily: "Syne, sans-serif", marginBottom: 2 }}>
                    {(() => { const n = modProfile.engagement_score || 0; return n < 1000 ? n : ((n/1000)%1===0?(n/1000).toFixed(0):(n/1000).toFixed(1))+"k"; })()}
                  </div>
                  <div style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Engagement</div>
                </div>
                <div style={{ padding: "10px 12px", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)", borderRadius: 10 }}>
                  <div style={{ fontSize: 16, fontWeight: 800, color: "#D4A820", fontFamily: "Syne, sans-serif", marginBottom: 2 }}>
                    {modProfile.account_health ?? 60}/100
                  </div>
                  <div style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Health</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
