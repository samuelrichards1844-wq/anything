import { useEffect, useRef, useState } from "react";

export function useCollapsingHeader(collapsibleHeight = 52) {
  const [collapsed, setCollapsed] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastScrollY = useRef(0);

  useEffect(() => {
    const el = scrollRef.current;

    function handleScroll() {
      requestAnimationFrame(() => {
        const scrollY = el ? el.scrollTop : window.scrollY;
        const delta = scrollY - lastScrollY.current;
        lastScrollY.current = scrollY;

        if (scrollY < 8) {
          setCollapsed(false);
        } else if (delta > 4) {
          setCollapsed(true);
        } else if (delta < -4) {
          setCollapsed(false);
        }
      });
    }

    const target = el ?? window;
    target.addEventListener("scroll", handleScroll as EventListener, { passive: true });
    return () => target.removeEventListener("scroll", handleScroll as EventListener);
  }, []);

  const collapsibleStyle = {
    height: collapsed ? 0 : collapsibleHeight,
    overflow: "hidden",
    transition: "height 0.25s ease",
    opacity: collapsed ? 0 : 1,
  } as const;

  return { scrollRef, collapsed, collapsibleStyle };
}
