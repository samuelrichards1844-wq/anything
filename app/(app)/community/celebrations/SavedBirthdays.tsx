import Link from "next/link";
import { Bookmark } from "lucide-react";
import type { DbClient as SupabaseClient } from "@/lib/db/client";
import { Avatar, Empty } from "@/components/ui";
import { toneFor } from "@/lib/tone";
import { dayMonthLong, daysUntilBirthday, handle, inDays } from "@/lib/format";
import SaveButton from "./SaveButton";

type Row = { saved_user_id: string; profiles: { id: string; full_name: string | null; username: string | null; avatar_url: string | null; date_of_birth: string | null } | null };

/** The Saved view on the Birthdays screen: people you bookmarked, soonest first. */
export default async function SavedBirthdays({ supabase, meId }: { supabase: SupabaseClient; meId: string }) {
  const { data } = await supabase.from("saved_birthdays")
    .select("saved_user_id, profiles!saved_user_id(id,full_name,username,avatar_url,date_of_birth)")
    .eq("user_id", meId);
  const rows = ((data || []) as unknown as Row[])
    .filter(r => r.profiles)
    .map(r => ({ ...r.profiles!, days: daysUntilBirthday(r.profiles!.date_of_birth) }))
    .sort((a, b) => (a.days ?? 999) - (b.days ?? 999));

  return (
    <>
      <div className="c-group-head"><span className="c-section-label">Saved birthdays</span><span className="c-tiny">Only you can see this</span></div>
      {rows.length === 0 ? (
        <div className="c-card">
          <Empty icon={<Bookmark size={20} />} title="Nothing saved yet"
            body="Tap the bookmark next to a birthday in Upcoming to save it here. We remind you before each one."
            action={<Link href="/community/celebrations" replace scroll={false} className="c-btn outline">See upcoming birthdays</Link>} />
        </div>
      ) : (
        <section className="c-list">
          {rows.map(r => (
            <div key={r.id} className="c-item">
              <Link href={`/community/celebrations/${r.id}`} className="c-row c-grow" style={{ gap: 12 }}>
                <Avatar name={r.full_name} src={r.avatar_url} tone={toneFor(r.id)} />
                <div className="c-grow">
                  <div className="title c-ellipsis">{handle(r)}</div>
                  <div className="sub">{r.date_of_birth ? dayMonthLong(r.date_of_birth) : "No birthday set"}</div>
                </div>
                {r.days !== null && (
                  <span className={`c-pill${r.days <= 7 ? " cream" : ""}`}>{r.days === 0 ? "Today" : inDays(r.days)}</span>
                )}
              </Link>
              <SaveButton meId={meId} userId={r.id} saved />
            </div>
          ))}
        </section>
      )}
      <div className="c-small" style={{ textAlign: "center" }}>We remind you before each saved birthday.</div>
    </>
  );
}
