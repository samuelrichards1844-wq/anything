"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Gift, Search, Zap } from "lucide-react";

const NAV_ITEMS = [
  { href: "/dashboard/search", icon: <Search size={18} />, label: "Find People" },
  { href: "/dashboard",              icon: "⊞",  label: "Dashboard"     },
  { href: "/dashboard/wallet",       icon: "💳", label: "Wallet"        },
  { href: "/dashboard/community",    icon: "👥", label: "Community"     },
  { href: "/dashboard/birthdays",    icon: "🎂", label: "Birthdays"     },
  { href: "/dashboard/tasks",        icon: "✅", label: "Tasks"         },
  { href: "/dashboard/chat",         icon: "💬", label: "Chat"          },
  { href: "/dashboard/profile",      icon: "👤", label: "Profile"       },
  { href: "/dashboard/wallet/solana", icon: <Zap size={18} />, label: "Solana / $CELY" },
  { href: "/dashboard/contribute",    Icon: Gift, label: "Contribute" },
  { href: "/dashboard/birthday",    Icon: Gift, label: "Birthday Deets" }
];

const ROLE_COLORS: Record<string, string> = {
  newcomer:    "#888888",
  contributor: "#1A8FBF",
  reliable:    "#22C55E",
  champion:    "#D4A820",
  legend:      "#8B5CF6",
};

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router   = useRouter();
  const pathname = usePathname();
  const supabase = createClient();

  const [profile, setProfile]         = useState<Record<string, string | number> | null>(null);
  const [notifications, setNotifications] = useState<Record<string, string | boolean>[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen]     = useState(false);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push("/login"); return; }

      const { data: prof } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .single();

      if (prof) setProfile(prof);

      const { data: notifs } = await supabase
        .from("notifications")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(10);

      if (notifs) setNotifications(notifs);
    }
    load();
  }, []);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push("/");
  }

  async function markAllRead() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await supabase.from("notifications").update({ is_read: true }).eq("user_id", user.id);
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  }

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const role        = (profile?.role as string) || "newcomer";
  const firstName   = ((profile?.full_name as string) || "User").split(" ")[0];

  const goldText = {
    background: "linear-gradient(135deg,#D4A820,#F0C93A)",
    WebkitBackgroundClip: "text" as const,
    WebkitTextFillColor: "transparent" as const,
    backgroundClip: "text" as const,
  };

  const sidebarContent = (
    <div style={{
      width: 240, height: "100%", background: "#070F1C",
      borderRight: "1px solid rgba(255,255,255,0.06)",
      display: "flex", flexDirection: "column",
    }}>
      {/* Logo */}
      <div style={{ padding: "24px 20px", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
        <Link href="/" style={{ textDecoration: "none" }}>
          <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 22, color: "white" }}>
            Celer<span style={goldText}>ay</span>
          </div>
        </Link>
        <div style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", marginTop: 2, letterSpacing: "0.08em", textTransform: "uppercase" }}>
          Testnet Active
        </div>
      </div>

      {/* Profile mini */}
      {profile && (
        <div style={{ padding: "16px 20px", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{
              width: 36, height: 36, borderRadius: "50%",
              background: `linear-gradient(135deg, ${ROLE_COLORS[role]}, ${ROLE_COLORS[role]}88)`,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 14, color: "white",
              flexShrink: 0,
            }}>
              {firstName[0]}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "white", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {firstName}
              </div>
              <div style={{ fontSize: 11, color: ROLE_COLORS[role], fontWeight: 600, textTransform: "capitalize" }}>
                {role}
              </div>
            </div>
          </div>
          {/* CELY balance */}
          <div style={{
            marginTop: 12, padding: "8px 12px",
            background: "rgba(212,168,32,0.08)", border: "1px solid rgba(212,168,32,0.15)",
            borderRadius: 8, display: "flex", justifyContent: "space-between", alignItems: "center",
          }}>
            <span style={{ fontSize: 11, color: "rgba(255,255,255,0.4)" }}>$CELY Balance</span>
            <span style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 13, color: "#F0C93A" }}>
              {Number(profile.cely_balance || 0).toLocaleString()}
            </span>
          </div>
        </div>
      )}

      {/* Nav */}
      <nav style={{ flex: 1, padding: "12px 12px", display: "flex", flexDirection: "column", gap: 2 }}>
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setSidebarOpen(false)}
              style={{
                display: "flex", alignItems: "center", gap: 10,
                padding: "10px 12px", borderRadius: 10, textDecoration: "none",
                background: active ? "rgba(212,168,32,0.1)" : "transparent",
                border: active ? "1px solid rgba(212,168,32,0.2)" : "1px solid transparent",
                transition: "all 0.2s",
              }}
            >
              <span style={{ fontSize: 16, width: 20, textAlign: "center" }}>{item.icon}</span>
              <span style={{
                fontSize: 14, fontWeight: active ? 700 : 500,
                color: active ? "#F0C93A" : "rgba(255,255,255,0.55)",
              }}>
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>

      {/* Logout */}
      <div style={{ padding: "16px 12px", borderTop: "1px solid rgba(255,255,255,0.06)" }}>
        <button
          onClick={handleLogout}
          style={{
            width: "100%", padding: "10px 12px", border: "1px solid rgba(255,255,255,0.08)",
            borderRadius: 10, background: "transparent", cursor: "pointer",
            color: "rgba(255,255,255,0.4)", fontSize: 13, fontWeight: 600, textAlign: "left",
            display: "flex", alignItems: "center", gap: 10, transition: "all 0.2s",
          }}
          onMouseOver={(e) => { e.currentTarget.style.color = "#EF4444"; e.currentTarget.style.borderColor = "rgba(239,68,68,0.2)"; }}
          onMouseOut={(e) => { e.currentTarget.style.color = "rgba(255,255,255,0.4)"; e.currentTarget.style.borderColor = "rgba(255,255,255,0.08)"; }}
        >
          <span>⎋</span> Log out
        </button>
      </div>
    </div>
  );

  return (
    <div style={{ minHeight: "100vh", background: "#050D18", display: "flex", fontFamily: "DM Sans, sans-serif" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:wght@400;500;600;700&display=swap');
        @media (max-width: 768px) { .desktop-sidebar { display: none !important; } }
        @media (min-width: 769px) { .mobile-topbar-menu { display: none !important; } }
      `}</style>

      {/* Desktop sidebar */}
      <div className="desktop-sidebar" style={{ position: "sticky", top: 0, height: "100vh", flexShrink: 0 }}>
        {sidebarContent}
      </div>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div
          style={{ position: "fixed", inset: 0, zIndex: 200, display: "flex" }}
          onClick={() => setSidebarOpen(false)}
        >
          <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.6)" }} />
          <div style={{ position: "relative", zIndex: 1 }} onClick={(e) => e.stopPropagation()}>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main content */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>

        {/* Top bar */}
        <div style={{
          position: "sticky", top: 0, zIndex: 100,
          background: "rgba(5,13,24,0.9)", backdropFilter: "blur(16px)",
          borderBottom: "1px solid rgba(255,255,255,0.06)",
          padding: "0 24px", height: 60,
          display: "flex", alignItems: "center", justifyContent: "space-between",
        }}>
          {/* Mobile: hamburger + logo */}
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <button
              className="mobile-topbar-menu"
              onClick={() => setSidebarOpen(true)}
              style={{ background: "none", border: "none", color: "white", fontSize: 20, cursor: "pointer", padding: 4 }}
            >
              ☰
            </button>
            <div style={{ fontSize: 13, fontWeight: 600, color: "rgba(255,255,255,0.5)" }}>
              {NAV_ITEMS.find((n) => n.href === pathname)?.label || "Dashboard"}
            </div>
          </div>

          {/* Right: notifications + avatar */}
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>

            {/* Notifications */}
            <div style={{ position: "relative" }}>
              <button
                onClick={() => { setNotifOpen(!notifOpen); if (!notifOpen && unreadCount > 0) markAllRead(); }}
                style={{
                  background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)",
                  borderRadius: 10, width: 36, height: 36, cursor: "pointer",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 16, position: "relative", transition: "all 0.2s",
                }}
              >
                🔔
                {unreadCount > 0 && (
                  <div style={{
                    position: "absolute", top: -4, right: -4,
                    width: 16, height: 16, borderRadius: "50%",
                    background: "#EF4444", fontSize: 10, fontWeight: 700,
                    color: "white", display: "flex", alignItems: "center", justifyContent: "center",
                    border: "2px solid #050D18",
                  }}>
                    {unreadCount}
                  </div>
                )}
              </button>

              {notifOpen && (
                <div style={{
                  position: "absolute", top: 44, right: 0, width: 320, zIndex: 300,
                  background: "#0A1628", border: "1px solid rgba(255,255,255,0.1)",
                  borderRadius: 14, boxShadow: "0 20px 60px rgba(0,0,0,0.5)", overflow: "hidden",
                }}>
                  <div style={{ padding: "14px 16px", borderBottom: "1px solid rgba(255,255,255,0.06)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: "white" }}>Notifications</span>
                    <button onClick={markAllRead} style={{ background: "none", border: "none", fontSize: 11, color: "#D4A820", cursor: "pointer", fontWeight: 600 }}>
                      Mark all read
                    </button>
                  </div>
                  <div style={{ maxHeight: 320, overflowY: "auto" }}>
                    {notifications.length === 0 ? (
                      <div style={{ padding: "24px 16px", textAlign: "center", color: "rgba(255,255,255,0.3)", fontSize: 13 }}>
                        No notifications yet
                      </div>
                    ) : (
                      notifications.map((n, i) => {
                        const typeColors: Record<string, string> = {
                          success: "#22C55E", warning: "#F97316",
                          birthday: "#D4A820", payment: "#1A8FBF", info: "#888",
                        };
                        const typeIcons: Record<string, string> = {
                          success: "✅", warning: "⚠️",
                          birthday: "🎂", payment: "💳", info: "ℹ️",
                        };
                        const nType = (n.type as string) || "info";
                        return (
                          <div
                            key={i}
                            style={{
                              padding: "12px 16px",
                              borderBottom: "1px solid rgba(255,255,255,0.04)",
                              background: !n.is_read ? "rgba(212,168,32,0.04)" : "transparent",
                              display: "flex", gap: 10, alignItems: "flex-start",
                            }}
                          >
                            <span style={{ fontSize: 16, flexShrink: 0, marginTop: 1 }}>{typeIcons[nType] || "ℹ️"}</span>
                            <div>
                              <div style={{ fontSize: 13, fontWeight: 700, color: "white", marginBottom: 2 }}>{n.title as string}</div>
                              <div style={{ fontSize: 12, color: "rgba(255,255,255,0.45)", lineHeight: 1.6 }}>{n.message as string}</div>
                            </div>
                            {!n.is_read && (
                              <div style={{ width: 6, height: 6, borderRadius: "50%", background: typeColors[nType], flexShrink: 0, marginTop: 4 }} />
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Avatar */}
            <div style={{
              width: 36, height: 36, borderRadius: "50%",
              background: `linear-gradient(135deg, ${ROLE_COLORS[role]}, ${ROLE_COLORS[role]}88)`,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 14, color: "white", flexShrink: 0,
            }}>
              {firstName[0]}
            </div>
          </div>
        </div>

        {/* Page content */}
        <main style={{ flex: 1, padding: "28px 24px", maxWidth: 1100, width: "100%" }}>
          {children}
        </main>
      </div>

      {/* Close notif dropdown on outside click */}
      {notifOpen && (
        <div
          style={{ position: "fixed", inset: 0, zIndex: 200 }}
          onClick={() => setNotifOpen(false)}
        />
      )}
    </div>
  );
}