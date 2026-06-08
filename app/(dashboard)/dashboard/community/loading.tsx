import { Skeleton } from "@/components/loading/Skeleton";
import { SkeletonCard } from "@/components/loading/SkeletonCard";

export default function CommunityLoading() {
  return (
    <div style={{ display: "flex", height: "calc(100vh - 60px)" }}>
      {/* Left sidebar */}
      <div style={{ width: 240, flexShrink: 0, padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
        {[0, 1, 2, 3].map(i => (
          <Skeleton key={i} width="100%" height={44} borderRadius={10} style={{ animationDelay: `${i * 0.08}s` }} />
        ))}
      </div>

      {/* Right main area */}
      <div style={{ flex: 1, padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
        <div style={{ flex: 1 }} />
        <Skeleton width="100%" height={52} borderRadius={26} />
      </div>
    </div>
  );
}
