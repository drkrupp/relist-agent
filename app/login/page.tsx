import { AuthForm } from "@/components/AuthForm";
import { safeNext, siteConfig } from "@/lib/auth";

export const metadata = { title: "Sign in · Relist" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const cfg = siteConfig();
  return (
    <div style={{ maxWidth: 400, margin: "40px auto" }} className="panel stack">
      <div>
        <h1 style={{ marginBottom: 4 }}>Sign in</h1>
        <div className="small muted">
          Relist is a test marketplace with simulated sellers and Scout, an AI buyer agent. Your name keeps your chats and purchases separate from
          anyone else using this browser.
        </div>
      </div>
      <AuthForm
        mode="login"
        needsPasscode={!!cfg.sitePassword}
        next={safeNext(next)}
        blocked={cfg.siteMisconfigured ? "Sign-in isn't set up yet. The site owner needs to set SITE_PASSWORD in Vercel → Settings → Environment Variables." : undefined}
      />
    </div>
  );
}
