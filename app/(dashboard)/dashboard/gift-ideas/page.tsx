"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { ExternalLink, Gift, Heart, Users } from "lucide-react";
import Link from "next/link";
import TwoTonePage from "@/components/layout/TwoTonePage";

type AffiliateProduct = {
  id: string;
  title: string;
  description: string | null;
  image_url: string | null;
  price_display: string | null;
  price_estimate: number | null;
  affiliate_url: string;
  source: string | null;
  category: string | null;
  display_order: number;
};

type Toast = { msg: string; kind: "success" | "error" };

export default function GiftIdeasPage() {
  const supabase = createClient();

  const [tab, setTab]               = useState<"browse" | "wishlist">("browse");
  const [products, setProducts]     = useState<AffiliateProduct[]>([]);
  const [wishlistIds, setWishlistIds] = useState<Set<string>>(new Set());
  const [wishlistProducts, setWishlistProducts] = useState<AffiliateProduct[]>([]);
  const [loading, setLoading]       = useState(true);
  const [myId, setMyId]             = useState<string | null>(null);
  const [hasAddress, setHasAddress] = useState(false);
  const [toast, setToast]           = useState<Toast | null>(null);
  const [toggling, setToggling]     = useState<Set<string>>(new Set());

  function showToast(msg: string, kind: "success" | "error" = "success") {
    setToast({ msg, kind });
    setTimeout(() => setToast(null), 3500);
  }

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      const userId = user?.id ?? null;
      setMyId(userId);

      const [{ data: prods }, addrResult, wishResult] = await Promise.all([
        supabase
          .from("affiliate_products")
          .select("*")
          .eq("is_active", true)
          .order("display_order", { ascending: true }),
        userId
          ? supabase.from("profiles").select("shipping_address").eq("id", userId).single()
          : Promise.resolve({ data: null }),
        userId
          ? supabase
              .from("wishlist_items")
              .select("product_id, affiliate_products(*)")
              .eq("user_id", userId)
          : Promise.resolve({ data: [] }),
      ]);

      if (prods) setProducts(prods as AffiliateProduct[]);

      if ((addrResult as any).data?.shipping_address) setHasAddress(true);

      const wishData = (wishResult as any).data ?? [];
      if (wishData.length > 0) {
        const ids = new Set<string>(wishData.map((w: any) => w.product_id as string));
        setWishlistIds(ids);
        const wProds = wishData
          .map((w: any) => w.affiliate_products)
          .filter(Boolean) as AffiliateProduct[];
        setWishlistProducts(wProds);
      }

      setLoading(false);
    }
    load();
  }, []);

  async function toggleWishlist(product: AffiliateProduct) {
    if (!myId) return;

    if (!hasAddress) {
      showToast("Add a delivery address first so this can be sent to you", "error");
      return;
    }

    if (toggling.has(product.id)) return;
    setToggling(prev => new Set([...prev, product.id]));

    const isInWishlist = wishlistIds.has(product.id);

    if (isInWishlist) {
      const { error } = await supabase
        .from("wishlist_items")
        .delete()
        .eq("user_id", myId)
        .eq("product_id", product.id);
      if (!error) {
        setWishlistIds(prev => { const n = new Set(prev); n.delete(product.id); return n; });
        setWishlistProducts(prev => prev.filter(p => p.id !== product.id));
        showToast("Removed from wishlist");
      }
    } else {
      if (wishlistIds.size >= 5) {
        showToast("Your wishlist is full (5 items). Remove something to add more.", "error");
        setToggling(prev => { const n = new Set(prev); n.delete(product.id); return n; });
        return;
      }
      const { error } = await supabase
        .from("wishlist_items")
        .insert({ user_id: myId, product_id: product.id });
      if (!error) {
        setWishlistIds(prev => new Set([...prev, product.id]));
        setWishlistProducts(prev => [product, ...prev]);
        showToast("Added to wishlist");
      }
    }

    setToggling(prev => { const n = new Set(prev); n.delete(product.id); return n; });
  }

  const TABS: Array<{ id: "browse" | "wishlist"; label: string }> = [
    { id: "browse",   label: "Browse" },
    { id: "wishlist", label: `My Wishlist${wishlistIds.size > 0 ? ` (${wishlistIds.size})` : ""}` },
  ];

  return (
    <TwoTonePage
      heroPaddingBottom={32}
      pageTitle="Gift Ideas"
      hero={
        <>
          <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: "clamp(20px,4vw,28px)", color: "var(--hero-text)", marginBottom: 6 }}>
            Gift <span style={{ color: "#F0C93A" }}>Ideas</span>
          </div>
          <div style={{ fontSize: 13, color: "var(--hero-muted)" }}>
            Ideas for spending your birthday payout or gifting a friend
          </div>
        </>
      }
    >
      <div style={{ padding: "0 18px", color: "var(--text-primary)" }}>

        {/* Toast */}
        {toast && (
          <div style={{
            marginBottom: 16, padding: "13px 16px", borderRadius: 10, fontSize: 13,
            background: toast.kind === "success" ? "rgba(34,197,94,0.1)" : "rgba(239,68,68,0.1)",
            border: `1px solid ${toast.kind === "success" ? "rgba(34,197,94,0.25)" : "rgba(239,68,68,0.25)"}`,
            color: toast.kind === "success" ? "#86EFAC" : "#FCA5A5",
            display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap",
          }}>
            <span>{toast.kind === "success" ? "✅" : "⚠️"} {toast.msg}</span>
            {!hasAddress && toast.kind === "error" && toast.msg.includes("delivery address") && (
              <Link href="/dashboard/profile" style={{ color: "#FCA5A5", fontWeight: 700 }}>
                Add address →
              </Link>
            )}
          </div>
        )}

        {/* Tabs */}
        <div style={{ display: "flex", gap: 2, marginBottom: 24, background: "var(--bg-card)", padding: 4, borderRadius: 14 }}>
          {TABS.map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              style={{
                flex: 1, padding: "9px 18px", borderRadius: 10, border: "none", cursor: "pointer",
                fontFamily: "system-ui, -apple-system, sans-serif", fontSize: 13, fontWeight: 600, transition: "all 0.2s",
                background: tab === t.id ? "rgba(212,168,32,0.12)" : "transparent",
                color: tab === t.id ? "#F0C93A" : "var(--text-muted)",
                outline: tab === t.id ? "1px solid rgba(212,168,32,0.2)" : "1px solid transparent",
                display: "flex", alignItems: "center", justifyContent: "center", gap: 7,
                whiteSpace: "nowrap" as const,
              }}
            >
              {t.id === "wishlist" && (
                <Heart size={13} fill={tab === "wishlist" ? "#F0C93A" : "none"} color={tab === "wishlist" ? "#F0C93A" : "var(--text-muted)"} strokeWidth={2} />
              )}
              {t.label}
            </button>
          ))}
        </div>

        {/* ── BROWSE TAB ── */}
        {tab === "browse" && (
          <>
            <div style={{ marginBottom: 28 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 14 }}>
                From Your Community
              </div>
              <div style={{ background: "var(--bg-card)", border: "1px dashed var(--border-default)", borderRadius: 16, padding: "24px", textAlign: "center" }}>
                <Users size={28} color="var(--icon-faint)" strokeWidth={1.5} style={{ marginBottom: 10 }} />
                <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)", marginBottom: 6 }}>
                  Community marketplace coming soon
                </div>
                <div style={{ fontSize: 11, color: "var(--text-muted)", lineHeight: 1.6 }}>
                  Local sellers in your community will appear here
                </div>
              </div>
            </div>

            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-label)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 14 }}>
                More Ideas
              </div>

              {loading ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {[...Array(4)].map((_, i) => (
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
                    <ProductCard
                      key={p.id}
                      product={p}
                      inWishlist={wishlistIds.has(p.id)}
                      toggling={toggling.has(p.id)}
                      onToggle={() => toggleWishlist(p)}
                    />
                  ))}
                  {products.length === 0 && (
                    <div style={{ textAlign: "center", padding: "40px 20px", color: "var(--text-muted)", fontSize: 14 }}>
                      No products yet — check back soon.
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}

        {/* ── MY WISHLIST TAB ── */}
        {tab === "wishlist" && (
          <div>
            {wishlistProducts.length === 0 ? (
              <div style={{ textAlign: "center", padding: "60px 20px" }}>
                <div style={{ fontSize: 48, marginBottom: 12 }}>💝</div>
                <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 20, color: "var(--text-primary)", marginBottom: 8 }}>
                  Your wishlist is empty
                </div>
                <div style={{ fontSize: 14, color: "var(--text-muted)", lineHeight: 1.7, marginBottom: 20 }}>
                  Add items from Browse
                </div>
                <button
                  onClick={() => setTab("browse")}
                  style={{ padding: "11px 24px", borderRadius: 12, border: "none", background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 14, cursor: "pointer" }}
                >
                  Browse gifts →
                </button>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {wishlistProducts.map(p => (
                  <ProductCard
                    key={p.id}
                    product={p}
                    inWishlist
                    toggling={toggling.has(p.id)}
                    onToggle={() => toggleWishlist(p)}
                  />
                ))}
              </div>
            )}
          </div>
        )}

      </div>
    </TwoTonePage>
  );
}

