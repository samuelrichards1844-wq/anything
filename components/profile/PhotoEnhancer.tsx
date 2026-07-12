"use client";

import { useEffect, useRef, useState } from "react";
import { Sparkles, X, Check, ImageIcon } from "lucide-react";

interface Props {
  file: File;
  onAccept: (file: File) => void;
  onCancel: () => void;
}

function extractDominantColor(img: HTMLImageElement): [number, number, number] {
  const canvas = document.createElement("canvas");
  const SIZE = 64;
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 0, SIZE, SIZE);
  const { data } = ctx.getImageData(0, 0, SIZE, SIZE);

  const buckets: Record<string, number> = {};
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const r = Math.round(data[i] / 32) * 32;
    const g = Math.round(data[i + 1] / 32) * 32;
    const b = Math.round(data[i + 2] / 32) * 32;
    const key = `${r},${g},${b}`;
    buckets[key] = (buckets[key] || 0) + 1;
  }

  const [top] = Object.entries(buckets).sort((a, b) => b[1] - a[1]);
  if (!top) return [200, 210, 220];
  return top[0].split(",").map(Number) as [number, number, number];
}

function softenColor(r: number, g: number, b: number): string {
  // Push toward a light pastel — blend 60% toward white
  const lr = Math.round(r + (255 - r) * 0.6);
  const lg = Math.round(g + (255 - g) * 0.6);
  const lb = Math.round(b + (255 - b) * 0.6);
  return `rgb(${lr},${lg},${lb})`;
}

function hexFromRgb(r: number, g: number, b: number): string {
  return `#${[r, g, b].map(v => v.toString(16).padStart(2, "0")).join("")}`;
}

