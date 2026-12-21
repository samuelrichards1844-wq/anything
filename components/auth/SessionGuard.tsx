"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { isSessionOpen } from "@/lib/session";

/** Signs out a session carried over from a closed app (see lib/session.ts). */
export default function SessionGuard() {
  const router = useRouter();
  useEffect(() => {
    if (isSessionOpen()) return;
    createClient().auth.signOut().finally(() => router.replace("/login"));
  }, [router]);
  return null;
}
