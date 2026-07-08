"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { getRoleConfig } from "@/lib/roles/config";
import RoleBadge from "@/components/RoleBadge";
import { Gift, Heart, MessageCircle, Zap, Users, X } from "lucide-react";

type Contributor = {
  amount: number;
  profiles: { full_name: string; role: string } | null;
};

export interface DetailMember {
  id: string;
  full_name: string;
  role: string;
  account_health: number;
  engagement_score: number;
  is_verified: boolean;
  date_of_birth?: string;
  avatar_url?: string | null;
}

interface Props {
  member: DetailMember;
  totalCollected?: number;
  expectedAmount?: number;
  onClose: () => void;
  onContribute?: () => void;
  onMessage?: () => void;
}

const AVATAR_PALETTE = [
  "#D4A820","#1A8FBF","#22C55E","#8B5CF6",
  "#EF4444","#F97316","#EC4899","#14B8A6",
];

function avatarColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h << 5) - h + name.charCodeAt(i);
  return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length];
}

function fmtDate(dob: string): string {
  return new Date(dob).toLocaleDateString("en-NG", { day: "numeric", month: "long" });
}

function fmt(n: number): string {
  return n.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtES(n: number): string {
  if (n < 1000) return String(n);
  const k = n / 1000;
  return (k % 1 === 0 ? k.toFixed(0) : k.toFixed(1)) + "k";
}

export default function BirthdayDetailModal({ member, totalCollected = 0, expectedAmount, onClose, onContribute, onMessage }: Props) {
  const sb = createClient();
  const [contributors, setContributors] = useState<Contributor[]>([]);
  const [loading, setLoading] = useState(true);

  const cfg = getRoleConfig(member.role);
  const ac = avatarColor(member.full_name);
  const initial = member.full_name?.[0]?.toUpperCase() ?? "?";

  useEffect(() => {
    async function load() {
      const { data } = await sb
        .from("scheduled_contributions")
        .select("amount, profiles!contributor_id(full_name, role)")
        .eq("recipient_id", member.id)
        .in("status", ["paid", "covered"])
        .order("amount", { ascending: false })
        .limit(20);
      if (data) setContributors(data as unknown as Contributor[]);
      setLoading(false);
    }
    load();
  }, [member.id]);

  const pct = expectedAmount ? Math.min((totalCollected / expectedAmount) * 100, 100) : null;

  return (
    <div
      style={{ position: "fixed", inset: 0, zIndex: 1100, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
      onClick={onClose}
    >
      <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.75)", backdropFilter: "blur(8px)" }} />
      <div
        style={{
          position: "relative", zIndex: 1, width: "100%", maxWidth: 420,
          background: "var(--bg-secondary)",
          border: `1px solid ${cfg.borderColor}`,
          borderRadius: 20, padding: 24,
          boxShadow: `0 32px 80px rgba(0,0,0,0.6), 0 0 40px ${cfg.glow}`,
          maxHeight: "85vh", overflowY: "auto",
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Close */}
        <button
          onClick={onClose}
          style={{
            position: "absolute", top: 14, right: 14,
            background: "var(--bg-card-hover)", border: "none", borderRadius: "50%",
            width: 28, height: 28,
            display: "flex", alignItems: "center", justifyContent: "center",
            cursor: "pointer",
          }}
        >
          <X size={14} color="var(--text-muted)" />
        </button>

        {/* Avatar + name */}
        <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 16 }}>
          {member.avatar_url ? (
            <img
              src={member.avatar_url}
              alt={member.full_name}
              style={{ width: 56, height: 56, borderRadius: "50%", objectFit: "cover", border: `2px solid ${cfg.borderColor}`, flexShrink: 0 }}
            />
          ) : (
            <div style={{
              width: 56, height: 56, borderRadius: "50%", flexShrink: 0,
              background: `linear-gradient(135deg,${ac},${ac}bb)`,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 22, color: "white",
              border: `2px solid ${ac}55`,
            }}>
              {initial}
            </div>
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 18, color: "var(--text-primary)", marginBottom: 5, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              {member.full_name}
              {member.is_verified && <span style={{ fontSize: 12, color: "#F0C93A" }}>✓</span>}
            </div>
            <RoleBadge role={member.role} size="sm" />
          </div>
        </div>

        {/* Birthday date */}
        {member.date_of_birth && (
          <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 14, display: "flex", alignItems: "center", gap: 5 }}>
            🎂 Birthday on {fmtDate(member.date_of_birth)}
          </div>
        )}

        {/* Metrics */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 14 }}>
          <div style={{ padding: "10px 12px", background: "rgba(34,197,94,0.06)", border: "1px solid rgba(34,197,94,0.15)", borderRadius: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 4 }}>
              <Heart size={11} color="#22C55E" strokeWidth={2} />
              <span style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.07em" }}>Health</span>
            </div>
            <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 22, color: "#22C55E" }}>
              {member.account_health}
            </div>
            <div style={{ fontSize: 10, color: "var(--text-muted)" }}>/100</div>
          </div>
          <div style={{ padding: "10px 12px", background: "rgba(139,92,246,0.06)", border: "1px solid rgba(139,92,246,0.15)", borderRadius: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 4 }}>
              <Zap size={11} color="#8B5CF6" strokeWidth={2} />
              <span style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.07em" }}>Engagement</span>
            </div>
            <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 22, color: "#8B5CF6" }}>
              {fmtES(member.engagement_score)}
            </div>
            <div style={{ fontSize: 10, color: "var(--text-muted)" }}>/10k</div>
          </div>
        </div>

        {/* Contribution total */}
        <div style={{ background: "rgba(212,168,32,0.06)", border: "1px solid rgba(212,168,32,0.18)", borderRadius: 14, padding: "14px 16px", marginBottom: 16 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 6 }}>
            Contributions collected
          </div>
          <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 22, color: "#F0C93A", marginBottom: expectedAmount ? 8 : 0 }}>
            ₦{fmt(totalCollected)}
          </div>
          {expectedAmount != null && (
            <>
              <div style={{ height: 5, background: "rgba(255,255,255,0.08)", borderRadius: 99, overflow: "hidden", marginBottom: 4 }}>
                <div style={{
                  height: "100%",
                  width: `${pct ?? 0}%`,
                  background: "linear-gradient(90deg,#D4A820,#F0C93A)",
                  borderRadius: 99,
                  transition: "width 0.4s ease",
                }} />
              </div>
              <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                of ₦{fmt(expectedAmount)} expected
              </div>
            </>
          )}
        </div>

        {/* Action buttons */}
        {(onContribute || onMessage) && (
          <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
            {onContribute && (
              <button
                onClick={onContribute}
                style={{
                  flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 7,
                  padding: "12px 16px", borderRadius: 12, border: "none", cursor: "pointer",
                  background: "linear-gradient(135deg,#D4A820,#F0C93A)",
                  color: "#050D18", fontFamily: "system-ui, -apple-system, sans-serif",
                  fontWeight: 800, fontSize: 14,
                }}
              >
                <Gift size={16} strokeWidth={2} /> Contribute
              </button>
            )}
            {onMessage && (
              <button
                onClick={onMessage}
                style={{
                  flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 7,
                  padding: "12px 16px", borderRadius: 12, cursor: "pointer",
                  background: "var(--bg-card)", border: "1px solid var(--border-default)",
                  color: "var(--text-primary)", fontFamily: "system-ui, -apple-system, sans-serif",
                  fontWeight: 700, fontSize: 14,
                }}
              >
                <MessageCircle size={16} strokeWidth={2} /> Message
              </button>
            )}
          </div>
        )}

        {/* Contributors list */}
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10 }}>
            <Users size={13} color="var(--icon-muted)" strokeWidth={2} />
            <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.07em" }}>
              Contributors ({contributors.length})
            </span>
          </div>

          {loading ? (
            <div style={{ padding: "12px 0", textAlign: "center", fontSize: 12, color: "var(--text-muted)" }}>Loading…</div>
          ) : contributors.length === 0 ? (
            <div style={{ padding: "12px 0", textAlign: "center", fontSize: 12, color: "var(--text-muted)" }}>No contributions yet — be the first!</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {contributors.map((c, i) => {
                const name = c.profiles?.full_name ?? "Community member";
                const ac2 = avatarColor(name);
                return (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", background: "var(--bg-card)", border: "1px solid var(--border-subtle)", borderRadius: 10 }}>
                    <div style={{
                      width: 28, height: 28, borderRadius: "50%", flexShrink: 0,
                      background: `linear-gradient(135deg,${ac2},${ac2}bb)`,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: 12, fontWeight: 800, color: "white",
                    }}>
                      {name[0]?.toUpperCase() ?? "?"}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {name}
                      </div>
                    </div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: "#D4A820", flexShrink: 0 }}>
                      ₦{c.amount.toLocaleString("en-NG")}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
