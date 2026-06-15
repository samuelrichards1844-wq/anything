"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Cake, Gift, Heart, X } from "lucide-react";
import TwoTonePage from "@/components/layout/TwoTonePage";
import { useScrollLock } from "@/lib/scroll/useScrollLock";

type WishlistItem = {
  product_id: string;
  affiliate_products: {
    id: string;
    title: string;
    image_url: string | null;
    price_estimate: number | null;
  };
};

type RecipientProfile = {
  id: string;
  full_name: string;
  date_of_birth?: string;
};

function fmt(n: number) {
  return n.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function daysUntilBirthday(dob: string): number {
  const now     = new Date();
  const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const b       = new Date(dob);
  const next    = new Date(todayMid.getFullYear(), b.getMonth(), b.getDate());
  if (next < todayMid) next.setFullYear(next.getFullYear() + 1);
  return Math.round((next.getTime() - todayMid.getTime()) / 86400000);
}

function isBirthdaySoon(dob?: string): boolean {
  if (!dob) return false;
  const d = daysUntilBirthday(dob);
  return d <= 30;
}

export default function WishlistPage() {
  const params    = useParams<{ userId: string }>();
  const userId    = params.userId;
  const supabase  = createClient();

  const [recipient, setRecipient]     = useState<RecipientProfile | null>(null);
  const [items, setItems]             = useState<WishlistItem[]>([]);
  const [loading, setLoading]         = useState(true);
  const [myWallet, setMyWallet]       = useState(0);
  const [myId, setMyId]               = useState<string | null>(null);

  // Gift modal
  const [giftItem, setGiftItem]       = useState<WishlistItem["affiliate_products"] | null>(null);
  const [giftMessage, setGiftMessage] = useState("");
  const [paying, setPaying]           = useState(false);
  const [payError, setPayError]       = useState("");
  const [paySuccess, setPaySuccess]   = useState(false);

  useScrollLock(!!giftItem);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      setMyId(user?.id ?? null);

      const [{ data: prof }, walletResult, { data: wishData }] = await Promise.all([
        supabase
          .from("profiles")
          .select("id, full_name, date_of_birth")
          .eq("id", userId)
          .single(),
        user
          ? supabase.from("profiles").select("wallet_balance").eq("id", user.id).single()
          : Promise.resolve({ data: null }),
        supabase
          .from("wishlist_items")
          .select("product_id, affiliate_products(id, title, image_url, price_estimate)")
          .eq("user_id", userId),
      ]);

      if (prof) setRecipient(prof as RecipientProfile);
      if ((walletResult as any).data?.wallet_balance != null) {
        setMyWallet(Number((walletResult as any).data.wallet_balance));
      }
      if (wishData) setItems(wishData as unknown as WishlistItem[]);
      setLoading(false);
    }
    load();
  }, [userId]);

  async function confirmPurchase() {
    if (!giftItem || !recipient) return;
    setPaying(true);
    setPayError("");

    const res = await fetch("/api/wishlist/purchase", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        recipient_id: recipient.id,
        product_id:   giftItem.id,
        gift_message: giftMessage.trim() || null,
      }),
    });
    const json = await res.json();

    if (!res.ok || !json.success) {
      setPayError(json.error || "Purchase failed");
      setPaying(false);
      return;
    }

    // Update local wallet balance
    const total = Number(json.total);
    setMyWallet(prev => Math.max(prev - total, 0));
    setPaySuccess(true);
    setPaying(false);
  }

  function openGiftModal(product: WishlistItem["affiliate_products"]) {
    setGiftItem(product);
    setGiftMessage("");
    setPayError("");
    setPaySuccess(false);
  }

  function closeModal() {
    setGiftItem(null);
    setGiftMessage("");
    setPayError("");
    setPaySuccess(false);
  }

  const firstName = recipient?.full_name?.split(" ")[0] || "them";

  if (loading) {
    return (
      <TwoTonePage hero={
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ width: 200, height: 28, borderRadius: 8 }} className="shimmer" />
          <div style={{ width: 140, height: 14, borderRadius: 6 }} className="shimmer" />
        </div>
      }>
        <div style={{ padding: "0 18px", display: "flex", flexDirection: "column", gap: 12 }}>
          {[...Array(3)].map((_, i) => (
            <div key={i} style={{ display: "flex", gap: 12, padding: 16, background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 14 }}>
              <div style={{ width: 72, height: 72, borderRadius: 10, flexShrink: 0 }} className="shimmer" />
              <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8, justifyContent: "center" }}>
                <div style={{ width: "55%", height: 14, borderRadius: 6 }} className="shimmer" />
                <div style={{ width: "30%", height: 13, borderRadius: 6 }} className="shimmer" />
                <div style={{ width: 100, height: 34, borderRadius: 8 }} className="shimmer" />
              </div>
            </div>
          ))}
        </div>
      </TwoTonePage>
    );
  }

  if (!recipient) {
    return (
      <TwoTonePage hero={<div style={{ color: "var(--hero-text)", fontFamily: "Syne, sans-serif", fontWeight: 800 }}>Wishlist</div>}>
        <div style={{ padding: "40px 18px", textAlign: "center", color: "var(--text-muted)" }}>User not found.</div>
      </TwoTonePage>
    );
  }

  const birthdaySoon = isBirthdaySoon(recipient.date_of_birth);

  return (
    <TwoTonePage
      heroPaddingBottom={28}
      hero={
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
            <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: "clamp(20px,4vw,26px)", color: "var(--hero-text)" }}>
              {recipient.full_name}'s <span style={{ color: "#F0C93A" }}>Wishlist</span>
            </div>
            {birthdaySoon && (
              <div style={{
                display: "inline-flex", alignItems: "center", gap: 5,
                fontSize: 11, fontWeight: 700, padding: "3px 10px", borderRadius: 99,
                background: "rgba(212,168,32,0.2)", color: "#F0C93A", border: "1px solid rgba(212,168,32,0.3)",
              }}>
                <Cake size={12} strokeWidth={2.5} />
                Birthday soon
              </div>
            )}
          </div>
          <div style={{ fontSize: 13, color: "var(--hero-muted)" }}>
            {items.length > 0
              ? `${items.length} item${items.length !== 1 ? "s" : ""} on ${firstName}'s wishlist`
              : `${firstName} hasn't added any wishlist items yet`}
          </div>
        </>
      }
    >
      <div style={{ padding: "0 18px", color: "var(--text-primary)" }}>

        {/* Success toast */}
        {paySuccess && (
          <div style={{
            marginBottom: 20, padding: "14px 18px",
            background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.25)",
            borderRadius: 12, fontSize: 14, color: "#86EFAC",
            display: "flex", alignItems: "center", gap: 10, fontWeight: 600,
          }}>
            🎉 Sent! {firstName} will be notified.
          </div>
        )}

        {items.length === 0 ? (
          <div style={{ textAlign: "center", padding: "60px 20px" }}>
            <div style={{ fontSize: 48, marginBottom: 12 }}>💝</div>
            <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 20, color: "var(--text-primary)", marginBottom: 8 }}>
              {firstName} hasn't added any wishlist items yet
            </div>
            <div style={{ fontSize: 14, color: "var(--text-muted)", lineHeight: 1.7 }}>
              Check back closer to their birthday.
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {items.map(item => {
              const product    = item.affiliate_products;
              const price      = Number(product.price_estimate ?? 0);
              const fee        = Math.round(price * 0.10 * 100) / 100;
              const total      = price + fee;
              const canAfford  = myWallet >= total;
              const isOwnList  = myId === recipient.id;

              return (
                <div
                  key={item.product_id}
                  style={{
                    display: "flex", gap: 14, padding: 16,
                    background: "var(--bg-card)",
                    border: "1px solid var(--border-default)",
                    borderRadius: 14, alignItems: "center",
                  }}
                >
                  <div style={{ width: 72, height: 72, borderRadius: 10, flexShrink: 0, overflow: "hidden", background: "rgba(212,168,32,0.08)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    {product.image_url ? (
                      <img src={product.image_url} alt={product.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    ) : (
                      <Gift size={28} color="#D4A820" strokeWidth={1.5} />
                    )}
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)", marginBottom: 4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {product.title}
                    </div>
                    {price > 0 && (
                      <div style={{ fontSize: 14, fontWeight: 800, color: "#D4A820", fontFamily: "Syne, sans-serif", marginBottom: 8 }}>
                        ₦{fmt(total)}
                      </div>
                    )}
                    {!isOwnList && price > 0 && (
                      <button
                        onClick={() => openGiftModal(product)}
                        style={{
                          padding: "8px 16px", borderRadius: 8, border: "none",
                          background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18",
                          fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 13,
                          cursor: "pointer", display: "flex", alignItems: "center", gap: 6,
                        }}
                      >
                        <Heart size={13} fill="#050D18" strokeWidth={0} />
                        Send as Gift
                      </button>
                    )}
                    {!isOwnList && !price && (
                      <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Price not available</div>
                    )}
                    {isOwnList && (
                      <div style={{ fontSize: 12, color: "var(--text-muted)", fontStyle: "italic" }}>Your wishlist item</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Send as Gift Bottom Sheet */}
      {giftItem && (() => {
        const price  = Number(giftItem.price_estimate ?? 0);
        const fee    = Math.round(price * 0.10 * 100) / 100;
        const total  = price + fee;
        const enough = myWallet >= total;

        return (
          <div
            onClick={closeModal}
            style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.65)", zIndex: 200, display: "flex", alignItems: "flex-end", justifyContent: "center" }}
          >
            <div
              onClick={e => e.stopPropagation()}
              style={{
                width: "100%", maxWidth: 520,
                background: "var(--bg-card)",
                borderRadius: "20px 20px 0 0",
                padding: "28px 24px 36px",
                animation: "sheet-enter 0.25s ease-out forwards",
                maxHeight: "90vh", overflowY: "auto",
              }}
            >
              {paySuccess ? (
                <div style={{ textAlign: "center", padding: "20px 0" }}>
                  <div style={{ fontSize: 56, marginBottom: 12 }}>🎉</div>
                  <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 22, color: "#22C55E", marginBottom: 8 }}>
                    Gift Sent!
                  </div>
                  <div style={{ fontSize: 14, color: "var(--text-muted)", lineHeight: 1.7 }}>
                    {firstName} will be notified and we'll arrange delivery.
                  </div>
                  <button
                    onClick={closeModal}
                    style={{ marginTop: 20, padding: "11px 28px", borderRadius: 10, border: "none", background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 14, cursor: "pointer" }}
                  >
                    Done
                  </button>
                </div>
              ) : (
                <>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
                    <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 18, color: "var(--text-primary)" }}>
                      Send as Gift
                    </div>
                    <button onClick={closeModal} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", padding: 4 }}>
                      <X size={20} />
                    </button>
                  </div>

                  {/* Product preview */}
                  <div style={{ display: "flex", gap: 12, padding: 14, background: "var(--bg-input)", borderRadius: 12, marginBottom: 20 }}>
                    <div style={{ width: 52, height: 52, borderRadius: 8, flexShrink: 0, overflow: "hidden", background: "rgba(212,168,32,0.08)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      {giftItem.image_url
                        ? <img src={giftItem.image_url} alt={giftItem.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                        : <Gift size={22} color="#D4A820" strokeWidth={1.5} />
                      }
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {giftItem.title}
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "#D4A820", marginTop: 3 }}>
                        ₦{fmt(total)}
                      </div>
                    </div>
                  </div>

                  {/* Breakdown */}
                  <div style={{ background: "rgba(212,168,32,0.05)", border: "1px solid rgba(212,168,32,0.15)", borderRadius: 12, padding: "14px 16px", marginBottom: 20 }}>
                    {[
                      { label: "Item",        val: `₦${fmt(price)}` },
                      { label: "Service fee", val: `₦${fmt(fee)}` },
                    ].map(r => (
                      <div key={r.label} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, padding: "5px 0", borderBottom: "1px solid var(--border-subtle)" }}>
                        <span style={{ color: "var(--text-muted)" }}>{r.label}</span>
                        <span style={{ color: "var(--text-secondary)", fontWeight: 600 }}>{r.val}</span>
                      </div>
                    ))}
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 15, padding: "8px 0 0" }}>
                      <span style={{ color: "var(--text-primary)", fontWeight: 700 }}>Total</span>
                      <span style={{ color: "#D4A820", fontWeight: 800, fontFamily: "Syne, sans-serif" }}>₦{fmt(total)}</span>
                    </div>
                  </div>

                  {/* Gift message */}
                  <div style={{ marginBottom: 16 }}>
                    <label style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em", display: "block", marginBottom: 8 }}>
                      Gift message (optional)
                    </label>
                    <textarea
                      value={giftMessage}
                      onChange={e => setGiftMessage(e.target.value.slice(0, 120))}
                      placeholder={`Write a message for ${firstName}…`}
                      rows={3}
                      style={{
                        width: "100%", padding: "12px 14px",
                        background: "var(--bg-input)", border: "1px solid var(--border-strong)",
                        borderRadius: 10, color: "var(--text-primary)", fontSize: 14,
                        outline: "none", fontFamily: "DM Sans, sans-serif", resize: "none",
                      }}
                    />
                    <div style={{ fontSize: 11, color: "var(--text-disabled)", textAlign: "right", marginTop: 4 }}>
                      {giftMessage.length}/120
                    </div>
                  </div>

                  {/* Delivery note */}
                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 20, padding: "10px 12px", background: "var(--bg-input)", borderRadius: 8, lineHeight: 1.6 }}>
                    📦 This will be delivered to {firstName}'s saved delivery address.
                  </div>

                  {payError && (
                    <div style={{ marginBottom: 14, padding: "11px 14px", background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.25)", borderRadius: 10, fontSize: 13, color: "#FCA5A5" }}>
                      {payError}
                    </div>
                  )}

                  <button
                    onClick={confirmPurchase}
                    disabled={paying || !enough}
                    style={{
                      width: "100%", padding: "14px", borderRadius: 12, border: "none",
                      background: enough ? "linear-gradient(135deg,#D4A820,#F0C93A)" : "var(--bg-input)",
                      color: enough ? "#050D18" : "var(--text-muted)",
                      fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 15,
                      cursor: paying || !enough ? "not-allowed" : "pointer",
                      opacity: paying ? 0.7 : 1, transition: "all 0.2s",
                    }}
                  >
                    {paying
                      ? "Processing…"
                      : !enough
                        ? "Insufficient balance — top up"
                        : `Pay ₦${fmt(total)}`}
                  </button>
                </>
              )}
            </div>
          </div>
        );
      })()}
    </TwoTonePage>
  );
}
