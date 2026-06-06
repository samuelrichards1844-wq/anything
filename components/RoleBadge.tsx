"use client";

export type RoleName = "newcomer" | "contributor" | "reliable" | "champion" | "odogwu" | "legend";

const ROLE_META: Record<RoleName, { label: string; icon: string; color: string }> = {
  newcomer:    { label: "Newcomer",    icon: "🏷️", color: "#888888" },
  contributor: { label: "Contributor", icon: "⚡", color: "#1A8FBF" },
  reliable:    { label: "Reliable",    icon: "🛡️", color: "#22C55E" },
  champion:    { label: "Champion",    icon: "🏆", color: "#D4A820" },
  odogwu:      { label: "Odogwu",      icon: "👑", color: "#8B5CF6" },
  legend:      { label: "Odogwu",      icon: "👑", color: "#8B5CF6" }, // old name → same display
};

interface Props {
  role: string;
  size?: "sm" | "md" | "lg";
  showIcon?: boolean;
}

export default function RoleBadge({ role, size = "md", showIcon = true }: Props) {
  const key  = (role?.toLowerCase() as RoleName) || "newcomer";
  const meta = ROLE_META[key] || ROLE_META.newcomer;

  const pad  = size === "sm" ? "2px 8px"  : size === "lg" ? "6px 16px" : "4px 12px";
  const fs   = size === "sm" ? 11         : size === "lg" ? 14         : 12;

  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 5,
      fontSize: fs, fontWeight: 700, padding: pad, borderRadius: 99,
      background: `${meta.color}18`, color: meta.color,
      border: `1px solid ${meta.color}44`, textTransform: "capitalize",
      fontFamily: "DM Sans, sans-serif",
    }}>
      {showIcon && <span>{meta.icon}</span>}
      {meta.label}
    </span>
  );
}
