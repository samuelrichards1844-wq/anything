"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ArrowLeft, Users, Trophy, MapPin, X } from "lucide-react";

const ROLE_COLORS: Record<string, string> = {
  newcomer: "#888888", contributor: "#1A8FBF",
  reliable: "#22C55E", champion: "#D4A820", legend: "#8B5CF6",
};
const ROLE_RANK: Record<string, number> = {
  legend: 5, champion: 4, reliable: 3, contributor: 2, newcomer: 1,
};
const ROLE_ICON: Record<string, string> = {
  newcomer: "🏷️", contributor: "⚡", reliable: "🛡️", champion: "🏆", legend: "👑",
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
  naira_balance?: number;
  cely_balance?: number;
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
  const params  = useParams();
  const router  = useRouter();
  const supabase = createClient();
  const id = params.id as string;

  const [community, setCommunity]       = useState<CommunityInfo | null>(null);
  const [members, setMembers]           = useState<Member[]>([]);
  const [activeTab, setActiveTab]       = useState<"role" | "naira">("role");
  const [donate, setDonate]             = useState<DonateModal>({ open: false, currency: "naira" });
  const [donateAmount, setDonateAmount] = useState("");
  const [donating, setDonating]         = useState(false);
  const [donateSuccess, setDonateSuccess] = useState(false);
  const [loading, setLoading]           = useState(true);

  useEffect(() => {
    load();
  }, [id]);

  async function load() {
    setLoading(true);
    try {
      if (id === "main") {
        // Main Celeray community — all verified profiles
        const { data: profiles, count } = await supabase
          .from("profiles")
          .select("id,full_name,username,role,tier,is_verified,engagement_score,cely_balance,naira_balance", { count: "exact" })
          .order("engagement_score", { ascending: false });

        const mems = (profiles || []) as Member[];
        setMembers(mems);

        const celyPool  = mems.reduce((s, m) => s + (m.cely_balance  || 0), 0);
        const nairaPool = mems.reduce((s, m) => s + (m.naira_balance || 0), 0);

        setCommunity({
          id: "main",
          name: "Celeray Community",
          description: "Nigeria's community birthday rewards platform — testnet phase.",
          address: "Lagos, Nigeria",
          naira_pool: nairaPool,
          cely_pool: celyPool,
          rank: 1,
          memberCount: count ?? mems.length,
          avatarColor: "#D4A820",
        });
      } else {
        // Sub-community — fetch meta + members filtered by community_id
        const [commRes, memRes] = await Promise.all([
          supabase.from("sub_communities").select("*").eq("id", id).single(),
          supabase
            .from("profiles")
            .select("id,full_name,username,role,tier,is_verified,engagement_score,cely_balance,naira_balance", { count: "exact" })
            .eq("community_id", id)
            .order("engagement_score", { ascending: false }),
        ]);

        const comm    = commRes.data;
        const memData = (memRes.data || []) as Member[];
        const memCount = memRes.count ?? memData.length;

        setMembers(memData);

        if (comm) {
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
          });
        } else {
          setCommunity({
            id, name: "Community", address: "Nigeria",
            naira_pool: 0, cely_pool: 0, rank: null,
            memberCount: memCount, avatarColor: "#8B5CF6",
          });
        }
      }
    } catch {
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

  const roleRanked = [...members].sort((a, b) => (ROLE_RANK[b.role] || 0) - (ROLE_RANK[a.role] || 0));
  const nairaRanked = [...members].sort((a, b) => (b.naira_balance || 0) - (a.naira_balance || 0));
  const rankedList = activeTab === "role" ? roleRanked : nairaRanked;

  if (loading) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 300 }}>
        <div style={{ fontSize: 14, color: "var(--text-muted, rgba(255,255,255,0.4))" }}>Loading community…</div>
      </div>
    );
  }

  if (!community) return null;

  return (
    <div style={{ maxWidth: 680, margin: "0 auto", paddingBottom: 40 }}>

      {/* Back */}
      <button
        onClick={() => router.back()}
        style={{
          display: "flex", alignItems: "center", gap: 6, marginBottom: 20,
          background: "none", border: "none", cursor: "pointer",
          color: "var(--text-muted)", fontSize: 13, fontWeight: 600,
          fontFamily: "DM Sans, sans-serif",
        }}
      >
        <ArrowLeft size={15} strokeWidth={2} />
      </button>

      {/* ── Profile header card ── */}
      <div style={{
        background: "var(--card-solid, #0A1628)",
        border: "1px solid var(--border-light, rgba(255,255,255,0.1))",
        borderRadius: 20, overflow: "hidden",
        boxShadow: "var(--shadow-lg, 0 16px 48px rgba(0,0,0,0.4))",
        marginBottom: 16,
      }}>
        {/* Banner */}
        <div style={{
          height: 80,
          background: `linear-gradient(135deg, ${community.avatarColor}33 0%, ${community.avatarColor}11 100%)`,
        }} />

        {/* Avatar + info row */}
        <div style={{ padding: "0 24px 24px", marginTop: -36 }}>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 16, marginBottom: 16 }}>
            <Avatar name={community.name} color={community.avatarColor!} size={72} />
            <div style={{ flex: 1, minWidth: 0, paddingBottom: 4 }}>
              <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 20, color: "var(--text-primary, white)", marginBottom: 4 }}>
                {community.name}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 13, color: "var(--text-muted)" }}>
                  <Users size={13} strokeWidth={2} style={{ flexShrink: 0 }} />
                  {community.memberCount || members.length} members
                </span>
                <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 13, color: "var(--text-muted)" }}>
                  <Trophy size={13} strokeWidth={2} style={{ flexShrink: 0 }} />
                  Rank #{community.rank || "—"}
                </span>
                {community.code && (
                  <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 99, background: "rgba(212,168,32,0.12)", color: "#D4A820", border: "1px solid rgba(212,168,32,0.2)" }}>
                    {community.code}
                  </span>
                )}
              </div>
            </div>
          </div>

          {community.description && (
            <p style={{ fontSize: 14, color: "var(--text-muted)", lineHeight: 1.6, marginBottom: 20 }}>
              {community.description}
            </p>
          )}

          {/* Donate buttons */}
          <div style={{ display: "flex", gap: 12 }}>
            <button
              onClick={() => { setDonate({ open: true, currency: "naira" }); setDonateAmount(""); }}
              style={{
                flex: 1, padding: "12px 16px", borderRadius: 12, border: "none", cursor: "pointer",
                background: "linear-gradient(135deg,#22C55E,#16A34A)",
                color: "white", fontFamily: "DM Sans, sans-serif", fontWeight: 700, fontSize: 14,
                display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
              }}
            >
              ₦ Donate Naira
            </button>
            <button
              onClick={() => { setDonate({ open: true, currency: "cely" }); setDonateAmount(""); }}
              style={{
                flex: 1, padding: "12px 16px", borderRadius: 12, border: "none", cursor: "pointer",
                background: "linear-gradient(135deg,#D4A820,#F0C93A)",
                color: "#050D18", fontFamily: "DM Sans, sans-serif", fontWeight: 700, fontSize: 14,
                display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
              }}
            >
              Donate $CELY
            </button>
          </div>
        </div>
      </div>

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
        marginBottom: 16,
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
        <div style={{ padding: "8px 0" }}>
          {rankedList.length === 0 ? (
            <div style={{ padding: "40px 20px", textAlign: "center", fontSize: 14, color: "var(--text-faint)" }}>
              No members yet
            </div>
          ) : (
            rankedList.map((member, i) => (
              <div key={member.id} style={{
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
                {/* Rank */}
                <div style={{
                  width: 28, textAlign: "center", flexShrink: 0,
                  fontSize: i < 3 ? 18 : 13, fontWeight: 700,
                  color: i < 3 ? "inherit" : "var(--text-faint)",
                  fontFamily: "Syne, sans-serif",
                }}>
                  {i < 3 ? RANK_MEDALS[i] : `${i + 1}`}
                </div>

                {/* Avatar */}
                <MemberAvatar name={member.full_name} role={member.role} size={40} />

                {/* Info */}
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

                {/* Role badge (right side) */}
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
                      ₦{(member.naira_balance || 0).toLocaleString()}
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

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
            {/* Header */}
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
                  <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
                    to {community.name}
                  </div>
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
                        type="number"
                        min="1"
                        value={donateAmount}
                        onChange={e => setDonateAmount(e.target.value)}
                        placeholder="0.00"
                        style={{
                          width: "100%", padding: "14px 14px 14px 36px",
                          background: "var(--input-bg, rgba(255,255,255,0.06))",
                          border: "1px solid var(--border-light, rgba(255,255,255,0.1))",
                          borderRadius: 12, color: "var(--text-primary, white)",
                          fontSize: 16, outline: "none", fontFamily: "DM Sans, sans-serif",
                          fontWeight: 600,
                        }}
                        onFocus={e => (e.target.style.borderColor = "#D4A820")}
                        onBlur={e => (e.target.style.borderColor = "var(--border-light, rgba(255,255,255,0.1))")}
                      />
                    </div>
                    {/* Quick amounts */}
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
                            fontSize: 12, fontWeight: 700, cursor: "pointer",
                            fontFamily: "DM Sans, sans-serif",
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
    </div>
  );
}
