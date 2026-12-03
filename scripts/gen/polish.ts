// Rewrites the generated (template) listing descriptions in each seller's own
// voice with Claude Sonnet, through the Message Batches API (50% price).
// Results go to data/polished.json, an overlay the generator applies on every
// run for listings whose draft hasn't changed.
//
//   npm run polish                  # dry run: counts listings, estimates cost
//   npm run polish -- --yes         # submit the batch, wait, collect, apply
//   npm run polish -- --resume ID   # collect a batch submitted earlier
//   npm run polish -- --yes --limit 20   # try a small batch first
//
// Credentials: `ant auth login`, or set ANTHROPIC_API_KEY.
// Note: server-side refusal fallbacks are not available in batches; a refused
// or invalid rewrite simply keeps the template draft.

import Anthropic from "@anthropic-ai/sdk";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { SecretsFile } from "../../lib/data/gen-types";
import type { Listing } from "../../lib/types";
import { hashText, type PolishedFile } from "./polish-overlay";

const MODEL = "claude-sonnet-5-5";
const PRICE_IN = 2.0 / 1e6 / 2; // batch = 50% of $2 / MTok
const PRICE_OUT = 10.0 / 1e6 / 2; // batch = 50% of $10 / MTok

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const opt = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);

const SYSTEM = `You rewrite secondhand-marketplace listing descriptions so they read like a real person (or shop) wrote them.

You get a seller's voice and a template draft. Rewrite the draft in that voice.

Hard rules:
- Keep every fact in the draft: condition, specs, included items, every disclosed flaw, pickup/shipping details, and the seller's stance on price (firm, OBO, no lowballs, must go...).
- Keep every number exactly as written (prices, percentages, sizes, counts, model numbers).
- Add NO new facts: no new flaws, features, accessories, history, numbers or promises. If unsure, leave it out.
- Keep roughly the draft's length (it can be a little shorter or longer). Terse drafts stay terse.
- If the draft is lowercase or sloppy, keep it casual and lowercase; small typos are fine. Otherwise write normally.
- No emojis unless the voice calls for them. No hashtags. No sign-off unless the draft has one.
- Output only the rewritten description.`;

const SCHEMA = {
  type: "object",
  properties: { description: { type: "string" } },
  required: ["description"],
  additionalProperties: false,
} as const;

function numbers(s: string): string[] {
  return (s.match(/\d+(?:\.\d+)?/g) ?? []).sort();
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

  const client = new Anthropic();
  let batchId = opt("--resume");

  if (!batchId) {
    const estIn = todo.reduce((n, l) => n + (SYSTEM.length + drafts[l.id].length + 200) / 4, 0);
    const estOut = todo.reduce((n, l) => n + drafts[l.id].length / 4 + 400, 0); // + some thinking
    console.log(`${todo.length} descriptions to rewrite with ${MODEL} (batch).`);
    console.log(`Estimated cost: ~$${(estIn * PRICE_IN + estOut * PRICE_OUT).toFixed(2)}`);
    if (!todo.length) return;
    if (!flag("--yes")) {
      console.log("Dry run. Re-run with --yes to submit.");
      return;
    }
    const batch = await client.messages.batches.create({
      requests: todo.map((l) => ({
        custom_id: l.id,
        params: {
          model: MODEL,
          max_tokens: 4000,
          system: SYSTEM,
          output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
          messages: [
            {
              role: "user" as const,
              content: `Seller voice: ${secrets.sellers[l.sellerId]?.voice ?? "friendly"}\nItem: ${l.title}\n\nDraft:\n${drafts[l.id]}`,
            },
          ],
        },
      })),
    } as any);
    batchId = batch.id;
    writeFileSync("data/.polish-batch", batchId + "\n");
    console.log(`Submitted batch ${batchId}. Waiting (most batches finish within an hour)…`);
  }

  for (;;) {
    const b = await client.messages.batches.retrieve(batchId);
    const c = b.request_counts;
    console.log(`${b.processing_status}: ${c.succeeded} ok, ${c.errored} errored, ${c.processing} processing`);
    if (b.processing_status === "ended") break;
    await new Promise((r) => setTimeout(r, 60_000));
  }

  let ok = 0;
  let rejected = 0;
  let failed = 0;
  let inTok = 0;
  let outTok = 0;
  for await (const r of await client.messages.batches.results(batchId)) {
    const draft = drafts[r.custom_id];
    if (r.result.type !== "succeeded" || !draft) {
      failed++;
      continue;
    }
    const msg = r.result.message;
    inTok += msg.usage.input_tokens;
    outTok += msg.usage.output_tokens;
    if (msg.stop_reason === "refusal") {
      failed++;
      continue;
    }
    const text = msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    let description = "";
    try {
      description = (JSON.parse(text) as { description: string }).description.trim();
    } catch {
      failed++;
      continue;
    }
    if (!acceptable(draft, description)) {
      rejected++;
      continue;
    }
    overlay[r.custom_id] = { draftHash: hashText(draft), text: description };
    ok++;
  }
  writeFileSync(overlayPath, JSON.stringify(overlay, null, 0) + "\n");
  console.log(`Polished ${ok}; rejected ${rejected} (lost a number); failed ${failed}. Actual cost ~$${(inTok * PRICE_IN + outTok * PRICE_OUT).toFixed(2)}.`);
  console.log("Now run: npm run generate   (applies data/polished.json)");
}

main().catch((e) => {
  console.error(e instanceof Anthropic.AuthenticationError ? "No valid credentials: run `ant auth login` or set ANTHROPIC_API_KEY." : e);
  process.exit(1);
});
