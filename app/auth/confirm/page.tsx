import { Suspense } from "react";
import ConfirmClient from "./confirmclient";


export default function ConfirmPage() {
  return (
    <Suspense fallback={
      <div style={{ minHeight: "100vh", background: "#050D18", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ textAlign: "center" }}>
          <div style={{ width: 48, height: 48, borderRadius: "50%", border: "3px solid rgba(212,168,32,0.2)", borderTopColor: "#D4A820", animation: "spin 1s linear infinite", margin: "0 auto 16px" }} />
          <div style={{ color: "rgba(255,255,255,0.4)", fontSize: 14, fontFamily: "DM Sans, sans-serif" }}>Loading…</div>
          <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
        </div>
      </div>
    }>
      <ConfirmClient />
    </Suspense>
  );
}