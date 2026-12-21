"use client";

import { useMemo, useState } from "react";
import { ChevronDown, Search } from "lucide-react";

export type Faq = { topic: string; q: string; a: string };

export default function HelpClient({ faqs, topics }: { faqs: Faq[]; topics: string[] }) {
  const [q, setQ] = useState("");
  const [topic, setTopic] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return faqs.filter(f => (!topic || f.topic === topic) && (!t || f.q.toLowerCase().includes(t) || f.a.toLowerCase().includes(t)));
  }, [faqs, q, topic]);

  return (
    <>
      <label className="c-search"><Search size={18} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search help articles" /></label>
      <div className="c-chips scroll">
        <button type="button" className="c-chip" aria-pressed={!topic} onClick={() => setTopic(null)}>All</button>
        {topics.map(t => <button key={t} type="button" className="c-chip" aria-pressed={topic === t} onClick={() => setTopic(t)}>{t}</button>)}
      </div>
      <section className="c-list">
        {shown.length === 0 && <div className="c-item c-small">No answers match. Ask us below.</div>}
        {shown.map(f => (
          <div key={f.q}>
            <button type="button" className="c-item" aria-expanded={open === f.q} onClick={() => setOpen(open === f.q ? null : f.q)}>
              <div className="c-grow"><div className="title" style={{ fontWeight: 600 }}>{f.q}</div><div className="sub">{f.topic}</div></div>
              <ChevronDown size={18} style={{ transform: open === f.q ? "rotate(180deg)" : undefined, transition: "transform .15s", flexShrink: 0 }} />
            </button>
            {open === f.q && <div className="c-small" style={{ padding: "0 14px 14px", fontSize: 14, color: "var(--c-text)" }}>{f.a}</div>}
          </div>
        ))}
      </section>
    </>
  );
}
