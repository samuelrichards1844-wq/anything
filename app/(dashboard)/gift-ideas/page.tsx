"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { ExternalLink, Gift, Users } from "lucide-react";
import TwoTonePage from "@/components/layout/TwoTonePage";

type AffiliateProduct = {
  id: string;
  title: string;
  description: string | null;
  image_url: string | null;
  price_display: string | null;
  affiliate_url: string;
  source: string | null;
  category: string | null;
  display_order: number;
};

export default function GiftIdeasPage() {
  const supabase = createClient();
  const [products, setProducts] = useState<AffiliateProduct[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from("affiliate_products")
        .select("*")
        .eq("is_active", true)
        .order("display_order", { ascending: true });
      if (data) setProducts(data as AffiliateProduct[]);
      setLoading(false);
    }
    load();
  }, []);

  return (
    <TwoTonePage
      heroPaddingBottom={32}
      hero={
        <>
          <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: "clamp(20px,4vw,28px)", color: "var(--hero-text)", marginBottom: 6 }}>
            Gift <span style={{ color: "#F0C93A" }}>Ideas</span>
          </div>
          <div style={{ fontSize: 13, color: "var(--hero-muted)" }}>
            Ideas for spending your birthday payout or gifting a friend
          </div>
        </>
      }
    >
      <div style={{ padding: "0 18px", color: "var(--text-primary)" }}>

        {/* SECTION 1: From Your Community */}
        <div style={{ marginBottom: 28 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 14 }}>
            From Your Community
          </div>
          <div style={{
            background: "var(--bg-card)",
            border: "1px dashed var(--border-default)",
            borderRadius: 16, padding: "24px",
            textAlign: "center",
          }}>
            <Users size={28} color="var(--icon-faint)" strokeWidth={1.5} style={{ marginBottom: 10 }} />
            <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)", marginBottom: 6 }}>
              Community marketplace coming soon
            </div>
            <div style={{ fontSize: 11, color: "var(--text-muted)", lineHeight: 1.6 }}>
              Local sellers in your community will appear here
            </div>
          </div>
        </div>

        {/* SECTION 2: More Ideas */}
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 14 }}>
            More Ideas
          </div>

          {loading ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {/* Skeleton: placeholder dashed block */}
              <div style={{ height: 80, borderRadius: 14, border: "1px dashed var(--border-default)" }} className="shimmer" />
              {/* Skeleton: 3 product rows */}
              {[...Array(3)].map((_, i) => (
                <div key={i} style={{ display: "flex", gap: 12, padding: 12, background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 14 }}>
                  <div style={{ width: 64, height: 64, borderRadius: 10, flexShrink: 0 }} className="shimmer" />
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8, justifyContent: "center" }}>
                    <div style={{ width: "60%", height: 14, borderRadius: 6 }} className="shimmer" />
                    <div style={{ width: "30%", height: 12, borderRadius: 6 }} className="shimmer" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {products.map(p => (
                <div
                  key={p.id}
                  onClick={() => window.open(p.affiliate_url, "_blank", "noopener,noreferrer")}
                  style={{
                    display: "flex", gap: 12, padding: 12,
                    background: "var(--bg-card)",
                    border: "1px solid var(--border-default)",
                    borderRadius: 14, cursor: "pointer",
                    transition: "border-color 0.18s",
                    alignItems: "center",
                  }}
                  onMouseOver={e => { e.currentTarget.style.borderColor = "rgba(212,168,32,0.3)"; }}
                  onMouseOut={e => { e.currentTarget.style.borderColor = "var(--border-default)"; }}
                >
                  {/* Image or placeholder */}
                  <div style={{ width: 64, height: 64, borderRadius: 10, flexShrink: 0, overflow: "hidden", background: "rgba(212,168,32,0.08)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    {p.image_url ? (
                      <img src={p.image_url} alt={p.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    ) : (
                      <Gift size={24} color="#D4A820" strokeWidth={1.5} />
                    )}
                  </div>

                  {/* Content */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)", marginBottom: 3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {p.title}
                    </div>
                    {p.price_display && (
                      <div style={{ fontSize: 13, fontWeight: 700, color: "#D4A820", marginBottom: 4 }}>
                        {p.price_display}
                      </div>
                    )}
                    {p.source && (
                      <div style={{ display: "inline-block", fontSize: 10, color: "var(--text-muted)", padding: "2px 8px", background: "var(--bg-input)", borderRadius: 99, border: "1px solid var(--border-subtle)" }}>
                        {p.source.charAt(0).toUpperCase() + p.source.slice(1)}
                      </div>
                    )}
                  </div>

                  {/* External link icon */}
                  <ExternalLink size={16} color="var(--icon-muted)" strokeWidth={1.8} style={{ flexShrink: 0 }} />
                </div>
              ))}

              {products.length === 0 && (
                <div style={{ textAlign: "center", padding: "40px 20px", color: "var(--text-muted)", fontSize: 14 }}>
                  No products yet — check back soon.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </TwoTonePage>
  );
}
