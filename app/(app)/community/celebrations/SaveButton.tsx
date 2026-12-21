"use client";

import { useState } from "react";
import { Bookmark } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

/** Bookmark a member's birthday into Saved birthdays. */
export default function SaveButton({ meId, userId, saved: initial }: { meId: string; userId: string; saved: boolean }) {
  const [saved, setSaved] = useState(initial);
  const [busy, setBusy] = useState(false);
  async function toggle(e: React.MouseEvent) {
    e.preventDefault(); e.stopPropagation();
    if (busy) return;
    setBusy(true);
    const sb = createClient();
    const { error } = saved
      ? await sb.from("saved_birthdays").delete().eq("user_id", meId).eq("saved_user_id", userId)
      : await sb.from("saved_birthdays").insert({ user_id: meId, saved_user_id: userId });
    if (!error) setSaved(v => !v);
    setBusy(false);
  }
  return (
    <button type="button" className="c-icon-btn" onClick={toggle} aria-pressed={saved}
      aria-label={saved ? "Remove from saved birthdays" : "Save birthday"}
      style={{ background: saved ? "var(--c-mint)" : "var(--c-bg)", color: "var(--c-green)" }}>
      <Bookmark size={18} fill={saved ? "currentColor" : "none"} />
    </button>
  );
}
