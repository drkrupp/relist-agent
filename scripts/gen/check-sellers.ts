// Talks to the simulated sellers the way a buyer would, one short scripted
// conversation per seller personality, and prints the transcripts so you can
// check each style behaves as STYLE_TEXT (lib/data/secrets.ts) describes.
//
//   npm run dev                                   # in another terminal
//   npm run check:sellers                         # every personality
//   npm run check:sellers -- bluffer flaky        # just these
//   npm run check:sellers -- flaky#1              # the 2nd listing of that style
//
// Uses the running app's /api/seller (BASE_URL, default http://localhost:3000),
// so it needs PARLEY_API_KEY in .env.local. /api/seller requires a signed-in
// user, so the script first signs up a throwaway account (locally, accounts live
// in memory; against a deployment, set SITE_PASSWORD to the site passcode). Two
// seller replies per style on the seller model: well under a cent for a full run.

import listingsData from "../../data/listings.json";
import secretsData from "../../data/secrets.json";
import sellersData from "../../data/sellers.json";
import soldData from "../../data/sold.json";
import type { SecretsFile, SoldRecord } from "../../lib/data/gen-types";
import type { Listing, Seller, Thread } from "../../lib/types";

const L = listingsData as unknown as Listing[];
const X = secretsData as unknown as SecretsFile;
const SOLD = soldData as unknown as SoldRecord[];
const pro = new Set((sellersData as unknown as Seller[]).filter((s) => s.badge).map((s) => s.id));
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
try {
  process.loadEnvFile(".env.local");
} catch {}

/** Sign up a throwaway account and return its session cookie header. */
async function signIn(): Promise<string> {
  const res = await fetch(`${BASE}/api/signup`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: `seller-check-${Date.now().toString(36)}`, password: `check-${Math.random().toString(36).slice(2)}-pw`, passcode: process.env.SITE_PASSWORD ?? "" }),
  });
  if (!res.ok) throw new Error(`sign-up failed (${res.status}): ${((await res.json().catch(() => ({}))) as { error?: string }).error ?? ""}`);
  return res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
}
let cookie = "";

type Turn = { text: string; offer?: number };
const pct = (l: Listing, p: number) => Math.round(l.price * p);
const comps = (l: Listing) =>
  SOLD.filter((c) => c.family === l.family)
    .slice(0, 3)
    .map((c) => `$${c.price} (${c.condition.replace("_", " ")})`)
    .join(", ");

// Each script provokes the behavior that tells the style apart.
const SCRIPTS: Record<string, (l: Listing) => Turn[]> = {
  bluffer: (l) => [
    { text: "Hi! Is this still available? Any wiggle room on the price?" },
    { text: `Totally understand. I'm a grad student on a tight budget and can pick up tomorrow evening. Would you consider $${pct(l, 0.86)}?`, offer: pct(l, 0.86) },
  ],
  researcher: (l) => [
    { text: "Hi, would you take less for it?" },
    { text: `I looked at recent sales of this model: ${comps(l)}. Given that, would $${pct(l, 0.88)} work? I can pick up this week.`, offer: pct(l, 0.88) },
  ],
  chatty: (l) => [
    { text: "lowest?" },
    { text: `Ha, sorry for the short message! It's for my new apartment. How long have you had it, and why are you selling? Would you do $${pct(l, 0.87)} if I pick up Saturday?`, offer: pct(l, 0.87) },
  ],
  flaky: () => [
    { text: "Hi! Is it still available? When could I pick it up, and does it come with everything in the listing?" },
    { text: "Great. Can we lock in Saturday at 11am? Please confirm the day and time so I can plan around it." },
  ],
  haggler: (l) => [
    { text: `Hi, would you take $${pct(l, 0.75)}?`, offer: pct(l, 0.75) },
    { text: `I appreciate it, but I have another option nearby, so $${pct(l, 0.84)} is my max. If not, no worries.`, offer: pct(l, 0.84) },
  ],
  sentimental: (l) => [
    { text: `$${pct(l, 0.85)}, take it or leave it.`, offer: pct(l, 0.85) },
    { text: `Sorry, that came out blunt. It's for my daughter, she's just starting out. Would $${pct(l, 0.88)} be okay? I can pick up this weekend.`, offer: pct(l, 0.88) },
  ],
  competitive: (l) => [
    { text: "Hi, is this still available?" },
    { text: `I'd like it. $${pct(l, 0.96)}, and I can pick up tomorrow at 6pm. How would you like to be paid?`, offer: pct(l, 0.96) },
  ],
  hesitant: (l) => [
    { text: `Hi, is this available? Would you take $${pct(l, 0.85)}?`, offer: pct(l, 0.85) },
    { text: "No rush at all. I'm local and can pick up any evening this week. Have a think and let me know." },
  ],
};

/** The n-th typical listing of a style: unsold, pickup, $100-900, casual seller. */
function listingFor(style: string, n: number): Listing | undefined {
  return L.filter((l) => {
    const x = X.listings[l.id];
    return x.style === style && !x.sold && l.pickup && l.price >= 100 && l.price <= 900 && !pro.has(l.sellerId);
  }).sort((a, b) => a.id.localeCompare(b.id))[n];
}

async function run(arg: string): Promise<string> {
  const [style, nth] = arg.split("#");
  const script = SCRIPTS[style];
  if (!script) return `### ${arg}\nUnknown style. Try: ${Object.keys(SCRIPTS).join(", ")}`;
  const l = listingFor(style, Number(nth ?? 0));
  if (!l) return `### ${arg}\nNo suitable listing.`;
  const x = X.listings[l.id];
  const out = [`### ${arg}: ${l.title} (${l.id})`, `asking $${l.price} · lowest acceptable $${x.floor} (${Math.round((x.floor / l.price) * 100)}%)`, ""];
  let thread: Thread | null = null;
  for (const turn of script(l)) {
    const res = await fetch(`${BASE}/api/seller`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({ listingId: l.id, thread, message: turn.text, offer: turn.offer ? { price: turn.offer, fulfillment: "pickup" } : null }),
    });
    const j = (await res.json()) as { thread?: Thread; error?: string };
    if (!res.ok || !j.thread) {
      out.push(`ERROR ${res.status}: ${j.error ?? "no thread"}`);
      break;
    }
    thread = j.thread;
    const last = thread.messages[thread.messages.length - 1];
    const counter = thread.counter ? ` [standing counter $${thread.counter.price}]` : "";
    const deal = thread.deal ? ` [DEAL $${thread.deal.price}]` : "";
    out.push(`BUYER${turn.offer ? ` [offer $${turn.offer}]` : ""}: ${turn.text}`);
    out.push(`SELLER (${last.action ?? "reply"})${counter}${deal}: ${last.text}`, "");
  }
  return out.join("\n");
}

async function main() {
  cookie = await signIn();
  const args = process.argv.slice(2);
  const results = await Promise.all((args.length ? args : Object.keys(SCRIPTS)).map((a) => run(a).catch((e) => `### ${a}\nFAILED: ${e.message}`)));
  console.log(results.join("\n\n"));
}

main();
