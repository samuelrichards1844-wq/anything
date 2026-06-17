"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { AlertTriangle, ArrowRight, Bell, BookOpen, Cake, CheckCircle, ClipboardList, Clock, Gift, Heart, Info, MessageCircle, Plus, Search, Settings, Sparkles, Star, User, Users, Wallet, X, Zap } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import RoleBadge from "@/components/RoleBadge";
import { getRoleConfig } from "@/lib/roles/config";
import PushPermissionPrompt from "@/components/PushPermissionPrompt";
import { useScrollLock } from "@/lib/scroll/useScrollLock";
import { useVisualViewport } from "@/lib/scroll/useVisualViewport";
import { NavVisibilityContext } from "@/lib/context/NavVisibilityContext";


const NAV_ITEMS = [
  {
    href: "/dashboard/search",
    icon: <Search size={18} />,
    label: "Find People",
  },
  {
    href: "/dashboard",
    icon: <Zap size={18} />,
    label: "Dashboard",
  },
  {
    href: "/dashboard/wallet",
    icon: <Gift size={18} />,
    label: "Wallet",
  },
  {
    href: "/dashboard/community",
    icon: <Users size={18} />,
    label: "Community",
  },
  {
    href: "/dashboard/birthdays",
    icon: <Cake size={18} />,
    label: "Birthdays",
  },
  {
    href: "/dashboard/tasks",
    icon: <CheckCircle size={18} />,
    label: "Tasks",
  },
  {
    href: "/dashboard/chat",
    icon: <Bell size={18} />,
    label: "Chat",
  },
  {
    href: "/dashboard/profile",
    icon: <Info size={18} />,
    label: "Profile",
  },
  {
    href: "/dashboard/contribute",
    icon: <Gift size={18} />,
    label: "Contribute",
  },
  {
    href: "/dashboard/birthday",
    icon: <Gift size={18} />,
    label: "Birthday Deets",
  },
];

const BOTTOM_NAV = [
  { href: "/dashboard",             icon: <Zap      size={22} />, label: "Home"      },
  { href: "/dashboard/wallet",      icon: <Wallet   size={22} />, label: "Wallet"    },
  { href: "/dashboard/community",   icon: <Users    size={22} />, label: "Community" },
  { href: "/dashboard/birthdays",   icon: <Cake     size={22} />, label: "Birthdays" },
  { href: "/dashboard/gift-ideas",  icon: <Sparkles size={20} />, label: "Ideas"     },
];




const ROLE_COLORS: Record<string, string> = {
  newcomer:    "#888888",
  contributor: "#1A8FBF",
  reliable:    "#22C55E",
  champion:    "#D4A820",
  odogwu:      "#8B5CF6",
};

