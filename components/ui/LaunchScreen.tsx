import { LogoMark, Wordmark } from "@/components/ui/Brand";

/** The 2.0 launch screen: the mark and wordmark on Celeray green, with a quiet pulse. */
export default function LaunchScreen() {
  return (
    <div className="c-app" style={{ background: "var(--c-green)" }}>
      <main aria-busy="true" aria-label="Loading Celeray" style={{
        minHeight: "100dvh", display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "center", gap: 18, color: "#fff",
      }}>
        <div className="c-launch-mark"><LogoMark size={46} onDark /></div>
        <Wordmark size={40} color="#fff" />
      </main>
    </div>
  );
}
