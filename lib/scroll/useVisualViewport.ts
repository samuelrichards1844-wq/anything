"use client";

import { useEffect, useLayoutEffect } from "react";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

/**
 * Tracks window.visualViewport and writes two CSS variables to <html>:
 *   --visual-viewport-height  — current visual-viewport height in px
 *   --viewport-offset-top     — iOS scroll offset applied when keyboard opens
 *
 * Both variables are updated in the same synchronous call on every
 * resize OR scroll event so the container height and translateY compensation
 * always change atomically.  Keeping them in separate handlers (or using rAF)
 * causes a 1-frame window where translateY is updated but height is not,
 * which places the bottom of the container (the input bar) inside the
 * keyboard area — visible as white space below the last message.
 */
export function useVisualViewport() {
  useIsomorphicLayoutEffect(() => {
    function update() {
      const vv = window.visualViewport;
      const h      = vv?.height    ?? window.innerHeight;
      const offset = vv?.offsetTop ?? 0;
      document.documentElement.style.setProperty("--visual-viewport-height", `${h}px`);
      document.documentElement.style.setProperty("--viewport-offset-top",    `${offset}px`);
    }

    // Synchronous init — value is available on the very first layout pass.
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
