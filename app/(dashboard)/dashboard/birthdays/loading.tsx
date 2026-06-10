import { Skeleton } from "@/components/loading/Skeleton";

export default function BirthdaysLoading() {
  return (
    <div style={{ padding: 24, display: "flex", flexDirection: "column", gap: 16 }}>
      <Skeleton width="200px" height={36} radius={10} />
      <Skeleton width="320px" height={16} radius={8} />
      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
        {[...Array(5)].map((_, i) => (
          <Skeleton key={i} width={90} height={36} radius={99} />
        ))}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 8 }}>
        {[...Array(4)].map((_, i) => (
          <div key={i} style={{ display: "flex", gap: 14, padding: 16, borderRadius: 16, background: "var(--bg-secondary)" }}>
            <Skeleton width={52} height={52} radius={99} />
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8 }}>
              <Skeleton width="55%" height={16} radius={8} />
              <Skeleton width="35%" height={12} radius={6} />
              <Skeleton width="70%" height={8} radius={4} />
            </div>
            <Skeleton width={80} height={36} radius={10} />
          </div>
        ))}
      </div>
    </div>
  );
}
