// Celeray mark: two linked rings (you and your community).
export function LogoMark({ size = 56, onDark = false }: { size?: number; onDark?: boolean }) {
  const a = onDark ? "#FFFFFF" : "var(--c-green)";
  const b = onDark ? "rgba(255,255,255,0.55)" : "#7BC4A0";
  return (
    <svg width={size * 1.6} height={size} viewBox="0 0 80 50" aria-hidden="true">
      <circle cx="25" cy="25" r="19" fill="none" stroke={a} strokeWidth="6" />
      <circle cx="55" cy="25" r="19" fill="none" stroke={b} strokeWidth="6" />
    </svg>
  );
}

export function Wordmark({ size = 40, color }: { size?: number; color?: string }) {
  return (
    <span style={{
      fontFamily: "var(--font-grotesk), var(--font-inter), sans-serif", fontWeight: 700,
      fontSize: size, letterSpacing: "-0.03em", color: color ?? "var(--c-ink)", lineHeight: 1,
    }}>celeray</span>
  );
}
