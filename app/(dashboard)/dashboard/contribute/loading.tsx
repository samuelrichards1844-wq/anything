import { Skeleton } from "@/components/loading/Skeleton";
import { SkeletonCard } from "@/components/loading/SkeletonCard";

export default function ContributeLoading() {
  return (
    <div style={{ padding: 24, display: "flex", flexDirection: "column", gap: 16 }}>
      <Skeleton width="200px" height={28} borderRadius={8} />
      <Skeleton width="140px" height={16} borderRadius={6} />
      <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))" }}>
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </div>
    </div>
  );
}
