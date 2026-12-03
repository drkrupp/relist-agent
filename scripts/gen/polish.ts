// Rewrites the generated (template) listing descriptions in each seller's own
// voice with a GPT model through Parley (the same gateway the app uses).
// Results go to data/polished.json, an overlay the generator applies on every
// run for listings whose draft hasn't changed. Progress is saved as it goes, so
// an interrupted run picks up where it stopped.
//
//   npm run polish                          # dry run: counts listings, estimates cost
//   npm run polish -- --yes                 # rewrite everything not yet polished
//   npm run polish -- --yes --limit 20      # try a few first
//   npm run polish -- --yes --model gpt-6-sol --concurrency 8
//
// Needs PARLEY_API_KEY (from .env.local or the environment).

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { SecretsFile } from "../../lib/data/gen-types";
import { addUsage, createResponse, emptyUsage, outputText } from "../../lib/llm";
import type { Listing } from "../../lib/types";
import { hashText, type PolishedFile } from "./polish-overlay";

try {
  process.loadEnvFile(".env.local");
} catch {}

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const opt = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);

const MODEL = opt("--model") ?? process.env.POLISH_MODEL ?? "gpt-6-sol";
const CONCURRENCY = Number(opt("--concurrency") ?? 6);
// USD / MTok for the estimate (same table as lib/llm.ts)
const PRICES: Record<string, [number, number]> = {
  "gpt-5.4-mini": [0.75, 4.5],
  "gpt-6-luna": [0.1, 0.5],
  "gpt-6-sol": [2.0, 10.0],
};

const SYSTEM = `You rewrite secondhand-marketplace listing descriptions so they read like a real person (or shop) wrote them.

You get a seller's voice and a template draft. Rewrite the draft in that voice.

Hard rules:
- Keep every fact in the draft: condition, specs, included items, every disclosed flaw, pickup/shipping details, and the seller's stance on price (firm, OBO, no lowballs, must go...).
- Keep every number exactly as written (prices, percentages, sizes, counts, model numbers).
- Add NO new facts: no new flaws, features, accessories, history, numbers or promises. If unsure, leave it out.
- Keep roughly the draft's length (it can be a little shorter or longer). Terse drafts stay terse.
- If the draft is lowercase or sloppy, keep it casual and lowercase; small typos are fine. Otherwise write normally.
- No emojis unless the voice calls for them. No hashtags. No sign-off unless the draft has one.

The draft is machine-made: "Key: value" spec lists, stiff stock phrases, sentences in a fixed order. Don't keep that shape. Rewrite it the way this person would actually type it:
- Work specs into normal sentences or a short casual list ("it's the 256GB one", "88 weighted keys, 192 polyphony"), not "Motor: 2.0 peak HP, Speeds: ...". Keep the numbers.
- Reorder freely; lead with whatever this seller would mention first.
- Turn canned lines into something a person would say ("Warranty: Warranty is typically non-transferable" -> "warranty probably doesn't transfer").
- Vary openings; don't start with "Selling my".`;

const FORMAT = {
  type: "json_schema",
  name: "rewrite",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["description"],
    properties: { description: { type: "string" } },
  },
};

function numbers(s: string): string[] {
  return s.match(/\d+(?:\.\d+)?/g) ?? [];
}

/** A rewrite is accepted only if it keeps every number from the draft. */
function acceptable(draft: string, out: string): boolean {
  if (!out.trim() || out.length > draft.length * 2.5 + 200) return false;
  const have = numbers(out);
  return numbers(draft).every((n) => have.includes(n));
}

async function main() {
  const listings = JSON.parse(readFileSync("data/listings.json", "utf8")) as Listing[];
  const drafts = JSON.parse(readFileSync("data/drafts.json", "utf8")) as Record<string, string>;
  const secrets = JSON.parse(readFileSync("data/secrets.json", "utf8")) as SecretsFile;
  const overlayPath = "data/polished.json";
  const overlay: PolishedFile = existsSync(overlayPath) ? JSON.parse(readFileSync(overlayPath, "utf8")) : {};

  // only generated listings whose current draft has no valid polish yet
  let todo = listings.filter((l) => drafts[l.id] && overlay[l.id]?.draftHash !== hashText(drafts[l.id]));
  const limit = Number(opt("--limit") ?? 0);
  if (limit) todo = todo.slice(0, limit);

  const [pin, pout] = PRICES[MODEL] ?? [2, 10];
  const estIn = todo.reduce((n, l) => n + (SYSTEM.length + drafts[l.id].length + 200) / 4, 0);
  const estOut = todo.reduce((n, l) => n + drafts[l.id].length / 4 + 150, 0);
  console.log(`${todo.length} descriptions to rewrite with ${MODEL}.`);
  console.log(`Estimated cost: ~$${((estIn * pin + estOut * pout) / 1e6).toFixed(2)}`);
  if (!todo.length) return;
  if (!flag("--yes")) {
    console.log("Dry run. Re-run with --yes to start.");
    return;
  }
  if (!process.env.PARLEY_API_KEY && !process.env.OPENAI_API_KEY) {
    console.error("Set PARLEY_API_KEY (in .env.local or the environment) first.");
    process.exit(1);
  }

  const usage = emptyUsage();
  let ok = 0;
  let rejected = 0;
  let failed = 0;
  let done = 0;
  let fatal: unknown = null;
  const save = () => writeFileSync(overlayPath, JSON.stringify(overlay) + "\n");

  async function polishOne(l: Listing) {
    const draft = drafts[l.id];
    try {
      const r = await createResponse({
        model: MODEL,
        store: false,
        instructions: SYSTEM,
        input: [
          {
            role: "user",
            content: `Seller voice: ${secrets.sellers[l.sellerId]?.voice ?? "friendly"}\nItem: ${l.title}\n\nDraft:\n${draft}`,
          },
        ],
        text: { format: FORMAT },
        ...(MODEL.startsWith("gpt-5") ? { reasoning: { effort: "low" } } : {}),
      });
      addUsage(usage, MODEL, r.usage);
      const description = (JSON.parse(outputText(r)) as { description: string }).description.trim();
      if (acceptable(draft, description)) {
        overlay[l.id] = { draftHash: hashText(draft), text: description };
        ok++;
      } else rejected++;
    } catch (e: any) {
      failed++;
      // a bad key will fail every request: stop instead of burning through the list
      if (/rejected the key|No API key/.test(e?.message ?? "")) fatal = e;
    }
    done++;
    if (done % 25 === 0 || done === todo.length) {
      save();
      console.log(`${done}/${todo.length}  ok ${ok}, rejected ${rejected}, failed ${failed}  ~$${usage.usd.toFixed(2)}`);
    }
  }

  const queue = [...todo];
  await Promise.all(
    Array.from({ length: Math.max(1, CONCURRENCY) }, async () => {
      while (queue.length && !fatal) await polishOne(queue.shift()!);
    }),
  );
  save();
  if (fatal) {
    console.error(String((fatal as Error).message ?? fatal));
    process.exit(1);
  }
  console.log(`Polished ${ok}; rejected ${rejected} (lost a number); failed ${failed}. Cost ~$${usage.usd.toFixed(2)}.`);
  console.log("Now run: npm run generate   (applies data/polished.json)");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
