"use client";

import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  AlertTriangle, Bell, Cake, CheckCircle, ChevronLeft,
  Clock, Gift, Heart, Info, MessageCircle, Star, Users, Wallet,
} from "lucide-react";
import { Spinner } from "@/components/loading/Spinner";
import { useCollapsingHeader } from "@/lib/scroll/useCollapsingHeader";
import { usePullToRefresh } from "@/lib/scroll/usePullToRefresh";
import { useVirtualizer } from "@tanstack/react-virtual";

type Notification = {
  id: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  created_at: string;
  action_url?: string | null;
};

type FilterTab = "all" | "birthday" | "payment" | "community" | "reminder";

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

const TAB_TYPES: Record<FilterTab, string[]> = {
  all:       [],
  birthday:  ["birthday", "contribution"],
  payment:   ["payment", "gift"],
  community: ["community", "role", "health", "system"],
  reminder:  ["reminder", "chat"],
};

const TAB_LABELS: Record<FilterTab, string> = {
  all:       "All",
  birthday:  "Birthday",
  payment:   "Payments",
  community: "Community",
  reminder:  "Reminders",
};

const EMPTY_MESSAGES: Record<FilterTab, string> = {
  all:       "No notifications yet",
  birthday:  "No birthday notifications yet",
  payment:   "No payment activity yet",
  community: "No community updates yet",
  reminder:  "No reminders yet",
};

function timeAgo(dateStr: string) {
  const diff  = Date.now() - new Date(dateStr).getTime();
  const mins  = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days  = Math.floor(diff / 86400000);
  if (mins < 1)   return "just now";
  if (mins < 60)  return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days === 1) return "Yesterday";
  if (days < 7)   return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString("en-NG", { day: "numeric", month: "short" });
}

function dateGroup(dateStr: string): string {
  const now   = new Date();
  const d     = new Date(dateStr);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const item  = new Date(d.getFullYear(),   d.getMonth(),   d.getDate());
  const diff  = Math.floor((today.getTime() - item.getTime()) / 86400000);
  if (diff === 0) return "TODAY";
  if (diff === 1) return "YESTERDAY";
  if (diff < 7)  return "THIS WEEK";
  return "EARLIER";
}

const GROUP_ORDER = ["TODAY", "YESTERDAY", "THIS WEEK", "EARLIER"];

const PAGE_SIZE = 20;

