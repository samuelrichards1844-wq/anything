import { getMe } from "@/lib/data/me";
import { SubHeader } from "@/components/ui";
import InviteActions from "./InviteActions";

export default async function InvitePage() {
  const { supabase, me, community } = await getMe();
  if (!me) return null;
  const { data: c } = community
    ? await supabase.from("sub_communities").select("community_code").eq("id", community.id).maybeSingle()
    : { data: null };
  const code = (c?.community_code as string | undefined) ?? null;
  const steps = [
    "Share your invite link or your community's code.",
    "Your friend signs up and enters the code to join your community.",
    "Their birthday joins your Celebrations, and yours joins theirs.",
  ];
  return (
    <main className="c-screen no-nav">
      <SubHeader title="Invite and earn" backHref="/profile" />
      <section className="c-card green">
        <div className="c-h2" style={{ color: "#fff" }}>Bring your people onto Celeray</div>
        <div className="c-small" style={{ marginTop: 4 }}>
          The more of your street, church or school is here, the bigger every birthday gets.
        </div>
        <InviteActions code={code} communityName={community?.name ?? null} />
      </section>
      <div className="c-section-label">How it works</div>
      <section className="c-list">
        {steps.map((s, i) => (
          <div key={s} className="c-item">
            <span className="c-icon-tile" style={{ fontWeight: 700 }}>{i + 1}</span>
            <div className="c-grow c-small" style={{ color: "var(--c-text)", fontSize: 14 }}>{s}</div>
          </div>
        ))}
      </section>
      <div className="c-small" style={{ textAlign: "center" }}>Invite rewards in points are coming soon.</div>
    </main>
  );
}
