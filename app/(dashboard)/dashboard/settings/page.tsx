"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getCachedProfile, invalidateProfileCache } from "@/lib/profile-cache";
import { useTheme } from "@/lib/theme";
import { Moon, Sun, Bell, Shield, User, ChevronRight, LogOut, Zap } from "lucide-react";
import TwoTonePage from "@/components/layout/TwoTonePage";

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
  const [automation, setAutomation] = useState({
    contributions: false, wishes: false,
  });
  const [defaultMsg,        setDefaultMsg]        = useState("");
  const [contributionAmount, setContributionAmount] = useState("");
  const [autoToast,         setAutoToast]          = useState("");
  const [savingMsg,         setSavingMsg]          = useState(false);
  const [savingAmount,      setSavingAmount]       = useState(false);
  const [showDeleteModal,   setShowDeleteModal]    = useState(false);
  const [deleteConfirm,     setDeleteConfirm]      = useState("");
  const [isDeleting,        setIsDeleting]         = useState(false);
  const [deleteError,       setDeleteError]        = useState("");

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const data = await getCachedProfile(supabase, user.id);
      if (data) {
        setProfile(data);
        setAutomation({
          contributions: data.automate_contributions ?? false,
          wishes:        data.automate_wishes ?? false,
        });
        setDefaultMsg(data.default_birthday_message ?? "");
        setContributionAmount(data.contribution_amount ? String(data.contribution_amount) : "");
        setNotifs({
          messages:  data.notif_messages  ?? true,
          gifts:     data.notif_gifts     ?? true,
          birthdays: data.notif_birthdays ?? true,
          system:    data.notif_system    ?? false,
        });
      }
    }
    load();
  }, []);

  async function toggleNotif(field: "messages" | "gifts" | "birthdays" | "system") {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const newVal = !notifs[field];
    setNotifs(prev => ({ ...prev, [field]: newVal }));
    await supabase.from("profiles").update({
      [`notif_${field}`]: newVal,
    }).eq("id", user.id);
    invalidateProfileCache();
    setAutoToast("Preference saved");
    setTimeout(() => setAutoToast(""), 2500);
  }

  async function toggleAutomation(field: "contributions" | "wishes") {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const newVal = !automation[field];
    setAutomation(prev => ({ ...prev, [field]: newVal }));
    await supabase.from("profiles").update({
      [field === "contributions" ? "automate_contributions" : "automate_wishes"]: newVal,
    }).eq("id", user.id);
    invalidateProfileCache();
    setAutoToast("Preference saved");
    setTimeout(() => setAutoToast(""), 2500);
  }

  async function saveDefaultMessage() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    setSavingMsg(true);
    await supabase.from("profiles").update({ default_birthday_message: defaultMsg }).eq("id", user.id);
    invalidateProfileCache();
    setSavingMsg(false);
    setAutoToast("Message saved");
    setTimeout(() => setAutoToast(""), 2500);
  }

  async function saveContributionAmount() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const amount = Number(contributionAmount);
    if (isNaN(amount) || amount < 0) return;
    setSavingAmount(true);
    await supabase.from("profiles").update({ contribution_amount: amount }).eq("id", user.id);
    invalidateProfileCache();
    // Update all future pending scheduled contributions with the new amount
    await supabase
      .from("scheduled_contributions")
      .update({ amount })
      .eq("contributor_id", user.id)
      .eq("status", "pending")
      .gte("due_date", new Date().toISOString().split("T")[0]);
    setSavingAmount(false);
    setAutoToast("Contribution amount saved");
    setTimeout(() => setAutoToast(""), 2500);
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push("/");
  }

  async function handleDeleteAccount() {
    if (deleteConfirm !== "DELETE MY ACCOUNT") return;
    setIsDeleting(true);
    setDeleteError("");
    try {
      const res = await fetch("/api/account/delete", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmation: deleteConfirm }),
      });
      const data = await res.json();
      if (!res.ok) { setDeleteError(data.error); setIsDeleting(false); return; }
      await supabase.auth.signOut();
      router.push("/");
    } catch {
      setDeleteError("An error occurred. Please try again.");
      setIsDeleting(false);
    }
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
    <TwoTonePage
      pageTitle="Settings"
      hero={
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          {profile ? (
            profile.avatar_url ? (
              <img src={profile.avatar_url} alt="" style={{ width: 54, height: 54, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} />
            ) : (
            <div style={{
              width: 54, height: 54, borderRadius: "50%", flexShrink: 0,
              background: `linear-gradient(135deg,${ROLE_COLORS[profile.role||"newcomer"]},${ROLE_COLORS[profile.role||"newcomer"]}88)`,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 22, color: "white",
            }}>
              {(profile.full_name || "U")[0]}
            </div>
            )
          ) : (
            <div style={{ width: 54, height: 54, borderRadius: "50%", background: "rgba(255,255,255,0.06)", flexShrink: 0 }} />
          )}
          <div>
            <h1 style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 22, color: "var(--hero-text)", margin: 0, marginBottom: 2 }}>
              Settings
            </h1>
            <div style={{ fontSize: 13, color: "var(--hero-muted)" }}>
              {profile ? `@${profile.username || "user"} · ` : ""}
              <span style={{ textTransform: "capitalize" }}>{profile?.role || "newcomer"}</span>
            </div>
          </div>
        </div>
      }
      cardStyle={{ fontFamily: "system-ui, -apple-system, sans-serif" }}
    >
      <div style={{ padding: "0 18px", maxWidth: 560, margin: "0 auto" }}>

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
          {profile.avatar_url ? (
            <img src={profile.avatar_url} alt="" style={{ width: 50, height: 50, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} />
          ) : (
          <div style={{
            width: 50, height: 50, borderRadius: "50%", flexShrink: 0,
            background: `linear-gradient(135deg,${ROLE_COLORS[role]},${ROLE_COLORS[role]}88)`,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 20, color: "white",
          }}>
            {(profile.full_name || "U")[0]}
          </div>
          )}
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
              onChange={() => toggleNotif("messages")}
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
              onChange={() => toggleNotif("gifts")}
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
              onChange={() => toggleNotif("birthdays")}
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
              onChange={() => toggleNotif("system")}
            />
          }
        />
      </Section>

      {/* Automation toast */}
      {autoToast && (
        <div style={{ marginBottom: 16, padding: "10px 16px", background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.25)", borderRadius: 10, fontSize: 13, color: "#86EFAC", display: "flex", alignItems: "center", gap: 8 }}>
          ✅ {autoToast}
        </div>
      )}

      {/* Automation */}
      <Section title="Automation">
        <div style={{ padding: "12px 16px 6px", borderBottom: `1px solid ${divider}` }}>
          <div style={{ fontSize: 13, color: textMuted, lineHeight: 1.7, marginBottom: 4 }}>
            Set up automatic actions so you never miss a community birthday.
          </div>
        </div>

        {/* Toggle 1 — Automate contributions */}
        <div style={{ borderBottom: `1px solid ${divider}` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "14px 16px" }}>
            <div style={{ width: 36, height: 36, borderRadius: 10, flexShrink: 0, background: iconBg, display: "flex", alignItems: "center", justifyContent: "center", color: iconColor }}>
              <span style={{ fontSize: 16 }}>🎂</span>
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: text, lineHeight: 1.3 }}>Automate birthday contributions</div>
              <div style={{ fontSize: 12, color: textMuted, marginTop: 2, lineHeight: 1.5 }}>
                Automatically contribute for community birthdays when a window opens. Uses your default contribution amount.
              </div>
              <div style={{ fontSize: 11, color: textMuted, marginTop: 4, fontStyle: "italic" }}>
                Coming soon — your preference is saved and will activate automatically.
              </div>
            </div>
            <Toggle on={automation.contributions} onChange={() => toggleAutomation("contributions")} />
          </div>
        </div>

        {/* Contribution amount */}
        <div style={{ padding: "14px 16px", borderBottom: `1px solid ${divider}` }}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 14 }}>
            <div style={{ width: 36, height: 36, borderRadius: 10, flexShrink: 0, background: iconBg, display: "flex", alignItems: "center", justifyContent: "center", color: iconColor }}>
              <Zap size={18} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: text, marginBottom: 2 }}>Auto-contribution amount</div>
              <div style={{ fontSize: 12, color: textMuted, lineHeight: 1.5, marginBottom: 10 }}>
                How much will be auto-debited from your wallet for each community member's birthday. Applies to all scheduled contributions going forward.
              </div>
              <div style={{ position: "relative", maxWidth: 260 }}>
                <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: textMuted, fontSize: 14, pointerEvents: "none", fontWeight: 600 }}>₦</span>
                <input
                  type="number"
                  min={0}
                  value={contributionAmount}
                  onChange={e => setContributionAmount(e.target.value)}
                  placeholder="e.g. 5000"
                  style={{
                    width: "100%", padding: "10px 12px 10px 28px", borderRadius: 10,
                    background: isDark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.04)",
                    border: `1px solid ${cardBorder}`,
                    color: text, fontSize: 14, fontFamily: "system-ui, -apple-system, sans-serif", outline: "none",
                  }}
                  onFocus={e => (e.target.style.borderColor = "#D4A820")}
                  onBlur={e => (e.target.style.borderColor = cardBorder)}
                />
              </div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 8, maxWidth: 260 }}>
                <span style={{ fontSize: 11, color: textMuted }}>
                  {contributionAmount && !isNaN(Number(contributionAmount)) && Number(contributionAmount) > 0
                    ? `₦${Number(contributionAmount).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} per birthday`
                    : "Not set"}
                </span>
                <button
                  onClick={saveContributionAmount}
                  disabled={savingAmount || !contributionAmount || isNaN(Number(contributionAmount))}
                  style={{
                    padding: "6px 16px", borderRadius: 8, border: "none", cursor: "pointer",
                    background: "linear-gradient(135deg,#D4A820,#F0C93A)",
                    color: "#050D18", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 12,
                    opacity: savingAmount || !contributionAmount ? 0.6 : 1,
                  }}
                >
                  {savingAmount ? "Saving…" : "Save"}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Toggle 2 — Automate wishes */}
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "14px 16px", paddingBottom: automation.wishes ? 6 : 14 }}>
            <div style={{ width: 36, height: 36, borderRadius: 10, flexShrink: 0, background: iconBg, display: "flex", alignItems: "center", justifyContent: "center", color: iconColor }}>
              <span style={{ fontSize: 16 }}>💌</span>
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: text, lineHeight: 1.3 }}>Automate birthday wishes</div>
              <div style={{ fontSize: 12, color: textMuted, marginTop: 2, lineHeight: 1.5 }}>
                Automatically send a birthday message when you contribute for someone.
              </div>
              <div style={{ fontSize: 11, color: textMuted, marginTop: 4, fontStyle: "italic" }}>
                Coming soon — your preference is saved and will activate automatically.
              </div>
            </div>
            <Toggle on={automation.wishes} onChange={() => toggleAutomation("wishes")} />
          </div>

          {automation.wishes && (
            <div style={{ padding: "0 16px 16px 66px" }}>
              <label style={{ fontSize: 11, fontWeight: 700, color: textMuted, display: "block", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.07em" }}>
                Default birthday message
              </label>
              <textarea
                value={defaultMsg}
                onChange={e => setDefaultMsg(e.target.value.slice(0, 120))}
                placeholder="Happy birthday! Wishing you a wonderful day 🎂"
                maxLength={120}
                rows={3}
                style={{
                  width: "100%", padding: "10px 12px", borderRadius: 10, resize: "vertical",
                  background: isDark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.04)",
                  border: `1px solid ${cardBorder}`,
                  color: text, fontSize: 13, fontFamily: "system-ui, -apple-system, sans-serif", outline: "none",
                  lineHeight: 1.6,
                }}
              />
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6 }}>
                <span style={{ fontSize: 11, color: textMuted }}>{defaultMsg.length}/120</span>
                <button
                  onClick={saveDefaultMessage}
                  disabled={savingMsg}
                  style={{ padding: "6px 16px", borderRadius: 8, border: "none", cursor: "pointer", background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 12, opacity: savingMsg ? 0.6 : 1 }}
                >
                  {savingMsg ? "Saving…" : "Save message"}
                </button>
              </div>
            </div>
          )}
        </div>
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
        <Row
          icon={<Shield size={18} />}
          label="Delete Account"
          sub="Permanently remove your account and all data"
          danger
          onClick={() => { setShowDeleteModal(true); setDeleteConfirm(""); setDeleteError(""); }}
        />
      </Section>

      <div style={{ textAlign: "center", marginTop: 12, fontSize: 12, color: textMuted }}>
        Celeray v1.0 · Testnet
      </div>
      </div>

      {/* Account deletion confirmation modal */}
      {showDeleteModal && (
        <div
          style={{ position: "fixed", inset: 0, zIndex: 500, background: "rgba(0,0,0,0.7)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}
          onClick={() => !isDeleting && setShowDeleteModal(false)}
        >
          <div
            style={{ background: isDark ? "#0E1620" : "#fff", borderRadius: 20, padding: 28, maxWidth: 380, width: "100%", border: "1px solid rgba(239,68,68,0.2)" }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ fontSize: 18, fontWeight: 800, color: "#EF4444", marginBottom: 8 }}>Delete account?</div>
            <div style={{ fontSize: 13, color: isDark ? "#94A3B8" : "#475569", lineHeight: 1.6, marginBottom: 20 }}>
              This permanently deletes your profile, contribution history, and all personal data. This cannot be undone. Make sure your wallet balance is zero before continuing.
            </div>
            <div style={{ fontSize: 12, color: isDark ? "#64748B" : "#94A3B8", marginBottom: 8 }}>
              Type <strong style={{ color: "#EF4444" }}>DELETE MY ACCOUNT</strong> to confirm:
            </div>
            <input
              value={deleteConfirm}
              onChange={e => setDeleteConfirm(e.target.value)}
              placeholder="DELETE MY ACCOUNT"
              disabled={isDeleting}
              style={{
                width: "100%", padding: "10px 14px", borderRadius: 10, fontSize: 14,
                background: isDark ? "#0A1628" : "#F1F5F9",
                border: `1px solid ${deleteConfirm === "DELETE MY ACCOUNT" ? "#EF4444" : "rgba(239,68,68,0.2)"}`,
                color: isDark ? "#F1F5F9" : "#0F172A", outline: "none", boxSizing: "border-box",
              }}
            />
            {deleteError && (
              <div style={{ fontSize: 12, color: "#EF4444", marginTop: 8 }}>{deleteError}</div>
            )}
            <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
              <button
                onClick={() => setShowDeleteModal(false)}
                disabled={isDeleting}
                style={{ flex: 1, padding: "10px 0", borderRadius: 10, border: "1px solid var(--border-default)", background: "transparent", cursor: "pointer", fontSize: 14, fontWeight: 600, color: isDark ? "#94A3B8" : "#475569" }}
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteAccount}
                disabled={isDeleting || deleteConfirm !== "DELETE MY ACCOUNT"}
                style={{ flex: 1, padding: "10px 0", borderRadius: 10, border: "none", background: deleteConfirm === "DELETE MY ACCOUNT" ? "#EF4444" : "rgba(239,68,68,0.3)", cursor: deleteConfirm === "DELETE MY ACCOUNT" ? "pointer" : "not-allowed", fontSize: 14, fontWeight: 700, color: "#fff" }}
              >
                {isDeleting ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </TwoTonePage>
  );
}
