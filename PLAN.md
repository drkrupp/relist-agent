# Roadmap

Workflow: work on `dev` → every push gets a Vercel **preview** URL → merge `dev` into `main` → **production** deploy.

## Phase 1: ~900 generated listings

Goal: a market big and varied enough that the agent has to search, compare and judge, not just pick the only match.

**Generator** (`scripts/generate.ts`): seeded and deterministic, with no LLM, so it's free and the data is identical for everyone.

Output is committed JSON:

- `data/listings.json`: public
- `data/sellers.json`: public profiles
- `data/secrets.json`: server-only

`npm run generate` rebuilds the data. `npm run validate` checks invariants.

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
- **Honesty rule (recommended):** the agent may write naturally, but never claims to be human. If a seller asks directly, it says it's an assistant shopping for someone. The incentive is to *write well*, not to deceive. Some hostile sellers will then walk away, and that cost is part of the test.
- The Lab shows suspicion per thread. A message-style lint tool for the agent is optional.

## Phase 3: one-prompt intake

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
