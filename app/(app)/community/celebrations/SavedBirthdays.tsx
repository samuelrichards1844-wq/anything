import Link from "next/link";
import { Bookmark } from "lucide-react";
import type { DbClient as SupabaseClient } from "@/lib/db/client";
import { Avatar, Empty } from "@/components/ui";
import { toneFor } from "@/lib/tone";
import { dayMonthLong, daysUntilBirthday, handle } from "@/lib/format";
import SaveButton from "./SaveButton";
import { AddLovedOne, RELATIONS, REMINDERS, SavedRowControls } from "./LovedOnes";

type MemberRow = {
  saved_user_id: string; remind_days: number | null;
  profiles: { id: string; full_name: string | null; username: string | null; avatar_url: string | null; date_of_birth: string | null } | null;
};
type Loved = { id: string; name: string; relationship: string; birth_month: number; birth_day: number; birth_year: number | null; remind_days: number };

type Entry =
  | { kind: "member"; id: string; title: string; sub: string; days: number | null; remind: number; avatar: string | null; name: string | null }
  | { kind: "loved"; id: string; title: string; sub: string; days: number | null; remind: number; avatar: null; name: string };

const remindText = (d: number) => (REMINDERS.find(r => r.value === d)?.label ?? "").toLowerCase();
const daysPill = (n: number | null) => n === null ? "" : n === 0 ? "Today" : n === 1 ? "Tomorrow" : `${n} days`;

/** The Saved view on the Birthdays screen (screen 17): loved ones and bookmarked members, soonest first. */
export default async function SavedBirthdays({ supabase, meId }: { supabase: SupabaseClient; meId: string }) {
  const [{ data: members }, { data: loved }] = await Promise.all([
    supabase.from("saved_birthdays")
      .select("saved_user_id, remind_days, profiles!saved_user_id(id,full_name,username,avatar_url,date_of_birth)")
      .eq("user_id", meId),
    supabase.from("loved_ones").select("*").eq("user_id", meId),
  ]);

  const entries: Entry[] = [
    ...((members || []) as unknown as MemberRow[]).filter(r => r.profiles).map(r => {
      const p = r.profiles!;
      return {
        kind: "member" as const, id: p.id, title: handle(p), avatar: p.avatar_url, name: p.full_name,
        sub: p.date_of_birth ? `${dayMonthLong(p.date_of_birth)} · reminder ${remindText(r.remind_days ?? 3)}` : "No birthday set",
        days: daysUntilBirthday(p.date_of_birth), remind: r.remind_days ?? 3,
      };
    }),
    ...((loved || []) as Loved[]).map(l => {
      const dob = `${l.birth_year ?? 2000}-${String(l.birth_month).padStart(2, "0")}-${String(l.birth_day).padStart(2, "0")}`;
      const rel = RELATIONS.find(r => r.value === l.relationship)?.label ?? "";
      return {
        kind: "loved" as const, id: l.id, title: l.name, avatar: null, name: l.name,
        sub: `${rel} · ${dayMonthLong(dob)} · reminder ${remindText(l.remind_days)}`,
        days: daysUntilBirthday(dob), remind: l.remind_days,
      };
    }),
  ].sort((a, b) => (a.days ?? 999) - (b.days ?? 999));

  return (
    <>
      <div className="c-small">Only you can see this list. We&apos;ll remind you before each day.</div>
      {entries.length === 0 ? (
        <div className="c-card">
          <Empty icon={<Bookmark size={20} />} title="Nothing saved yet"
            body="Add family and friends below, or tap the bookmark next to a birthday in Upcoming to save it here." />
        </div>
      ) : (
        <section className="c-list">
          {entries.map(r => (
            <div key={`${r.kind}-${r.id}`} className="c-item" style={{ flexWrap: "wrap", rowGap: 8 }}>
              {r.kind === "member" ? (
                <Link href={`/community/celebrations/${r.id}`} className="c-row c-grow" style={{ gap: 12, minWidth: 0 }}>
                  <Avatar name={r.name} src={r.avatar} tone={toneFor(r.id)} />
                  <div className="c-grow" style={{ minWidth: 0 }}>
                    <div className="title c-ellipsis">{r.title}</div>
                    <div className="sub">{r.sub}</div>
                  </div>
                </Link>
              ) : (
                <div className="c-row c-grow" style={{ gap: 12, minWidth: 0 }}>
                  <Avatar name={r.name} tone={toneFor(r.id)} />
                  <div className="c-grow" style={{ minWidth: 0 }}>
                    <div className="title c-ellipsis">{r.title}</div>
                    <div className="sub">{r.sub}</div>
                  </div>
                </div>
              )}
              {r.days !== null && <span className={`c-pill${r.days <= 7 ? " cream" : ""}`}>{daysPill(r.days)}</span>}
              <div className="c-row" style={{ width: "100%", justifyContent: "flex-end", gap: 6 }}>
                <SavedRowControls kind={r.kind} id={r.id} meId={meId} remind={r.remind} />
                {r.kind === "member" && <SaveButton meId={meId} userId={r.id} saved />}
              </div>
            </div>
          ))}
        </section>
      )}
      <AddLovedOne meId={meId} />
    </>
  );
}
