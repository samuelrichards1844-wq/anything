"use client";

import { useEffect } from "react";

/**
 * Fallback for browsers without CSS scroll-driven animations: marks
 * <html data-c-scrolled> once the page leaves the top, so sticky headers
 * switch to their compact state. Reads scroll position at most once a frame.
 */
export default function ScrollState() {
  useEffect(() => {
    if (typeof CSS !== "undefined" && CSS.supports("animation-timeline: scroll()")) return;
    const root = document.documentElement;
    let frame = 0;
    let on = false;
    const update = () => {
      frame = 0;
      // A little hysteresis so the header doesn't flicker at the threshold.
      const y = window.scrollY;
      const next = on ? y > 4 : y > 16;
      if (next !== on) {
        on = next;
        if (on) root.setAttribute("data-c-scrolled", "");
        else root.removeAttribute("data-c-scrolled");
      }
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
      root.removeAttribute("data-c-scrolled");
    };
  }, []);
  return null;
}
