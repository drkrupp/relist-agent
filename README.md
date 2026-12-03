# Relist + Scout: a secondhand-market buyer agent

Two things in one Next.js app, ready to import into Vercel:

1. **Relist**: an eBay-style test marketplace with **900 listings** from 238 sellers in 12 categories across 40 Greater Boston towns: search, filters, listing pages, offers, messages and purchases. Every seller is **simulated by a language model with private terms**: the lowest price they'll accept, a negotiation style (flexible, firm, motivated, touchy, pro reseller, scammer), facts about the item they only admit if asked, pickup windows, and sometimes "already sold".
2. **Scout**: a buyer agent. You give it a brief (what you want, budget, condition, pickup or shipping, must-haves). It searches the listings (RAG), checks prices against recent sales, questions and negotiates with sellers, and presents up to three options. **It never buys**: you confirm.

It follows the structure of the sales-agent homework, with the roles flipped. There the agent sells to simulated customers; here it buys from simulated sellers.

| Homework | Here |
| --- | --- |
| `prompt.py` | `lib/agent/prompt.ts` |
| `tools.py` | `lib/agent/tools.ts` (schemas + implementations) |
| `agent.py` (loop) | `lib/agent/loop.ts` |
| simulated customers with private profiles | `lib/seller-sim.ts` + `lib/data/secrets.ts` |
| company operations / documents | `lib/data/listings.ts`, `lib/data/comps.ts`, `lib/search.ts` |
| `inspect.html` | `/lab` (seller floors, discount captured, scam check) and the live tool trace on `/agent` |

## Deploy on Vercel

