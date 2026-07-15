import type { WhotCard, Shape } from "@/lib/games/definitions/whot-deck";

const SHAPE_COLOR: Record<Shape, string> = {
  circle:   "#1A8FBF",
  triangle: "#22C55E",
  cross:    "#EF4444",
  square:   "#8B5CF6",
  star:     "#D4A820",
};

function ShapeSVG({ shape, size }: { shape: Shape; size: number }) {
  const c = SHAPE_COLOR[shape];
  if (shape === "circle") return (
    <svg width={size} height={size} viewBox="0 0 32 32">
      <circle cx={16} cy={16} r={12} fill="none" stroke={c} strokeWidth={3}/>
    </svg>
  );
  if (shape === "triangle") return (
    <svg width={size} height={size} viewBox="0 0 32 32">
      <polygon points="16,4 30,28 2,28" fill="none" stroke={c} strokeWidth={3} strokeLinejoin="round"/>
    </svg>
  );
  if (shape === "cross") return (
    <svg width={size} height={size} viewBox="0 0 32 32">
      <line x1={16} y1={4} x2={16} y2={28} stroke={c} strokeWidth={3} strokeLinecap="round"/>
      <line x1={4} y1={16} x2={28} y2={16} stroke={c} strokeWidth={3} strokeLinecap="round"/>
    </svg>
  );
  if (shape === "square") return (
    <svg width={size} height={size} viewBox="0 0 32 32">
      <rect x={5} y={5} width={22} height={22} fill="none" stroke={c} strokeWidth={3} rx={2}/>
    </svg>
  );
  if (shape === "star") return (
    <svg width={size} height={size} viewBox="0 0 32 32">
      <polygon points="16,3 19.5,12 29,12 21.5,18 24,28 16,22 8,28 10.5,18 3,12 12.5,12" fill="none" stroke={c} strokeWidth={2.5} strokeLinejoin="round"/>
    </svg>
  );
  return null;
}

export function WhotCardView({
  card,
  size = "md",
  playable = false,
  onClick,
  selected = false,
}: {
  card: WhotCard;
  size?: "sm" | "md" | "lg";
  playable?: boolean;
  onClick?: () => void;
  selected?: boolean;
}) {
  const w = size === "lg" ? 80 : size === "md" ? 62 : 44;
  const h = Math.round(w * 1.4);
  const isWhot = card.number === 20;
  const shapeColor = card.shape ? SHAPE_COLOR[card.shape] : "#D4A820";

  return (
    <div
      onClick={onClick}
      style={{
        width: w, height: h, borderRadius: w * 0.12,
        background:  isWhot ? "linear-gradient(135deg,#D4A820,#F5C842)" : "var(--bg-secondary)",
        border:      selected ? "2.5px solid #D4A820" : playable ? `2px solid ${shapeColor}` : "1.5px solid var(--border-subtle)",
        cursor:      onClick ? "pointer" : "default",
        display:     "flex", flexDirection: "column", alignItems: "center", justifyContent: "space-between",
        padding:     `${w * 0.08}px ${w * 0.07}px`,
        boxShadow:   playable ? `0 0 10px ${shapeColor}55` : "none",
        transform:   selected ? "translateY(-8px)" : playable ? "translateY(-4px)" : "none",
        transition:  "transform 0.15s, box-shadow 0.15s",
        flexShrink:  0,
        position:    "relative",
        opacity:     1,
      }}
    >
      <span style={{ fontSize: w * 0.18, fontWeight: 900, color: isWhot ? "#000" : shapeColor, alignSelf: "flex-start", lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>
        {card.number}
      </span>

      {isWhot ? (
        <div style={{ fontSize: w * 0.24, fontWeight: 900, color: "#000", lineHeight: 1 }}>W</div>
      ) : card.shape ? (
        <ShapeSVG shape={card.shape} size={w * 0.52} />
      ) : null}

      <span style={{ fontSize: w * 0.18, fontWeight: 900, color: isWhot ? "#000" : shapeColor, alignSelf: "flex-end", lineHeight: 1, transform: "rotate(180deg)", fontVariantNumeric: "tabular-nums" }}>
        {card.number}
      </span>
    </div>
  );
}

export function FaceDownCard({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const w = size === "lg" ? 80 : size === "md" ? 62 : 44;
  const h = Math.round(w * 1.4);
  return (
    <div style={{
      width: w, height: h, borderRadius: w * 0.12,
      background: "linear-gradient(135deg,#8B5CF6,#6D28D9)",
      border: "1.5px solid rgba(139,92,246,0.4)",
      flexShrink: 0,
    }} />
  );
}
