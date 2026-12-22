import { redirect } from "next/navigation";
import { getMe } from "@/lib/data/me";
import AnnouncementPosts from "@/components/community/AnnouncementPosts";

/** Announcements: the Posts feed (screen 34), with the announcements room as its Chat tab. */
export default async function AnnouncementsPage() {
  const { supabase, community } = await getMe();
  if (!community) redirect("/community");
  const { data } = await supabase.from("community_channels").select("id")
    .eq("community_id", community.id).eq("type", "announcement").order("position").limit(1).maybeSingle();
  return <AnnouncementPosts communityName={community.name} chatHref={data ? `/community/room/${data.id}` : null} />;
}
