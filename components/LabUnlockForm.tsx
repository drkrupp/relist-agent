"use client";

import { useState } from "react";

/** Unlocks the Seller lab with the lab passcode. */
export function LabUnlockForm({ blocked }: { blocked?: string }) {
  const [passcode, setPasscode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/lab-unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Something went wrong (${res.status}).`);
      window.location.assign("/lab");
    } catch (err: any) {
      setError(err.message ?? String(err));
      setBusy(false);
    }
  }

  if (blocked) return <div className="notice bad">{blocked}</div>;

  return (
    <form className="stack" onSubmit={submit}>
      <label className="field">
        Lab passcode
        <input className="input" type="password" value={passcode} onChange={(e) => setPasscode(e.target.value)} autoComplete="off" autoFocus />
      </label>
      {error && <div className="notice bad small">{error}</div>}
      <button className="btn primary block" disabled={busy || !passcode}>
        {busy ? "…" : "Unlock the lab"}
      </button>
    </form>
  );
}
