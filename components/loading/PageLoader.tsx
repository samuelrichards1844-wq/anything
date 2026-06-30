export function PageLoader({ message }: { message?: string }) {
  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 9999,
      background: "#050D18",
      display: "flex", flexDirection: "column",
      alignItems: "center", justifyContent: "center",
      gap: 32,
      animation: "celeray-fade-in 0.3s ease-out forwards",
    }}>
      {/* Top progress bar */}
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 2, background: "transparent" }}>
        <div style={{
          height: "100%",
          background: "linear-gradient(90deg, #D4A820, #F0C93A, #D4A820)",
          animation: "celeray-progress 2s ease-in-out infinite",
          borderRadius: "0 2px 2px 0",
        }} />
      </div>

      {/* Logo + underline + dots */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
        {/* Wordmark */}
        <div style={{
          fontFamily: "system-ui, -apple-system, sans-serif",
          fontWeight: 800,
          fontSize: "clamp(28px, 6vw, 40px)",
          background: "linear-gradient(90deg, rgba(212,168,32,0.4) 0%, rgba(212,168,32,0.4) 30%, rgba(240,201,58,1) 45%, rgba(255,255,255,1) 50%, rgba(240,201,58,1) 55%, rgba(212,168,32,0.4) 70%, rgba(212,168,32,0.4) 100%)",
          backgroundSize: "400px 100%",
          backgroundClip: "text",
          WebkitBackgroundClip: "text",
          WebkitTextFillColor: "transparent",
          animation: "celeray-shimmer 2.2s linear infinite",
        }}>
          Celeray
        </div>

        {/* Gold underline */}
        <div style={{
          height: 1,
          width: 40,
          background: "linear-gradient(90deg, transparent, #D4A820, transparent)",
          margin: "0 auto",
          animation: "celeray-breathe 2s ease-in-out infinite",
        }} />

        {/* Three dots */}
        <div style={{ display: "flex", gap: 6 }}>
          {[0, 0.2, 0.4].map((delay, i) => (
            <div key={i} style={{
              width: 5, height: 5, borderRadius: "50%",
              background: "rgba(212,168,32,0.6)",
              animation: `celeray-breathe 1.2s ease-in-out ${delay}s infinite`,
            }} />
          ))}
        </div>

        {/* Optional message */}
        {message && (
          <div style={{
            fontFamily: "system-ui, -apple-system, sans-serif",
            fontSize: 12,
            color: "rgba(255,255,255,0.3)",
            letterSpacing: "0.04em",
            textAlign: "center",
            marginTop: 4,
          }}>
            {message}
          </div>
        )}
      </div>
    </div>
  );
}

export default PageLoader;
