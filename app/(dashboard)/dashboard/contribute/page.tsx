import { Suspense } from "react";
import ContributeClient from "./contributeClient";
import { Spinner } from "@/components/loading/Spinner";

export default function ContributePage() {
  return (
    <Suspense fallback={
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "center",
        minHeight: 400, flexDirection: "column", gap: 10,
      }}>
        <Spinner size={28} />
        <div style={{ fontSize: 13, color: "var(--text-muted)", fontFamily: "system-ui, -apple-system, sans-serif" }}>
          Loading contribution form…
        </div>
      </div>
    }>
      <ContributeClient />
    </Suspense>
  );
}