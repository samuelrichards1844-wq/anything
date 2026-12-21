"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { invalidateProfileCache } from "@/lib/profile-cache";
import { Avatar, Note, Skeleton, SubHeader, useToast } from "@/components/ui";

type P = {
  id: string; full_name: string | null; username: string | null; phone: string | null; bio: string | null;
  location: string | null; date_of_birth: string | null; avatar_url: string | null;
  shipping_address: string | null; shipping_phone: string | null;
};

export default function EditProfilePage() {
  const supabase = createClient();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [p, setP] = useState<P | null>(null);
  const [f, setF] = useState({ full_name: "", username: "", phone: "", bio: "", location: "", dob: "", address: "", ship_phone: "" });
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase.from("profiles").select("*").eq("id", user.id).single();
      if (!data) return;
      const d = data as P;
      setP(d);
      setF({
        full_name: d.full_name || "", username: d.username || "", phone: d.phone || "", bio: d.bio || "",
        location: d.location || "", dob: d.date_of_birth ? d.date_of_birth.slice(0, 10) : "",
        address: d.shipping_address || "", ship_phone: d.shipping_phone || "",
      });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF(prev => ({ ...prev, [k]: e.target.value }));

  async function save() {
    if (!p) return;
    if (!f.full_name.trim()) { setError("Please enter your name."); return; }
    const username = f.username.trim().replace(/^@/, "").toLowerCase();
    if (username && !/^[a-z0-9_.]{3,20}$/.test(username)) {
      setError("Usernames are 3 to 20 letters, numbers, dots or underscores."); return;
    }
    setSaving(true); setError("");
    const updates: Record<string, unknown> = {
      full_name: f.full_name.trim(),
      username: username || null,
      phone: f.phone.trim() || null,
      bio: f.bio.trim() || null,
      location: f.location.trim() || null,
      shipping_address: f.address.trim() || null,
      shipping_phone: f.ship_phone.trim() || null,
    };
    // A birthday can be set once; after that it is locked (it drives contributions).
    if (!p.date_of_birth && f.dob) updates.date_of_birth = f.dob;
    const { error: err } = await supabase.from("profiles").update(updates).eq("id", p.id);
    setSaving(false);
    if (err) {
      setError(err.message.includes("duplicate") || err.message.includes("unique")
        ? "That username is taken. Try another." : err.message);
      return;
    }
    invalidateProfileCache();
    setP(prev => prev ? { ...prev, date_of_birth: (updates.date_of_birth as string) ?? prev.date_of_birth } : prev);
    toast.show("Profile saved");
  }

  async function upload(file: File) {
    setPhotoBusy(true);
    const form = new FormData();
    form.append("avatar", file);
    const res = await fetch("/api/profile/avatar", { method: "POST", body: form });
    const json = await res.json().catch(() => ({}));
    setPhotoBusy(false);
    if (!res.ok) { toast.show(json.error || "Upload failed"); return; }
    invalidateProfileCache();
    setP(prev => prev ? { ...prev, avatar_url: json.avatar_url } : prev);
    toast.show("Photo updated");
  }

  async function removePhoto() {
    setPhotoBusy(true);
    const res = await fetch("/api/profile/avatar", { method: "DELETE" });
    setPhotoBusy(false);
    if (res.ok) { invalidateProfileCache(); setP(prev => prev ? { ...prev, avatar_url: null } : prev); toast.show("Photo removed"); }
  }

  if (!p) {
    return (
      <main className="c-screen no-nav">
        <SubHeader title="Edit profile" backHref="/profile" />
        <Skeleton h={120} /><Skeleton h={260} />
      </main>
    );
  }

  return (
    <main className="c-screen no-nav">
      <SubHeader title="Edit profile" backHref="/profile" />

      <section className="c-card" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
        <Avatar name={f.full_name} src={p.avatar_url} size="xl" />
        <div className="c-row" style={{ gap: 8 }}>
          <button type="button" className="c-btn sm" disabled={photoBusy} onClick={() => fileRef.current?.click()}>
            <Camera size={15} /> {photoBusy ? "Working…" : p.avatar_url ? "Change photo" : "Add photo"}
          </button>
          {p.avatar_url && (
            <button type="button" className="c-btn sm outline" disabled={photoBusy} onClick={removePhoto}>
              <Trash2 size={15} /> Remove
            </button>
          )}
        </div>
        <input ref={fileRef} type="file" accept="image/*" hidden
          onChange={e => { const file = e.target.files?.[0]; if (file) upload(file); e.target.value = ""; }} />
      </section>

      <div className="c-section-label">About you</div>
      <section className="c-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div className="c-field"><label htmlFor="n">Full name</label>
          <input id="n" className="c-input" value={f.full_name} onChange={set("full_name")} autoComplete="name" /></div>
        <div className="c-field"><label htmlFor="u">Username</label>
          <div className="c-input-wrap"><span className="prefix">@</span>
            <input id="u" className="c-input" style={{ paddingLeft: 30 }} value={f.username} onChange={set("username")} autoCapitalize="none" /></div></div>
        <div className="c-field"><label htmlFor="ph">Phone</label>
          <input id="ph" className="c-input" type="tel" value={f.phone} onChange={set("phone")} autoComplete="tel" /></div>
        <div className="c-field"><label htmlFor="d">Birthday</label>
          <input id="d" className="c-input" type="date" value={f.dob} onChange={set("dob")} disabled={!!p.date_of_birth} />
          <span className="c-hint">{p.date_of_birth
            ? "Your birthday is locked because your community contributes towards it. Contact support to change it."
            : "You can set this once. Your community uses it to celebrate you."}</span></div>
        <div className="c-field"><label htmlFor="l">Location</label>
          <input id="l" className="c-input" value={f.location} onChange={set("location")} placeholder="City, state" /></div>
        <div className="c-field"><label htmlFor="b">Bio</label>
          <textarea id="b" className="c-input" value={f.bio} onChange={set("bio")} maxLength={160} placeholder="A line about you" /></div>
      </section>

      <div className="c-section-label">Gift delivery</div>
      <section className="c-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div className="c-field"><label htmlFor="a">Delivery address</label>
          <textarea id="a" className="c-input" value={f.address} onChange={set("address")} placeholder="Where physical gifts should go" /></div>
        <div className="c-field"><label htmlFor="sp">Delivery phone</label>
          <input id="sp" className="c-input" type="tel" value={f.ship_phone} onChange={set("ship_phone")} /></div>
        <Note>Only shared with someone sending you a physical gift.</Note>
      </section>

      {error && <div className="c-banner" role="alert" style={{ color: "var(--c-red)" }}>{error}</div>}

      <button type="button" className="c-btn block lg" onClick={save} disabled={saving}>
        {saving ? "Saving…" : "Save changes"}
      </button>
      {toast.node}
    </main>
  );
}
