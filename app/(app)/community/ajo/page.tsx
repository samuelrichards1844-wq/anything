import Link from "next/link";
import { CalendarCheck, RefreshCw, ShieldCheck, Users } from "lucide-react";
import { SubHeader } from "@/components/ui";

export default function AjoPage() {
  const points = [
    { icon: <Users size={18} />, title: "Save with people you know", body: "Your admins open a group; members join a slot." },
    { icon: <CalendarCheck size={18} />, title: "Everyone sees the payout order", body: "Set before the first contribution and never changed quietly." },
    { icon: <ShieldCheck size={18} />, title: "Auto-debit and late-fee rules", body: "Contributions come from your wallet on the due date." },
  ];
  return (
    <main className="c-screen">
      <SubHeader title="# Ajo" backHref="/community" />
      <section className="c-card green">
        <span className="c-icon-tile" style={{ background: "rgba(255,255,255,.15)", color: "#fff" }}><RefreshCw size={20} /></span>
        <div className="c-h2" style={{ color: "#fff", marginTop: 12 }}>Ajo groups are coming to Celeray</div>
        <div className="c-small" style={{ marginTop: 4 }}>
          Rotating savings with your community, with the payout order in the open. We&apos;re finishing the wallet and partner bank that hold the money safely.
        </div>
      </section>
      <section className="c-list">
        {points.map(p => (
          <div key={p.title} className="c-item" style={{ alignItems: "flex-start" }}>
            <span className="c-icon-tile">{p.icon}</span>
            <div className="c-grow"><div className="title">{p.title}</div><div className="sub">{p.body}</div></div>
          </div>
        ))}
      </section>
      <div className="c-small" style={{ textAlign: "center" }}>
        Until then, your birthday contributions work like an ajo: you give on each birthday and receive on yours.
      </div>
      <Link href="/community/contributions" className="c-btn block outline">See your contributions</Link>
    </main>
  );
}