export default function NotificationsPage() {
  const router   = useRouter();
  const supabase = createClient();
  const { collapsibleStyle } = useCollapsingHeader(52);

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading]             = useState(true);
  const [loadingMore, setLoadingMore]     = useState(false);
  const [hasMore, setHasMore]             = useState(false);
  const [filter, setFilter]               = useState<FilterTab>("all");
  const observerRef = useRef<HTMLDivElement>(null);
  const offsetRef   = useRef(0);

  const fetchNotifications = useCallback(async (reset: boolean) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    if (reset) {
      setLoading(true);
      offsetRef.current = 0;
    } else {
      setLoadingMore(true);
    }

    // Fetch all types — filtering happens client-side with useMemo
    const { data } = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .range(offsetRef.current, offsetRef.current + PAGE_SIZE - 1);

    const rows = data || [];

    if (reset) {
      setNotifications(rows);
      // Mark all unread as read
      if (rows.some(n => !n.is_read)) {
        await supabase
          .from("notifications")
          .update({ is_read: true })
          .eq("user_id", user.id)
          .eq("is_read", false);
        setNotifications(rows.map(n => ({ ...n, is_read: true })));
      }
    } else {
      setNotifications(prev => [...prev, ...rows]);
    }

    offsetRef.current += rows.length;
    setHasMore(rows.length === PAGE_SIZE);
    setLoading(false);
    setLoadingMore(false);
  }, []);

  const { indicatorStyle, ringStyle } = usePullToRefresh(async () => { await fetchNotifications(true); });

  useEffect(() => {
    fetchNotifications(true);
  }, []);

  // Infinite scroll sentinel
  useEffect(() => {
    if (!observerRef.current) return;
    const obs = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && hasMore && !loadingMore) {
        fetchNotifications(false);
      }
    }, { threshold: 0.1, rootMargin: "300px" });
    obs.observe(observerRef.current);
    return () => obs.disconnect();
  }, [hasMore, loadingMore, fetchNotifications]);

  async function markOneRead(id: string) {
    await supabase.from("notifications").update({ is_read: true }).eq("id", id);
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n));
  }

  function handleClick(n: Notification) {
    if (!n.is_read) markOneRead(n.id);
    if (n.action_url) router.push(n.action_url);
  }

  // Client-side filter — no DB call on tab change
  const filtered = useMemo(() => {
    if (filter === "all") return notifications;
    const types = TAB_TYPES[filter];
    return types.length ? notifications.filter(n => types.includes(n.type)) : notifications;
  }, [notifications, filter]);

  // Tab counts derived from loaded notifications
  const tabCounts = useMemo(() => {
    const counts: Record<FilterTab, number> = { all: 0, birthday: 0, payment: 0, community: 0, reminder: 0 };
    for (const n of notifications) {
      if (!n.is_read) {
        counts.all++;
        for (const [tab, types] of Object.entries(TAB_TYPES) as [FilterTab, string[]][]) {
          if (tab !== "all" && types.includes(n.type)) counts[tab]++;
        }
      }
    }
    return counts;
  }, [notifications]);

  type FlatItem =
    | { kind: "header"; group: string }
    | { kind: "item"; notification: Notification; isFirst: boolean; isLast: boolean };

  const flatItems = useMemo<FlatItem[]>(() => {
    const groups = filtered.reduce<Record<string, Notification[]>>((acc, n) => {
      const g = dateGroup(n.created_at);
      if (!acc[g]) acc[g] = [];
      acc[g].push(n);
      return acc;
    }, {});
    const items: FlatItem[] = [];
    for (const group of GROUP_ORDER) {
      if (!groups[group]?.length) continue;
      items.push({ kind: "header", group });
      groups[group].forEach((n, i) =>
        items.push({ kind: "item", notification: n, isFirst: i === 0, isLast: i === groups[group].length - 1 })
      );
    }
    return items;
  }, [filtered]);

  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const notifVirtualizer = useVirtualizer({
    count: flatItems.length,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: (i) => flatItems[i]?.kind === "header" ? 32 : 70,
    overscan: 5,
  });

  const unreadTotal = tabCounts.all;

  return (
    <div style={{ maxWidth: 640, margin: "0 auto", color: "var(--text-primary)" }}>

      {/* Pull-to-refresh indicator */}
      <div style={indicatorStyle}>
        <div style={ringStyle} />
      </div>

      {/* Collapsible header zone */}
      <div style={collapsibleStyle}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
          <button
            onClick={() => router.back()}
            style={{
              background: "var(--bg-input)", border: "1px solid var(--border-strong)",
              borderRadius: 10, width: 36, height: 36,
              display: "flex", alignItems: "center", justifyContent: "center",
              cursor: "pointer", color: "var(--text-muted)", flexShrink: 0,
            }}
          >
            <ChevronLeft size={18} />
          </button>
          <div style={{ flex: 1 }}>
            <h1 style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 22, color: "var(--text-primary)", margin: 0, lineHeight: 1.2 }}>
              Notifications
            </h1>
            {unreadTotal > 0 && (
              <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--text-muted)" }}>
                {unreadTotal} unread
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Sticky filter tabs */}
      <div style={{ position: "sticky", top: 0, zIndex: 10, background: "var(--bg-primary)", paddingTop: 4, paddingBottom: 4, marginBottom: 16 }}>
      <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 2 }}>
        {(Object.keys(TAB_LABELS) as FilterTab[]).map(tab => {
          const count  = tabCounts[tab];
          const active = filter === tab;
          return (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              style={{
                display: "flex", alignItems: "center", gap: 5,
                padding: "7px 14px", borderRadius: 20, border: "none",
                cursor: "pointer", fontSize: 13, fontWeight: 700, whiteSpace: "nowrap",
                background: active ? "linear-gradient(135deg,#D4A820,#F0C93A)" : "var(--bg-input)",
                color: active ? "#050D18" : "var(--text-muted)",
                transition: "all 0.18s",
              }}
            >
              {TAB_LABELS[tab]}
              {count > 0 && (
                <span style={{
                  minWidth: 16, height: 16, borderRadius: 8, padding: "0 3px",
                  background: active ? "rgba(5,13,24,0.2)" : "rgba(212,168,32,0.2)",
                  color: active ? "#050D18" : "#D4A820",
                  fontSize: 10, fontWeight: 800,
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}>
                  {count > 99 ? "99+" : count}
                </span>
              )}
            </button>
          );
        })}
      </div>
      </div>

      {/* Content */}
      {loading ? (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: "80px 0", gap: 10 }}>
          <Spinner size={20} />
          <span style={{ fontSize: 13, color: "var(--text-muted)" }}>Loading…</span>
        </div>
      ) : filtered.length === 0 ? (
        <div style={{ textAlign: "center", padding: "80px 20px" }}>
          <Bell size={40} color="var(--icon-faint)" strokeWidth={1} style={{ marginBottom: 14 }} />
          <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-muted)", marginBottom: 6 }}>
            {EMPTY_MESSAGES[filter]}
          </div>
          <div style={{ fontSize: 13, color: "var(--text-disabled)" }}>
            {filter === "all"
              ? "Activity from your community will appear here."
              : "Check back later."}
          </div>
        </div>
      ) : (
        <div
          ref={scrollContainerRef}
          className="scroll-container"
          style={{ height: "calc(100vh - 200px)", overflowY: "auto" }}
        >
          <div style={{ height: notifVirtualizer.getTotalSize(), position: "relative" }}>
            {notifVirtualizer.getVirtualItems().map(vItem => {
              const item = flatItems[vItem.index];
              return (
                <div
                  key={vItem.index}
                  style={{ position: "absolute", top: 0, left: 0, width: "100%", transform: `translateY(${vItem.start}px)` }}
                >
                  {item.kind === "header" ? (
                    <div style={{
                      fontSize: 10, fontWeight: 700, color: "var(--text-label)",
                      letterSpacing: "0.1em", textTransform: "uppercase",
                      padding: "16px 2px 4px",
                    }}>
                      {item.group}
                    </div>
                  ) : (() => {
                    const n = item.notification;
                    const Icon  = NOTIF_ICONS[n.type] || Bell;
                    const color = NOTIF_COLORS[n.type] || "#888888";
                    const { isFirst, isLast } = item;
                    const borderRadius = isFirst && isLast ? 16
                      : isFirst ? "16px 16px 0 0"
                      : isLast  ? "0 0 16px 16px"
                      : 0;
                    return (
                      <div
                        onClick={() => handleClick(n)}
                        style={{
                          display: "flex", alignItems: "flex-start", gap: 14,
                          padding: "16px 18px",
                          cursor: n.action_url ? "pointer" : "default",
                          background: n.is_read ? "var(--bg-secondary)" : "rgba(212,168,32,0.04)",
                          border: "1px solid var(--border-default)",
                          borderRadius,
                          borderTop: isFirst ? "1px solid var(--border-default)" : "none",
                          marginBottom: isLast ? 8 : 0,
                          transition: "background 0.15s",
                        }}
                        onMouseOver={e => { if (n.action_url) e.currentTarget.style.background = "var(--bg-card-hover)"; }}
                        onMouseOut={e => { e.currentTarget.style.background = n.is_read ? "var(--bg-secondary)" : "rgba(212,168,32,0.04)"; }}
                      >
                        <div style={{
                          width: 40, height: 40, borderRadius: "50%", flexShrink: 0,
                          background: `${color}1A`, border: `1px solid ${color}33`,
                          display: "flex", alignItems: "center", justifyContent: "center",
                          marginTop: 2,
                        }}>
                          <Icon size={18} color={color} strokeWidth={2} />
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, marginBottom: 4 }}>
                            <div style={{ fontSize: 14, fontWeight: n.is_read ? 500 : 700, color: "var(--text-primary)", lineHeight: 1.4 }}>
                              {n.title}
                            </div>
                            <div style={{ fontSize: 11, color: "var(--text-disabled)", whiteSpace: "nowrap", flexShrink: 0 }}>
                              {timeAgo(n.created_at)}
                            </div>
                          </div>
                          <div style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6 }}>{n.message}</div>
                          <div style={{ display: "inline-block", marginTop: 6, padding: "2px 8px", borderRadius: 99, background: `${color}18`, color, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                            {n.type}
                          </div>
                        </div>
                        {!n.is_read && (
                          <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#D4A820", flexShrink: 0, marginTop: 6 }} />
                        )}
                      </div>
                    );
                  })()}
                </div>
              );
            })}
          </div>

          {/* Infinite scroll sentinel */}
          <div ref={observerRef} style={{ height: 1 }} />
          {loadingMore && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "8px 0" }}>
              {[0, 1, 2].map(i => (
                <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 14, padding: "16px 18px", background: "var(--bg-secondary)", border: "1px solid var(--border-default)", borderRadius: 16 }}>
                  <div style={{ width: 40, height: 40, borderRadius: "50%", flexShrink: 0 }} className="shimmer" />
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8 }}>
                    <div style={{ width: "55%", height: 14, borderRadius: 6 }} className="shimmer" />
                    <div style={{ width: "80%", height: 11, borderRadius: 5 }} className="shimmer" />
                    <div style={{ width: "30%", height: 9, borderRadius: 4 }} className="shimmer" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
