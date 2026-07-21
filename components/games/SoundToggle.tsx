"use client";
import { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import soundManager from "@/lib/sound/SoundManager";

export default function SoundToggle() {
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    setEnabled(soundManager.isSoundEnabled());
  }, []);

  function toggle() {
    const next = !enabled;
    soundManager.setSoundEnabled(next);
    setEnabled(next);
  }

  return (
    <button
      onClick={toggle}
      title={enabled ? "Mute sounds" : "Enable sounds"}
      style={{
        width: 38, height: 38,
        borderRadius: 10,
        background: "var(--bg-card)",
        border: "1px solid var(--border-default)",
        cursor: "pointer",
        display: "flex", alignItems: "center", justifyContent: "center",
        transition: "all 0.2s",
        flexShrink: 0,
      }}
    >
      {enabled
        ? <Volume2 size={16} color="rgba(255,255,255,0.65)" strokeWidth={1.8} />
        : <VolumeX  size={16} color="var(--text-muted)"             strokeWidth={1.8} />}
    </button>
  );
}
