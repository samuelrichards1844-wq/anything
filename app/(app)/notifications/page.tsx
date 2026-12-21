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

function when(iso: string): string {
  const d = new Date(iso), now = new Date();
  const days = Math.floor(
    (new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
      - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86_400_000);
  if (days === 0) return shortTime(iso);
  if (days === 1) return "yesterday";
  if (days < 7) return d.toLocaleDateString("en-GB", { weekday: "short" });
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export default function NotificationsPage() {
  const supabase = createClient();
  const router = useRouter();
  const [items, setItems] = useState<N[] | null>(null);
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

  const unread = (items || []).filter(n => !n.is_read).length;

  async function open(n: N) {
    const href = toV2(n.action_url);
    if (!n.is_read) {
      setItems(prev => (prev || []).map(x => x.id === n.id ? { ...x, is_read: true } : x));
      await supabase.from("notifications").update({ is_read: true }).eq("id", n.id);
    }
    if (href) router.push(href);
  }

  async function markAll() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    setItems(prev => (prev || []).map(x => ({ ...x, is_read: true })));
    await supabase.from("notifications").update({ is_read: true }).eq("user_id", user.id).eq("is_read", false);
  }

  return (
    <main className="c-screen no-nav">
      <SubHeader title="Notifications" backHref="/home"
        action={unread > 0 ? <button type="button" className="c-btn link" style={{ fontSize: 14 }} onClick={markAll}>Mark all read</button> : undefined} />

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
        <section className="c-list">
          {shown.map(n => {
            const Icon = ICONS[n.type] || Bell;
            const warm = WARM.has(n.type);
            return (
              <button key={n.id} type="button" className="c-item" style={{ alignItems: "flex-start" }} onClick={() => open(n)}>
                <span className={`c-icon-tile${warm ? "" : n.type === "system" || n.type === "info" ? " grey" : ""}`}
                  style={warm ? { background: "var(--c-cream)", color: "var(--c-orange)" } : undefined}>
                  <Icon size={18} />
                </span>
                <div className="c-grow">
                  <div className="title" style={{ fontWeight: n.is_read ? 500 : 650 }}>{n.title}</div>
                  <div className="sub">{[n.message, when(n.created_at)].filter(Boolean).join(" · ")}</div>
                </div>
                {!n.is_read && <span aria-label="Unread" style={{ width: 9, height: 9, borderRadius: 5, background: "var(--c-green)", marginTop: 6, flexShrink: 0 }} />}
              </button>
            );
          })}
        </section>
      )}

      {items && items.length > 0 && (
        <div className="c-small" style={{ textAlign: "center" }}>
          Choose which alerts you get in <a href="/settings" style={{ color: "var(--c-green)", fontWeight: 600 }}>Settings</a>.
        </div>
      )}

      {more && (
        <button type="button" className="c-btn block outline" disabled={busy} onClick={() => load(false)}>
          {busy ? "Loading…" : "Load more"}
        </button>
      )}
    </main>
  );
}
