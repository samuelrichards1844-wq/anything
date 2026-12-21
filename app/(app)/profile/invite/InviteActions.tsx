"use client";

import { Copy, Share2 } from "lucide-react";
import { useToast } from "@/components/ui";

export default function InviteActions({ code, communityName }: { code: string | null; communityName: string | null }) {
  const toast = useToast();
  const text = code
    ? `Join ${communityName} on Celeray. Sign up and enter code ${code}.`
    : "Join me on Celeray, where communities celebrate birthdays and save together.";
  function share() {
    const url = `${window.location.origin}/signup`;
    if (navigator.share) navigator.share({ title: "Join me on Celeray", text, url }).catch(() => {});
    else navigator.clipboard?.writeText(`${text} ${url}`).then(() => toast.show("Invite copied"));
  }
  return (
    <>
      {code && (
        <div className="c-row" style={{ background: "#fff", borderRadius: 14, padding: "6px 6px 6px 16px", marginTop: 14 }}>
          <span className="c-grow" style={{ fontWeight: 700, letterSpacing: ".06em", color: "var(--c-ink)" }}>{code}</span>
          <button type="button" className="c-btn sm" onClick={() => navigator.clipboard?.writeText(code).then(() => toast.show("Code copied"))}>
            <Copy size={14} /> Copy
          </button>
        </div>
      )}
      <button type="button" className="c-btn block dark" style={{ marginTop: 10 }} onClick={share}><Share2 size={17} /> Share invite link</button>
      {toast.node}
    </>
  );
}
