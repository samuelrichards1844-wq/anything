import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

export function useScrollRestoration(key?: string) {
  const pathname = usePathname();
  const scrollRef = useRef<HTMLDivElement>(null);
  const storageKey = key ?? `scroll:${pathname}`;

  // Restore saved position after mount
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const saved = sessionStorage.getItem(storageKey);
    if (saved !== null) el.scrollTop = Number(saved);
  }, [storageKey]);

  // Save position on scroll
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    function onScroll() {
      requestAnimationFrame(() => {
        if (scrollRef.current) sessionStorage.setItem(storageKey, String(scrollRef.current.scrollTop));
      });
    }
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [storageKey]);

  return scrollRef;
}
