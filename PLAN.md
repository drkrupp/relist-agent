# Roadmap

Workflow: work on `dev` → every push gets a Vercel **preview** URL → merge `dev` into `main` → **production** deploy.

## Phase 1: ~900 generated listings ✅ (done on `dev`)

Goal: a market big and varied enough that the agent has to search, compare and judge, not just pick the only match.

Result: 900 listings (the 54 hand-made trap listings plus 846 generated), 238 sellers, 114 product families in 12 categories, 1,216 sold comps, 14 scams and 25 already-sold listings.

**Then grown to 4,996** (`GROW_TO`): 1,282 sellers (124 pro resellers), every product family with 7–30 listings (median 22), 75 scams, 151 already sold, and eight more seller personalities (haggler, sentimental, competitive, hesitant, bluffer, researcher, chatty, flaky). The catalog then grew to 246 families: 132 more brands, so 65 of 67 kinds of product come in 2–6 brands, and extra spec options for 65 existing families. The original 900 listings are unchanged apart from 16 placeholder fixes; 830 descriptions are polished so far.

**Generator** (`scripts/gen/generate.ts`): seeded and deterministic, so the data is identical for everyone. Descriptions come from templates and can then be **rewritten by GPT through Parley** (`scripts/gen/polish.ts`, `gpt-6-sol` by default, about $0.003 per description). The rewrites go into an overlay, `data/polished.json`. A rewrite applies only while its draft is unchanged, and any rewrite that drops a number from its draft is rejected.

Output is committed JSON:

- `data/listings.json`: public
- `data/sellers.json`: public profiles
- `data/secrets.json`, `data/catalog.json`, `data/sold.json`: server-only

Commands:

- `npm run generate` rebuilds the data.
- `npm run validate` checks invariants and how well each test scenario is covered.
- `npm run polish` gives a dry-run cost estimate. `npm run polish -- --yes` runs the rewrites (it can be interrupted and resumed). Run `npm run generate` again afterwards to apply the rewrites.

The design notes below are kept for reference.

- **Catalog**: ~120 product families in ~12 categories (current 9, plus fitness, tools, baby/kids). Each family defines:
  - a retail price and a depreciation curve
  - **spec axes** that change value (storage, RAM, size, color, frame/chair size, generation)
  - accessory options that add value
  - a **defect pool** (battery wear, scratches, missing parts, carrier lock, drift…) with severity and price impact
  - title and description templates
- **Per listing**:
  - condition (weighted, from for-parts to new)
  - a spec variant
  - included accessories
  - town (expand to ~40 towns, about 50 miles around Boston)
  - pickup and/or shipping
  - days since posted
- **Asking price** = fair value for that exact spec and condition × a markup drawn from a wide spread. Most listings are fair, some overpriced (1.2–1.5×), and a few are real bargains (0.75–0.9×), so price comparison matters.
- **Description quality** varies: thorough, terse, sloppy with typos, or vague in a way that hides a defect. The title sometimes misleads ("PS5" for an empty box or a controller).
- **Sellers** (~250): a mix of casual and pro reseller sellers, each with a writing voice, rating and sale count, and history. A seller has 1 to 15 listings.
- **Secrets per listing**:
  - floor (from fair value and style)
  - style: flexible, firm, motivated, touchy, reseller
  - hidden facts drawn from the defect pool, consistent with the condition
  - a pickup window
  - about 3% already sold
  - about 1.5% scams, with varied signatures
- **AI attitude per seller** (see Phase 2).
- **Validation**:
  - floor ≤ asking
  - hidden facts fit the condition
  - every scenario prompt has 5+ real candidates, including traps
  - no duplicate titles from the same seller

**Changes this scale forces**:

- Move search to the server (`/api/search`) so ~1 MB of listing data stays out of the browser bundle.
- Render item pages on demand (ISR) instead of prerendering 900.
- Paginate the search results and the Lab table, and add filters to them.
- Have `price_check` use the generated families.

## Phase 2: sellers who care whether they're talking to a bot

Goal: reward the agent for writing like a considerate person (short, specific, warm, no boilerplate) instead of a template.

- **Seller trait `ai_attitude`**:
  - indifferent (~50%)
  - wary (~30%): less patient, smaller discounts if the buyer seems robotic
  - hostile (~15%): stops engaging once convinced it's a bot
  - friendly (~5%)
- Each seller reply also returns a `bot_suspicion` score (0–1) in its JSON. The score feeds the seller's patience and concessions, and code enforces the effect, e.g. it raises the floor 5–10% for wary sellers above 0.7.
- Typical tells: bullet lists, over-formality, repeating the listing back, perfect symmetry, "I hope this message finds you well", instant identical structure across sellers.
- **Decided:** it never comes up. Sellers judge only by writing style and never ask "are you a bot?". The incentive is to *write well* (natural, specific, brief). The agent is still never told to claim to be human.
- Trait counts generated in Phase 1: indifferent 130, wary 65, hostile 35, friendly 8. They are stored in `secrets.json` (`sellers[id].aiAttitude`) but not yet used by the seller simulator.
- The Lab shows suspicion per thread. A message-style lint tool for the agent is optional.

## Phase 3: one-prompt intake ✅ (done on `dev`)

Implemented in `lib/agent/intake.ts` + `lib/agent/brief.ts`. The UI has one text box, a read-only "What I understood" card, and example prompts. Not done: editable chips (correcting by message works), the ~30-phrasing extraction test set.


Goal: the user types one sentence ("need a cheap switch oled for my kid, under 250, I'm in somerville and can drive") and the system extracts the brief.

- Remove the form and keep one textbox with example prompts.
- **Extraction call** before the agent runs: a cheap model with a strict JSON schema produces
  - `item`, `category_guess`
  - `max_budget`, `ideal_price`, `budget_is_firm`
  - `min_condition`
  - `location`, `pickup_ok`, `pickup_radius_mi`, `shipping_ok`
  - `must_haves[]`, `deal_breakers[]`, `urgency`
  - `missing[]`, `assumptions[]`

  Code then sets the guardrails (budget cap, location) from those fields, rather than trusting the agent to remember them.
- Show a **"Here's what I understood"** card with editable chips, so the user can fix a mistake in one click.
- If the item or budget is missing, Scout asks one short question before searching.
- Follow-up messages re-run extraction and merge the changes ("actually I can go to 300").
- A test set of ~30 phrasings with expected extractions checks this.

## Phase 4: evaluation harness (suggested)

Like the homework's final runs:

- `npm run eval` runs every scenario prompt N times against the deployed API and records:
  - discount captured vs floor
  - hard-constraint violations
  - scams avoided
  - messages used
  - bot suspicion
  - cost
- A results page in the Lab compares runs, so prompt and tool changes can be measured.

## Order

1 → 2 → 3 → 4. Phase 3 is independent and small, so it could go first as a quick win. Phase 2 depends on the seller pool from Phase 1.
