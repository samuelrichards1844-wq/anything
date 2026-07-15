interface PieceProps { color: "w" | "b"; size?: number }

const S = { w: "#F5F0E0", b: "#1A1A2E" };
const ST = { w: "#1A1A2E", b: "#F5F0E0" };

export function King({ color, size = 40 }: PieceProps) {
  const f = S[color]; const s = ST[color];
  return (
    <svg width={size} height={size} viewBox="0 0 40 40">
      <rect x={18} y={2} width={4} height={10} rx={2} fill={f} stroke={s} strokeWidth={1}/>
      <rect x={14} y={6} width={12} height={4} rx={2} fill={f} stroke={s} strokeWidth={1}/>
      <path d="M8 36 C8 24 12 18 20 16 C28 18 32 24 32 36 Z" fill={f} stroke={s} strokeWidth={1.5}/>
      <ellipse cx={20} cy={36} rx={12} ry={3} fill={f} stroke={s} strokeWidth={1}/>
    </svg>
  );
}

export function Queen({ color, size = 40 }: PieceProps) {
  const f = S[color]; const s = ST[color];
  return (
    <svg width={size} height={size} viewBox="0 0 40 40">
      <circle cx={20} cy={5} r={4} fill={f} stroke={s} strokeWidth={1.2}/>
      <circle cx={6} cy={10} r={3} fill={f} stroke={s} strokeWidth={1.2}/>
      <circle cx={34} cy={10} r={3} fill={f} stroke={s} strokeWidth={1.2}/>
      <path d="M6 10 L10 32 L30 32 L34 10 L20 22 Z" fill={f} stroke={s} strokeWidth={1.5}/>
      <ellipse cx={20} cy={34} rx={11} ry={3} fill={f} stroke={s} strokeWidth={1}/>
    </svg>
  );
}

export function Rook({ color, size = 40 }: PieceProps) {
  const f = S[color]; const s = ST[color];
  return (
    <svg width={size} height={size} viewBox="0 0 40 40">
      <rect x={10} y={4} width={4} height={8} rx={1} fill={f} stroke={s} strokeWidth={1}/>
      <rect x={18} y={4} width={4} height={8} rx={1} fill={f} stroke={s} strokeWidth={1}/>
      <rect x={26} y={4} width={4} height={8} rx={1} fill={f} stroke={s} strokeWidth={1}/>
      <rect x={10} y={12} width={20} height={18} rx={2} fill={f} stroke={s} strokeWidth={1.5}/>
      <ellipse cx={20} cy={32} rx={11} ry={3} fill={f} stroke={s} strokeWidth={1}/>
    </svg>
  );
}

export function Bishop({ color, size = 40 }: PieceProps) {
  const f = S[color]; const s = ST[color];
  return (
    <svg width={size} height={size} viewBox="0 0 40 40">
      <circle cx={20} cy={5} r={3} fill={f} stroke={s} strokeWidth={1}/>
      <ellipse cx={20} cy={18} rx={7} ry={13} fill={f} stroke={s} strokeWidth={1.5}/>
      <ellipse cx={20} cy={33} rx={11} ry={3} fill={f} stroke={s} strokeWidth={1}/>
      <line x1={17} y1={8} x2={23} y2={8} stroke={s} strokeWidth={1.5} strokeLinecap="round"/>
    </svg>
  );
}

export function Knight({ color, size = 40 }: PieceProps) {
  const f = S[color]; const s = ST[color];
  return (
    <svg width={size} height={size} viewBox="0 0 40 40">
      <path d="M12 32 C12 22 14 16 18 10 C20 7 24 4 28 5 C26 8 22 10 20 14 C26 12 30 16 28 22 C26 26 24 28 24 32 Z" fill={f} stroke={s} strokeWidth={1.5}/>
      <circle cx={23} cy={9} r={2} fill={s}/>
      <ellipse cx={18} cy={34} rx={11} ry={3} fill={f} stroke={s} strokeWidth={1}/>
    </svg>
  );
}

export function Pawn({ color, size = 40 }: PieceProps) {
  const f = S[color]; const s = ST[color];
  return (
    <svg width={size} height={size} viewBox="0 0 40 40">
      <circle cx={20} cy={10} r={7} fill={f} stroke={s} strokeWidth={1.5}/>
      <path d="M13 28 C13 20 27 20 27 28 L28 32 L12 32 Z" fill={f} stroke={s} strokeWidth={1.5}/>
      <ellipse cx={20} cy={34} rx={10} ry={3} fill={f} stroke={s} strokeWidth={1}/>
    </svg>
  );
}

export function PieceComp({ type, color, size }: { type: string; color: "w" | "b"; size?: number }) {
  const props = { color, size };
  switch (type) {
    case "k": return <King   {...props} />;
    case "q": return <Queen  {...props} />;
    case "r": return <Rook   {...props} />;
    case "b": return <Bishop {...props} />;
    case "n": return <Knight {...props} />;
    case "p": return <Pawn   {...props} />;
    default:  return null;
  }
}
