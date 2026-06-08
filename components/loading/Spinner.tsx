interface SpinnerProps {
  size?: number;
  color?: string;
  thickness?: number;
}

export function Spinner({ size = 18, color = "#D4A820", thickness = 2 }: SpinnerProps) {
  const r = size / 2 - thickness - 2;
  const circumference = 2 * Math.PI * r;

  // Parse color to rgba at 0.15 opacity for background ring
  const bgStroke = color.startsWith("#")
    ? `${color}26`
    : color.replace(/rgba?\(([^)]+)\)/, (_: string, inner: string) => {
        const parts = inner.split(",").map((s: string) => s.trim());
        return `rgba(${parts[0]},${parts[1]},${parts[2]},0.15)`;
      });

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      style={{ display: "block", flexShrink: 0, animation: "celeray-spin 0.9s linear infinite" }}
    >
      {/* Background ring */}
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={bgStroke}
        strokeWidth={thickness}
      />
      {/* Foreground arc — 75% of circle */}
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={thickness}
        strokeLinecap="round"
        strokeDasharray={`${circumference * 0.75} ${circumference * 0.25}`}
        strokeDashoffset={0}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </svg>
  );
}

export default Spinner;
