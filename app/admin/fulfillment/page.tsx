"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Package, Truck, CheckCircle, XCircle, Clock, ChevronDown } from "lucide-react";

type FulfillmentOrder = {
  id: string;
  transaction_id: string | null;
  sender_id: string;
  recipient_id: string;
  product_id: string;
  product_title: string;
  amount_charged: number;
  recipient_address: string;
  recipient_phone: string | null;
  gift_message: string | null;
  status: "pending" | "ordered" | "shipped" | "delivered" | "cancelled";
  tracking_info: string | null;
  admin_notes: string | null;
  created_at: string;
  updated_at: string;
  sender?: { full_name: string };
  recipient?: { full_name: string };
};

const STATUS_OPTIONS = ["pending", "ordered", "shipped", "delivered", "cancelled"] as const;

const STATUS_COLORS: Record<string, string> = {
  pending:   "#F97316",
  ordered:   "#1A8FBF",
  shipped:   "#8B5CF6",
  delivered: "#22C55E",
  cancelled: "#EF4444",
};

const STATUS_ICONS: Record<string, React.ReactNode> = {
  pending:   <Clock size={14} strokeWidth={2} />,
  ordered:   <Package size={14} strokeWidth={2} />,
  shipped:   <Truck size={14} strokeWidth={2} />,
  delivered: <CheckCircle size={14} strokeWidth={2} />,
  cancelled: <XCircle size={14} strokeWidth={2} />,
};

const STATUS_ORDER = ["pending", "ordered", "shipped", "delivered", "cancelled"];

function fmt(n: number) {
  return n.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
}

