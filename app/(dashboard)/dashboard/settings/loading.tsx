import { Skeleton } from "@/components/loading/Skeleton";

export default function SettingsLoading() {
  return (
    <div style={{ padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>
      <Skeleton width={160} height={28} radius={10} />
      {[...Array(3)].map((_, s) => (
        <div key={s} style={{ display: "flex", flexDirection: "column", gap: 0, borderRadius: 16, overflow: "hidden", border: "1px solid var(--border-subtle)" }}>
          <div style={{ padding: "10px 16px", background: "var(--bg-secondary)" }}>
            <Skeleton width={120} height={13} radius={6} />
          </div>
          {[...Array(3)].map((_, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", borderTop: "1px solid var(--border-subtle)", background: "var(--bg-card)" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <Skeleton width={140} height={14} radius={7} />
                <Skeleton width={100} height={11} radius={5} />
              </div>
              <Skeleton width={44} height={26} radius={13} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
