import { Skeleton } from "@/components/ui";

/** Shown while an app screen loads: the 2.0 layout in grey, so nothing jumps. */
export default function Loading() {
  return (
    <main className="c-screen" aria-busy="true" aria-label="Loading">
      <Skeleton h={38} r={19} />
      <Skeleton h={150} r={22} />
      <div className="c-grid2"><Skeleton h={92} r={18} /><Skeleton h={92} r={18} /></div>
      <Skeleton h={64} r={18} />
      <Skeleton h={64} r={18} />
      <Skeleton h={64} r={18} />
    </main>
  );
}
