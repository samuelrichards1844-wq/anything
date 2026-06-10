import { useEffect } from "react";

export function useScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked) return;
    const scrollY = window.scrollY;
    document.body.classList.add("scroll-locked");
    document.body.style.top = `-${scrollY}px`;
    return () => {
      document.body.classList.remove("scroll-locked");
      document.body.style.top = "";
      window.scrollTo(0, scrollY);
    };
  }, [locked]);
}
