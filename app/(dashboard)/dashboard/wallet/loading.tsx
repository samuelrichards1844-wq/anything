import { Skeleton } from "@/components/loading/Skeleton";

export default function WalletLoading() {
  return (
    <div style={{ padding: 24, display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Balance cards */}
      <div style={{ display: "flex", gap: 14 }}>
        <Skeleton style={{ flex: 1 }} height={120} borderRadius={18} />
        <Skeleton style={{ flex: 1 }} height={120} borderRadius={18} />
        <Skeleton style={{ flex: 1 }} height={120} borderRadius={18} />
      </div>

      {/* Tab row */}
      <div style={{ display: "flex", gap: 4 }}>
        {[0, 1, 2, 3, 4].map(i => (
          <Skeleton key={i} width={80} height={38} borderRadius={10} style={{ animationDelay: `${i * 0.06}s` }} />
        ))}
      </div>

      {/* Content area */}
      <Skeleton width="100%" height={400} borderRadius={16} />
    </div>
  );
}
