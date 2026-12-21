"use client";

import Link from "next/link";
import { useRef, useState } from "react";

export type Promo = { kind: "green" | "cream"; eyebrow: string; title: string; href: string };

/** Swipeable promo cards with a page indicator, as on the 2.0 Home screen. */
export default function PromoCarousel({ promos }: { promos: Promo[] }) {
  const [i, setI] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  return (
    <div>
      <div ref={ref}
        onScroll={e => {
          const el = e.currentTarget;
          setI(Math.round(el.scrollLeft / el.clientWidth));
        }}
        style={{ display: "flex", overflowX: "auto", scrollSnapType: "x mandatory", gap: 12, scrollbarWidth: "none" }}>
        {promos.map((p, n) => (
          <Link key={n} href={p.href} className={`c-card ${p.kind}`}
            style={{ flex: "0 0 100%", scrollSnapAlign: "start", minHeight: 170, display: "flex", flexDirection: "column" }}>
            <div className="c-spread">
              <span style={{ fontSize: 16, opacity: 0.9 }}>{p.eyebrow}</span>
              <span style={{ fontSize: 15, opacity: 0.9 }}>{n + 1}/{promos.length}</span>
            </div>
            <div className="c-h2" style={{ marginTop: 10, fontSize: 24, lineHeight: 1.25 }}>{p.title}</div>
            <div style={{ display: "flex", gap: 6, marginTop: "auto", paddingTop: 16 }}>
              {promos.map((_, d) => (
                <span key={d} style={{
                  width: d === i ? 22 : 7, height: 7, borderRadius: 4,
                  background: d === i ? "#fff" : "rgba(255,255,255,.45)", transition: "width .2s",
                }} />
              ))}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