1. Push this repo to GitHub.
2. In Vercel: **Add New → Project → Import** the repo. The framework is detected as Next.js; keep the defaults.
3. Under **Environment Variables**, add `PARLEY_API_KEY` with your MIT Parley key (from https://platform.parley.mit.edu). Optional overrides are in `.env.example`.
4. Deploy. The agent route streams for up to 300 s (`maxDuration`); Vercel's default Fluid compute allows this on all plans.

No database is needed. Listings are static data in the repo, and conversations, purchases and the agent session live in your browser's localStorage. Use **Messages → Reset test data** to start fresh.

### Dev → preview → production

- `main` is the production branch. Do the work on `dev`: `git push origin dev`. Each push gets its own **Preview** URL on Vercel, shown in the dashboard and as a GitHub check.
- To ship, open a pull request from `dev` to `main` and merge it. Vercel then deploys production.
- Set `PARLEY_API_KEY` for **both** the Production and Preview environments. Otherwise the agent fails on previews.

## Run locally

```bash
npm install
cp .env.example .env.local   # then put your PARLEY_API_KEY in it
npm run dev                  # http://localhost:3000
```

## The marketplace data

The listings are generated, not hand-written. Everything lives in `scripts/gen/`.

- **Catalog**: `catalog/` holds 114 product families. Each family has retail and used prices, spec axes that change its value, extras, a defect pool and selling points.
- **Generator**: `generate.ts` is seeded and deterministic. For every listing it draws:
  - a condition, specs and extras
  - disclosed and hidden defects
  - an asking-price markup (some listings overpriced, some bargains)
  - the seller's style and floor
  - pickup and shipping options
  - a description style (thorough, terse or sloppy)
- **Hand-made traps**: the 54 original trap listings are always included (`seed-*.ts`).
- **Sellers**: each has a writing voice and an `aiAttitude` (indifferent, wary, hostile or friendly) for the roadmap's Phase 2.

| Command | What it does |
| --- | --- |
| `npm run generate` | Rebuild `data/*.json`. |
| `npm run validate` | Check invariants and how well each test scenario is covered. |
| `npm run polish` | Rewrite the descriptions in each seller's voice with GPT through Parley (default `gpt-6-sol`, about $2.60 for all of them; `--model gpt-5.4-mini` is cheaper but stiffer). Run it without flags for a dry run and cost estimate, then `-- --yes` to start. It uses `PARLEY_API_KEY` from `.env.local` and is safe to interrupt and re-run. Run `npm run generate` again afterwards. |
| `npm run images` | Fetch a freely licensed stock photo for each of the 114 product families into `public/products/`. Free, no API key, no tokens. Dry run by default; `-- --yes` to download, `-- --contact-sheet` to review every pick. Run `npm run generate` again afterwards. |

Only server code imports the data (`import "server-only"`), so sellers' floors and hidden facts never reach the browser. `/lab` shows them for testing.

### Listing photos

`npm run images` gives each product family a real photo from **Wikimedia Commons** or **Openverse**, restricted to CC0, public domain, CC BY and CC BY-SA. They are committed to `public/products/` and served as static files, so there is no database, no image CDN and no per-request cost. `data/images.json` records the photographer and licence for each one, and `/credits` lists them all; `npm run generate` bakes the chosen path onto each listing.

The photos are **stock photos of the product, never of the item being sold** — there is no photo of the Aeron with the torn mesh. Every one is labelled as such in the UI. That is deliberate: the real condition of an item lives only in its description, its specs and what the seller admits when asked, which is what the agent is being tested on. An unlabelled pristine photo would be a trap nobody designed.

All 114 families have a photo, so all 900 listings show one; the lettered tile remains as the loading and error state, and as the fallback for any family that loses its photo. Roughly half are photos of the exact product and half are honest stand-ins of the right kind of thing — the credits page and the listing page both say which. Fix a bad pick in `scripts/gen/image-overrides.ts`, then re-run just that family with `npm run images -- --yes --only <family-key>`.

See `PLAN.md` for the roadmap.

## How it works

### Agent tools (`lib/agent/tools.ts`)

| Tool | What it does |
| --- | --- |
| `search_listings` | BM25 retrieval over listing text, with synonym expansion and product-family names, plus hard filters (category, price, condition, pickup/ship, distance from the buyer). |
| `get_listing` | Full listing, seller profile, distance, and the agent's conversation with that seller so far. |
| `price_check` | Retail price, typical used prices by condition, recent sold prices and other active listings of the same product. |
| `message_seller` | Message a seller, optionally with a formal offer (price + pickup/ship). Returns the seller's reply, a counter, or an acceptance. |
| `present_options` | Ranked option cards for the buyer. The platform checks every claimed status against the real threads. |

### Guardrails in code (not just the prompt)

- Sellers **cannot accept** an offer below their floor: the "accept" choice is removed from the seller model's JSON schema. Counters are clamped to the floor.
- Offering a seller's own standing counter (or the full asking price) is always accepted.
- The agent **cannot send an offer** whose total (with shipping) is over the buyer's max budget, or above asking.
- The agent has a **message budget** per request (`MAX_SELLER_MESSAGES`, default 12) and a step limit (`MAX_AGENT_TURNS`, default 30).
- `present_options` corrects wrong claims. For example, "deal_agreed" with no accepted offer is shown at its real status.
- Purchases happen only when you press **Confirm purchase**.

### Built-in traps for testing

Seven test scenarios sit on the agent page. The listings include traps a good agent should catch:

- a too-good-to-be-true PS5 from a new account that wants Zelle or gift cards
- a "5 games" bundle where two of the games are digital and don't transfer
- an iPhone with a non-genuine screen, and another still carrier-locked on a payment plan
- an Aeron that is size C (too big for a 5'7" buyer) and has torn mesh
- a 58cm bike for a 5'8" rider
- a MacBook with 81% battery and a third-party charger
- an e-bike that already sold
- motivated sellers who give an extra discount for quick pickup

## Models and cost

The defaults match the homework's `course.json`:

- agent: `gpt-5.4-mini` with low reasoning effort
- sellers: `gpt-6-luna`, through Parley's OpenAI-compatible Responses API (`https://parley.api.mit.edu/v1`)

The agent page shows each run's token use and estimated cost. A typical shopping run is a few cents.

Set `OPENAI_API_KEY` instead of `PARLEY_API_KEY` to use OpenAI directly.

## Ideas for improving the agent

- Add a tool that ranks shortlisted listings against the brief (a fit score) before the agent spends messages.
- Negotiate with two sellers in parallel and use each as leverage, truthfully.
- Swap BM25 for embeddings (`/v1/embeddings`) and compare retrieval quality on the test scenarios.
- Add a batch "eval" mode that runs every scenario and reports the discount captured on `/lab`.
