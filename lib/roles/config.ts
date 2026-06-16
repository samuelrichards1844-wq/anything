import { Flame, Sparkles, Zap, ShieldCheck, Crown } from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type RoleName = "newcomer" | "contributor" | "reliable" | "champion" | "odogwu";

export interface RoleConfig {
  name: string;
  Icon: LucideIcon;
  gradient: string;
  color: string;
  colorSecond: string;
  glow: string;
  textColor: string;
  borderColor: string;
  description: string;
  iconAnimation: string;
  badgeAnimation?: string;
}

export const ROLE_CONFIG: Record<RoleName, RoleConfig> = {
  newcomer: {
    name: "Newcomer",
    Icon: Sparkles,
    gradient: "linear-gradient(135deg, #888888, #aaaaaa)",
    color: "#888888",
    colorSecond: "#aaaaaa",
    glow: "rgba(136,136,136,0.3)",
    textColor: "#ffffff",
    borderColor: "rgba(136,136,136,0.4)",
    description: "Just getting started — welcome to the community.",
    iconAnimation: "role-twinkle 3s ease-in-out infinite",
  },
  contributor: {
    name: "Contributor",
    Icon: Zap,
    gradient: "linear-gradient(135deg, #1A8FBF, #38BDF8)",
    color: "#1A8FBF",
    colorSecond: "#38BDF8",
    glow: "rgba(26,143,191,0.35)",
    textColor: "#ffffff",
    borderColor: "rgba(26,143,191,0.4)",
    description: "Active and contributing — you show up when it matters.",
    iconAnimation: "role-flicker 4s ease-in-out infinite",
  },
  reliable: {
    name: "Reliable",
    Icon: ShieldCheck,
    gradient: "linear-gradient(135deg, #22C55E, #4ADE80)",
    color: "#22C55E",
    colorSecond: "#4ADE80",
    glow: "rgba(34,197,94,0.35)",
    textColor: "#ffffff",
    borderColor: "rgba(34,197,94,0.4)",
    description: "Consistently dependable — the community counts on you.",
    iconAnimation: "role-breathe 4s ease-in-out infinite",
  },
  champion: {
    name: "Champion",
    Icon: Crown,
    gradient: "linear-gradient(135deg, #D4A820, #F0C93A)",
    color: "#D4A820",
    colorSecond: "#F0C93A",
    glow: "rgba(212,168,32,0.4)",
    textColor: "#050D18",
    borderColor: "rgba(212,168,32,0.5)",
    description: "A leader and pillar of the community — going above and beyond.",
    iconAnimation: "none",
    badgeAnimation: "role-shimmer 3s linear infinite",
  },
  odogwu: {
    name: "Odogwu",
    Icon: Flame,
    gradient: "linear-gradient(135deg, #7C3AED, #C084FC)",
    color: "#8B5CF6",
    colorSecond: "#C084FC",
    glow: "rgba(139,92,246,0.4)",
    textColor: "#ffffff",
    borderColor: "rgba(212,168,32,0.5)",
    description: "The pinnacle of community excellence — a true legend.",
    iconAnimation: "role-flame-scale 2.5s ease-in-out infinite",
  },
};

export function getRoleConfig(role?: string): RoleConfig {
  const normalized = role?.toLowerCase();
  if (normalized === "legend") return ROLE_CONFIG.odogwu;
  return ROLE_CONFIG[(normalized as RoleName)] ?? ROLE_CONFIG.newcomer;
}
