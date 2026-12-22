import Link from "next/link";
import { Bookmark } from "lucide-react";
import { getMe } from "@/lib/data/me";
import { Avatar, Empty, SubHeader } from "@/components/ui";
import { toneFor } from "@/lib/tone";
import { dayMonthLong, daysUntilBirthday, handle, inDays } from "@/lib/format";
import SaveButton from "../../community/celebrations/SaveButton";

type Row = { saved_user_id: string; profiles: { id: string; full_name: string | null; username: string | null; avatar_url: string | null; date_of_birth: string | null } | null };

export default async function SavedBirthdaysPage() {
  const { supabase, me } = await getMe();
  if (!me) return null;
  const { data } = await supabase.from("saved_birthdays")
    .select("saved_user_id, profiles!saved_user_id(id,full_name,username,avatar_url,date_of_birth)")
    .eq("user_id", me.id);
  const rows = ((data || []) as unknown as Row[])
    .filter(r => r.profiles)
    .map(r => ({ ...r.profiles!, days: daysUntilBirthday(r.profiles!.date_of_birth) }))
    .sort((a, b) => (a.days ?? 999) - (b.days ?? 999));

  return (
    <main className="c-screen no-nav">
      <SubHeader title="Saved birthdays" backHref="/profile" />
      <div className="c-small" style={{ marginTop: -6 }}>Only you can see this list. We remind you before each birthday.</div>
      {rows.length === 0 ? (
        <Empty icon={<Bookmark size={20} />} title="Nothing saved yet"
          body="Tap the bookmark next to a birthday in Celebrations to save it here."
          action={<Link href="/community/celebrations" className="c-btn">Open Celebrations</Link>} />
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
              <SaveButton meId={me.id} userId={r.id} saved />
            </div>
          ))}
        </section>
      )}
    </main>
  );
}
