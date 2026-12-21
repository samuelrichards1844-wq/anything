"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function RootPage() {
  const router = useRouter();

  useEffect(() => {
    async function route() {
      if (!localStorage.getItem("celeray_splash_seen")) {
        router.replace("/splash");
        return;
      }
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      router.replace(user ? "/dashboard" : "/login");
    }
    route();
  }, []);

  return <div style={{ minHeight: "100dvh", background: "#050D18" }} />;
}
