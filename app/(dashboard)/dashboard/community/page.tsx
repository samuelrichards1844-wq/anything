import { createServerSupabaseClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import CommunityPageClient from "./CommunityPageClient";

export default async function CommunityPage() {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const { data: prof } = await supabase
    .from("profiles")
    .select("id,full_name,username,role,tier,is_verified,engagement_score,community_id,date_of_birth,avatar_url")
    .eq("id", user.id)
    .single();

  if (!prof?.community_id) {
    return <CommunityPageClient userId={user.id} initialData={null} />;
  }

  const cid = prof.community_id;

  const [commRes, chansRes, memsRes, actRes] = await Promise.all([
    supabase.from("sub_communities").select("name,member_count").eq("id", cid).single(),
    supabase.from("community_channels").select("*").eq("community_id", cid).order("position"),
    supabase
      .from("profiles")
      .select("id,full_name,username,role,tier,is_verified,engagement_score,account_health,date_of_birth,avatar_url")
      .eq("community_id", cid)
      .order("engagement_score", { ascending: false }),
    supabase
      .from("community_messages")
      .select("id,user_id,author_name,author_role,channel,content,cely_earned,created_at")
      .eq("community_id", cid)
      .order("created_at", { ascending: false })
      .limit(15),
  ]);

  const memberIds = ((memsRes.data || []) as { id: string }[]).map(m => m.id);
  const contribActData = memberIds.length > 0
    ? (await supabase
        .from("transactions")
        .select("id,type,amount,description,created_at,user_id,recipient_id")
        .in("type", ["contribution", "birthday_payout_unlocked"])
        .in("user_id", memberIds)
        .order("created_at", { ascending: false })
        .limit(20)).data
    : [];

  return (
    <CommunityPageClient
      userId={user.id}
      initialData={{
        prof,
        comm: commRes.data,
        channels: chansRes.data || [],
        members: memsRes.data || [],
        messages: actRes.data || [],
        contribActivity: contribActData || [],
        communityId: cid,
      }}
    />
  );
}
