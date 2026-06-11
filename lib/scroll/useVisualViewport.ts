"use client";

import { useEffect, useLayoutEffect } from "react";

// useLayoutEffect runs synchronously before browser paint on the client,
// ensuring --visual-viewport-height is set before the first frame is drawn.
// On the server (SSR pre-render) we fall back to useEffect (no-op there).
const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

/**
 * Tracks window.visualViewport and writes --visual-viewport-height
 * to document.documentElement as a px value.
 *
 * Uses useLayoutEffect so the variable is set before the first paint —
 * this prevents the 100dvh fallback flashing on iOS where 100dvh can be
 * larger than the visible viewport when the address bar is visible.
 *
 * Listens only to `resize` (NOT `scroll`) — the scroll event fires on
 * every iOS address-bar movement and causes constant layout thrashing.
 *
 * Call once at the layout level — no need to call it per-page.
 */
export function useVisualViewport() {
  useIsomorphicLayoutEffect(() => {
    let raf = 0;
    function update() {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const h = window.visualViewport?.height ?? window.innerHeight;
        document.documentElement.style.setProperty("--visual-viewport-height", `${h}px`);
      });
    }

    // Set synchronously first (before rAF) so the value is available
    // on the very first layout pass.
    const h0 = window.visualViewport?.height ?? window.innerHeight;
    document.documentElement.style.setProperty("--visual-viewport-height", `${h0}px`);
    document.documentElement.style.setProperty("--viewport-offset-top", "0px");

    // scroll listener: iOS shifts visualViewport.offsetTop before the keyboard
    // resize settles, making content appear to jump upward. We write the offset
    // as a CSS variable so translateY() in the page root can compensate — pure
    // CSS repaint, no React state change, no re-render.
    function onScroll() {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const offset = window.visualViewport?.offsetTop ?? 0;
        document.documentElement.style.setProperty("--viewport-offset-top", `${offset}px`);
      });
    }

    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener("resize", update, { passive: true });
      vv.addEventListener("scroll", onScroll, { passive: true });
    } else {
      window.addEventListener("resize", update, { passive: true });
    }

    return () => {
      cancelAnimationFrame(raf);
      if (vv) {
        vv.removeEventListener("resize", update);
        vv.removeEventListener("scroll", onScroll);
      } else {
        window.removeEventListener("resize", update);
      }
    };
  }, []);
}
