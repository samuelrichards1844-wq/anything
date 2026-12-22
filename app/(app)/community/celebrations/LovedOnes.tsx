"use client";

// Saved birthdays (screen 17): add a loved one outside Celeray, change a reminder, remove one.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/components/ui";

export const RELATIONS = [
  { value: "parent", label: "Parent" }, { value: "sibling", label: "Sibling" }, { value: "partner", label: "Partner" },
  { value: "child", label: "Child" }, { value: "friend", label: "Friend" }, { value: "other", label: "Other" },
] as const;
export const REMINDERS = [
  { value: 0, label: "On the day" }, { value: 1, label: "1 day before" }, { value: 3, label: "3 days before" },
  { value: 7, label: "1 week before" }, { value: 14, label: "2 weeks before" },
] as const;

export function AddLovedOne({ meId }: { meId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState("");
  const [rel, setRel] = useState<string>("parent");
  const [date, setDate] = useState("");
  const [yearKnown, setYearKnown] = useState(true);
  const [remind, setRemind] = useState(3);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function save() {
    setErr("");
    if (!name.trim()) { setErr("Add their name."); return; }
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    if (!m) { setErr("Pick their birthday."); return; }
    setBusy(true);
    const { error } = await createClient().from("loved_ones").insert({
      user_id: meId, name: name.trim(), relationship: rel,
      birth_month: Number(m[2]), birth_day: Number(m[3]), birth_year: yearKnown ? Number(m[1]) : null, remind_days: remind,
    });
    setBusy(false);
    if (error) { setErr("Couldn't save it. Check the date and try again."); return; }
    setName(""); setDate("");
    toast.show("Birthday saved");
    router.refresh();
  }

  return (
    <section className="c-card">
      <div className="c-h3" style={{ marginBottom: 12 }}>Add a loved one</div>
      <div className="c-col" style={{ gap: 14 }}>
        <div className="c-field"><label htmlFor="lo-name">Name</label>
          <input id="lo-name" className="c-input" maxLength={60} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Grandma" /></div>
        <div className="c-field"><label>Relationship</label>
          <div className="c-row" style={{ gap: 8, flexWrap: "wrap" }}>
            {RELATIONS.map(r => (
              <button key={r.value} type="button" className="c-chip" aria-pressed={rel === r.value} onClick={() => setRel(r.value)}>{r.label}</button>
            ))}
          </div></div>
        <div className="c-grid2">
          <div className="c-field"><label htmlFor="lo-date">Birthday</label>
            <input id="lo-date" className="c-input" type="date" value={date} onChange={e => setDate(e.target.value)} /></div>
          <div className="c-field"><label htmlFor="lo-remind">Remind me</label>
            <select id="lo-remind" className="c-input" value={remind} onChange={e => setRemind(Number(e.target.value))}>
              {REMINDERS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select></div>
        </div>
        <label className="c-row" style={{ gap: 10, fontSize: 13.5 }}>
          <input type="checkbox" checked={!yearKnown} onChange={e => setYearKnown(!e.target.checked)} style={{ width: 18, height: 18, accentColor: "var(--c-green)" }} />
          I don&apos;t know the year (we won&apos;t show their age)
        </label>
        {err && <div className="c-hint err" role="alert">{err}</div>}
        <button type="button" className="c-btn block lg" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save birthday"}</button>
      </div>
      {toast.node}
    </section>
  );
}

/** Reminder picker and remove button on a saved row. */
export function SavedRowControls({ kind, id, meId, remind }: { kind: "loved" | "member"; id: string; meId: string; remind: number }) {
  const router = useRouter();
  const toast = useToast();
  const table = kind === "loved" ? "loved_ones" : "saved_birthdays";
  const match = kind === "loved" ? { id } : { user_id: meId, saved_user_id: id };
  return (
    <div className="c-row" style={{ gap: 6 }}>
      <select aria-label="Reminder" className="c-input" style={{ height: 34, padding: "0 8px", fontSize: 12.5, width: "auto" }} value={remind}
        onChange={async e => {
          const { error } = await createClient().from(table).update({ remind_days: Number(e.target.value) }).match(match);
          toast.show(error ? "Couldn't change the reminder" : "Reminder updated");
          router.refresh();
        }}>
        {REMINDERS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
      </select>
      {kind === "loved" && (
        <button type="button" className="c-icon-btn plain" aria-label="Remove"
          onClick={async () => {
            const { error } = await createClient().from("loved_ones").delete().eq("id", id);
            toast.show(error ? "Couldn't remove it" : "Removed");
            router.refresh();
          }}><Trash2 size={16} /></button>
      )}
      {toast.node}
    </div>
  );
}