export default function PhotoEnhancer({ file, onAccept, onCancel }: Props) {
  const [step, setStep]           = useState<"preview" | "enhancing" | "done" | "error">("preview");
  const [statusText, setStatusText] = useState("");
  const [originalUrl, setOriginalUrl] = useState("");
  const [enhancedUrl, setEnhancedUrl] = useState("");
  const [dominantHex, setDominantHex] = useState("");
  const enhancedBlobRef = useRef<Blob | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setOriginalUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function enhance() {
    setStep("enhancing");
    setStatusText("Analysing colours…");

    try {
      // ── Step 1: extract dominant color from original ──────────────────
      const img = new Image();
      img.crossOrigin = "anonymous";
      await new Promise<void>((res, rej) => {
        img.onload  = () => res();
        img.onerror = rej;
        img.src = URL.createObjectURL(file);
      });

      const [dr, dg, db] = extractDominantColor(img);
      const bgColor = softenColor(dr, dg, db);
      // display hex is the softened colour
      const softenedR = Math.round(dr + (255 - dr) * 0.6);
      const softenedG = Math.round(dg + (255 - dg) * 0.6);
      const softenedB = Math.round(db + (255 - db) * 0.6);
      setDominantHex(hexFromRgb(softenedR, softenedG, softenedB));

      // ── Step 2: remove background (lazy-import to avoid SSR) ─────────
      setStatusText("Removing background… (first run may take ~20s)");
      const { removeBackground } = await import("@imgly/background-removal");
      const faceBlob: Blob = await removeBackground(file, {
        model: "isnet_quint8",
        output: { format: "image/png", quality: 0.95 },
      });

      // ── Step 3: composite onto passport canvas ────────────────────────
      setStatusText("Composing passport photo…");
      const faceImg = new Image();
      await new Promise<void>((res, rej) => {
        faceImg.onload  = () => res();
        faceImg.onerror = rej;
        faceImg.src = URL.createObjectURL(faceBlob);
      });

      // Passport: 35mm × 45mm → 350 × 450px at 10px/mm
      const W = 350, H = 450;
      const canvas = document.createElement("canvas");
      canvas.width  = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d")!;

      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, W, H);

      const scale = Math.min(W / faceImg.width, H / faceImg.height);
      const sw = faceImg.width  * scale;
      const sh = faceImg.height * scale;
      ctx.drawImage(faceImg, (W - sw) / 2, (H - sh) / 2, sw, sh);

      const resultBlob: Blob = await new Promise(res =>
        canvas.toBlob(b => res(b!), "image/jpeg", 0.95)
      );

      enhancedBlobRef.current = resultBlob;
      setEnhancedUrl(URL.createObjectURL(resultBlob));
      setStep("done");
    } catch (err) {
      console.error("[PhotoEnhancer]", err);
      setStep("error");
    }
  }

  function useOriginal() {
    onAccept(file);
  }

  function useEnhanced() {
    if (!enhancedBlobRef.current) return;
    onAccept(new File([enhancedBlobRef.current], "avatar_enhanced.jpg", { type: "image/jpeg" }));
  }

  return (
    <div
      style={{ position: "fixed", inset: 0, zIndex: 2000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
      onClick={onCancel}
    >
      <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.82)", backdropFilter: "blur(10px)" }} />

      <div
        style={{
          position: "relative", zIndex: 1, width: "100%", maxWidth: 460,
          background: "var(--bg-secondary)", border: "1px solid var(--border-default)",
          borderRadius: 20, padding: 24, maxHeight: "92vh", overflowY: "auto",
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 22 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 16, color: "var(--text-primary)" }}>
            <Sparkles size={16} color="#D4A820" strokeWidth={2} />
            Enhance Photo
          </div>
          <button
            onClick={onCancel}
            style={{ width: 28, height: 28, borderRadius: "50%", background: "var(--bg-card-hover)", border: "none", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
          >
            <X size={14} color="var(--text-muted)" />
          </button>
        </div>

        {/* ── STEP: preview ── */}
        {step === "preview" && (
          <>
            <div style={{ display: "flex", justifyContent: "center", marginBottom: 18 }}>
              {originalUrl && (
                <img
                  src={originalUrl}
                  alt="Preview"
                  style={{ width: 160, height: 160, objectFit: "cover", borderRadius: 12, border: "1px solid var(--border-default)" }}
                />
              )}
            </div>

            <div style={{ background: "rgba(212,168,32,0.06)", border: "1px solid rgba(212,168,32,0.18)", borderRadius: 12, padding: "12px 14px", marginBottom: 20 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#D4A820", marginBottom: 4 }}>What enhancement does</div>
              <ul style={{ margin: 0, padding: "0 0 0 16px", fontSize: 12, color: "var(--text-muted)", lineHeight: 1.8 }}>
                <li>Removes the background from your photo</li>
                <li>Replaces it with your photo's dominant colour</li>
                <li>Crops to standard passport size (35 × 45 mm)</li>
              </ul>
            </div>

            <div style={{ display: "flex", gap: 10 }}>
              <button
                onClick={useOriginal}
                style={{ flex: 1, padding: "11px", borderRadius: 10, border: "1px solid var(--border-default)", background: "var(--bg-card)", color: "var(--text-primary)", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 13, cursor: "pointer" }}
              >
                Use as-is
              </button>
              <button
                onClick={enhance}
                style={{ flex: 2, padding: "11px", borderRadius: 10, border: "none", background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 13, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 7 }}
              >
                <Sparkles size={14} strokeWidth={2.5} /> Enhance photo
              </button>
            </div>
          </>
        )}

        {/* ── STEP: enhancing ── */}
        {step === "enhancing" && (
          <div style={{ textAlign: "center", padding: "36px 0" }}>
            <div style={{
              width: 60, height: 60, borderRadius: "50%",
              background: "rgba(212,168,32,0.1)", border: "2px solid rgba(212,168,32,0.3)",
              display: "flex", alignItems: "center", justifyContent: "center",
              margin: "0 auto 18px",
              animation: "enhancer-spin 1.4s linear infinite",
            }}>
              <Sparkles size={26} color="#D4A820" strokeWidth={1.8} />
            </div>
            <style>{`@keyframes enhancer-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
            <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 15, color: "var(--text-primary)", marginBottom: 8 }}>
              {statusText || "Processing…"}
            </div>
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
              First run downloads the AI model — this takes ~20 seconds.<br />Subsequent runs are much faster.
            </div>
          </div>
        )}

        {/* ── STEP: done ── */}
        {step === "done" && (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 14 }}>
              <div>
                <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.07em", textAlign: "center", marginBottom: 6 }}>Original</div>
                <img src={originalUrl} alt="Original" style={{ width: "100%", aspectRatio: "7/9", objectFit: "cover", borderRadius: 10, border: "1px solid var(--border-default)" }} />
              </div>
              <div>
                <div style={{ fontSize: 10, fontWeight: 700, color: "#D4A820", textTransform: "uppercase", letterSpacing: "0.07em", textAlign: "center", marginBottom: 6 }}>Enhanced ✦</div>
                <img src={enhancedUrl} alt="Enhanced" style={{ width: "100%", aspectRatio: "7/9", objectFit: "cover", borderRadius: 10, border: "2px solid rgba(212,168,32,0.45)" }} />
              </div>
            </div>

            {dominantHex && (
              <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 12px", background: "var(--bg-card)", border: "1px solid var(--border-subtle)", borderRadius: 10, marginBottom: 16 }}>
                <div style={{ width: 22, height: 22, borderRadius: 6, background: dominantHex, border: "1px solid rgba(255,255,255,0.15)", flexShrink: 0 }} />
                <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Background matched to photo's dominant colour</span>
              </div>
            )}

            <div style={{ display: "flex", gap: 10 }}>
              <button
                onClick={useOriginal}
                style={{ flex: 1, padding: "11px", borderRadius: 10, border: "1px solid var(--border-default)", background: "var(--bg-card)", color: "var(--text-muted)", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 13, cursor: "pointer" }}
              >
                Use original
              </button>
              <button
                onClick={useEnhanced}
                style={{ flex: 2, padding: "11px", borderRadius: 10, border: "none", background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 13, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 7 }}
              >
                <Check size={15} strokeWidth={2.5} /> Use enhanced
              </button>
            </div>
          </>
        )}

        {/* ── STEP: error ── */}
        {step === "error" && (
          <>
            <div style={{ textAlign: "center", padding: "28px 0 20px" }}>
              <ImageIcon size={36} color="var(--icon-muted)" strokeWidth={1.2} style={{ marginBottom: 12 }} />
              <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontSize: 14, color: "var(--text-primary)", marginBottom: 6 }}>Enhancement failed</div>
              <div style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.6 }}>
                The background removal model couldn't process this image.<br />You can still upload the original.
              </div>
            </div>
            <button
              onClick={useOriginal}
              style={{ width: "100%", padding: "12px", borderRadius: 10, border: "none", background: "linear-gradient(135deg,#D4A820,#F0C93A)", color: "#050D18", fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 13, cursor: "pointer" }}
            >
              Upload original photo
            </button>
          </>
        )}
      </div>
    </div>
  );
}