export default function AdminFulfillmentPage() {
  const supabase = createClient();

  const [orders, setOrders]     = useState<FulfillmentOrder[]>([]);
  const [loading, setLoading]   = useState(true);
  const [saving, setSaving]     = useState<Record<string, boolean>>({});
  const [trackingInputs, setTrackingInputs]   = useState<Record<string, string>>({});
  const [notesInputs, setNotesInputs]         = useState<Record<string, string>>({});
  const [statusInputs, setStatusInputs]       = useState<Record<string, string>>({});
  const [saveMsg, setSaveMsg]   = useState<Record<string, string>>({});

  useEffect(() => {
    async function load() {
      const { data, error } = await supabase
        .from("fulfillment_orders")
        .select(`
          *,
          sender:sender_id(full_name),
          recipient:recipient_id(full_name)
        `)
        .order("created_at", { ascending: false });

      if (data) {
        setOrders(data as FulfillmentOrder[]);
        const ti: Record<string, string> = {};
        const ni: Record<string, string> = {};
        const si: Record<string, string> = {};
        for (const o of data) {
          ti[o.id] = o.tracking_info ?? "";
          ni[o.id] = o.admin_notes ?? "";
          si[o.id] = o.status;
        }
        setTrackingInputs(ti);
        setNotesInputs(ni);
        setStatusInputs(si);
      }
      setLoading(false);
    }
    load();
  }, []);

  async function saveOrder(order: FulfillmentOrder) {
    setSaving(prev => ({ ...prev, [order.id]: true }));
    const newStatus   = statusInputs[order.id] ?? order.status;
    const newTracking = trackingInputs[order.id] ?? "";
    const newNotes    = notesInputs[order.id] ?? "";

    const { error } = await supabase
      .from("fulfillment_orders")
      .update({
        status:       newStatus,
        tracking_info: newTracking || null,
        admin_notes:  newNotes || null,
      })
      .eq("id", order.id);

    if (!error) {
      setOrders(prev => prev.map(o =>
        o.id === order.id
          ? { ...o, status: newStatus as FulfillmentOrder["status"], tracking_info: newTracking || null, admin_notes: newNotes || null }
          : o
      ));

      // Send notifications based on status change
      if (newStatus !== order.status) {
        if (newStatus === "shipped" && newTracking) {
          await fetch("/api/push/send", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              userId: order.recipient_id,
              title: "Your gift is on its way! 🚚",
              message: `Your gift "${order.product_title}" has been shipped. Tracking: ${newTracking}`,
              type: "gift",
            }),
          });
        }
        if (newStatus === "delivered") {
          await fetch("/api/push/send", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              userId: order.recipient_id,
              title: "Your gift has arrived! 🎉",
              message: `Your gift "${order.product_title}" has been delivered.`,
              type: "gift",
            }),
          });
        }
        if (newStatus === "cancelled") {
          // Refund sender
          await supabase.from("transactions").insert({
            user_id:     order.sender_id,
            sender_id:   null,
            recipient_id: null,
            type:        "refund",
            amount:      order.amount_charged,
            cely_amount: 0,
            description: `Refund for cancelled gift order: ${order.product_title}`,
            status:      "completed",
          });
          try {
            const { error: rpcErr } = await supabase.rpc("execute_wallet_credit", {
              p_user_id: order.sender_id,
              p_amount:  order.amount_charged,
            });
            if (rpcErr) throw rpcErr;
          } catch {
            // Fallback: direct update if RPC doesn't exist
            const { data: prof } = await supabase.from("profiles").select("wallet_balance").eq("id", order.sender_id).single();
            if (prof) {
              await supabase.from("profiles").update({ wallet_balance: Number(prof.wallet_balance) + order.amount_charged }).eq("id", order.sender_id);
            }
          }
          await fetch("/api/push/send", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              userId: order.sender_id,
              title: "Gift order cancelled — refund issued",
              message: `Your order for "${order.product_title}" was cancelled. ₦${fmt(order.amount_charged)} has been refunded to your wallet.`,
              type: "gift",
            }),
          });
        }
      }

      setSaveMsg(prev => ({ ...prev, [order.id]: "Saved ✓" }));
      setTimeout(() => setSaveMsg(prev => ({ ...prev, [order.id]: "" })), 2500);
    } else {
      setSaveMsg(prev => ({ ...prev, [order.id]: `Error: ${error.message}` }));
    }
    setSaving(prev => ({ ...prev, [order.id]: false }));
  }

  // Group orders by status (pending first)
  const grouped: Record<string, FulfillmentOrder[]> = {};
  for (const s of STATUS_ORDER) grouped[s] = [];
  for (const o of orders) grouped[o.status]?.push(o);

  const activeTotal = orders
    .filter(o => o.status === "pending" || o.status === "ordered")
    .reduce((sum, o) => sum + Number(o.amount_charged), 0);

  const INPUT: React.CSSProperties = {
    width: "100%", padding: "10px 12px",
    background: "var(--bg-input, #0D1B2E)",
    border: "1px solid var(--border-default, rgba(255,255,255,0.1))",
    borderRadius: 8, color: "var(--text-primary, #fff)", fontSize: 13,
    fontFamily: "system-ui, -apple-system, sans-serif", outline: "none",
  };

  const LABEL: React.CSSProperties = {
    fontSize: 10, fontWeight: 700, color: "var(--text-muted, #94A3B8)",
    textTransform: "uppercase", letterSpacing: "0.08em", display: "block", marginBottom: 6,
  };

  if (loading) {
    return (
      <div style={{ padding: "32px 24px", color: "var(--text-primary, #fff)" }}>
        <div style={{ width: 200, height: 28, borderRadius: 8, background: "var(--border-default)", marginBottom: 24 }} className="shimmer" />
        {[...Array(3)].map((_, i) => (
          <div key={i} style={{ height: 180, borderRadius: 14, background: "var(--border-default)", marginBottom: 12 }} className="shimmer" />
        ))}
      </div>
    );
  }

  return (
    <div style={{ padding: "28px 24px", color: "var(--text-primary, #fff)", maxWidth: 900, margin: "0 auto" }}>

      {/* Header */}
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 26, color: "var(--text-primary, #fff)", marginBottom: 6 }}>
          🎁 Fulfillment Queue
        </h1>
        <div style={{
          display: "inline-block", padding: "10px 18px",
          background: "rgba(212,168,32,0.08)", border: "1px solid rgba(212,168,32,0.2)",
          borderRadius: 12,
        }}>
          <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 22, color: "#F0C93A", marginBottom: 2 }}>
            ₦{fmt(activeTotal)}
          </div>
          <div style={{ fontSize: 12, color: "var(--text-muted, #94A3B8)" }}>
            Total to spend on pending &amp; ordered items
          </div>
        </div>
      </div>

      {orders.length === 0 && (
        <div style={{ textAlign: "center", padding: "60px 20px", color: "var(--text-muted, #94A3B8)" }}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>📦</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: "var(--text-primary, #fff)", marginBottom: 6 }}>No fulfillment orders yet</div>
          <div style={{ fontSize: 14 }}>Orders will appear here when users send gifts from wishlists.</div>
        </div>
      )}

      {STATUS_ORDER.map(status => {
        const group = grouped[status] || [];
        if (group.length === 0) return null;
        const color = STATUS_COLORS[status];
        return (
          <div key={status} style={{ marginBottom: 32 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
              <div style={{ color, display: "flex", alignItems: "center" }}>{STATUS_ICONS[status]}</div>
              <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 16, color: "var(--text-primary, #fff)", textTransform: "capitalize" }}>
                {status}
              </div>
              <div style={{ padding: "2px 10px", borderRadius: 99, background: `${color}18`, color, fontSize: 11, fontWeight: 700, border: `1px solid ${color}33` }}>
                {group.length}
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {group.map(order => {
                const senderName    = (order.sender as any)?.full_name || order.sender_id;
                const recipientName = (order.recipient as any)?.full_name || order.recipient_id;
                const currentStatus = statusInputs[order.id] ?? order.status;
                const isSavingThis  = saving[order.id] || false;
                const msg           = saveMsg[order.id];
                const showTracking  = currentStatus === "ordered" || currentStatus === "shipped" || currentStatus === "delivered";

                return (
                  <div
                    key={order.id}
                    style={{
                      background: "var(--bg-card, #0A1628)",
                      border: `1px solid ${color}33`,
                      borderRadius: 14, padding: "20px 22px",
                    }}
                  >
                    {/* Top row */}
                    <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
                      <div style={{ flex: 1, minWidth: 200 }}>
                        <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 15, color: "var(--text-primary, #fff)", marginBottom: 4 }}>
                          {order.product_title}
                        </div>
                        <div style={{ fontSize: 12, color: "var(--text-muted, #94A3B8)", marginBottom: 2 }}>
                          From <strong style={{ color: "var(--text-secondary, #CBD5E1)" }}>{senderName}</strong> → <strong style={{ color: "var(--text-secondary, #CBD5E1)" }}>{recipientName}</strong>
                        </div>
                        <div style={{ fontSize: 11, color: "var(--text-muted, #94A3B8)" }}>
                          Ordered {fmtDate(order.created_at)}
                        </div>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 18, color: "#F0C93A" }}>
                          ₦{fmt(order.amount_charged)}
                        </div>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 5, marginTop: 4, padding: "3px 10px", borderRadius: 99, background: `${color}18`, border: `1px solid ${color}33`, color, fontSize: 11, fontWeight: 700 }}>
                          {STATUS_ICONS[order.status]}
                          {order.status}
                        </div>
                      </div>
                    </div>

                    {/* Delivery details — admin only */}
                    <div style={{ padding: "12px 14px", background: "rgba(239,68,68,0.04)", border: "1px solid rgba(239,68,68,0.12)", borderRadius: 10, marginBottom: 14 }}>
                      <div style={{ fontSize: 10, fontWeight: 700, color: "#FCA5A5", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>
                        🔒 Delivery Details (Admin Only)
                      </div>
                      <div style={{ fontSize: 13, color: "var(--text-secondary, #CBD5E1)", lineHeight: 1.7 }}>
                        <div><strong>Address:</strong> {order.recipient_address}</div>
                        {order.recipient_phone && <div><strong>Phone:</strong> {order.recipient_phone}</div>}
                      </div>
                    </div>

                    {/* Gift message */}
                    {order.gift_message && (
                      <div style={{ padding: "10px 14px", background: "rgba(212,168,32,0.05)", border: "1px solid rgba(212,168,32,0.15)", borderRadius: 10, marginBottom: 14 }}>
                        <div style={{ fontSize: 10, fontWeight: 700, color: "#D4A820", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 4 }}>Gift Message</div>
                        <div style={{ fontSize: 13, color: "var(--text-secondary, #CBD5E1)", fontStyle: "italic" }}>"{order.gift_message}"</div>
                      </div>
                    )}

                    {/* Admin fields */}
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 14 }}>
                      <div>
                        <label style={LABEL}>Status</label>
                        <div style={{ position: "relative" }}>
                          <select
                            value={currentStatus}
                            onChange={e => setStatusInputs(prev => ({ ...prev, [order.id]: e.target.value }))}
                            style={{ ...INPUT, appearance: "none", paddingRight: 32, cursor: "pointer" }}
                          >
                            {STATUS_OPTIONS.map(s => (
                              <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
                            ))}
                          </select>
                          <ChevronDown size={14} style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted, #94A3B8)", pointerEvents: "none" }} />
                        </div>
                      </div>

                      {showTracking && (
                        <div>
                          <label style={LABEL}>Tracking info</label>
                          <input
                            style={INPUT}
                            type="text"
                            placeholder="Tracking number or link…"
                            value={trackingInputs[order.id] ?? ""}
                            onChange={e => setTrackingInputs(prev => ({ ...prev, [order.id]: e.target.value }))}
                          />
                        </div>
                      )}
                    </div>

                    <div style={{ marginBottom: 14 }}>
                      <label style={LABEL}>Admin notes</label>
                      <textarea
                        style={{ ...INPUT, resize: "vertical" as const, minHeight: 60 }}
                        placeholder="Internal notes about this order…"
                        value={notesInputs[order.id] ?? ""}
                        onChange={e => setNotesInputs(prev => ({ ...prev, [order.id]: e.target.value }))}
                      />
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <button
                        onClick={() => saveOrder(order)}
                        disabled={isSavingThis}
                        style={{
                          padding: "10px 20px", borderRadius: 10, border: "none",
                          background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18",
                          fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 13,
                          cursor: isSavingThis ? "not-allowed" : "pointer",
                          opacity: isSavingThis ? 0.7 : 1,
                        }}
                      >
                        {isSavingThis ? "Saving…" : "Save changes"}
                      </button>
                      {msg && (
                        <span style={{ fontSize: 13, color: msg.startsWith("Error") ? "#FCA5A5" : "#86EFAC", fontWeight: 600 }}>
                          {msg}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