type NotificationItem = {
  id: string;
  title: string;
  message: string;
  type: string;
  created_at: string;
  is_read: boolean;
  action_url?: string;
};
function DraggableFAB() {
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);
  const [dragReady, setDragReady] = useState(false);
  const [isActive, setIsActive] = useState(false);

  const HOLD_MS = 650;
  const CIRCUMFERENCE = 2 * Math.PI * 26;

  const r = useRef({
    holding: false, hasMoved: false, longPressed: false,
    startX: 0, startY: 0, startPX: 0, startPY: 0,
    holdStart: 0, raf: 0 as any,
  });

  function onDown(clientX: number, clientY: number, px: number, py: number) {
    const s = r.current;
    s.holding = true; s.hasMoved = false; s.longPressed = false;
    s.holdStart = Date.now();
    s.startX = clientX; s.startY = clientY;
    s.startPX = px; s.startPY = py;
    setIsActive(true); setDragReady(false); setHoldProgress(0);
    const tick = () => {
      if (!s.holding) return;
      const p = Math.min((Date.now() - s.holdStart) / HOLD_MS, 1);
      setHoldProgress(p);
      if (p < 1) { s.raf = requestAnimationFrame(tick); }
      else { s.longPressed = true; setDragReady(true); }
    };
    s.raf = requestAnimationFrame(tick);
  }

  function onMove(clientX: number, clientY: number) {
    const s = r.current;
    if (!s.holding) return;
    const dx = clientX - s.startX, dy = clientY - s.startY;
    if (!s.longPressed) {
      if (Math.abs(dx) + Math.abs(dy) > 8) {
        cancelAnimationFrame(s.raf); s.holding = false;
        setIsActive(false); setHoldProgress(0); setDragReady(false);
      }
      return;
    }
    if (!s.hasMoved) { s.hasMoved = true; setExpanded(false); }
    setIsDragging(true);
    setPos({ x: s.startPX + dx, y: s.startPY + dy });
  }

  function onUp() {
    const s = r.current;
    cancelAnimationFrame(s.raf);
    const wasLong = s.longPressed, moved = s.hasMoved;
    s.holding = false; s.hasMoved = false; s.longPressed = false;
    setIsActive(false); setHoldProgress(0); setDragReady(false); setIsDragging(false);
    if (!wasLong && !moved) setExpanded(e => !e);
  }

  useEffect(() => {
    if (!isActive) return;
    const mm = (e: MouseEvent) => onMove(e.clientX, e.clientY);
    const tm = (e: TouchEvent) => onMove(e.touches[0].clientX, e.touches[0].clientY);
    const up = () => onUp();
    window.addEventListener("mousemove", mm);
    window.addEventListener("mouseup", up);
    window.addEventListener("touchmove", tm, { passive: true });
    window.addEventListener("touchend", up);
    return () => {
      window.removeEventListener("mousemove", mm);
      window.removeEventListener("mouseup", up);
      window.removeEventListener("touchmove", tm);
      window.removeEventListener("touchend", up);
    };
  }, [isActive]);

  const actions = [
    { label: "Tasks",          href: "/dashboard/tasks",                  icon: <CheckCircle  size={14} strokeWidth={2} />, color: undefined },
    { label: "How It Works",   href: "/dashboard/guide",                  icon: <BookOpen     size={14} strokeWidth={2} />, color: undefined },
    { label: "Txn History",    href: "/dashboard/wallet?tab=history",     icon: <ClipboardList size={14} strokeWidth={2} />, color: undefined },
    { label: "Settings",       href: "/dashboard/settings",               icon: <Settings     size={14} strokeWidth={2} />, color: undefined },
    { label: "Contribute",     href: "/dashboard/contribute",             icon: <Gift         size={14} strokeWidth={2} />, color: undefined },
    { label: "Profile",        href: "/dashboard/profile",                icon: <User         size={18} strokeWidth={2} />, color: "#94A3B8" },
    { label: "Find Community", href: "/dashboard/search?tab=communities", icon: <Search       size={14} strokeWidth={2} />, color: undefined },
  ];

  return (
    <div style={{
      position: "fixed", bottom: 90, right: 20, zIndex: 400,
      transform: `translate(${pos.x}px, ${pos.y}px)`,
      userSelect: "none", touchAction: "none", WebkitTouchCallout: "none",
    }}>
      {expanded && !isDragging && (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8, marginBottom: 10 }}>
          {actions.map(a => (
            <button
              key={a.href}
              onClick={() => { setExpanded(false); router.push(a.href); }}
              className="fab-action"
              style={{
                display: "flex", alignItems: "center", gap: 8,
                padding: "8px 14px", borderRadius: 20,
                background: "var(--bg-secondary)", border: "1px solid var(--border-default)",
                boxShadow: "var(--shadow-card)", cursor: "pointer",
                color: "var(--text-primary)", fontSize: 13, fontWeight: 600,
                fontFamily: "DM Sans, sans-serif", whiteSpace: "nowrap",
              }}
            >
              <span style={{ color: a.color ?? "#F0C93A", display: "flex" }}>{a.icon}</span>
              {a.label}
            </button>
          ))}
        </div>
      )}
      <div style={{ position: "relative", width: 50, height: 50 }}>
        {holdProgress > 0 && (
          <svg
            style={{ position: "absolute", top: -4, left: -4, width: 58, height: 58, pointerEvents: "none" }}
            viewBox="0 0 58 58"
          >
            <circle cx={29} cy={29} r={26} fill="none" style={{ stroke: "var(--border-strong)" }} strokeWidth={2.5} />
            <circle
              cx={29} cy={29} r={26} fill="none"
              stroke={dragReady ? "#F0C93A" : "#D4A820"}
              strokeWidth={2.5}
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={dragReady ? 0 : CIRCUMFERENCE * (1 - holdProgress)}
              strokeLinecap="round"
              transform="rotate(-90 29 29)"
              style={{ filter: "drop-shadow(0 0 5px rgba(212,168,32,0.7))", transition: "stroke-dashoffset 0.05s linear" }}
            />
          </svg>
        )}
        <button
          onContextMenu={e => e.preventDefault()}
          onMouseDown={(e) => { onDown(e.clientX, e.clientY, pos.x, pos.y); e.preventDefault(); }}
          onTouchStart={(e) => onDown(e.touches[0].clientX, e.touches[0].clientY, pos.x, pos.y)}
          style={{
            width: 50, height: 50, borderRadius: "50%",
            background: dragReady
              ? "linear-gradient(135deg,#ffffff,#F0C93A)"
              : "linear-gradient(135deg,#D4A820,#F0C93A)",
            border: "none",
            cursor: isDragging ? "grabbing" : dragReady ? "grab" : "pointer",
            display: "flex", alignItems: "center", justifyContent: "center",
            boxShadow: dragReady
              ? "0 4px 24px rgba(212,168,32,0.5)"
              : "0 4px 20px rgba(212,168,32,0.45)",
            color: "#050D18",
            transition: isDragging ? "none" : "transform 0.2s, box-shadow 0.2s",
            transform: (expanded && !dragReady) ? "rotate(45deg)" : "rotate(0deg)",
          }}
        >
          <Plus size={22} strokeWidth={2.5} />
        </button>
      </div>
    </div>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {

  const router   = useRouter();
  const pathname = usePathname();
  const supabase = createClient();
  useVisualViewport();
  type NotificationItem = {
  id: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  created_at: string;
  action_url?: string | null;
  metadata?: { new_role?: string; old_role?: string; [key: string]: any };
};

const [profile, setProfile] = useState<any>(null);

const [notifications, setNotifications] = useState<NotificationItem[]>([]);

const [unreadCount, setUnreadCount] = useState<number>(0);

const [sidebarOpen, setSidebarOpen] = useState(false);

const [notifOpen, setNotifOpen] = useState(false);
const [notifHasMore, setNotifHasMore] = useState(false);
const [navVisible, setNavVisible] = useState(true);

useScrollLock(sidebarOpen);
useScrollLock(notifOpen);

const notifRef = useRef<HTMLDivElement>(null);
const markReadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);



  useEffect(() => {
    try {
      const stored = localStorage.getItem("celeray-theme");
      if (stored) document.documentElement.setAttribute("data-theme", stored);
    } catch {}
  }, []);

  // Mark all read 1.5s after dropdown opens, or immediately when visiting notifications page
  useEffect(() => {
    if (notifOpen) {
      markReadTimer.current = setTimeout(markAllRead, 1500);
    }
    return () => {
      if (markReadTimer.current) clearTimeout(markReadTimer.current);
    };
  }, [notifOpen]);

  useEffect(() => {
    if (pathname === "/dashboard/notifications") {
      markAllRead();
    }
  }, [pathname]);

  useEffect(() => {
  loadNotifications();

  // Close dropdown on outside click
  function handleClick(e: MouseEvent) {
    if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
      setNotifOpen(false);
    }
  }
  document.addEventListener("mousedown", handleClick);

  let notifChannel: ReturnType<typeof supabase.channel> | null = null;
  let profileChannel: ReturnType<typeof supabase.channel> | null = null;

  supabase.auth.getUser().then(({ data: { user } }) => {
    if (!user) return;

    // Subscribe to new notifications
    notifChannel = supabase
      .channel(`notifs:${user.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` },
        () => loadNotifications()
      )
      .subscribe();

    // Subscribe to profile balance changes (wallet + CELY)
    profileChannel = supabase
      .channel(`profile-balance:${user.id}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "profiles", filter: `id=eq.${user.id}` },
        (payload) => {
          setProfile((prev: any) => prev ? { ...prev, ...payload.new } : payload.new);
        }
      )
      .subscribe();
  });

  return () => {
    document.removeEventListener("mousedown", handleClick);
    if (notifChannel) supabase.removeChannel(notifChannel);
    if (profileChannel) supabase.removeChannel(profileChannel);
  };
}, []);

async function loadNotifications() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const { data } = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(30);
  if (data) {
    setNotifications(data);
    setUnreadCount(data.filter((n: NotificationItem) => !n.is_read).length);
    setNotifHasMore(data.length === 30);
  }
}

async function loadMoreNotifications() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const { data } = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .range(notifications.length, notifications.length + 29);
  if (data) {
    setNotifications(prev => [...prev, ...data]);
    setNotifHasMore(data.length === 30);
  }
}

async function markAllRead() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("user_id", user.id)
    .eq("is_read", false);
  setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
  setUnreadCount(0);
}

async function markOneRead(id: string) {
  await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("id", id);

  setNotifications((prev) =>
    prev.map((n) =>
      n.id === id ? { ...n, is_read: true } : n
    )
  );

  setUnreadCount((prev) => Math.max(prev - 1, 0));
}
  

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // Logout on app close: sessionStorage is cleared when the tab/window closes.
      // If the flag is missing and a session still exists, the app was reopened — sign out.
      const isOpen = (() => { try { return sessionStorage.getItem("celeray_open"); } catch { return "1"; } })();
      if (!isOpen) {
        await supabase.auth.signOut();
        router.push("/");
        return;
      }

      const { data: prof } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .single();

      if (prof) setProfile(prof);
    }
    load();
  }, []);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push("/");
  }

  

  
  const role        = (profile?.role as string) || "newcomer";
  const firstName   = ((profile?.full_name as string) || "User").split(" ")[0];
  // Pages that opt out of main padding and need full-height flex layout.
  // Pages that use TwoTonePage or their own full-viewport layout.
  const FULL_BLEED = new Set([
    "/dashboard",
    "/dashboard/chat",
    "/dashboard/community",
    "/dashboard/tasks",
    "/dashboard/wallet",
    "/dashboard/profile",
    "/dashboard/settings",
    "/dashboard/notifications",
    "/dashboard/birthdays",
    "/dashboard/guide",
    "/dashboard/search",
    "/dashboard/contribute",
    "/dashboard/gift-ideas",
  ]);
  const isFullBleed = FULL_BLEED.has(pathname) ||
                      pathname.startsWith("/dashboard/community/") ||
                      pathname.startsWith("/dashboard/chat/") ||
                      pathname.startsWith("/dashboard/users/");

  const goldText = {
    background: "linear-gradient(135deg,#D4A820,#F0C93A)",
    WebkitBackgroundClip: "text" as const,
    WebkitTextFillColor: "transparent" as const,
    backgroundClip: "text" as const,
  };

  const sidebarContent = (
    <div className="sidebar-inner" style={{
      width: 240, height: "100%", background: "var(--sidebar-bg)",
      borderRight: "1px solid var(--border)",
      display: "flex", flexDirection: "column",
    }}>
      {/* Logo */}
      <div style={{ padding: "24px 20px", borderBottom: "1px solid var(--border-subtle)" }}>
        <Link href="/" style={{ textDecoration: "none" }}>
          <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 22, color: "var(--text-primary)" }}>
            Celer<span style={goldText}>ay</span>
          </div>
        </Link>
        <div style={{ fontSize: 10, color: "var(--text-label)", marginTop: 2, letterSpacing: "0.08em", textTransform: "uppercase" }}>
          Testnet Active
        </div>
      </div>

      {/* Profile mini */}
      {profile && (
        <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--border-subtle)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{
              width: 36, height: 36, borderRadius: "50%",
              background: profile.avatar_url ? "transparent" : `linear-gradient(135deg, ${ROLE_COLORS[role]}, ${ROLE_COLORS[role]}88)`,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 14, color: "#050D18",
              flexShrink: 0, overflow: "hidden",
            }}>
              {profile.avatar_url
                ? <img src={profile.avatar_url} alt={firstName} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                : firstName[0]}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", marginBottom: 4 }}>
                {firstName}
              </div>
              <RoleBadge size="sm" role={role} />
            </div>
          </div>
          {/* CELY balance */}
          <div style={{
            marginTop: 12, padding: "8px 12px",
            background: "rgba(212,168,32,0.08)", border: "1px solid rgba(212,168,32,0.15)",
            borderRadius: 8, display: "flex", justifyContent: "space-between", alignItems: "center",
          }}>
            <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>$CELY Balance</span>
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
                color: active ? "var(--gold)" : "var(--text-muted)",
              }}>
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>

      {/* Logout */}
      <div style={{ padding: "16px 12px", borderTop: "1px solid var(--border-subtle)" }}>
        <button
          onClick={handleLogout}
          style={{
            width: "100%", padding: "10px 12px", border: "1px solid var(--border)",
            borderRadius: 10, background: "transparent", cursor: "pointer",
            color: "var(--text-muted)", fontSize: 13, fontWeight: 600, textAlign: "left",
            display: "flex", alignItems: "center", gap: 10, transition: "all 0.2s",
          }}
          onMouseOver={(e) => { e.currentTarget.style.color = "#EF4444"; e.currentTarget.style.borderColor = "rgba(239,68,68,0.2)"; }}
          onMouseOut={(e) => { e.currentTarget.style.color = "var(--text-muted)"; e.currentTarget.style.borderColor = "var(--border)"; }}
        >
          <span>⎋</span> Log out
        </button>
      </div>
    </div>
  );

  return (
    <div style={{ minHeight: "100vh", background: "var(--app-bg)", display: "flex", fontFamily: "DM Sans, sans-serif" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:wght@400;500;600;700&display=swap');

        /* Layout-specific vars — reference global design tokens */
        :root {
          --app-bg: var(--bg-primary);
          --sidebar-bg: var(--bg-secondary);
          --topbar-bg: rgba(5, 13, 24, 0.72);
          --nav-bg: rgba(5, 13, 24, 0.72);
          --page-bg: var(--bg-primary);
          --section-bg: var(--bg-secondary);
          --card-solid: var(--bg-secondary);
          --border: var(--border-default);
          --border-light: var(--border-strong);
          --card-overlay: var(--bg-card);
          --input-bg: var(--bg-input);
          --icon-default: var(--icon-primary);
          --text-faint: var(--text-muted);
        }
        [data-theme="light"] {
          --app-bg: var(--bg-primary);
          --sidebar-bg: var(--bg-secondary);
          --topbar-bg: rgba(242, 243, 247, 0.78);
          --nav-bg: rgba(242, 243, 247, 0.78);
          --page-bg: var(--bg-primary);
          --section-bg: var(--bg-secondary);
          --card-solid: var(--bg-secondary);
        }

        /* ── Structural light mode fixes ── */
        [data-theme="light"] .sidebar-inner {
          background: var(--sidebar-bg) !important;
          border-right-color: var(--border) !important;
        }
        [data-theme="light"] .topbar {
          background: var(--topbar-bg) !important;
          border-bottom-color: var(--border) !important;
        }
        [data-theme="light"] .mobile-bottom-nav {
          background: var(--nav-bg) !important;
          border-top-color: var(--border) !important;
        }

        /* ── Typography: force text elements to use vars ── */
        [data-theme="light"] .main-content h1,
        [data-theme="light"] .main-content h2,
        [data-theme="light"] .main-content h3,
        [data-theme="light"] .main-content h4,
        [data-theme="light"] .main-content p { color: var(--text-primary) !important; }

        /* ── Cards & containers ── */
        [data-theme="light"] .stat-card,
        [data-theme="light"] .wallet-card,
        [data-theme="light"] .profile-card,
        [data-theme="light"] .lm-card {
          background: var(--bg-card) !important;
          border-color: var(--border-default) !important;
        }
        [data-theme="light"] .glass {
          background: var(--bg-card) !important;
          border-color: var(--border-default) !important;
        }
        [data-theme="light"] .tab-strip { background: var(--bg-input) !important; }

        /* ── FAB ── */
        [data-theme="light"] .fab-action {
          background: var(--bg-secondary) !important;
          border-color: var(--border-default) !important;
          color: var(--text-primary) !important;
          box-shadow: 0 2px 12px rgba(0,0,0,0.12) !important;
        }

        /* ── Notification panel ── */
        [data-theme="light"] .notif-panel {
          background: var(--bg-secondary) !important;
          border-color: var(--border-default) !important;
        }

        /* ── Chat bubbles ── */
        [data-theme="light"] .chat-bubble-recv {
          background: var(--bg-card) !important;
          color: var(--text-primary) !important;
        }
        [data-theme="light"] .chat-bubble-recv * { color: var(--text-primary) !important; }

        /* ── Inputs ── */
        [data-theme="light"] input, [data-theme="light"] textarea {
          color: var(--text-primary) !important;
          background: var(--bg-input) !important;
          border-color: var(--border-input) !important;
        }
        [data-theme="light"] input::placeholder, [data-theme="light"] textarea::placeholder {
          color: var(--text-placeholder) !important;
        }

        /* ── Scrollbar ── */
        [data-theme="light"] ::-webkit-scrollbar-track { background: var(--scrollbar-track); }
        [data-theme="light"] ::-webkit-scrollbar-thumb { background: var(--scrollbar-thumb); }

        /* ── Text helpers ── */
        [data-theme="light"] .lm-muted  { color: var(--text-muted) !important; }
        [data-theme="light"] .lm-faint  { color: var(--text-muted) !important; }
        [data-theme="light"] .lm-text   { color: var(--text-primary) !important; }
        [data-theme="light"] .lm-input  {
          background: var(--bg-input) !important;
          border-color: var(--border-input) !important;
          color: var(--text-primary) !important;
        }

        /* ── Sidebar nav items in light mode ── */
        [data-theme="light"] .sidebar-inner a:not([style*="rgba(212"]) { color: var(--text-muted) !important; }
        [data-theme="light"] .sidebar-inner a span { color: inherit !important; }

        /* Global inline-color overrides for light mode are in globals.css */

        @keyframes notif-pop {
          from { transform: scale(0.5); opacity: 0; }
          to   { transform: scale(1);   opacity: 1; }
        }

        @keyframes celeray-fade-in {
          from { opacity: 0; transform: translateY(10px); }
          to   { opacity: 1; transform: translateY(0);    }
        }

        /* iOS zoom fix */
        @media (max-width: 768px) {
          input, textarea, select { font-size: 16px !important; }
          .desktop-sidebar { display: none !important; }
          .mobile-hamburger { display: none !important; }
          .mobile-bottom-nav { display: flex !important; }
          .main-content { padding-bottom: 84px !important; padding-left: 16px !important; padding-right: 16px !important; }
        }
        @media (min-width: 769px) {
          .mobile-topbar-menu { display: none !important; }
          .mobile-bottom-nav { display: none !important; }
        }
        /* Full-bleed pages (e.g. chat) opt out of main padding and max-width */
        .main-content--full-bleed {
          padding: 0 !important;
          max-width: none !important;
          overflow: hidden !important;
          min-height: 0 !important;
        }
        @media (max-width: 768px) {
          .main-content--full-bleed {
            padding: 0 !important;
            padding-bottom: 0 !important;
          }
        }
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
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, ...(isFullBleed && { height: "100dvh", overflow: "hidden" }) }}>

        {/* Top bar */}
        <div style={{
          position: "sticky", top: 0, zIndex: 40,
          background: "var(--topbar-bg)",
          backdropFilter: "blur(24px) saturate(180%)",
          WebkitBackdropFilter: "blur(24px) saturate(180%)",
          boxShadow: "0 1px 0 rgba(255,255,255,0.06)",
          padding: "0 24px", height: 60,
          display: "flex", alignItems: "center", justifyContent: "space-between",
          transform: "translateY(var(--viewport-offset-top, 0px))",
        }} className="topbar">
          {/* Mobile: hamburger + logo */}
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <button
              className="mobile-topbar-menu mobile-hamburger"
              onClick={() => setSidebarOpen(true)}
              style={{ background: "none", border: "none", color: "var(--text-primary)", fontSize: 20, cursor: "pointer", padding: 4 }}
            >
              ☰
            </button>
            <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-muted)" }}>
              {NAV_ITEMS.find((n) => n.href === pathname)?.label || "Dashboard"}
            </div>
          </div>

          {/* Right: notifications + avatar */}
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>

            {/* Notifications */}
            {/* Notification bell */}
<div ref={notifRef} style={{ position: "relative" }}>
  <button
    onClick={() => {
          if (typeof window !== "undefined" && window.innerWidth <= 768) {
            router.push("/dashboard/notifications");
          } else {
            setNotifOpen(s => !s);
          }
        }}
    style={{
      position: "relative",
      background: "var(--bg-input)",
      border: "1px solid var(--border-strong)",
      borderRadius: 10, width: 38, height: 38,
      display: "flex", alignItems: "center",
      justifyContent: "center", cursor: "pointer",
      color: "var(--icon-primary)",
    }}
  >
    <Bell size={18} strokeWidth={1.8} />
    {unreadCount > 0 && (
      <div style={{
        position: "absolute", top: -4, right: -4,
        minWidth: 18, height: 18, borderRadius: 9,
        padding: "0 4px",
        background: "linear-gradient(135deg,#D4A820,#F0C93A)",
        fontSize: 10, fontWeight: 800, color: "#050D18",
        display: "flex", alignItems: "center", justifyContent: "center",
        border: "2px solid var(--bg-secondary)",
        animation: "notif-pop 0.2s cubic-bezier(0.34,1.56,0.64,1)",
      }}>
        {unreadCount > 99 ? "99+" : unreadCount}
      </div>
    )}
  </button>

  {/* Dropdown */}
  {notifOpen && (
    <div className="notif-panel" style={{
      position: "absolute", top: "calc(100% + 10px)", right: 0,
      width: 380, maxHeight: 480,
      background: "var(--bg-secondary)",
      backdropFilter: "blur(24px) saturate(180%)",
      WebkitBackdropFilter: "blur(24px) saturate(180%)",
      border: "1px solid var(--border-default)",
      borderRadius: 16,
      boxShadow: "0 24px 60px rgba(0,0,0,0.5)", zIndex: 1000,
      display: "flex", flexDirection: "column", overflow: "hidden",
      animation: "dropdown-enter 0.15s ease-out forwards",
      transformOrigin: "top right",
    }}>

      {/* Header */}
      <div style={{ padding: "14px 16px", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 15, color: "var(--text-primary)" }}>
            Notifications
          </span>
          {unreadCount > 0 && (
            <span style={{ padding: "1px 8px", borderRadius: 99, background: "rgba(212,168,32,0.15)", color: "#F0C93A", fontSize: 11, fontWeight: 700 }}>
              {unreadCount} new
            </span>
          )}
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          {unreadCount > 0 && (
            <button
              onClick={markAllRead}
              style={{ background: "none", border: "none", cursor: "pointer", fontSize: 12, color: "#D4A820", fontWeight: 600, padding: "2px 6px" }}
            >
              Mark all read
            </button>
          )}
          <button
            onClick={() => setNotifOpen(false)}
            style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", padding: "2px" }}
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Notification list */}
      <div style={{ overflowY: "auto", flex: 1 }}>
        {notifications.length === 0 ? (
          <div style={{ padding: "48px 20px", textAlign: "center" }}>
            <Bell size={32} color="var(--icon-faint)" strokeWidth={1} style={{ marginBottom: 10 }} />
            <div style={{ fontSize: 14, color: "var(--text-muted)" }}>No notifications yet</div>
            <div style={{ fontSize: 12, color: "var(--text-disabled)", marginTop: 4 }}>
              You'll see contributions, payouts, and follows here
            </div>
          </div>
        ) : (
          notifications.map((n: NotificationItem, i: number) => {
            const NOTIF_ICONS: Record<string, React.ElementType> = {
              birthday:     Cake,
              contribution: Gift,
              payment:      Wallet,
              community:    Users,
              health:       Heart,
              role:         Star,
              gift:         Gift,
              chat:         MessageCircle,
              system:       Bell,
              reminder:     Clock,
              follow:       Users,
              success:      CheckCircle,
              warning:      AlertTriangle,
              info:         Info,
            };
            const NOTIF_COLORS: Record<string, string> = {
              birthday:     "#D4A820",
              contribution: "#22C55E",
              payment:      "#22C55E",
              community:    "#1A8FBF",
              health:       "#EF4444",
              role:         "#8B5CF6",
              gift:         "#F97316",
              chat:         "#1A8FBF",
              system:       "#888888",
              reminder:     "#F97316",
              follow:       "#1A8FBF",
              success:      "#22C55E",
              warning:      "#F97316",
              info:         "#1A8FBF",
            };
            const Icon  = NOTIF_ICONS[n.type] || Info;
            const color = NOTIF_COLORS[n.type] || "#888";
            const timeAgo = (() => {
              const diff  = Date.now() - new Date(n.created_at).getTime();
              const mins  = Math.floor(diff / 60000);
              const hours = Math.floor(diff / 3600000);
              const days  = Math.floor(diff / 86400000);
              if (mins < 1)   return "just now";
              if (mins < 60)  return `${mins}m ago`;
              if (hours < 24) return `${hours}h ago`;
              return `${days}d ago`;
            })();

            const isRoleNotif = n.type === "role" && n.metadata?.new_role;
            const newRole     = n.metadata?.new_role;
            const oldRole     = n.metadata?.old_role;
            const newRoleCfg  = newRole ? getRoleConfig(newRole) : null;

            return (
              <div
                key={n.id}
                onClick={() => {
                  if (!n.is_read) markOneRead(n.id);
                  if (n.action_url && typeof n.action_url === "string") {
  router.push(n.action_url);
}
                  setNotifOpen(false);
                }}
                style={{
                  display: "flex", alignItems: "flex-start", gap: 12,
                  padding: "14px 16px", cursor: n.action_url ? "pointer" : "default",
                  background: isRoleNotif && newRoleCfg
                    ? `${newRoleCfg.color}08`
                    : n.is_read ? "transparent" : "rgba(212,168,32,0.04)",
                  borderBottom: i < notifications.length - 1 ? "1px solid var(--border-subtle)" : "none",
                  transition: "background 0.15s",
                }}
                onMouseOver={e => { if (n.action_url) e.currentTarget.style.background = isRoleNotif && newRoleCfg ? `${newRoleCfg.color}14` : "var(--bg-card-hover)"; }}
                onMouseOut={e => { e.currentTarget.style.background = isRoleNotif && newRoleCfg ? `${newRoleCfg.color}08` : n.is_read ? "transparent" : "rgba(212,168,32,0.04)"; }}
              >
                {/* Icon / Role badge */}
                {isRoleNotif && newRole ? (
                  <div style={{ flexShrink: 0, paddingTop: 2 }}>
                    <RoleBadge size="md" role={newRole} />
                  </div>
                ) : (
                  <div style={{
                    width: 36, height: 36, borderRadius: "50%", flexShrink: 0,
                    background: `${color}18`, border: `1px solid ${color}33`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                  }}>
                    <Icon size={16} color={color} strokeWidth={2} />
                  </div>
                )}

                {/* Content */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: n.is_read ? 500 : 700, color: n.is_read ? "var(--text-secondary)" : "var(--text-primary)", lineHeight: 1.4, marginBottom: 3 }}>
                    {isRoleNotif && newRoleCfg ? `You are now ${newRoleCfg.name}` : n.title}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.5, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" as const }}>
                    {isRoleNotif && newRoleCfg ? newRoleCfg.description : n.message}
                  </div>
                  {isRoleNotif && oldRole && newRole && (
                    <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6 }}>
                      <RoleBadge size="sm" role={oldRole} showIcon={false} />
                      <ArrowRight size={12} color="var(--text-muted)" strokeWidth={2} />
                      <RoleBadge size="sm" role={newRole} />
                    </div>
                  )}
                  <div style={{ fontSize: 11, color: "var(--text-disabled)", marginTop: 4 }}>{timeAgo}</div>
                </div>

                {/* Unread dot */}
                {!n.is_read && (
                  <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#D4A820", flexShrink: 0, marginTop: 4 }} />
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Footer */}
      <div style={{ padding: "10px 16px", borderTop: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        {notifHasMore ? (
          <button
            onClick={loadMoreNotifications}
            style={{ background: "none", border: "none", cursor: "pointer", fontSize: 12, color: "var(--text-muted)", fontWeight: 600 }}
          >
            Load more
          </button>
        ) : <span />}
        <button
          onClick={() => { setNotifOpen(false); router.push("/dashboard/notifications"); }}
          style={{ background: "none", border: "none", cursor: "pointer", fontSize: 12, color: "#D4A820", fontWeight: 600 }}
        >
          View all →
        </button>
      </div>
    </div>
  )}
</div>

            {/* Theme toggle */}
            <ThemeToggle />

            {/* Chat icon */}
            <Link
              href="/dashboard/chat"
              style={{
                width: 36, height: 36, borderRadius: "50%",
                background: pathname.startsWith("/dashboard/chat")
                  ? "rgba(212,168,32,0.12)"
                  : "var(--bg-input)",
                border: `1px solid ${pathname.startsWith("/dashboard/chat") ? "rgba(212,168,32,0.2)" : "var(--border-strong)"}`,
                display: "flex", alignItems: "center", justifyContent: "center",
                color: pathname.startsWith("/dashboard/chat")
                  ? "#F0C93A"
                  : "var(--icon-primary)",
                flexShrink: 0, textDecoration: "none", transition: "all 0.2s",
              }}
            >
              <MessageCircle size={18} strokeWidth={1.8} />
            </Link>
          </div>
        </div>

        {/* Page content */}
        <NavVisibilityContext.Provider value={{ navVisible, setNavVisible }}>
          <main className={`main-content${isFullBleed ? " main-content--full-bleed" : ""}`} style={{ flex: 1, padding: "28px 24px", maxWidth: 1100, width: "100%" }}>
            <div key={pathname} style={{ animation: "celeray-page-enter 0.22s ease-out forwards", ...(isFullBleed ? { height: "100%", minHeight: 0 } : { minHeight: "100%" }) }}>
              {children}
            </div>
          </main>
        </NavVisibilityContext.Provider>
      </div>

      {/* Close notif dropdown on outside click */}
      {notifOpen && (
        <div
          style={{ position: "fixed", inset: 0, zIndex: 200 }}
          onClick={() => setNotifOpen(false)}
        />
      )}

      {/* ── PUSH PERMISSION PROMPT ── */}
      <PushPermissionPrompt />

      {/* ── FLOATING ACTION BUTTON ── */}
      <DraggableFAB />

      {/* ── MOBILE BOTTOM NAV ── */}
      <nav
        className="mobile-bottom-nav"
        style={{
          position: "fixed", bottom: 0, left: 0, right: 0,
          height: "calc(64px + env(safe-area-inset-bottom))",
          paddingBottom: "env(safe-area-inset-bottom)",
          background: "var(--nav-bg)",
          backdropFilter: "blur(24px) saturate(180%)",
          WebkitBackdropFilter: "blur(24px) saturate(180%)",
          boxShadow: "0 -1px 0 rgba(255,255,255,0.06)",
          display: "none",
          alignItems: "center",
          justifyContent: "space-around",
          zIndex: 40,
          padding: "0 4px",
          transform: navVisible ? "translateY(0)" : "translateY(100%)",
          transition: "transform 0.28s cubic-bezier(0.4,0,0.2,1)",
        }}
      >
        {BOTTOM_NAV.map(item => {
          const active = pathname === item.href ||
            (item.href !== "/dashboard" && pathname.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={item.href}
              style={{
                display: "flex", flexDirection: "column",
                alignItems: "center", justifyContent: "center",
                gap: 3, flex: 1,
                padding: "10px 4px",
                borderRadius: 12,
                textDecoration: "none",
                transition: "background 0.2s",
                background: active ? "rgba(212,168,32,0.09)" : "transparent",
                position: "relative",
              }}
            >
              {active && (
                <div style={{
                  position: "absolute", top: 6,
                  width: 20, height: 2, borderRadius: 99,
                  background: "#D4A820",
                }} />
              )}
              <span style={{
                color: active ? "#D4A820" : "var(--text-muted)",
                display: "flex",
                transition: "color 0.2s",
                marginTop: active ? 4 : 0,
              }}>{item.icon}</span>
              <span style={{
                fontSize: 10, fontWeight: active ? 700 : 500,
                color: active ? "#D4A820" : "var(--text-muted)",
                transition: "color 0.2s",
                overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                maxWidth: 60,
              }}>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}