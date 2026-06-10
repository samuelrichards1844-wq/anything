import { Skeleton } from "@/components/loading/Skeleton";

export default function ProfileLoading() {
  return (
    <div style={{ padding: 24 }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, marginBottom: 24 }}>
        <Skeleton width={96} height={96} radius={99} />
        <Skeleton width={160} height={22} radius={8} />
        <Skeleton width={100} height={16} radius={99} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {[...Array(6)].map((_, i) => (
          <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "12px 0", borderBottom: "1px solid var(--border-subtle)" }}>
            <Skeleton width={100} height={14} radius={7} />
            <Skeleton width={120} height={14} radius={7} />
          </div>
        ))}
      </div>
    </div>
  );
}
