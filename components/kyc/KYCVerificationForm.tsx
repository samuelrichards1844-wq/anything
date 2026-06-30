"use client";

import { useState } from "react";
import { CheckCircle, Shield, Eye, EyeOff, Loader } from "lucide-react";

interface Props {
  onSuccess?:  (verifiedName: string) => void;
  onCancel?:   () => void;
  initialDob?: string;
}

const INPUT: React.CSSProperties = {
  width: "100%", padding: "12px 14px", borderRadius: 12,
  background: "var(--bg-input)", border: "1px solid var(--border-default)",
  color: "var(--text-primary)", fontSize: 14, outline: "none",
  fontFamily: "system-ui, -apple-system, sans-serif", boxSizing: "border-box",
};

const LABEL: React.CSSProperties = {
  fontSize: 12, fontWeight: 600, color: "var(--text-muted)",
  display: "block", marginBottom: 6, letterSpacing: "0.03em",
};

export default function KYCVerificationForm({ onSuccess, onCancel, initialDob }: Props) {
  const [nin,      setNin]      = useState("");
  const [fullName, setFullName] = useState("");
  const [dob,      setDob]      = useState(initialDob ?? "");
  const [showNin,  setShowNin]  = useState(false);
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState("");
  const [done,     setDone]     = useState(false);
  const [verifiedName, setVerifiedName] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!/^\d{11}$/.test(nin)) {
      setError("NIN must be exactly 11 digits");
      return;
    }
    if (fullName.trim().split(/\s+/).length < 2) {
      setError("Enter your full name (at least first and last)");
      return;
    }
    if (!dob) {
      setError("Date of birth is required");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/kyc/verify", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ nin, full_name: fullName, dob }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Verification failed. Please try again.");
      } else {
        setVerifiedName(data.verified_name || fullName);
        setDone(true);
        onSuccess?.(data.verified_name || fullName);
      }
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <div style={{ textAlign: "center", padding: "32px 16px" }}>
        <div style={{
          width: 64, height: 64, borderRadius: "50%",
          background: "rgba(34,197,94,0.12)", border: "2px solid #22C55E",
          display: "flex", alignItems: "center", justifyContent: "center",
          margin: "0 auto 16px",
        }}>
          <CheckCircle size={32} color="#22C55E" />
        </div>
        <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 20, color: "var(--text-primary)", marginBottom: 8 }}>
          Identity Verified
        </div>
        <div style={{ fontSize: 13, color: "var(--text-muted)", lineHeight: 1.6 }}>
          Welcome, <strong style={{ color: "var(--text-primary)" }}>{verifiedName}</strong>.
          Your identity has been confirmed.
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
        <Shield size={18} color="#D4A820" />
        <div>
          <div style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 800, fontSize: 16, color: "var(--text-primary)" }}>
            NIN Verification
          </div>
          <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
            Your NIN is hashed and never stored in plain text.
          </div>
        </div>
      </div>

      <div>
        <label style={LABEL}>National Identification Number (NIN)</label>
        <div style={{ position: "relative" }}>
          <input
            type={showNin ? "text" : "password"}
            inputMode="numeric"
            maxLength={11}
            placeholder="Enter your 11-digit NIN"
            value={nin}
            onChange={e => setNin(e.target.value.replace(/\D/g, "").slice(0, 11))}
            style={{ ...INPUT, paddingRight: 40 }}
            required
          />
          <button
            type="button"
            onClick={() => setShowNin(s => !s)}
            style={{
              position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)",
              background: "none", border: "none", cursor: "pointer",
              color: "var(--text-muted)", padding: 0, display: "flex",
            }}
          >
            {showNin ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>
        <div style={{ fontSize: 11, color: "var(--text-disabled)", marginTop: 5 }}>
          {nin.length}/11 digits entered
        </div>
      </div>

      <div>
        <label style={LABEL}>Full Name (as registered with NIMC)</label>
        <input
          type="text"
          placeholder="e.g. John James Doe"
          value={fullName}
          onChange={e => setFullName(e.target.value)}
          style={INPUT}
          required
        />
      </div>

      <div>
        <label style={LABEL}>Date of Birth</label>
        <input
          type="date"
          value={dob}
          onChange={e => setDob(e.target.value)}
          max={new Date().toISOString().split("T")[0]}
          style={{ ...INPUT, colorScheme: "dark" }}
          required
        />
      </div>

      {error && (
        <div style={{
          padding: "12px 14px", borderRadius: 10,
          background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.25)",
          color: "#FCA5A5", fontSize: 13, lineHeight: 1.5,
        }}>
          {error}
        </div>
      )}

      <div style={{ display: "flex", gap: 10, marginTop: 4 }}>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            style={{
              flex: 1, padding: "12px 0", borderRadius: 12, border: "1px solid var(--border-default)",
              background: "transparent", color: "var(--text-muted)", fontSize: 14,
              fontWeight: 600, cursor: loading ? "not-allowed" : "pointer",
            }}
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={loading || nin.length !== 11}
          style={{
            flex: 2, padding: "13px 0", borderRadius: 12, border: "none",
            background: loading || nin.length !== 11
              ? "rgba(212,168,32,0.3)"
              : "linear-gradient(135deg,#D4A820,#F0C93A)",
            color: loading || nin.length !== 11 ? "rgba(5,13,24,0.5)" : "#050D18",
            fontSize: 14, fontWeight: 700, cursor: loading || nin.length !== 11 ? "not-allowed" : "pointer",
            fontFamily: "system-ui, -apple-system, sans-serif", display: "flex", alignItems: "center",
            justifyContent: "center", gap: 8,
          }}
        >
          {loading ? (
            <>
              <Loader size={15} style={{ animation: "spin 1s linear infinite" }} />
              Verifying…
            </>
          ) : "Verify Identity"}
        </button>
      </div>

      <div style={{ fontSize: 11, color: "var(--text-disabled)", textAlign: "center", lineHeight: 1.5 }}>
        By verifying, you confirm this is your NIN. Misrepresentation may result in account suspension.
      </div>
    </form>
  );
}
