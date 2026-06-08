import { Skeleton } from "@/components/loading/Skeleton";

export default function DashboardLoading() {
  return (
    <div style={{ padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Greeting */}
      <div>
        <Skeleton width="220px" height={32} borderRadius={10} />
        <Skeleton width="160px" height={16} borderRadius={8} style={{ marginTop: 6 }} />
      </div>

      {/* Stats row */}
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        {[0, 1, 2, 3].map(i => (
          <Skeleton
            key={i}
            width="calc(25% - 11px)"
            height={100}
            borderRadius={16}
            style={{ minWidth: "calc(50% - 7px)", animationDelay: `${i * 0.1}s` }}
          />
        ))}
      </div>

      {/* Bottom row */}
      <div style={{ display: "flex", gap: 14 }}>
        <Skeleton width="60%" height={280} borderRadius={16} />
        <Skeleton width="38%" height={280} borderRadius={16} />
      </div>
    </div>
  );
}
