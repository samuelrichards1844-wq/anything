import React from "react";

interface SkeletonProps {
  width?: string | number;
  height?: number;
  radius?: number;
  borderRadius?: number;
  style?: React.CSSProperties;
}

export function Skeleton({ width = "100%", height = 16, radius, borderRadius = 8, style }: SkeletonProps) {
  return (
    <div
      className="shimmer"
      style={{
        width,
        height,
        borderRadius: radius ?? borderRadius,
        flexShrink: 0,
        ...style,
      }}
    />
  );
}

export default Skeleton;
