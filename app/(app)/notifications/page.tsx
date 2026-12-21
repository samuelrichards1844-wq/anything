"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle, Bell, Cake, CheckCircle2, Clock, Gift, Heart, Info, MessageCircle, Star, Users, Wallet,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Chips, Empty, Skeleton, SubHeader } from "@/components/ui";
import { shortTime } from "@/lib/format";
import { toV2 } from "@/lib/routes";

type N = { id: string; title: string; message: string; type: string; is_read: boolean; created_at: string; action_url?: string | null };
type Filter = "all" | "birthday" | "money" | "community" | "reminder";

const ICONS: Record<string, React.ElementType> = {
  birthday: Cake, contribution: Gift, payment: Wallet, community: Users, health: Heart, role: Star,
  gift: Gift, chat: MessageCircle, system: Bell, reminder: Clock, follow: Users,
  success: CheckCircle2, warning: AlertTriangle, info: Info,
};
const WARM = new Set(["birthday", "contribution", "gift", "reminder", "warning"]);
const TYPES: Record<Filter, string[]> = {
  all: [], birthday: ["birthday", "contribution"], money: ["payment", "gift"],
  community: ["community", "role", "health", "system", "follow"], reminder: ["reminder", "chat"],
};
const PAGE = 20;

function group(iso: string): string {
  const now = new Date();
  const d = new Date(iso);
  const days = Math.floor(
    (new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
      - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86_400_000);
  return days === 0 ? "Today" : days === 1 ? "Yesterday" : days < 7 ? "This week" : "Earlier";
}

export default function NotificationsPage() {
  const supabase = createClient();
  const router = useRouter();
  const [items, setItems] = useState<N[] | null>(null);
  // Unread when the screen opened: kept highlighted after they are marked read.
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<Filter>("all");
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const offset = useRef(0);

  const load = useCallback(async (reset: boolean) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    if (reset) offset.current = 0;
    setBusy(true);
    const { data } = await supabase.from("notifications").select("*").eq("user_id", user.id)
      .order("created_at", { ascending: false }).range(offset.current, offset.current + PAGE - 1);
    const rows = (data || []) as N[];
    offset.current += rows.length;
    setMore(rows.length === PAGE);
    setBusy(false);
    if (reset) {
      setItems(rows);
      const unread = rows.filter(n => !n.is_read).map(n => n.id);
      setFresh(new Set(unread));
      if (unread.length) {
        await supabase.from("notifications").update({ is_read: true }).eq("user_id", user.id).eq("is_read", false);
      }
    } else {
      setItems(prev => [...(prev || []), ...rows]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { load(true); }, [load]);

  const shown = useMemo(() => {
    const list = items || [];
    return filter === "all" ? list : list.filter(n => TYPES[filter].includes(n.type));
  }, [items, filter]);

  const groups = useMemo(() => {
    const out: { label: string; rows: N[] }[] = [];
    for (const n of shown) {
      const g = group(n.created_at);
      const last = out[out.length - 1];
      if (last?.label === g) last.rows.push(n); else out.push({ label: g, rows: [n] });
    }
    return out;
  }, [shown]);

  return (
    <main className="c-screen no-nav">
      <SubHeader title="Notifications" backHref="/home"
        subtitle={fresh.size ? `${fresh.size} new` : undefined} />

      <Chips scroll value={filter} onChange={setFilter} options={[
        { value: "all", label: "All" }, { value: "birthday", label: "Birthdays" }, { value: "money", label: "Money" },
        { value: "community", label: "Community" }, { value: "reminder", label: "Reminders" },
      ]} />

      {items === null ? (
        <><Skeleton h={70} /><Skeleton h={70} /><Skeleton h={70} /></>
      ) : shown.length === 0 ? (
        <Empty icon={<Bell size={20} />} title="Nothing here yet"
          body="Birthdays, money and community updates will show up here." />
      ) : (
        groups.map(g => (
          <section key={g.label} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div className="c-section-label">{g.label}</div>
            <div className="c-list">
              {g.rows.map(n => {
                const Icon = ICONS[n.type] || Bell;
                const href = toV2(n.action_url);
                const isNew = fresh.has(n.id);
                const warm = WARM.has(n.type);
                return (
                  <button key={n.id} type="button" className="c-item"
                    style={{ alignItems: "flex-start", width: "100%", background: isNew ? "var(--c-mint)" : undefined, cursor: href ? "pointer" : "default" }}
                    onClick={() => href && router.push(href)}>
                    <span className="c-icon-tile" style={warm ? { background: "var(--c-cream)", color: "var(--c-brown)" } : undefined}>
                      <Icon size={18} />
                    </span>
                    <div className="c-grow" style={{ textAlign: "left" }}>
                      <div className="title">{n.title}</div>
                      {n.message && <div className="sub">{n.message}</div>}
                    </div>
                    <div className="meta">
                      {shortTime(n.created_at)}
                      {isNew && <span className="c-dot-badge dot" style={{ position: "static", border: 0 }} />}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        ))
      )}

      {more && (
        <button type="button" className="c-btn block outline" disabled={busy} onClick={() => load(false)}>
          {busy ? "Loading…" : "Load more"}
        </button>
      )}
    </main>
  );
}
