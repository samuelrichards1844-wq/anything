"use client";
import { useTheme } from "@/lib/theme/ThemeContext";
import { Sun, Moon } from "lucide-react";

export default function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const isLight = theme === "light";

  return (
    <button
      onClick={toggle}
      title={isLight ? "Switch to dark mode" : "Switch to light mode"}
      style={{
        width: 38, height: 38,
        borderRadius: 10,
        background: isLight ? "rgba(212,168,32,0.12)" : "rgba(255,255,255,0.06)",
        border: `1px solid ${isLight ? "rgba(212,168,32,0.25)" : "rgba(255,255,255,0.10)"}`,
        cursor: "pointer",
        display: "flex", alignItems: "center", justifyContent: "center",
        transition: "all 0.2s",
        flexShrink: 0,
      }}
    >
      {isLight
        ? <Moon size={17} color="#D4A820" strokeWidth={1.8} />
        : <Sun  size={17} color="rgba(255,255,255,0.65)" strokeWidth={1.8} />}
    </button>
  );
}
