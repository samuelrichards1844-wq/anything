import { Skeleton } from "./Skeleton";

export function SkeletonCard() {
  return (
    <div style={{
      background: "var(--bg-card, rgba(255,255,255,0.02))",
      border: "1px solid var(--border-subtle, rgba(255,255,255,0.06))",
      borderRadius: 16,
      padding: 16,
      display: "flex",
      gap: 12,
      alignItems: "center",
    }}>
      {/* Avatar */}
      <Skeleton width={44} height={44} borderRadius={22} style={{ animationDelay: "0s" }} />

      {/* Text lines */}
      <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: 1 }}>
        <Skeleton width="65%" height={14} borderRadius={7} style={{ animationDelay: "0.1s" }} />
        <Skeleton width="40%" height={11} borderRadius={6} style={{ animationDelay: "0.2s" }} />
        <Skeleton width="85%" height={7} borderRadius={4} style={{ marginTop: 4, animationDelay: "0.15s" }} />
      </div>
    </div>
  );
}

export default SkeletonCard;
