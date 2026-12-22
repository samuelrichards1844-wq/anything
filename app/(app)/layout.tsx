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
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  return (
    <div className="c-app">
      <SessionGuard />
      <ScrollState />
      {children}
      <BottomNav />
    </div>
  );
}
