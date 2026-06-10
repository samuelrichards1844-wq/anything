import { Skeleton } from "@/components/loading/Skeleton";

export default function TasksLoading() {
  return (
    <div style={{ padding: 24, display: "flex", flexDirection: "column", gap: 16 }}>
      <Skeleton width={260} height={36} radius={10} />
      <Skeleton width={340} height={16} radius={8} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: 12, marginTop: 8 }}>
        {[...Array(5)].map((_, i) => (
          <div key={i} style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "center" }}>
            <Skeleton width={44} height={44} radius={12} />
            <Skeleton width={32} height={20} radius={6} />
            <Skeleton width={60} height={11} radius={5} />
          </div>
        ))}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 8 }}>
        {[...Array(4)].map((_, i) => (
          <div key={i} style={{ padding: "14px 16px", borderRadius: 14, background: "var(--bg-secondary)", display: "flex", gap: 12 }}>
            <Skeleton width={40} height={40} radius={10} />
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
              <Skeleton width="55%" height={14} radius={7} />
              <Skeleton width="75%" height={12} radius={6} />
            </div>
            <Skeleton width={60} height={28} radius={8} />
          </div>
        ))}
      </div>
    </div>
  );
}
