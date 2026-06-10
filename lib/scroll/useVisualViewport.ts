"use client";

import { useEffect } from "react";

/**
 * Tracks window.visualViewport and writes --visual-viewport-height
 * to document.documentElement as a px value.
 *
 * On iOS, visualViewport shrinks when the keyboard opens.
 * Pages that use calc(var(--visual-viewport-height, 100dvh) - Xpx) will
 * automatically contract so the input bar stays above the keyboard.
 *
 * Call once at the layout level — no need to call it per-page.
 */
export function useVisualViewport() {
  useEffect(() => {
    function update() {
      const h = window.visualViewport?.height ?? window.innerHeight;
      document.documentElement.style.setProperty("--visual-viewport-height", `${h}px`);
    }

    update();

    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener("resize", update, { passive: true });
      vv.addEventListener("scroll", update, { passive: true });
    } else {
      window.addEventListener("resize", update, { passive: true });
    }

    return () => {
      if (vv) {
        vv.removeEventListener("resize", update);
        vv.removeEventListener("scroll", update);
      } else {
        window.removeEventListener("resize", update);
      }
    };
  }, []);
}
