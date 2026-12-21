import { Suspense } from "react";
import ConfirmClient from "./ConfirmClient";
import { Spinner } from "@/components/loading/Spinner";

export default function ConfirmPage() {
  return (
    <Suspense fallback={
      <div style={{ minHeight: "100vh", background: "#050D18", display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 10 }}>
        <Spinner size={40} thickness={3} />
        <div style={{ color: "rgba(255,255,255,0.4)", fontSize: 13, fontFamily: "system-ui, -apple-system, sans-serif" }}>Loading…</div>
      </div>
    }>
      <ConfirmClient />
    </Suspense>
  );
}