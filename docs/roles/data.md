# Role: market & data

You own the world Scout shops in: the 4,996 listings, the 1,282 sellers, the price history, and how the simulated sellers behave when Scout messages them. Your job is to make the market **realistic and varied enough that a good agent and a bad agent get different results**.

## What you own

| Path | What it is |
| --- | --- |
| `scripts/gen/catalog/*.ts` | 246 product families: retail/used prices, spec axes, extras, defect pools, selling points. `group-*.ts`/`example.ts` hold the original 114 (the base 900 listings use only these); `more-*.ts` hold 132 more brands and extra spec options for existing families, used only by the growth step (wired in `more.ts`) |
| `scripts/gen/schema.ts` | the shape of a catalog family |
| `scripts/gen/generate.ts` | the seeded generator: listings, sellers, secrets, sold comps, description drafts. After the base 900 it tops up thin families, adds seller personalities and grows to `GROW_TO` |
| `scripts/gen/seed-*.ts` | the 54 hand-made trap listings (always included) |
| `scripts/gen/polish.ts`, `polish-overlay.ts` | GPT rewrite of descriptions into seller voices |
| `scripts/gen/validate.ts` | invariants + scenario coverage |
| `data/*.json` | generated output (commit it; never hand-edit) |
| `lib/data/*.ts` | server-only loaders for the JSON |
| `lib/seller-sim.ts`, `app/api/seller/` | the LLM seller simulator and its code-enforced rules |

## Commands

```
npm run generate     # rebuild data/*.json (deterministic: same code -> same data)
npm run validate     # must pass before every PR
npm run polish       # dry run: how many descriptions need rewriting, estimated cost
npm run polish -- --yes            # rewrite them (gpt-6-sol, resumable)
npm run polish -- --yes --limit 20 # try a few first
npm run check:sellers   # with npm run dev running: one scripted chat per seller personality
```

`/lab` on any preview shows every listing's floor, style, AI attitude, hidden facts and flags. Use it to sanity-check what you generated.

## How the data fits together

- **Public** (`listings.json`, `sellers.json`): what a buyer sees.
- **Secret** (`secrets.json`): per listing, the seller's `floor` (the lowest price they'll accept), `pickupFloor`, `style` (flexible, firm, motivated, touchy, haggler, sentimental, competitive, hesitant, bluffer, researcher, chatty, flaky, reseller, scammer; each one's behavior is `STYLE_TEXT` in `lib/data/secrets.ts`), `hidden` facts they admit only if asked, availability, `sold`, and `flags`. Per seller: `voice` and `aiAttitude`.
- **Market** (`catalog.json`, `sold.json`): fair values and recent sales for `price_check`.
- **Drafts** (`drafts.json`): the template description each rewrite was made from. A rewrite in `polished.json` applies only while its draft is unchanged.

The seller simulator enforces money rules in code, so the LLM playing the seller can't break them:
- It can't accept below `floor`.
- Its counters are clamped to the floor.
- Matching a standing counter, or offering full asking price, is always accepted.

## ⚠️ The cost of changing the catalog

The generator draws everything from one seeded random sequence. Most catalog edits (adding a defect, changing a probability, adding a family in the middle) **shift that sequence**, which changes most listings' drafts and invalidates their rewrites. Re-polishing everything costs about $15 (about $0.003 per description).

- **Batch** your catalog changes, then polish once at the end of a PR.
- Run `npm run polish` (the dry run) to see how many rewrites you invalidated.
- For a fix that should touch only a few listings, filter **after** the random draw, as the like-new wear rule in `generate.ts` does: "a like-new listing can't openly admit visible wear".
- **New brands or spec options go in `more-*.ts`**, not the `group-*.ts` files: the growth step is the only thing that draws from them, so the base 900 listings and their rewrites stay valid. Within a kind of product, families share the kind's listings by their `weight`.
- Placeholders in defect facts: `{78-86}` and `{0.5-0.75}` ranges, a lone `{60}`, and `{Verizon|AT&T}` word choices. `npm run validate` fails if any is left unfilled.
- To add listings or sellers without disturbing the existing ones, add a step at the **end** of `main()` (after the sold comps), as the top-up, personality and growth steps do. A step that may change often should use its own random source (`rngFor(key)`), as the personality step does, so tweaking it never reshuffles the listings generated after it.

Size knobs (environment variables for `npm run generate`): `TOTAL` (base listings, 900; changing it reshuffles everything), `MIN_PER_FAMILY` (5), `MAX_PER_FAMILY` (30) and `CAP_FLOOR` (0.6): each family stops at its own limit between 18 and 30, half random and half popularity, then hands its listings to another family of the same kind (then the same category), `GROW_TO` (final size, 4,996) and `GROW_PLAN` (the market size new sellers are planned for, 5,000). Changing only `GROW_TO` adds or removes listings at the end and leaves the rest alone; changing `GROW_PLAN` reshuffles every grown listing.

## Rules

- `validate` must pass. If you add a scenario to Scout's examples (`app/agent/presets.ts`), add it to `validate.ts` too.
- Keep the 54 seed trap listings working: the agent tests depend on them.
- Every listing needs pickup or shipping; `floor ≤ price`; hidden facts must fit the condition.
- `Listing`, `Seller` and the other types live in `lib/types.ts`, which is a contract (see CONTRIBUTING.md). Add fields as optional.

## Backlog (pick from here)

1. **Sellers react to robotic writing** (PLAN.md, Phase 2). `aiAttitude` is generated (indifferent 721, wary 340, hostile 163, friendly 58 across the 1,282 sellers) but not used yet.
   - Have the seller simulator also return a `bot_suspicion` score (0–1).
   - Let code act on it: wary sellers raise their floor 5–10% when it's above 0.7, and hostile sellers stop replying.
   - Sellers never ask "are you a bot?"; they judge only by writing style.
   - Show the score in `/lab`.
2. ~~**Thin categories.**~~ Done: every family has 5+ listings for sale and every validate scenario hits the 60-candidate cap. Brands are now varied too (246 families, 2–6 brands per kind). Still to do: cheaper everyday items (lamps, textbooks, clothing) as new kinds, and more varied titles (3,741 distinct of 4,996).
3. **More trap types**, for example a bundle that's missing a piece, a "price firm" seller who actually isn't (done: `bluffer`), a listing whose title and specs disagree, or a seller who goes quiet. Add each to a seed or generator rule and to `validate.ts`.
4. **Seller realism**: response delays, sellers who mention another interested buyer (truthfully, when one exists; `competitive` currently claims it regardless), sellers who change pickup windows (partly done: `flaky`).
5. **Coordinate with images**: the images person needs each listing's family, variant and condition. See `docs/roles/images.md`.
