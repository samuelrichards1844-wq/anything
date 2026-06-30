"use client";

import type { CSSProperties } from "react";
import { getRoleConfig } from "@/lib/roles/config";

export type { RoleName } from "@/lib/roles/config";

interface Props {
  role?: string;
  size?: "sm" | "md" | "lg";
  showIcon?: boolean;
  showName?: boolean;
}

export default function RoleBadge({ role, size = "md", showIcon = true, showName = true }: Props) {
  const cfg = getRoleConfig(role);
  const { Icon } = cfg;

  const fs     = size === "sm" ? 9  : size === "lg" ? 14 : 11;
  const iconSz = size === "sm" ? 10 : size === "lg" ? 18 : 13;
  const pad    = size === "sm" ? "2px 7px"  : size === "lg" ? "6px 14px" : "3px 10px";
  const gap    = size === "sm" ? 4  : size === "lg" ? 6  : 5;

  const isChampion = cfg.name === "Champion";
  const isOdogwu   = cfg.name === "Odogwu";

  const badgeStyle: CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    gap,
    fontSize: fs,
    fontWeight: 700,
    padding: pad,
    borderRadius: 99,
    border: `1px solid ${cfg.borderColor}`,
    fontFamily: "system-ui, -apple-system, sans-serif",
    flexShrink: 0,
    whiteSpace: "nowrap",
    position: "relative",
    overflow: "hidden",
    ...(isChampion
      ? {
          background: "linear-gradient(90deg, #D4A820 0%, #F0C93A 33%, rgba(255,255,200,0.55) 50%, #F0C93A 67%, #D4A820 100%)",
          backgroundSize: "200% auto",
          animation: cfg.badgeAnimation,
          color: cfg.textColor,
        }
      : {
          background: `${cfg.color}18`,
          color: cfg.color,
        }),
  };

  return (
    <span style={badgeStyle}>
      {showIcon && (
        <span
          style={{ display: "flex", alignItems: "center", flexShrink: 0, animation: isOdogwu ? undefined : cfg.iconAnimation }}
          className={isOdogwu ? "role-icon-animated role-odogwu-flame" : undefined}
        >
          <Icon size={iconSz} strokeWidth={2} />
        </span>
      )}
      {showName && cfg.name}
    </span>
  );
}
