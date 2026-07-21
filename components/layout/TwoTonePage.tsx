"use client";

import { CSSProperties, ReactNode, RefObject, useContext, useEffect, useRef } from "react";
import { NavVisibilityContext } from "@/lib/context/NavVisibilityContext";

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
    --hero-pill-bg: #ffffff;
    --hero-pill-text: var(--text-muted);
    --hero-border: rgba(0,0,0,0.10);
    --hero-online-border: var(--bg-primary);
  }
  .two-tone-scroll::-webkit-scrollbar { width: 3px; }
  .two-tone-scroll::-webkit-scrollbar-track { background: transparent; }
  .two-tone-scroll::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.08); border-radius: 99px; }
  [data-theme="light"] .two-tone-scroll::-webkit-scrollbar-thumb { background: rgba(0,0,0,0.12); }
`;

interface TwoTonePageProps {
  hero: ReactNode;
  heroPaddingBottom?: number;
  fab?: ReactNode;
  children: ReactNode;
  scrollRef?: RefObject<HTMLDivElement | null>;
  cardStyle?: CSSProperties;
  heroPadding?: string;
  /** When set, the title appears in the top nav bar after the hero scrolls out of view */
  pageTitle?: string;
}

export default function TwoTonePage({
  hero,
  heroPaddingBottom = 56,
  fab,
  children,
  scrollRef,
  cardStyle,
  heroPadding,
  pageTitle,
}: TwoTonePageProps) {
  const { setNavTitle } = useContext(NavVisibilityContext);
  const containerRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLDivElement>(null);

  function assignRef(el: HTMLDivElement | null) {
    (containerRef as { current: HTMLDivElement | null }).current = el;
    if (scrollRef) (scrollRef as { current: HTMLDivElement | null }).current = el;
  }

  useEffect(() => {
    if (!pageTitle || !heroRef.current || !containerRef.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => { setNavTitle(entry.isIntersecting ? "" : pageTitle); },
      { root: containerRef.current, threshold: 0 }
    );
    observer.observe(heroRef.current);
    return () => {
      observer.disconnect();
      setNavTitle("");
    };
  }, [pageTitle, setNavTitle]);

  return (
    <div
      ref={assignRef}
      className="two-tone-scroll"
      style={{
        height: "calc(var(--visual-viewport-height, 100dvh) - 60px - var(--viewport-offset-top, 0px))",
        marginTop: "var(--viewport-offset-top, 0px)",
        overflowY: "auto",
        overflowX: "hidden",
        overscrollBehavior: "contain",
        background: "var(--hero-bg, #050D18)",
      }}
    >
      <style>{HERO_CSS}</style>

      {/* ── Dark hero ── */}
      <div
        ref={heroRef}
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
