import React from "react";

interface SkeletonProps {
  width?: string | number;
  height?: number;
  borderRadius?: number;
  style?: React.CSSProperties;
}

export function Skeleton({ width = "100%", height = 16, borderRadius = 8, style }: SkeletonProps) {
  return (
    <div style={{
      width,
      height,
      borderRadius,
      background: "var(--skeleton-bg, rgba(255,255,255,0.07))",
      animation: "celeray-skeleton 1.8s ease-in-out infinite",
      flexShrink: 0,
      ...style,
    }} />
  );
}

export default Skeleton;
