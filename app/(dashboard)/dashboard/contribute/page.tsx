import { Suspense } from "react";
import ContributeClient from "./contributeClient";

export default function ContributePage() {
  return (
    <Suspense fallback={
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "center",
        minHeight: 400, flexDirection: "column", gap: 16, color: "white",
      }}>
        <div style={{ width: 40, height: 40, borderRadius: "50%", border: "3px solid rgba(212,168,32,0.2)", borderTopColor: "#D4A820", animation: "spin 1s linear infinite" }} />
        <div style={{ fontSize: 14, color: "rgba(255,255,255,0.4)", fontFamily: "DM Sans, sans-serif" }}>
          Loading contribution form…
        </div>
        <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      </div>
    }>
      <ContributeClient />
    </Suspense>
  );
}