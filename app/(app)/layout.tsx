import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import BottomNav from "@/components/ui/BottomNav";
import SessionGuard from "@/components/auth/SessionGuard";
import ScrollState from "@/components/ui/ScrollState";

export const metadata = {
  title: "Celeray",
};

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createServerSupabaseClient();
  // Checked locally when the project uses JWT signing keys (no Auth round trip).
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect("/login");

  return (
    <div className="c-app">
      <SessionGuard />
      <ScrollState />
      {children}
      <BottomNav />
    </div>
  );
}
