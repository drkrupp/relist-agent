import { connection } from "next/server";
import { AuthForm } from "@/components/AuthForm";
import { siteConfig } from "@/lib/auth";

export const metadata = { title: "Seller lab · Relist" };

export default async function LabUnlockPage() {
  await connection(); // read the env at request time, not build time
  const cfg = siteConfig();
  return (
    <div style={{ maxWidth: 420, margin: "40px auto" }} className="panel stack">
      <div>
        <h1 style={{ marginBottom: 4 }}>Seller lab</h1>
        <div className="small muted">
          The lab shows every seller's private terms: their lowest price and the facts they only admit if asked. It's for testing Scout, so it has
          its own passcode.
        </div>
      </div>
      <AuthForm
        mode="lab"
        needsPasscode
        next="/lab"
        blocked={cfg.labMisconfigured ? "The lab is locked. The site owner needs to set LAB_PASSWORD in Vercel → Settings → Environment Variables." : undefined}
      />
    </div>
  );
}