function ProductCard({
  product, inWishlist, toggling, onToggle,
}: {
  product: AffiliateProduct;
  inWishlist: boolean;
  toggling: boolean;
  onToggle: () => void;
}) {
  const [imgError, setImgError] = useState(false);

  return (
    <div
      style={{
        display: "flex", gap: 12, padding: 12,
        background: "var(--bg-card)",
        border: "1px solid var(--border-default)",
        borderRadius: 14,
        transition: "border-color 0.18s",
        alignItems: "center",
      }}
      onMouseOver={e => { e.currentTarget.style.borderColor = "rgba(212,168,32,0.3)"; }}
      onMouseOut={e => { e.currentTarget.style.borderColor = "var(--border-default)"; }}
    >
      <div
        style={{ width: 64, height: 64, borderRadius: 10, flexShrink: 0, overflow: "hidden", background: "rgba(212,168,32,0.08)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
        onClick={() => window.open(product.affiliate_url, "_blank", "noopener,noreferrer")}
      >
        {product.image_url && !imgError ? (
          <img src={product.image_url} alt={product.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} onError={() => setImgError(true)} />
        ) : (
          <Gift size={24} color="#D4A820" strokeWidth={1.5} />
        )}
      </div>

      <div
        style={{ flex: 1, minWidth: 0, cursor: "pointer" }}
        onClick={() => window.open(product.affiliate_url, "_blank", "noopener,noreferrer")}
      >
        <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)", marginBottom: 3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {product.title}
        </div>
        {product.price_display && (
          <div style={{ fontSize: 13, fontWeight: 700, color: "#D4A820", marginBottom: 4 }}>
            {product.price_display}
          </div>
        )}
        {product.source && (
          <div style={{ display: "inline-block", fontSize: 10, color: "var(--text-muted)", padding: "2px 8px", background: "var(--bg-input)", borderRadius: 99, border: "1px solid var(--border-subtle)" }}>
            {product.source.charAt(0).toUpperCase() + product.source.slice(1)}
          </div>
        )}
      </div>

      {/* Heart toggle */}
      <button
        onClick={onToggle}
        disabled={toggling}
        style={{
          background: "none", border: "none", cursor: toggling ? "not-allowed" : "pointer",
          padding: 6, flexShrink: 0, display: "flex", alignItems: "center",
          opacity: toggling ? 0.5 : 1, transition: "opacity 0.2s",
        }}
        aria-label={inWishlist ? "Remove from wishlist" : "Add to wishlist"}
      >
        <Heart
          size={18}
          fill={inWishlist ? "#EC4899" : "none"}
          color={inWishlist ? "#EC4899" : "var(--icon-muted)"}
          strokeWidth={2}
        />
      </button>

      <div
        style={{ flexShrink: 0, cursor: "pointer" }}
        onClick={() => window.open(product.affiliate_url, "_blank", "noopener,noreferrer")}
      >
        <ExternalLink size={16} color="var(--icon-muted)" strokeWidth={1.8} />
      </div>
    </div>
  );
}
