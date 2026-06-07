"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useTheme } from "@/lib/theme";
import { Moon, Sun, Bell, Shield, User, ChevronRight, LogOut, Palette } from "lucide-react";

const ROLE_COLORS: Record<string, string> = {
  newcomer: "#888888", contributor: "#1A8FBF",
  reliable: "#22C55E", champion: "#D4A820", odogwu: "#8B5CF6",
};

export default function SettingsPage() {
  const { theme, isDark, toggle } = useTheme();
  const router = useRouter();
  const supabase = createClient();
  const [profile, setProfile] = useState<any>(null);
  const [notifs, setNotifs] = useState({
    messages: true, gifts: true, birthdays: true, system: false,
  });

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase.from("profiles").select("*").eq("id", user.id).single();
      if (data) setProfile(data);
    }
    load();
  }, []);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push("/");
  }

  const bg        = isDark ? "#050D18"             : "#EEF2FF";
  const card      = isDark ? "rgba(255,255,255,0.03)"  : "rgba(255,255,255,0.75)";
  const cardBorder = isDark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.08)";
  const text      = isDark ? "#ffffff"             : "#0D1630";
  const textMuted = isDark ? "rgba(255,255,255,0.45)"  : "rgba(13,22,48,0.5)";
  const iconBg    = isDark ? "rgba(255,255,255,0.05)"  : "rgba(0,0,0,0.05)";
  const iconColor = isDark ? "rgba(255,255,255,0.5)"   : "rgba(13,22,48,0.45)";
  const divider   = isDark ? "rgba(255,255,255,0.06)"  : "rgba(0,0,0,0.07)";

  function Toggle({ on, onChange }: { on: boolean; onChange: () => void }) {
    return (
      <button
        onClick={onChange}
        style={{
          width: 46, height: 26, borderRadius: 13, border: "none", cursor: "pointer",
          background: on
            ? "linear-gradient(135deg,#D4A820,#F0C93A)"
            : isDark ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.14)",
          position: "relative", flexShrink: 0, transition: "background 0.2s",
          padding: 0,
        }}
      >
        <div style={{
          position: "absolute", top: 3, left: on ? 23 : 3, width: 20, height: 20,
          borderRadius: "50%", background: "white",
          boxShadow: "0 1px 4px rgba(0,0,0,0.25)", transition: "left 0.2s",
        }} />
      </button>
    );
  }

  function Row({
    icon, label, sub, right, danger, onClick,
  }: {
    icon: React.ReactNode; label: string; sub?: string;
    right?: React.ReactNode; danger?: boolean; onClick?: () => void;
  }) {
    return (
      <div
        onClick={onClick}
        style={{
          display: "flex", alignItems: "center", gap: 14,
          padding: "14px 16px", borderBottom: `1px solid ${divider}`,
          cursor: onClick ? "pointer" : "default",
        }}
      >
        <div style={{
          width: 36, height: 36, borderRadius: 10, flexShrink: 0,
          background: danger ? "rgba(239,68,68,0.08)" : iconBg,
          display: "flex", alignItems: "center", justifyContent: "center",
          color: danger ? "#EF4444" : iconColor,
        }}>
          {icon}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: danger ? "#EF4444" : text, lineHeight: 1.3 }}>{label}</div>
          {sub && <div style={{ fontSize: 12, color: textMuted, marginTop: 2 }}>{sub}</div>}
        </div>
        {right}
      </div>
    );
  }

  function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
      <div style={{ marginBottom: 24 }}>
        <div style={{
          fontSize: 11, fontWeight: 700, color: textMuted,
          textTransform: "uppercase", letterSpacing: "0.08em",
          padding: "0 4px", marginBottom: 8,
        }}>
          {title}
        </div>
        <div style={{
          background: card, border: `1px solid ${cardBorder}`,
          borderRadius: 14, overflow: "hidden",
        }}>
          {children}
        </div>
      </div>
    );
  }

  const role = profile?.role || "newcomer";

  return (
    <div style={{ maxWidth: 560, color: text, fontFamily: "DM Sans, sans-serif" }}>
      <style>{`
        @media (max-width: 768px) {
          .settings-wrap { padding: 0 !important; }
        }
      `}</style>

      {/* Header */}
      <div style={{ marginBottom: 28 }}>
        <h1 style={{
          fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 26,
          color: text, margin: 0, marginBottom: 4,
        }}>
          Settings
        </h1>
        <p style={{ fontSize: 14, color: textMuted, margin: 0 }}>
          Manage your account and preferences
        </p>
      </div>

      {/* Profile card */}
      {profile && (
        <div
          onClick={() => router.push("/dashboard/profile")}
          style={{
            display: "flex", alignItems: "center", gap: 14,
            padding: "16px 18px", background: card,
            border: `1px solid ${cardBorder}`, borderRadius: 14,
            marginBottom: 24, cursor: "pointer",
            transition: "opacity 0.15s",
          }}
        >
          <div style={{
            width: 50, height: 50, borderRadius: "50%", flexShrink: 0,
            background: `linear-gradient(135deg,${ROLE_COLORS[role]},${ROLE_COLORS[role]}88)`,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 20, color: "white",
          }}>
            {(profile.full_name || "U")[0]}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 15, color: text, marginBottom: 2 }}>
              {profile.full_name}
            </div>
            <div style={{ fontSize: 12, color: textMuted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              @{profile.username || "user"} · <span style={{ textTransform: "capitalize" }}>{role}</span>
            </div>
          </div>
          <ChevronRight size={18} color={textMuted} />
        </div>
      )}

      {/* Appearance */}
      <Section title="Appearance">
        <Row
          icon={isDark ? <Moon size={18} /> : <Sun size={18} />}
          label="App Theme"
          sub={isDark ? "Currently in dark mode" : "Currently in light mode"}
          right={
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Moon size={14} color={!isDark ? textMuted : "#F0C93A"} />
                <Toggle on={!isDark} onChange={toggle} />
                <Sun size={14} color={isDark ? textMuted : "#F0C93A"} />
              </div>
            </div>
          }
        />
      </Section>

      {/* Notifications */}
      <Section title="Notifications">
        <Row
          icon={<Bell size={18} />}
          label="Direct Messages"
          sub="New message alerts"
          right={
            <Toggle
              on={notifs.messages}
              onChange={() => setNotifs(p => ({ ...p, messages: !p.messages }))}
            />
          }
        />
        <Row
          icon={<span style={{ fontSize: 16 }}>🎁</span>}
          label="Gift Alerts"
          sub="When someone sends you a gift"
          right={
            <Toggle
              on={notifs.gifts}
              onChange={() => setNotifs(p => ({ ...p, gifts: !p.gifts }))}
            />
          }
        />
        <Row
          icon={<span style={{ fontSize: 16 }}>🎂</span>}
          label="Birthday Reminders"
          sub="Upcoming birthdays in your network"
          right={
            <Toggle
              on={notifs.birthdays}
              onChange={() => setNotifs(p => ({ ...p, birthdays: !p.birthdays }))}
            />
          }
        />
        <Row
          icon={<Shield size={18} />}
          label="System Alerts"
          sub="App updates and announcements"
          right={
            <Toggle
              on={notifs.system}
              onChange={() => setNotifs(p => ({ ...p, system: !p.system }))}
            />
          }
        />
      </Section>

      {/* Account */}
      <Section title="Account">
        <Row
          icon={<User size={18} />}
          label="Edit Profile"
          sub="Update your name, bio, and social links"
          right={<ChevronRight size={16} color={textMuted} />}
          onClick={() => router.push("/dashboard/profile")}
        />
        <Row
          icon={<Shield size={18} />}
          label="Privacy"
          sub="Control who sees your information"
          right={<ChevronRight size={16} color={textMuted} />}
        />
        <Row
          icon={<LogOut size={18} />}
          label="Log Out"
          danger
          onClick={handleLogout}
        />
      </Section>

      <div style={{ textAlign: "center", marginTop: 12, fontSize: 12, color: textMuted }}>
        Celeray v1.0 · Testnet
      </div>
    </div>
  );
}
