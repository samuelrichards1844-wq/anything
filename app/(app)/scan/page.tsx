"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { Camera, Share2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Segmented, SubHeader, useToast } from "@/components/ui";
import { handle } from "@/lib/format";

type Detector = { detect(src: CanvasImageSource): Promise<{ rawValue: string }[]> };
type DetectorCtor = new (o: { formats: string[] }) => Detector;

export default function ScanPage() {
  const router = useRouter();
  const toast = useToast();
  const [tab, setTab] = useState<"mine" | "scan">("mine");
  const [me, setMe] = useState<{ id: string; full_name: string | null; username: string | null } | null>(null);
  const [camError, setCamError] = useState("");
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    (async () => {
      const sb = createClient();
      const { data: { user } } = await sb.auth.getUser();
      if (!user) return;
      const { data } = await sb.from("profiles").select("id,full_name,username").eq("id", user.id).single();
      setMe(data);
    })();
  }, []);

  useEffect(() => {
    if (tab !== "scan") return;
    const Ctor = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
    if (!Ctor) { setCamError("This browser can't scan codes. Use your phone's camera app instead; Celeray codes open here."); return; }
    let stream: MediaStream | null = null;
    let stop = false;
    const detector = new Ctor({ formats: ["qr_code"] });
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (!video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        const tick = async () => {
          if (stop || !video.current) return;
          try {
            const found = await detector.detect(video.current);
            const raw = found[0]?.rawValue;
            if (raw) {
              const url = new URL(raw, window.location.origin);
              if (url.origin === window.location.origin) { stop = true; router.push(url.pathname + url.search); return; }
              toast.show("That isn't a Celeray code.");
            }
          } catch { /* frame not ready */ }
          setTimeout(tick, 350);
        };
        tick();
      } catch {
        setCamError("Allow camera access to scan a code.");
      }
    })();
    return () => { stop = true; stream?.getTracks().forEach(t => t.stop()); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const link = me && typeof window !== "undefined" ? `${window.location.origin}/u/${me.id}` : "";

  function share() {
    if (!link) return;
    if (navigator.share) navigator.share({ title: "My Celeray profile", url: link }).catch(() => {});
    else navigator.clipboard?.writeText(link).then(() => toast.show("Link copied"));
  }

  return (
    <main className="c-screen no-nav">
      <SubHeader title="Scan" backHref="/home" />
      <Segmented value={tab} onChange={v => { setCamError(""); setTab(v); }} options={[{ value: "mine", label: "My code" }, { value: "scan", label: "Scan a code" }]} />

      {tab === "mine" ? (
        <section className="c-card" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, textAlign: "center", padding: 24 }}>
          <div style={{ background: "#fff", padding: 14, borderRadius: 18, border: "1px solid var(--c-line)" }}>
            {link ? <QRCodeSVG value={link} size={210} fgColor="#14201B" level="M" /> : <div style={{ width: 210, height: 210 }} />}
          </div>
          <div>
            <div className="c-h2">{me ? handle(me) : ""}</div>
            <div className="c-small">Others scan this to open your profile, message you or send you money.</div>
          </div>
          <button type="button" className="c-btn" onClick={share}><Share2 size={17} /> Share</button>
        </section>
      ) : (
        <section className="c-card dark" style={{ padding: 0, overflow: "hidden", position: "relative", aspectRatio: "3 / 4" }}>
          {camError ? (
            <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, padding: 24, textAlign: "center" }}>
              <Camera size={32} /><div className="c-small">{camError}</div>
            </div>
          ) : (
            <>
              <video ref={video} playsInline muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              <div style={{ position: "absolute", inset: "18%", border: "3px solid #7BC4A0", borderRadius: 20 }} />
              <div className="c-small" style={{ position: "absolute", bottom: 16, width: "100%", textAlign: "center" }}>Point at a Celeray QR code</div>
            </>
          )}
        </section>
      )}
      <div className="c-small" style={{ textAlign: "center" }}>You can scan to open a member&apos;s profile, pay them or start a chat.</div>
      {toast.node}
    </main>
  );
}
