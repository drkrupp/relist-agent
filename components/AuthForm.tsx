"use client";

import { useState } from "react";

type Mode = "login" | "signup" | "lab";

/** Sign in, create an account (with the site passcode as invite code), or unlock the Seller lab. */
export function AuthForm({ mode: initial, needsPasscode, next, blocked }: { mode: "login" | "lab"; needsPasscode: boolean; next: string; blocked?: string }) {
  const [mode, setMode] = useState<Mode>(initial);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [passcode, setPasscode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const endpoint = mode === "login" ? "/api/login" : mode === "signup" ? "/api/signup" : "/api/lab-unlock";
  const showPasscode = mode === "lab" || (mode === "signup" && needsPasscode);
  const ready =
    mode === "lab" ? !!passcode : name.trim().length >= 2 && password.length >= (mode === "signup" ? 8 : 1) && (!showPasscode || !!passcode);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "lab" ? { passcode } : { name, password, passcode }),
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
      {mode !== "lab" && (
        <>
          <div className="row" style={{ gap: 6 }}>
            {(["login", "signup"] as const).map((m) => (
              <button
                key={m}
                type="button"
                className={`btn small ${mode === m ? "primary" : "ghost"}`}
                onClick={() => {
                  setMode(m);
                  setError("");
                }}
              >
                {m === "login" ? "Sign in" : "Create account"}
              </button>
            ))}
          </div>
          <label className="field">
            Name
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="username" autoFocus maxLength={24} placeholder="e.g. Sam" />
          </label>
          <label className="field">
            {mode === "signup" ? "Choose a password (8+ characters)" : "Password"}
            <input
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
            />
          </label>
        </>
      )}
      {showPasscode && (
        <label className="field">
          {mode === "lab" ? "Lab passcode" : "Site passcode (ask your team)"}
          <input className="input" type="password" value={passcode} onChange={(e) => setPasscode(e.target.value)} autoComplete="off" autoFocus={mode === "lab"} />
        </label>
      )}
      {error && <div className="notice bad small">{error}</div>}
      <button className="btn primary block" disabled={busy || !ready}>
        {busy ? "…" : mode === "login" ? "Sign in" : mode === "signup" ? "Create account" : "Unlock the lab"}
      </button>
    </form>
  );
}
