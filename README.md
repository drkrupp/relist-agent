# Relist + Scout: a secondhand-market buyer agent

Two things in one Next.js app, ready to import into Vercel:

1. **Relist**: an eBay-style test marketplace with 54 listings across 9 categories around Boston: search, filters, listing pages, offers, messages and purchases. Every seller is **simulated by a language model with private terms**: the lowest price they'll accept, a negotiation style (flexible, firm, motivated, touchy, pro reseller, scammer), facts about the item they only admit if asked, pickup windows, and sometimes "already sold".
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

## Run locally

```bash
npm install
cp .env.example .env.local   # then put your PARLEY_API_KEY in it
npm run dev                  # http://localhost:3000
```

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
