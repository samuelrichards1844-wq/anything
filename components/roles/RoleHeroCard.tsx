"use client";

import { Heart, Zap } from "lucide-react";
import RoleBadge from "@/components/RoleBadge";
import { getRoleConfig } from "@/lib/roles/config";

const ROLE_RANK: Record<string, number> = {
  newcomer: 1, contributor: 2, reliable: 3, champion: 4, odogwu: 5,
};

interface Props {
  role?: string;
  account_health?: number;
  engagement_score?: number;
}

function fmtES(n: number) {
  if (n < 1000) return String(n);
  const k = n / 1000;
  return (k % 1 === 0 ? k.toFixed(0) : k.toFixed(1)) + "k";
}

export default function RoleHeroCard({ role, account_health = 0, engagement_score = 0 }: Props) {
  const cfg  = getRoleConfig(role);
  const rank = ROLE_RANK[role?.toLowerCase() ?? "newcomer"] ?? 1;

  return (
    <div style={{
      position: "relative",
      borderRadius: 16,
      padding: "20px 20px 18px",
      background: `linear-gradient(135deg, ${cfg.color}18 0%, ${cfg.colorSecond}08 100%)`,
      border: `1px solid ${cfg.borderColor}`,
      boxShadow: `0 0 24px ${cfg.glow}`,
      overflow: "hidden",
    }}>
      {/* Decorative orbs */}
      <div style={{
        position: "absolute", top: -40, right: -40,
        width: 140, height: 140, borderRadius: "50%",
        background: cfg.glow, filter: "blur(50px)", pointerEvents: "none",
      }} />
      <div style={{
        position: "absolute", bottom: -30, left: -20,
        width: 100, height: 100, borderRadius: "50%",
        background: `${cfg.colorSecond}22`, filter: "blur(40px)", pointerEvents: "none",
      }} />

      {/* Top row: badge + rank */}
      <div style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
        <RoleBadge role={role} size="lg" />
        <span style={{
          fontSize: 11, fontWeight: 700, color: cfg.color,
          background: `${cfg.color}18`, border: `1px solid ${cfg.borderColor}`,
          borderRadius: 99, padding: "2px 10px", fontFamily: "system-ui, -apple-system, sans-serif",
        }}>
          Rank {rank} of 5
        </span>
      </div>

      {/* Description */}
      <p style={{
        position: "relative",
        fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6,
        marginBottom: 16, margin: "0 0 16px",
      }}>
        {cfg.description}
      </p>

      {/* Bottom pills */}
      <div style={{ position: "relative", display: "flex", gap: 8, flexWrap: "wrap" }}>
        <div style={{
          display: "inline-flex", alignItems: "center", gap: 5,
          fontSize: 12, fontWeight: 700, padding: "4px 12px", borderRadius: 99,
          background: `${cfg.color}14`, border: `1px solid ${cfg.color}33`, color: cfg.color,
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}>
          <Heart size={12} strokeWidth={2} />
          Health {account_health}/100
        </div>
        <div style={{
          display: "inline-flex", alignItems: "center", gap: 5,
          fontSize: 12, fontWeight: 700, padding: "4px 12px", borderRadius: 99,
          background: "rgba(139,92,246,0.1)", border: "1px solid rgba(139,92,246,0.25)", color: "#8B5CF6",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}>
          <Zap size={12} strokeWidth={2} />
          Engagement {fmtES(engagement_score)}
        </div>
      </div>
    </div>
  );
}
