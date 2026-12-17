"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError, type Me } from "@/lib/api";
import { requestCode, type CodeSent } from "./PhoneStep";
import { ErrorNote, Header, OtpInput, s } from "./ui";

export function CodeStep({
  sent,
  purpose,
  onBack,
  onResent,
  onVerified,
}: {
  sent: CodeSent;
  purpose: "signup" | "login";
  onBack: () => void;
  onResent: (sent: CodeSent) => void;
  onVerified: (me: Me & { is_new: boolean }) => void;
}) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [left, setLeft] = useState(sent.resendIn);

  useEffect(() => setLeft(sent.resendIn), [sent]);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((v) => v - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  const verify = useCallback(
    async (value: string) => {
      if (value.length !== 6 || busy) return;
      setBusy(true);
      setError(null);
      try {
        onVerified(await api<Me & { is_new: boolean }>("/auth/otp/verify", { body: { phone: sent.phone, code: value } }));
      } catch (err) {
        setError((err as ApiError).message);
        setCode("");
      } finally {
        setBusy(false);
      }
    },
    [busy, onVerified, sent.phone],
  );

  async function resend() {
    setError(null);
    try {
      onResent(await requestCode(sent.phone, purpose));
      setCode("");
    } catch (err) {
      const e = err as ApiError;
      if (typeof e.body?.retry_in === "number") setLeft(e.body.retry_in);
      setError(e.message);
    }
  }

  const mm = Math.floor(left / 60);
  const ss = String(left % 60).padStart(2, "0");

  return (
    <>
      <Header onBack={onBack} />
      <h1 className={s.title}>Enter the code</h1>
      <p className={s.lead}>
        We sent a 6-digit code to <strong>{sent.masked}</strong>.{" "}
        <button type="button" className={s.link} onClick={onBack}>
          Change
        </button>
      </p>

      {sent.devCode ? (
        <div className={s.devCode}>
          <span>
            Demo mode, no SMS yet. Your code is <b>{sent.devCode}</b>
          </span>
          <button
            type="button"
            className={s.link}
            onClick={() => {
              setCode(sent.devCode!);
              void verify(sent.devCode!);
            }}
          >
            Use it
          </button>
        </div>
      ) : null}

      <OtpInput
        value={code}
        autoFocus
        invalid={!!error}
        onChange={(v) => {
          setCode(v);
          setError(null);
          if (v.length === 6) void verify(v);
        }}
      />
      <ErrorNote message={error} />
      <p className={s.hint} style={{ fontSize: 15, marginTop: 0 }}>
        {left > 0 ? (
          <>
            Didn&apos;t get it? Resend in <strong style={{ color: "var(--ink)" }}>{mm}:{ss}</strong>
          </>
        ) : (
          <>
            Didn&apos;t get it?{" "}
            <button type="button" className={s.link} onClick={resend}>
              Resend code
            </button>
          </>
        )}
      </p>

      <div className={s.spacer} />
      <button className={s.primary} type="button" disabled={code.length !== 6 || busy} onClick={() => verify(code)}>
        {busy ? "Checking…" : "Verify"}
      </button>
    </>
  );
}
