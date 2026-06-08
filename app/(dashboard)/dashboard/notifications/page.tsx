"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { AlertTriangle, Bell, Cake, CheckCircle, ChevronLeft, Gift, Info, Users } from "lucide-react";
import { Spinner } from "@/components/loading/Spinner";

type Notification = {
  id: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  created_at: string;
  action_url?: string | null;
};

const NOTIF_ICONS: Record<string, React.ElementType> = {
  birthday: Cake,
  payment:  Gift,
  gift:     Gift,
  follow:   Users,
  success:  CheckCircle,
  warning:  AlertTriangle,
  info:     Info,
  system:   Info,
};

const NOTIF_COLORS: Record<string, string> = {
  birthday: "#D4A820",
  payment:  "#22C55E",
  gift:     "#8B5CF6",
  follow:   "#1A8FBF",
  success:  "#22C55E",
  warning:  "#F97316",
  info:     "#1A8FBF",
  system:   "#888888",
};

function timeAgo(dateStr: string) {
  const diff  = Date.now() - new Date(dateStr).getTime();
  const mins  = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days  = Math.floor(diff / 86400000);
  if (mins < 1)   return "just now";
  if (mins < 60)  return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7)   return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString("en-NG", { day: "numeric", month: "short" });
}

export default function NotificationsPage() {
  const router  = useRouter();
  const supabase = createClient();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading]             = useState(true);
  const [filter, setFilter]               = useState<"all" | "unread">("all");
  const [marking, setMarking]             = useState(false);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { router.push("/"); return; }

    const { data } = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (data) setNotifications(data);
    setLoading(false);

    // Mark all as read on page visit
    const unread = (data || []).filter(n => !n.is_read);
    if (unread.length > 0) {
      await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("user_id", user.id)
        .eq("is_read", false);
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
    }
  }

  async function markAllRead() {
    if (marking) return;
    setMarking(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", user.id)
      .eq("is_read", false);
    setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
    setMarking(false);
  }

  function handleNotifClick(n: Notification) {
    if (n.action_url) router.push(n.action_url);
  }

  const filtered   = filter === "unread" ? notifications.filter(n => !n.is_read) : notifications;
  const unreadCount = notifications.filter(n => !n.is_read).length;

  return (
    <div style={{ maxWidth: 640, margin: "0 auto" }}>

      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 24 }}>
        <button
          onClick={() => router.back()}
          style={{
            background: "var(--input-bg, rgba(255,255,255,0.06))",
            border: "1px solid var(--border-light, rgba(255,255,255,0.1))",
            borderRadius: 10, width: 36, height: 36,
            display: "flex", alignItems: "center", justifyContent: "center",
            cursor: "pointer", color: "var(--text-muted, rgba(255,255,255,0.55))",
            flexShrink: 0,
          }}
        >
          <ChevronLeft size={18} />
        </button>

        <div style={{ flex: 1 }}>
          <h1 style={{
            fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 22,
            color: "var(--text-primary, white)", margin: 0, lineHeight: 1.2,
          }}>
            Notifications
          </h1>
          {unreadCount > 0 && (
            <p style={{ margin: 0, fontSize: 12, color: "var(--text-muted, rgba(255,255,255,0.5))", marginTop: 2 }}>
              {unreadCount} unread
            </p>
          )}
        </div>

        {unreadCount > 0 && (
          <button
            onClick={markAllRead}
            disabled={marking}
            style={{
              background: "rgba(212,168,32,0.1)", border: "1px solid rgba(212,168,32,0.2)",
              borderRadius: 8, padding: "6px 12px", cursor: "pointer",
              fontSize: 12, fontWeight: 700, color: "#D4A820",
              opacity: marking ? 0.6 : 1,
            }}
          >
            Mark all read
          </button>
        )}
      </div>

      {/* Filter tabs */}
      <div style={{
        display: "flex", gap: 6, marginBottom: 20,
        background: "var(--input-bg, rgba(255,255,255,0.05))",
        borderRadius: 10, padding: 4,
      }}>
        {(["all", "unread"] as const).map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            style={{
              flex: 1, padding: "7px 0", borderRadius: 8, border: "none",
              cursor: "pointer", fontSize: 13, fontWeight: 700,
              background: filter === f ? "var(--card-solid, #0A1628)" : "transparent",
              color: filter === f ? "var(--text-primary, white)" : "var(--text-muted, rgba(255,255,255,0.5))",
              boxShadow: filter === f ? "0 1px 6px rgba(0,0,0,0.3)" : "none",
              transition: "all 0.2s", textTransform: "capitalize",
            }}
          >
            {f === "all" ? `All (${notifications.length})` : `Unread (${unreadCount})`}
          </button>
        ))}
      </div>

      {/* List */}
      <div style={{
        background: "var(--card-solid, #0A1628)",
        border: "1px solid var(--border, rgba(255,255,255,0.06))",
        borderRadius: 16, overflow: "hidden",
      }}>
        {loading ? (
          <div style={{ padding: "48px 20px", display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
            <Spinner size={16} />
            <div style={{ fontSize: 13, color: "rgba(255,255,255,0.4)", fontFamily: "DM Sans, sans-serif" }}>Loading…</div>
          </div>
        ) : filtered.length === 0 ? (
          <div style={{ padding: "64px 20px", textAlign: "center" }}>
            <Bell size={40} color="rgba(255,255,255,0.1)" strokeWidth={1} style={{ marginBottom: 14 }} />
            <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-muted, rgba(255,255,255,0.4))", marginBottom: 6 }}>
              {filter === "unread" ? "No unread notifications" : "No notifications yet"}
            </div>
            <div style={{ fontSize: 13, color: "var(--text-faint, rgba(255,255,255,0.25))" }}>
              {filter === "unread"
                ? "You're all caught up!"
                : "Contributions, payouts, follows, and birthdays will appear here."}
            </div>
          </div>
        ) : (
          filtered.map((n, i) => {
            const Icon  = NOTIF_ICONS[n.type] || Info;
            const color = NOTIF_COLORS[n.type] || "#888888";
            return (
              <div
                key={n.id}
                onClick={() => handleNotifClick(n)}
                style={{
                  display: "flex", alignItems: "flex-start", gap: 14,
                  padding: "16px 18px",
                  cursor: n.action_url ? "pointer" : "default",
                  background: n.is_read ? "transparent" : "rgba(212,168,32,0.04)",
                  borderBottom: i < filtered.length - 1 ? "1px solid var(--border, rgba(255,255,255,0.05))" : "none",
                  transition: "background 0.15s",
                }}
                onMouseOver={e => {
                  if (n.action_url) e.currentTarget.style.background = "rgba(255,255,255,0.03)";
                }}
                onMouseOut={e => {
                  e.currentTarget.style.background = n.is_read ? "transparent" : "rgba(212,168,32,0.04)";
                }}
              >
                {/* Icon circle */}
                <div style={{
                  width: 40, height: 40, borderRadius: "50%", flexShrink: 0,
                  background: `${color}1A`, border: `1px solid ${color}33`,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  marginTop: 2,
                }}>
                  <Icon size={18} color={color} strokeWidth={2} />
                </div>

                {/* Content */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, marginBottom: 3 }}>
                    <div style={{
                      fontSize: 14, fontWeight: n.is_read ? 500 : 700,
                      color: n.is_read ? "var(--text-secondary, rgba(255,255,255,0.7))" : "var(--text-primary, white)",
                      lineHeight: 1.4,
                    }}>
                      {n.title}
                    </div>
                    <div style={{
                      fontSize: 11, color: "var(--text-faint, rgba(255,255,255,0.3))",
                      whiteSpace: "nowrap", flexShrink: 0,
                    }}>
                      {timeAgo(n.created_at)}
                    </div>
                  </div>
                  <div style={{
                    fontSize: 13, color: "var(--text-muted, rgba(255,255,255,0.5))",
                    lineHeight: 1.6,
                  }}>
                    {n.message}
                  </div>
                  {n.type && (
                    <div style={{
                      display: "inline-block", marginTop: 6,
                      padding: "2px 8px", borderRadius: 99,
                      background: `${color}18`, color,
                      fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em",
                    }}>
                      {n.type}
                    </div>
                  )}
                </div>

                {/* Unread dot */}
                {!n.is_read && (
                  <div style={{
                    width: 8, height: 8, borderRadius: "50%",
                    background: "#D4A820", flexShrink: 0, marginTop: 6,
                  }} />
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
