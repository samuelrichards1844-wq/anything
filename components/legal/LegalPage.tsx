import { SubHeader } from "@/components/ui";

export default function LegalPage({ title, updated, sections }: {
  title: string; updated: string; sections: { title: string; body: string }[];
}) {
  return (
    <div className="c-app">
      <main className="c-screen no-nav" style={{ maxWidth: 680 }}>
        <SubHeader title={title} subtitle={`Last updated: ${updated}`} />
        <section className="c-card c-col" style={{ gap: 18 }}>
          {sections.map(s => (
            <div key={s.title}>
              <h2 className="c-h3" style={{ marginBottom: 6 }}>{s.title}</h2>
              <p className="c-small" style={{ fontSize: 14, lineHeight: 1.65, color: "var(--c-text)", margin: 0 }}>{s.body}</p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
