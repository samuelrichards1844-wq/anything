"use client";

import { useEffect, useState } from "react";
import { Bell, X } from "lucide-react";

const DISMISSED_KEY = "celeray-push-dismissed";

export default function PushPermissionPrompt() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !("Notification" in window) ||
      !("serviceWorker" in navigator) ||
      Notification.permission === "granted" ||
      Notification.permission === "denied"
    ) return;

    try {
      if (localStorage.getItem(DISMISSED_KEY)) return;
    } catch {}

    // Small delay so it doesn't flash on first load
    const t = setTimeout(() => setVisible(true), 3000);
    return () => clearTimeout(t);
  }, []);

  function dismiss() {
    setVisible(false);
    try { localStorage.setItem(DISMISSED_KEY, "1"); } catch {}
  }

  async function enable() {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") { dismiss(); return; }

    try {
      const reg = await navigator.serviceWorker.ready;
      function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
        const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
        const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
        const rawData = window.atob(base64);
        const output = new Uint8Array(new ArrayBuffer(rawData.length));
        for (let i = 0; i < rawData.length; i++) output[i] = rawData.charCodeAt(i);
        return output;
      }
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly:      true,
        applicationServerKey: urlBase64ToUint8Array(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!),
      });

      const json = sub.toJSON();
      await fetch("/api/push/subscribe", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          endpoint:  json.endpoint,
          p256dh:    json.keys?.p256dh,
          auth:      json.keys?.auth,
          userAgent: navigator.userAgent,
        }),
      });
    } catch (err) {
      console.error("[Push] Subscribe failed:", err);
    }

    dismiss();
  }

  if (!visible) return null;

  return (
    <div style={{
      position: "fixed", bottom: "calc(72px + env(safe-area-inset-bottom))", left: 16, right: 16,
      zIndex: 300, display: "flex", alignItems: "center", gap: 12,
      background: "rgba(212,168,32,0.1)", border: "1px solid rgba(212,168,32,0.25)",
      borderRadius: 14, padding: "12px 16px",
      boxShadow: "0 4px 20px rgba(0,0,0,0.3)",
      fontFamily: "system-ui, -apple-system, sans-serif",
    }}>
      <div style={{ flexShrink: 0, display: "flex", alignItems: "center" }}>
        <Bell size={16} color="#D4A820" strokeWidth={2} />
      </div>
      <div style={{ flex: 1, fontSize: 13, color: "var(--text-primary)", lineHeight: 1.4 }}>
        Enable notifications to stay on top of birthdays
      </div>
      <button
        onClick={enable}
        style={{
          background: "linear-gradient(135deg,#D4A820,#F0C93A)",
          border: "none", borderRadius: 8,
          padding: "6px 12px", cursor: "pointer",
          fontSize: 12, fontWeight: 700, color: "#050D18",
          flexShrink: 0,
        }}
      >
        Enable
      </button>
      <button
        onClick={dismiss}
        style={{
          background: "none", border: "none", cursor: "pointer",
          color: "var(--text-muted)", padding: 2, flexShrink: 0,
          display: "flex", alignItems: "center",
        }}
        aria-label="Dismiss"
      >
        <X size={16} />
      </button>
    </div>
  );
}
