"use client";

import { useEffect, useState } from "react";
import { Check, Flame } from "lucide-react";
import { MILESTONES } from "@/lib/engagement/streak";

export type StreakState = { current: number; best: number; week: boolean[]; todayIndex: number };
type CheckIn = StreakState & { newToday: boolean; earned: number; milestone: number | null };

const DAYS = ["M", "T", "W", "T", "F", "S", "S"];

/**
 * Daily streak on Home. Opening the app checks you in once per Lagos day; the server
 * counts the streak and adds the engagement reward.
 */
export default function StreakCard({ initial }: { initial: StreakState }) {
  const [s, setS] = useState<CheckIn>({ ...initial, newToday: false, earned: 0, milestone: null });

  useEffect(() => {
    let live = true;
    fetch("/api/streak", { method: "POST" }).then(r => r.ok ? r.json() : null).then(d => {
      if (!live || !d?.success) return;
      setS({ current: d.current, best: d.best, week: d.week, todayIndex: d.today_index, newToday: d.new_today, earned: d.earned, milestone: d.milestone });
    }).catch(() => {});
    return () => { live = false; };
  }, []);

  const next = MILESTONES.find(m => m > s.current) ?? Math.ceil((s.current + 1) / 30) * 30;
  const toGo = next - s.current;
  const title = s.current === 0 ? "Start a streak today" : `${s.current}-day streak`;
  const sub = s.milestone
    ? `${s.milestone} days in a row. Bonus added to your engagement`
    : s.current === 0 ? "Open Celeray each day to build one"
    : `${toGo} more day${toGo === 1 ? "" : "s"} to your ${next}-day bonus`;

  return (
    <section className={`c-card c-streak${s.newToday ? " fresh" : ""}`} aria-label="Daily streak">
      <div className="c-row" style={{ gap: 12 }}>
        <span className={`c-streak-flame${s.current ? " on" : ""}`}><Flame size={22} /></span>
        <div className="c-grow">
          <div className="c-h3" style={{ fontSize: 16 }}>{title}</div>
          <div className="c-small" style={{ fontSize: 13 }}>{sub}</div>
        </div>
        {s.newToday && s.earned > 0 ? (
          <span className="c-pill" aria-live="polite">+{s.earned % 1 ? s.earned.toFixed(1) : s.earned} today</span>
        ) : s.best > 1 ? (
          <span className="c-tiny" style={{ textAlign: "right" }}>Best<br /><b style={{ fontSize: 14 }}>{s.best}</b></span>
        ) : null}
      </div>
      <ol className="c-streak-week">
        {DAYS.map((d, i) => {
          const done = s.week[i];
          const today = i === s.todayIndex;
          return (
            <li key={i} className={`${done ? "done" : ""}${today ? " today" : ""}${i > s.todayIndex ? " later" : ""}`}
              aria-label={`${["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][i]}${done ? ", checked in" : ""}${today ? ", today" : ""}`}>
              <span className="dot">{done ? <Check size={14} strokeWidth={3} /> : null}</span>
              <span className="lbl">{d}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
