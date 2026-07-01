import { useEffect, useRef, useState, RefObject } from "react";

const PULL_THRESHOLD = 72;

export function usePullToRefresh(
  onRefresh: () => Promise<void>,
  scrollRef?: RefObject<HTMLDivElement | null>,
) {
  const [pullY,      setPullY]      = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startY    = useRef(0);
  const pulling   = useRef(false);

  useEffect(() => {
    function onTouchStart(e: TouchEvent) {
      const scrollTop = scrollRef?.current ? scrollRef.current.scrollTop : window.scrollY;
      if (scrollTop > 0) return;
      startY.current = e.touches[0].clientY;
      pulling.current = true;
    }

    function onTouchMove(e: TouchEvent) {
      if (!pulling.current || refreshing) return;
      const delta = e.touches[0].clientY - startY.current;
      if (delta <= 0) { setPullY(0); return; }
      // Dampen pull — rubber-band feel
      setPullY(Math.min(delta * 0.45, PULL_THRESHOLD + 16));
    }

    function onTouchEnd() {
      if (!pulling.current) return;
      pulling.current = false;
      if (pullY >= PULL_THRESHOLD) {
        setRefreshing(true);
        setPullY(PULL_THRESHOLD);
        onRefresh().finally(() => {
          setRefreshing(false);
          setPullY(0);
        });
      } else {
        setPullY(0);
      }
    }

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove",  onTouchMove,  { passive: true });
    window.addEventListener("touchend",   onTouchEnd);
    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove",  onTouchMove);
      window.removeEventListener("touchend",   onTouchEnd);
    };
  }, [refreshing, pullY, onRefresh]);

  const indicatorStyle = {
    position: "fixed" as const,
    top: 0, left: 0, right: 0, zIndex: 999,
    display: "flex", justifyContent: "center", alignItems: "center",
    height: pullY,
    overflow: "hidden",
    transition: pulling.current ? "none" : "height 0.25s ease",
    pointerEvents: "none" as const,
  };

  const ringStyle = {
    width: 32, height: 32, borderRadius: "50%",
    border: "3px solid rgba(212,168,32,0.3)",
    borderTopColor: "#D4A820",
    animation: refreshing ? "spin 0.8s linear infinite" : "none",
    transform: !refreshing ? `rotate(${Math.min((pullY / PULL_THRESHOLD) * 270, 270)}deg)` : undefined,
    transition: "none",
  };

  return { pullY, refreshing, indicatorStyle, ringStyle };
}
