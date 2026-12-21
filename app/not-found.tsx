import Link from "next/link";
import { Hammer } from "lucide-react";

// Shown for any address that does not exist yet. While Celeray 2.0 is
// being built, most of these are screens that are on their way.
export default function NotFound() {
  return (
    <div className="c-app">
      <main className="c-screen no-nav" style={{ minHeight: "100dvh", justifyContent: "center" }}>
        <section className="c-card" style={{ textAlign: "center", padding: "36px 22px" }}>
          <div className="c-icon-tile" style={{ margin: "0 auto 14px", width: 64, height: 64, borderRadius: 18 }}>
            <Hammer size={28} />
          </div>
          <h1 className="c-h2">This screen is on its way</h1>
          <p className="c-small" style={{ fontSize: 15, margin: "10px auto 22px", maxWidth: 320 }}>
            We&apos;re rebuilding Celeray screen by screen. This one isn&apos;t ready yet.
          </p>
          <Link href="/home" className="c-btn block">Back to Home</Link>
        </section>
      </main>
    </div>
  );
}
