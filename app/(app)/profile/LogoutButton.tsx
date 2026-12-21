"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { invalidateProfileCache } from "@/lib/profile-cache";

export default function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function logout() {
    setBusy(true);
    await createClient().auth.signOut();
    invalidateProfileCache();
    router.replace("/login");
  }
  return (
    <button type="button" className="c-btn block outline" onClick={logout} disabled={busy}
      style={{ color: "var(--c-red)" }}>
      <LogOut size={18} /> {busy ? "Logging out…" : "Log out"}
    </button>
  );
}
