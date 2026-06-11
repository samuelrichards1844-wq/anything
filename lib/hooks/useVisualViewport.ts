"use client";

import { useEffect, useState } from "react";

export function useVisualViewport(): number {
  const [height, setHeight] = useState<number>(() => {
    if (typeof window === "undefined") return 800;
    return window.visualViewport?.height ?? window.innerHeight;
  });

  useEffect(() => {
    const vp = window.visualViewport;
    if (!vp) {
      function onResize() { setHeight(window.innerHeight); }
      window.addEventListener("resize", onResize);
      return () => window.removeEventListener("resize", onResize);
    }

    function update() { setHeight(vp!.height); }
    vp.addEventListener("resize", update);
    vp.addEventListener("scroll", update);
    return () => {
      vp.removeEventListener("resize", update);
      vp.removeEventListener("scroll", update);
    };
  }, []);

  return height;
}
