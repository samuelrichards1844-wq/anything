"use client";

interface Props {
  score: number;      // 0–100
  size?: number;      // px, default 120
  showLabel?: boolean;
}

function scoreColor(s: number) {
  if (s >= 95) return "#F0C93A";
  if (s >= 82) return "#D4A820";
  if (s >= 75) return "#22C55E";
  if (s >= 50) return "#1A8FBF";
  return "#EF4444";
}

function scoreLabel(s: number) {
  if (s >= 95) return "Excellent";
  if (s >= 82) return "Great";
  if (s >= 75) return "Good";
  if (s >= 50) return "Fair";
  return "At Risk";
}

export default function HealthScoreWidget({ score, size = 120, showLabel = true }: Props) {
  const normalised = Math.max(0, Math.min(100, score));
  const color      = scoreColor(normalised);
  const radius     = (size / 2) - 10;
  const cx         = size / 2;
  const cy         = size / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - normalised / 100);
  const isHighStanding = normalised >= 95;

  return (
    <div style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
      <div style={{ position: "relative", width: size, height: size }}>
        <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
          {/* Track */}
          <circle cx={cx} cy={cy} r={radius}
            fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={8} />
          {/* Arc */}
          <circle cx={cx} cy={cy} r={radius}
            fill="none" stroke={color} strokeWidth={8}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{ transition: "stroke-dashoffset 1s ease, stroke 0.5s" }}
          />
        </svg>
        {/* Centre text */}
        <div style={{
          position: "absolute", inset: 0,
          display: "flex", flexDirection: "column",
          alignItems: "center", justifyContent: "center",
        }}>
          <div style={{
            fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800,
            fontSize: size * 0.25, color,
          }}>
            {normalised}
          </div>
          <div style={{ fontSize: size * 0.1, color: "rgba(255,255,255,0.35)" }}>/ 100</div>
        </div>
      </div>

      {showLabel && (
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color, fontFamily: "system-ui, -apple-system, sans-serif" }}>
            {scoreLabel(normalised)}
          </div>
          {isHighStanding && (
            <div style={{
              marginTop: 4, fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 99,
              background: "rgba(212,168,32,0.15)", color: "#F0C93A",
              border: "1px solid rgba(212,168,32,0.35)", fontFamily: "system-ui, -apple-system, sans-serif",
            }}>
              ⭐ High Standing Member
            </div>
          )}
        </div>
      )}
    </div>
  );
}
