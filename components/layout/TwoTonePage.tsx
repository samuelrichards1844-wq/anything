"use client";

import { CSSProperties, ReactNode, RefObject } from "react";

export const HERO_CSS = `
  :root {
    --hero-bg: #050D18;
    --hero-text: #ffffff;
    --hero-muted: rgba(255,255,255,0.45);
    --hero-faint: rgba(255,255,255,0.22);
    --hero-pill-bg: rgba(255,255,255,0.07);
    --hero-pill-text: rgba(255,255,255,0.55);
    --hero-border: rgba(255,255,255,0.09);
    --hero-online-border: #050D18;
  }
  [data-theme="light"] {
    --hero-bg: var(--bg-primary);
    --hero-text: var(--text-primary);
    --hero-muted: var(--text-muted);
    --hero-faint: var(--text-disabled);
    --hero-pill-bg: rgba(0,0,0,0.06);
    --hero-pill-text: var(--text-muted);
    --hero-border: rgba(0,0,0,0.08);
    --hero-online-border: var(--bg-primary);
  }
  .two-tone-scroll::-webkit-scrollbar { width: 3px; }
  .two-tone-scroll::-webkit-scrollbar-track { background: transparent; }
  .two-tone-scroll::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.08); border-radius: 99px; }
  [data-theme="light"] .two-tone-scroll::-webkit-scrollbar-thumb { background: rgba(0,0,0,0.12); }
`;

interface TwoTonePageProps {
  /** Content rendered in the dark hero block */
  hero: ReactNode;
  /** Bottom padding on the hero (default 56) */
  heroPaddingBottom?: number;
  /** Optional strip of buttons that straddle the hero/card seam */
  fab?: ReactNode;
  /** Card surface content */
  children: ReactNode;
  /** Forwarded ref for the outer scroll container */
  scrollRef?: RefObject<HTMLDivElement>;
  /** Extra styles on the card surface */
  cardStyle?: CSSProperties;
  /** Override hero padding (default "22px 20px {heroPaddingBottom}px") */
  heroPadding?: string;
}

export default function TwoTonePage({
  hero,
  heroPaddingBottom = 56,
  fab,
  children,
  scrollRef,
  cardStyle,
  heroPadding,
}: TwoTonePageProps) {
  return (
    <div
      ref={scrollRef}
      className="two-tone-scroll"
      style={{
        height: "calc(var(--visual-viewport-height, 100dvh) - 60px)",
        overflowY: "auto",
        overflowX: "hidden",
        overscrollBehavior: "contain",
        background: "var(--hero-bg, #050D18)",
        transform: "translateY(var(--viewport-offset-top, 0px))",
      }}
    >
      <style>{HERO_CSS}</style>

      {/* ── Dark hero ── */}
      <div
        style={{
          background: "var(--hero-bg)",
          padding: heroPadding ?? `22px 20px ${heroPaddingBottom}px`,
        }}
      >
        {hero}
      </div>

      {/* ── Optional seam FABs ── */}
      {fab && (
        <div
          style={{
            position: "relative",
            zIndex: 10,
            margin: "0 20px",
            marginTop: "-52px",
            display: "flex",
            gap: 10,
            alignItems: "flex-end",
          }}
        >
          {fab}
        </div>
      )}

      {/* ── Card surface ── */}
      <div
        style={{
          background: "var(--bg-secondary)",
          borderRadius: "24px 24px 0 0",
          marginTop: -16,
          paddingTop: fab ? 28 : 24,
          paddingBottom: 100,
          minHeight: "55vh",
          ...cardStyle,
        }}
      >
        {children}
      </div>
    </div>
  );
}
