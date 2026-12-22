"use client";

// Celebrations → Calendar view (screen 15): community birthdays on a month grid.
// Only month and day reach the browser here; birth years stay on the server.
import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Avatar } from "@/components/ui";
import { toneFor } from "@/lib/tone";

export type CalPerson = { id: string; name: string; handle: string; avatar_url: string | null; month: number; day: number; me: boolean };

const WEEK = ["M", "T", "W", "T", "F", "S", "S"];

export default function BirthdayCalendar({ people }: { people: CalPerson[] }) {
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [picked, setPicked] = useState<number | null>(ym.m === now.getMonth() ? now.getDate() : null);

  const daysIn = new Date(ym.y, ym.m + 1, 0).getDate();
  const lead = (new Date(ym.y, ym.m, 1).getDay() + 6) % 7; // Monday first
  const byDay = useMemo(() => {
    const map = new Map<number, CalPerson[]>();
    for (const p of people) {
      // 29 Feb birthdays fall on the 28th in other years.
      let d = p.day;
      if (p.month === 2 && d === 29 && daysIn === 28) d = 28;
      if (p.month - 1 !== ym.m) continue;
      map.set(d, [...(map.get(d) || []), p]);
    }
    return map;
  }, [people, ym.m, daysIn]);

  function move(n: number) {
    setYm(({ y, m }) => { const d = new Date(y, m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
    setPicked(null);
  }

  const isToday = (d: number) => ym.y === now.getFullYear() && ym.m === now.getMonth() && d === now.getDate();
  const list = picked ? byDay.get(picked) || [] : [...byDay.entries()].sort((a, b) => a[0] - b[0]).flatMap(([, v]) => v);
  const total = [...byDay.values()].reduce((s, v) => s + v.length, 0);

  return (
    <>
      <section className="c-card">
        <div className="c-spread" style={{ marginBottom: 10 }}>
          <button type="button" className="c-icon-btn plain" aria-label="Previous month" onClick={() => move(-1)}><ChevronLeft size={20} /></button>
          <div style={{ textAlign: "center" }}>
            <div className="c-h3">{new Date(ym.y, ym.m, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</div>
            <div className="c-tiny">{total} birthday{total === 1 ? "" : "s"}</div>
          </div>
          <button type="button" className="c-icon-btn plain" aria-label="Next month" onClick={() => move(1)}><ChevronRight size={20} /></button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4, textAlign: "center" }}>
          {WEEK.map((w, i) => <div key={i} className="c-tiny" style={{ padding: "4px 0" }}>{w}</div>)}
          {Array.from({ length: lead }).map((_, i) => <div key={`b${i}`} />)}
          {Array.from({ length: daysIn }).map((_, i) => {
            const d = i + 1;
            const who = byDay.get(d) || [];
            const sel = picked === d;
            return (
              <button key={d} type="button" onClick={() => setPicked(sel ? null : d)} aria-pressed={sel}
                aria-label={`${d}${who.length ? `, ${who.length} birthday${who.length === 1 ? "" : "s"}` : ""}`}
                style={{
                  aspectRatio: "1", borderRadius: 12, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3,
                  background: sel ? "var(--c-ink)" : who.length ? "var(--c-mint)" : "transparent",
                  color: sel ? "#fff" : "var(--c-text)", fontWeight: isToday(d) || who.length ? 700 : 400,
                  border: isToday(d) && !sel ? "1.5px solid var(--c-green)" : "1.5px solid transparent",
                }}>
                <span style={{ fontSize: 14 }}>{d}</span>
                {who.length > 0 && (
                  <span style={{ display: "flex", gap: 2 }}>
                    {who.slice(0, 3).map(p => <span key={p.id} style={{ width: 5, height: 5, borderRadius: 3, background: sel ? "#fff" : p.me ? "var(--c-orange, #C2611F)" : "var(--c-green)" }} />)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      <div className="c-section-label">
        {picked ? new Date(ym.y, ym.m, picked).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }) : "This month"}
      </div>
      {list.length === 0 ? (
        <div className="c-card c-small">{picked ? "No birthdays on this day." : "No birthdays this month."}</div>
      ) : (
        <section className="c-list">
          {list.map(p => (
            <Link key={p.id} href={`/community/celebrations/${p.id}`} className="c-item">
              <div style={{ width: 36, textAlign: "center", flexShrink: 0 }}>
                <div className="c-h3" style={{ fontSize: 18 }}>{p.day}</div>
                <div className="c-tiny">{new Date(2000, p.month - 1, 1).toLocaleDateString("en-GB", { month: "short" })}</div>
              </div>
              <Avatar name={p.name} src={p.avatar_url} size="sm" tone={toneFor(p.id)} />
              <div className="c-grow"><div className="title">{p.me ? "You" : p.handle}</div></div>
              <ChevronRight size={18} />
            </Link>
          ))}
        </section>
      )}
    </>
  );
}
