import { Skeleton } from "@/components/loading/Skeleton";

export default function NotificationsLoading() {
  return (
    <div style={{ padding: 24, display: "flex", flexDirection: "column", gap: 12 }}>
      <Skeleton width={180} height={28} radius={10} />
      <div style={{ display: "flex", gap: 8 }}>
        {[...Array(4)].map((_, i) => (
          <Skeleton key={i} width={80} height={32} radius={99} />
        ))}
      </div>
      {[...Array(6)].map((_, i) => (
        <div key={i} style={{ display: "flex", gap: 12, padding: "14px 0", borderBottom: "1px solid var(--border-subtle)" }}>
          <Skeleton width={36} height={36} radius={99} />
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 7 }}>
            <Skeleton width="65%" height={14} radius={7} />
            <Skeleton width="85%" height={12} radius={6} />
            <Skeleton width={60} height={10} radius={5} />
          </div>
        </div>
      ))}
    </div>
  );
}
