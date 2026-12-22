// Shared by server and client components. It must stay out of components/ui
// ("use client"), because server components can't call functions from there.

export type Tone = "green" | "warm" | "dark";

/** Picks a stable avatar tone from an id, so the same person keeps the same colour. */
export function toneFor(id?: string | null): Tone {
  if (!id) return "green";
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(h) % 3 === 1 ? "warm" : "green";
}
