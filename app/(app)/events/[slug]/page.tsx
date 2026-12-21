import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getMe } from "@/lib/data/me";
import { naira } from "@/lib/format";
import { eventBySlug, eventDates, eventState, eventWindow } from "@/lib/events";

export const metadata = { title: "Seasonal event — Celeray" };

export default async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ev = eventBySlug(slug);
  if (!ev) notFound();
  const { supabase, me } = await getMe();
  if (!me) redirect("/login");

  const st = eventState(ev);
  const { start, end } = eventWindow(ev);
  const { data: rows } = await supabase
    .from("transactions")
    .select("type,amount")
    .eq("user_id", me.id)
    .in("type", ["gift_sent", "contribution", "task_reward"])
    .gte("created_at", start.toISOString())
    .lte("created_at", end.toISOString());

  const list = rows ?? [];
  const gifts = list.filter(r => r.type === "gift_sent");
  const contributions = list.filter(r => r.type === "contribution").length;
  const points = list.filter(r => r.type === "task_reward").reduce((s, r) => s + Number(r.amount || 0), 0);
  const given = gifts.reduce((s, r) => s + Number(r.amount || 0), 0);

  return (
    <main className="c-screen" style={{ paddingTop: 0 }}>
      <section style={{ background: ev.colour, color: "#fff", margin: "0 -16px", padding: "14px 20px 22px" }}>
        <Link href="/home" aria-label="Back" className="c-icon-btn" style={{ background: "rgba(255,255,255,.18)", color: "#fff" }}>
          <ChevronLeft size={22} />
        </Link>
        <div style={{ marginTop: 48, fontSize: 12, fontWeight: 700, letterSpacing: ".06em", opacity: .9 }}>
          SEASONAL EVENT · {eventDates(ev).toUpperCase()}
        </div>
        <h1 className="c-h1" style={{ color: "#fff", marginTop: 4 }}>{ev.name}</h1>
      </section>

      <section className="c-card">
        <p style={{ margin: 0 }}>{ev.blurb}</p>
        <div className="c-row" style={{ justifyContent: "space-between", marginTop: 14 }}>
          <span className="c-small">{st.upcoming ? "Starts soon" : st.over ? "This season has ended" : "Ends in"}</span>
          {st.live && <span className="c-strong">{st.daysLeft} {st.daysLeft === 1 ? "day" : "days"}</span>}
        </div>
        <div style={{ height: 8, borderRadius: 99, background: "var(--c-bg)", marginTop: 8, overflow: "hidden" }}>
          <div style={{ width: `${st.pct}%`, height: "100%", background: ev.colour }} />
        </div>
      </section>

      <div className="c-section-label">Ways to take part</div>
      <section className="c-list">
        {ev.ways.map(w => (
          <Link key={w.title} href={w.href} className="c-item">
            <span className="c-icon-tile" style={{ background: "#FEF3E2", color: ev.colour, fontWeight: 700 }}>{w.letter}</span>
            <div className="c-grow"><div className="title">{w.title}</div><div className="sub">{w.sub}</div></div>
            <ChevronRight size={18} color="var(--c-text-3)" />
          </Link>
        ))}
      </section>

      <section className="c-card">
        <div className="c-small">Your season so far</div>
        <div className="c-grid3" style={{ marginTop: 10 }}>
          <div><div className="c-h2">{gifts.length}</div><div className="c-tiny">gifts · {naira(given)}</div></div>
          <div><div className="c-h2">{contributions}</div><div className="c-tiny">birthday contributions</div></div>
          <div><div className="c-h2">{points.toLocaleString()}</div><div className="c-tiny">points earned</div></div>
        </div>
      </section>

      <p className="c-small" style={{ textAlign: "center" }}>Points are for profile frames and stickers, never cash.</p>
    </main>
  );
}
