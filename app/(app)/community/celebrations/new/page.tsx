import { redirect } from "next/navigation";
import { getMe } from "@/lib/data/me";
import { SubHeader } from "@/components/ui";
import { NewCelebrationForm, type CelebrationType } from "@/components/community/CelebrationTypes";

/** New celebration (screen 33): admins and moderators add a celebration tab. */
export default async function NewCelebrationPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const { edit } = await searchParams;
  const { supabase, me, community } = await getMe();
  if (!me || !community) redirect("/community/celebrations");
  const { data } = await supabase.rpc("celebration_types_mine");
  const d = data as { staff?: boolean; members?: number; types?: CelebrationType[] } | null;
  if (!d?.staff) redirect("/community/celebrations");
  const current = edit ? (d.types || []).find(x => x.kind === edit) : undefined;
  return (
    <main className="c-screen no-nav">
      <SubHeader title={current ? "Celebration settings" : "New celebration"} backHref="/community/celebrations"
        action={<span className="c-pill" style={{ fontSize: 12 }}>Admin</span>} />
      <NewCelebrationForm communityName={community.name} members={Number(d.members || 0)} existing={(d.types || []).map(t => t.kind)} current={current} />
    </main>
  );
}
