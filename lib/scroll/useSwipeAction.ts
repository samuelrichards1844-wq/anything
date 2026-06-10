import { useRef } from "react";

type SwipeOptions = {
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  threshold?: number;
};

export function useSwipeAction({ onSwipeLeft, onSwipeRight, threshold = 56 }: SwipeOptions) {
  const startX   = useRef(0);
  const startY   = useRef(0);
  const tracking = useRef(false);

  function onTouchStart(e: React.TouchEvent) {
    startX.current   = e.touches[0].clientX;
    startY.current   = e.touches[0].clientY;
    tracking.current = true;
  }

  function onTouchEnd(e: React.TouchEvent) {
    if (!tracking.current) return;
    tracking.current = false;
    const dx = e.changedTouches[0].clientX - startX.current;
    const dy = e.changedTouches[0].clientY - startY.current;
    if (Math.abs(dy) > Math.abs(dx)) return; // mostly vertical — ignore
    if (dx < -threshold && onSwipeLeft)  onSwipeLeft();
    if (dx >  threshold && onSwipeRight) onSwipeRight();
  }

  function onTouchCancel() { tracking.current = false; }

  return {
    onTouchStart,
    onTouchEnd,
    onTouchCancel,
    style: { touchAction: "pan-y" as const },
  };
}
