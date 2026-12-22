import Link from "next/link";
import { SubHeader } from "@/components/ui";
import { MORE_GROUPS as GROUPS } from "@/components/home/actions";


export default function MorePage() {
  return (
    <main className="c-screen no-nav">
      <SubHeader title="More" backHref="/home" />
      {GROUPS.map(g => (
        <section key={g.label} className="c-col" style={{ gap: 8 }}>
          <div className="c-section-label">{g.label}</div>
          <div className="c-card c-grid3" style={{ gap: 6 }}>
            {g.items.map(({ href, label, Icon }) => (
              <Link key={href + label} href={href} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, padding: "10px 4px" }}>
                <span className="c-icon-tile"><Icon size={19} /></span>
                <span style={{ fontSize: 12.5, fontWeight: 500 }}>{label}</span>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
