"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { invalidateProfileCache } from "@/lib/profile-cache";
import AuthScreen from "@/components/auth/AuthScreen";
import { Avatar, Skeleton } from "@/components/ui";

type Comm = { id: string; name: string; community_code: string | null; member_count: number | null; type?: string | null };

export default function OnboardingPage() {
  const router = useRouter();
  const supabase = createClient();
  const [uid, setUid] = useState<string | null>(null);
  const [step, setStep] = useState<"loading" | "birthday" | "community">("loading");
  const [dob, setDob] = useState("");
  const [code, setCode] = useState("");
  const [suggested, setSuggested] = useState<Comm[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.replace("/login"); return; }
      setUid(user.id);
      const { data: p } = await supabase.from("profiles").select("date_of_birth,community_id").eq("id", user.id).maybeSingle();
      if (p?.date_of_birth && p?.community_id) { router.replace("/home"); return; }
      const { data: c } = await supabase.from("sub_communities").select("*").eq("is_active", true)
        .order("member_count", { ascending: false }).limit(5);
      setSuggested((c || []) as Comm[]);
      setStep(p?.date_of_birth ? "community" : "birthday");
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveBirthday() {
    setError("");
    if (!uid || !dob) { setError("Enter your date of birth."); return; }
    setBusy("dob");
    const { error: err } = await supabase.from("profiles").update({ date_of_birth: dob }).eq("id", uid);
    setBusy(null);
    if (err) { setError(err.message); return; }
    invalidateProfileCache();
    setStep("community");
  }

  async function join(joinCode: string, key: string) {
    setError("");
    const c = joinCode.trim().toUpperCase();
    if (!uid || !c) { setError("Enter your community's code."); return; }
    setBusy(key);
    const res = await fetch("/api/community/assign", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: uid, code: c }),
    });
    setBusy(null);
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      setError(j?.error || "We couldn't find a community with that code.");
      return;
    }
    invalidateProfileCache();
    router.replace("/community");
  }

  if (step === "loading") {
    return <AuthScreen title="Setting up…"><Skeleton h={60} /><Skeleton h={60} /></AuthScreen>;
  }

  if (step === "birthday") {
    return (
      <AuthScreen title="When's your birthday?" subtitle="Your community celebrates you on this day.">
        <div className="c-field"><label htmlFor="db">Date of birth</label>
          <input id="db" className="c-input" type="date" value={dob} onChange={e => setDob(e.target.value)} />
          <span className="c-hint">It can only be set once, because contributions are planned around it.</span></div>
        {error && <div className="c-hint err" role="alert">{error}</div>}
        <button type="button" className="c-btn block lg" disabled={busy === "dob"} onClick={saveBirthday}>
          {busy === "dob" ? "Saving…" : "Continue"}
        </button>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen title="Join your community" subtitle="You belong to one community at a time. Got a code from your street, church, school or workplace? Enter it here."
      footer={<button type="button" className="c-btn link" onClick={() => router.replace("/home")}>Skip for now</button>}>
      <div className="c-field"><label htmlFor="cc">Invite code</label>
        <div className="c-row" style={{ gap: 8 }}>
          <input id="cc" className="c-input c-grow" autoCapitalize="characters" placeholder="e.g. ALLEN-248"
            value={code} onChange={e => setCode(e.target.value.toUpperCase())} />
          <button type="button" className="c-btn dark" style={{ height: 48 }} disabled={busy === "code"} onClick={() => join(code, "code")}>
            {busy === "code" ? "…" : "Join"}
          </button>
        </div></div>
      {error && <div className="c-hint err" role="alert">{error}</div>}
      {suggested.length > 0 && <>
        <div className="c-section-label">Suggested for you</div>
        <div className="c-list">
          {suggested.map(c => (
            <div key={c.id} className="c-item">
              <Avatar name={c.name} square />
              <div className="c-grow">
                <div className="title c-ellipsis">{c.name}</div>
                <div className="sub">{(c.member_count ?? 0).toLocaleString()} members</div>
              </div>
              {c.community_code && (
                <button type="button" className="c-btn sm outline-green" disabled={!!busy} onClick={() => join(c.community_code!, c.id)}>
                  {busy === c.id ? "Joining…" : "Join"}
                </button>
              )}
            </div>
          ))}
        </div>
      </>}
    </AuthScreen>
  );
}
