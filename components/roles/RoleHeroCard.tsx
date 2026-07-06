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
  const Icon = cfg.Icon;
  const rank = ROLE_RANK[role?.toLowerCase() ?? "newcomer"] ?? 1;

  return (
    <div style={{
      borderRadius: 16,
      padding: "20px 20px 18px",
      background: "var(--bg-card)",
      border: "1px solid var(--border-default)",
    }}>
      <style>{`
        @keyframes role-icon-shake {
          0%, 35%, 100% { transform: rotate(0deg); }
          5%  { transform: rotate(-16deg); }
          10% { transform: rotate(16deg);  }
          15% { transform: rotate(-12deg); }
          20% { transform: rotate(12deg);  }
          25% { transform: rotate(-7deg);  }
          30% { transform: rotate(7deg);   }
        }
        .role-icon-shake { display: inline-flex; animation: role-icon-shake 3s ease-in-out infinite; transform-origin: bottom center; }
      `}</style>

      {/* Top row: shaking icon + role badge + rank pill */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span className="role-icon-shake">
            <Icon size={24} color={cfg.color} strokeWidth={2} />
          </span>
          <RoleBadge role={role} size="lg" showIcon={false} />
        </div>
        <span style={{
          fontSize: 11, fontWeight: 700, color: "var(--text-muted)",
          background: "var(--bg-card-hover)", border: "1px solid var(--border-default)",
          borderRadius: 99, padding: "2px 10px", fontFamily: "system-ui, -apple-system, sans-serif",
        }}>
          Rank {rank} of 5
        </span>
      </div>

      {/* Description */}
      <p style={{
        fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6,
        margin: "0 0 16px",
      }}>
        {cfg.description}
      </p>

      {/* Bottom pills */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <div style={{
          display: "inline-flex", alignItems: "center", gap: 5,
          fontSize: 12, fontWeight: 700, padding: "4px 12px", borderRadius: 99,
          background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.25)", color: "#22C55E",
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
