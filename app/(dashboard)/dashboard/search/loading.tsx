import { Skeleton } from "@/components/loading/Skeleton";

export default function SearchLoading() {
  return (
    <div style={{ padding: 24, display: "flex", flexDirection: "column", gap: 16 }}>
      <Skeleton height={44} radius={12} />
      <div style={{ display: "flex", gap: 8 }}>
        {[...Array(3)].map((_, i) => (
          <Skeleton key={i} width={100} height={36} radius={99} />
        ))}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {[...Array(5)].map((_, i) => (
          <div key={i} style={{ display: "flex", gap: 14, padding: "12px 16px", borderRadius: 14, background: "var(--bg-secondary)" }}>
            <Skeleton width={44} height={44} radius={99} />
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
              <Skeleton width="50%" height={15} radius={7} />
              <Skeleton width="35%" height={12} radius={6} />
            </div>
            <Skeleton width={70} height={32} radius={10} />
          </div>
        ))}
      </div>
    </div>
  );
}
