"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const NAV = [
  { href: "/admin",                icon: "⊞",  label: "Overview"      },
  { href: "/admin/users",          icon: "👥", label: "Users"         },
  { href: "/admin/transactions",   icon: "💳", label: "Transactions"  },
  { href: "/admin/communities",    icon: "🏘️", label: "Communities"   },
  { href: "/admin/flags",          icon: "🚩", label: "Flags"         },
  { href: "/admin/cely",           icon: "🪙", label: "$CELY"         },
  { href: "/admin/logs",           icon: "📋", label: "Activity Log"  },
  { href: "/admin/payouts",        icon: "🎂", label: "Payout Engine" },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router   = useRouter();
  const pathname = usePathname();
  const supabase = createClient();
  const [admin,    setAdmin]    = useState<{ full_name: string } | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    async function check() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push("/login"); return; }
      const { data } = await supabase
        .from("profiles")
        .select("full_name, is_admin")
        .eq("id", user.id)
        .single();
      if (!data?.is_admin) { router.push("/dashboard"); return; }
      setAdmin({ full_name: data.full_name });
      setChecking(false);
    }
    check();
  }, []);

  if (checking) {
    return (
      <div style={{ minHeight: "100vh", background: "#050D18", display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 12 }}>
        <div style={{ fontSize: 28 }}>🔐</div>
        <div style={{ color: "rgba(255,255,255,0.4)", fontSize: 14, fontFamily: "DM Sans, sans-serif" }}>
          Verifying admin access…
        </div>
      </div>
    );
  }

  const goldText = {
    background: "linear-gradient(135deg,#D4A820,#F0C93A)",
    WebkitBackgroundClip: "text" as const,
    WebkitTextFillColor: "transparent" as const,
    backgroundClip: "text" as const,
  };

  return (
    <div style={{ minHeight: "100vh", background: "#050D18", display: "flex", fontFamily: "DM Sans, sans-serif" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:wght@400;500;600;700&display=swap');
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.08); border-radius: 2px; }
        .nav-link:hover { background: rgba(255,255,255,0.05) !important; color: rgba(255,255,255,0.8) !important; }
        [data-theme="light"] .nav-link:hover { background: var(--bg-card-hover) !important; color: var(--text-primary) !important; }
        [data-theme="light"] ::-webkit-scrollbar-thumb { background: var(--scrollbar-thumb); }
      `}</style>

      {/* Sidebar */}
      <div style={{ width: 240, flexShrink: 0, background: "#060E1A", borderRight: "1px solid rgba(255,255,255,0.06)", position: "sticky", top: 0, height: "100vh", display: "flex", flexDirection: "column" }}>

        {/* Logo */}
        <div style={{ padding: "22px 20px", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
          <div style={{ fontFamily: "Syne, sans-serif", fontWeight: 800, fontSize: 20, color: "white" }}>
            Celer<span style={goldText}>ay</span>
          </div>
          <div style={{ marginTop: 6, display: "inline-flex", alignItems: "center", gap: 6, padding: "3px 10px", borderRadius: 99, background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.25)" }}>
            <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#EF4444" }} />
            <span style={{ fontSize: 10, fontWeight: 700, color: "#FCA5A5", textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Admin Panel
            </span>
          </div>
        </div>

        {/* Nav */}
        <nav style={{ flex: 1, padding: "12px 10px", display: "flex", flexDirection: "column", gap: 2, overflowY: "auto" }}>
          {NAV.map(n => {
            const active = pathname === n.href;
            return (
              <Link
                key={n.href}
                href={n.href}
                className="nav-link"
                style={{
                  display: "flex", alignItems: "center", gap: 10,
                  padding: "9px 12px", borderRadius: 10, textDecoration: "none",
                  background: active ? "rgba(212,168,32,0.1)" : "transparent",
                  border: active ? "1px solid rgba(212,168,32,0.2)" : "1px solid transparent",
                  color: active ? "#F0C93A" : "rgba(255,255,255,0.45)",
                  fontWeight: active ? 700 : 500, fontSize: 14,
                  transition: "all 0.15s",
                }}
              >
                <span style={{ fontSize: 16, width: 20, textAlign: "center" }}>{n.icon}</span>
                {n.label}
              </Link>
            );
          })}
        </nav>

        {/* Back to app */}
        <div style={{ padding: "14px 10px", borderTop: "1px solid rgba(255,255,255,0.06)" }}>
          <Link href="/dashboard" style={{
            display: "flex", alignItems: "center", gap: 10,
            padding: "9px 12px", borderRadius: 10, textDecoration: "none",
            background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)",
            color: "rgba(255,255,255,0.4)", fontSize: 13, fontWeight: 600,
            transition: "all 0.15s",
          }}>
            ← Back to App
          </Link>
        </div>

        {/* Admin strip */}
        <div style={{ padding: "12px 14px", background: "#040B16", borderTop: "1px solid rgba(255,255,255,0.06)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ width: 30, height: 30, borderRadius: "50%", background: "rgba(239,68,68,0.2)", border: "1px solid rgba(239,68,68,0.3)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, color: "#FCA5A5", fontWeight: 800, fontFamily: "Syne, sans-serif" }}>
              {admin?.full_name?.[0]?.toUpperCase()}
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: "white" }}>{admin?.full_name?.split(" ")[0]}</div>
              <div style={{ fontSize: 10, color: "#FCA5A5", fontWeight: 600 }}>Super Admin</div>
            </div>
          </div>
        </div>
      </div>

      {/* Main */}
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        <div style={{ background: "rgba(5,13,24,0.9)", backdropFilter: "blur(16px)", borderBottom: "1px solid rgba(255,255,255,0.06)", padding: "0 28px", height: 56, display: "flex", alignItems: "center", justifyContent: "space-between", position: "sticky", top: 0, zIndex: 100 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: "rgba(255,255,255,0.5)" }}>
            {NAV.find(n => n.href === pathname)?.label || "Admin"}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#22C55E", animation: "pulse 2s infinite" }} />
            <span style={{ fontSize: 12, color: "#22C55E", fontWeight: 600 }}>System Online</span>
          </div>
        </div>
        <main style={{ flex: 1, padding: "28px", overflowY: "auto" }}>
          {children}
        </main>
      </div>
    </div>
  );
}