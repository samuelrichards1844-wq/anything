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
  shaking = false,
}: {
  card:      WhotCard;
  size?:     "sm" | "md" | "lg";
  playable?: boolean;
  onClick?:  () => void;
  selected?: boolean;
  shaking?:  boolean;
}) {
  const w = size === "lg" ? 80 : size === "md" ? 62 : 44;
  const h = Math.round(w * 1.4);
  const isWhot   = card.number === 20;
  const shapeColor = card.shape ? SHAPE_COLOR[card.shape] : "#D4A820";

  const shadow = selected || playable
    ? `var(--game-card-shadow-lift), 0 0 14px ${shapeColor}66`
    : "var(--game-card-shadow)";

  return (
    <div
      onClick={onClick}
      style={{
        width:        w,
        height:       h,
        borderRadius: w * 0.12,
        background:   isWhot ? "linear-gradient(135deg,#D4A820,#F5C842)" : "#1A2744",
        border:       selected
          ? `2.5px solid #D4A820`
          : playable
            ? `2px solid ${shapeColor}`
            : "1.5px solid rgba(255,255,255,0.12)",
        cursor:       onClick ? "pointer" : "default",
        display:      "flex",
        flexDirection: "column",
        alignItems:   "center",
        justifyContent: "space-between",
        padding:      `${w * 0.08}px ${w * 0.07}px`,
        boxShadow:    isWhot
          ? `var(--game-card-shadow-lift), var(--game-gold-pop)`
          : shadow,
        transform:    selected ? "translateY(-10px)" : playable ? "translateY(-5px)" : "none",
        transition:   "transform 0.18s cubic-bezier(0.34,1.56,0.64,1), box-shadow 0.18s",
        flexShrink:   0,
        position:     "relative",
        overflow:     "hidden",
        animation:    shaking ? "card-shake-invalid 0.4s ease both" : undefined,
      }}
    >
      {/* Glossy highlight overlay */}
      <div style={{
        position:   "absolute",
        top:        0, left: 0, right: 0,
        height:     "55%",
        borderRadius: `${w * 0.12}px ${w * 0.12}px 40% 40%`,
        background: "linear-gradient(to bottom, rgba(255,255,255,0.2), rgba(255,255,255,0))",
        pointerEvents: "none",
      }} />

      {/* Whot 20 shimmer border */}
      {isWhot && (
        <div style={{
          position:  "absolute",
          inset:     0,
          borderRadius: "inherit",
          border:    "2px solid transparent",
          backgroundImage: "linear-gradient(#0,#0), linear-gradient(90deg,#D4A820,#F5C842,#D4A820,#F5C842)",
          backgroundOrigin: "border-box",
          backgroundClip: "padding-box, border-box",
          animation: "role-shimmer 2.5s linear infinite",
          backgroundSize: "200% 100%",
          pointerEvents: "none",
        }} />
      )}

      <span style={{
        fontSize:   w * 0.18,
        fontWeight: 900,
        color:      isWhot ? "#000" : shapeColor,
        alignSelf:  "flex-start",
        lineHeight: 1,
        fontVariantNumeric: "tabular-nums",
        position:   "relative", zIndex: 1,
      }}>
        {card.number}
      </span>

      {isWhot ? (
        <div style={{
          fontSize: w * 0.26, fontWeight: 900, color: "#000", lineHeight: 1,
          textShadow: "0 1px 4px rgba(0,0,0,0.25)",
          position: "relative", zIndex: 1,
        }}>W</div>
      ) : card.shape ? (
        <div style={{ position: "relative", zIndex: 1 }}>
          <ShapeSVG shape={card.shape} size={w * 0.52} />
        </div>
      ) : null}

      <span style={{
        fontSize:   w * 0.18,
        fontWeight: 900,
        color:      isWhot ? "#000" : shapeColor,
        alignSelf:  "flex-end",
        lineHeight: 1,
        transform:  "rotate(180deg)",
        fontVariantNumeric: "tabular-nums",
        position:   "relative", zIndex: 1,
      }}>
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
      width:        w,
      height:       h,
      borderRadius: w * 0.12,
      background:   "linear-gradient(135deg,#8B5CF6,#6D28D9)",
      border:       "1.5px solid rgba(139,92,246,0.5)",
      flexShrink:   0,
      boxShadow:    "var(--game-card-shadow)",
      position:     "relative",
      overflow:     "hidden",
    }}>
      {/* Glossy */}
      <div style={{
        position: "absolute", top: 0, left: 0, right: 0, height: "55%",
        borderRadius: `${w * 0.12}px ${w * 0.12}px 40% 40%`,
        background: "linear-gradient(to bottom, rgba(255,255,255,0.18), rgba(255,255,255,0))",
        pointerEvents: "none",
      }}/>
    </div>
  );
}
