"use client";

import { useEffect, useRef, useState } from "react";
import * as LucideIcons from "lucide-react";
import { ExternalLink, Gift } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Product = {
  id: string;
  title: string;
  image_url: string | null;
  price_display: string | null;
  affiliate_url: string;
  source: string | null;
};

type Announcement = {
  id: string;
  title: string;
  description: string | null;
  icon_name: string;
  accent_color: string;
  action_label: string | null;
  action_url: string | null;
};

type Slide =
  | { kind: "product"; data: Product }
  | { kind: "announcement"; data: Announcement };

function DynIcon({ name, size, color }: { name: string; size: number; color: string }) {
  const Icon = (LucideIcons as Record<string, any>)[name];
  if (!Icon) return <Gift size={size} color={color} strokeWidth={1.8} />;
  return <Icon size={size} color={color} strokeWidth={1.8} />;
}

export default function PromoCarousel() {
  const supabase = createClient();
  const [slides, setSlides] = useState<Slide[]>([]);
  const [idx, setIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const touchStartX = useRef(0);
  const touchStartY = useRef(0);

  useEffect(() => {
    async function load() {
      const [{ data: prods }, { data: anns }] = await Promise.all([
        supabase.from("affiliate_products").select("id,title,image_url,price_display,affiliate_url,source").eq("is_active", true).order("display_order"),
        supabase.from("app_announcements").select("id,title,description,icon_name,accent_color,action_label,action_url").eq("is_active", true).order("display_order"),
      ]);
      const p: Slide[] = (prods || []).map(d => ({ kind: "product" as const, data: d as Product }));
      const a: Slide[] = (anns  || []).map(d => ({ kind: "announcement" as const, data: d as Announcement }));
      const merged: Slide[] = [];
      const max = Math.max(p.length, a.length);
      for (let i = 0; i < max; i++) {
        if (i < a.length) merged.push(a[i]);
        if (i < p.length) merged.push(p[i]);
      }
      setSlides(merged);
      setLoading(false);
    }
    load();
  }, []);

  function startTimer(slides: Slide[]) {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setIdx(i => (i + 1) % slides.length);
    }, 5000);
  }

  useEffect(() => {
    if (slides.length < 2) return;
    startTimer(slides);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [slides]);

  function goTo(next: number) {
    setIdx(next);
    if (slides.length >= 2) startTimer(slides);
  }

  function onTouchStart(e: React.TouchEvent) {
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
  }

  function onTouchEnd(e: React.TouchEvent) {
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    const dy = e.changedTouches[0].clientY - touchStartY.current;
    if (Math.abs(dx) <= 50 || Math.abs(dx) <= Math.abs(dy)) return;
    if (dx < 0) goTo((idx + 1) % slides.length);
    else goTo((idx - 1 + slides.length) % slides.length);
  }

  if (loading) {
    return <div style={{ height: 130, borderRadius: 16, marginBottom: 12 }} className="shimmer" />;
  }
  if (slides.length === 0) return null;

  const n = slides.length;

  return (
    <div style={{ marginBottom: 12 }}>
      <div
        style={{ height: 130, borderRadius: 16, overflow: "hidden", position: "relative" }}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        {/* Slide track */}
        <div style={{
          display: "flex",
          width: `${n * 100}%`,
          height: "100%",
          transform: `translateX(-${idx * (100 / n)}%)`,
          transition: "transform 0.4s ease",
        }}>
          {slides.map((slide, i) => (
            <div key={i} style={{ width: `${100 / n}%`, height: "100%", flexShrink: 0 }}>
              {slide.kind === "product" ? (
                <ProductSlide data={slide.data} />
              ) : (
                <AnnouncementSlide data={slide.data} />
              )}
            </div>
          ))}
        </div>

        {/* Dots */}
        {n > 1 && (
          <div style={{ position: "absolute", bottom: 8, left: 0, right: 0, display: "flex", justifyContent: "center", gap: 4, zIndex: 2 }}>
            {slides.map((_, i) => (
              <button
                key={i}
                onClick={() => goTo(i)}
                style={{
                  width: i === idx ? 16 : 6, height: 6, borderRadius: 99, border: "none", padding: 0, cursor: "pointer",
                  background: i === idx ? "#D4A820" : "rgba(255,255,255,0.35)",
                  transition: "all 0.25s",
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ProductSlide({ data }: { data: Product }) {
  const sourceName = data.source ? data.source.toUpperCase() : "STORE";
  return (
    <div
      onClick={() => window.open(data.affiliate_url, "_blank", "noopener,noreferrer")}
      style={{ display: "flex", height: "100%", background: "rgba(212,168,32,0.07)", border: "1px solid rgba(212,168,32,0.18)", borderRadius: 16, overflow: "hidden", cursor: "pointer" }}
    >
      {/* Left: image */}
      <div style={{ width: "40%", flexShrink: 0, background: "rgba(212,168,32,0.1)", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
        {data.image_url ? (
          <img src={data.image_url} alt={data.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        ) : (
          <Gift size={32} color="#D4A820" strokeWidth={1.5} />
        )}
      </div>

      {/* Right: info */}
      <div style={{ flex: 1, padding: "12px 14px", display: "flex", flexDirection: "column", justifyContent: "center", minWidth: 0 }}>
        <div style={{ fontSize: 9, fontWeight: 800, color: "var(--text-muted)", letterSpacing: "0.1em", marginBottom: 5 }}>
          SPONSORED · {sourceName}
        </div>
        <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", marginBottom: 4, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" as const }}>
          {data.title}
        </div>
        {data.price_display && (
          <div style={{ fontSize: 13, fontWeight: 700, color: "#D4A820", marginBottom: 6 }}>
            {data.price_display}
          </div>
        )}
        <div style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, color: "#D4A820", fontWeight: 700 }}>
          Shop Now <ExternalLink size={10} color="#D4A820" strokeWidth={2.5} />
        </div>
      </div>
    </div>
  );
}

function AnnouncementSlide({ data }: { data: Announcement }) {
  const accent = data.accent_color || "#D4A820";
  return (
    <div style={{
      display: "flex", height: "100%", alignItems: "center", gap: 14, padding: "0 18px",
      background: `${accent}18`,
      border: `1px solid ${accent}30`,
      borderRadius: 16, overflow: "hidden",
    }}>
      {/* Icon circle */}
      <div style={{ width: 44, height: 44, borderRadius: "50%", background: `${accent}22`, border: `1.5px solid ${accent}44`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        <DynIcon name={data.icon_name} size={20} color={accent} />
      </div>

      {/* Text */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", marginBottom: 3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {data.title}
        </div>
        {data.description && (
          <div style={{ fontSize: 11, color: "var(--text-secondary)", lineHeight: 1.45, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" as const, marginBottom: 4 }}>
            {data.description}
          </div>
        )}
        {data.action_label && data.action_url && (
          <a href={data.action_url} style={{ fontSize: 11, fontWeight: 700, color: accent, textDecoration: "none" }}>
            {data.action_label} →
          </a>
        )}
      </div>
    </div>
  );
}
