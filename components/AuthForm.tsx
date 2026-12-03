"use client";

import { useState } from "react";

/** The sign-in form (name + site passcode) and the Seller lab unlock form (lab passcode). */
export function AuthForm({ mode, needsPasscode, next, blocked }: { mode: "login" | "lab"; needsPasscode: boolean; next: string; blocked?: string }) {
  const [name, setName] = useState("");
  const [passcode, setPasscode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch(mode === "login" ? "/api/login" : "/api/lab-unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "login" ? { name, passcode } : { passcode }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Something went wrong (${res.status}).`);
      window.location.assign(next); // full reload so every component picks up the new session
    } catch (err: any) {
      setError(err.message ?? String(err));
      setBusy(false);
    }
  }

  if (blocked) return <div className="notice bad">{blocked}</div>;

  return (
    <form className="stack" onSubmit={submit}>
      {mode === "login" && (
        <label className="field">
          Your name
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" autoFocus maxLength={24} placeholder="e.g. Sam" />
        </label>
      )}
      {needsPasscode && (
        <label className="field">
          {mode === "login" ? "Site passcode (ask your team)" : "Lab passcode"}
          <input className="input" type="password" value={passcode} onChange={(e) => setPasscode(e.target.value)} autoComplete="current-password" autoFocus={mode === "lab"} />
        </label>
      )}
      {error && <div className="notice bad small">{error}</div>}
      <button className="btn primary block" disabled={busy || (mode === "login" && name.trim().length < 2) || (needsPasscode && !passcode)}>
        {busy ? "…" : mode === "login" ? "Sign in" : "Unlock the lab"}
      </button>
    </form>
  );
}
