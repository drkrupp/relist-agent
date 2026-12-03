# Working on Relist + Scout

Four people, four areas. Each area has its own folders, its own check, and a role guide in `docs/roles/`. Most work stays inside one area. The few files where areas meet are **contracts**, and changing them takes a heads-up (see below).

| Role | Guide | Owns |
| --- | --- | --- |
| **Market & data**: the listings, sellers, prices, and the simulated sellers' behavior | [docs/roles/data.md](docs/roles/data.md) | `scripts/gen/**`, `data/*.json`, `lib/data/**`, `lib/seller-sim.ts`, `app/api/seller/` |
| **Agent & guardrails**: how Scout thinks, what it's allowed to do, and red-teaming it | [docs/roles/agent.md](docs/roles/agent.md) | `lib/agent/**`, `lib/search.ts`, `lib/llm.ts`, `app/api/agent/` |
| **UI/UX**: pages, wording, layout, flows | [docs/roles/ui.md](docs/roles/ui.md) | `app/**` (except `app/api/`), `components/**`, `app/globals.css` |
| **Listing images**: a photo for every listing | [docs/roles/images.md](docs/roles/images.md) | `scripts/images/**`, `public/listing-images/**`, `data/images.json` |

Shared by everyone: `lib/types.ts`, `lib/geo.ts`, `package.json`, the docs.

## Setup (once)

1. Install **Node.js 22 LTS** (https://nodejs.org) and **VS Code**, then clone:
   ```
   git clone https://github.com/drkrupp/relist-agent.git
   cd relist-agent
   npm install
   ```
2. Copy `.env.example` to `.env.local` and set `PARLEY_API_KEY` (your MIT Parley key). `.env.local` is gitignored. **Never commit a key**, and never paste one into code, docs or chat.
3. `npm run dev` → http://localhost:3000. The terminal in VS Code is **Terminal → New Terminal**.

This repo uses Next.js 16, which changed some APIs. Read `AGENTS.md` and the docs in `node_modules/next/dist/docs/` before using a Next feature you haven't used here.

## Workflow

```
your branch ──PR──▶ dev ──PR (release)──▶ main
  (preview URL)     (preview URL)          (production)
```

1. Start from the latest `dev`: `git checkout dev && git pull`.
2. Make a branch named for your area: `data/more-furniture`, `agent/injection-guard`, `ui/mobile-layout`, `images/family-photos`.
3. Commit small, push often. Every pushed branch gets its own **Vercel preview URL** (in the Vercel dashboard and on the GitHub commit). Share that link when you want feedback.
4. Run the checks (below), then open a **pull request into `dev`**. Fill in the template. The area owner reviews; contract changes need a review from each affected owner.
5. Merge to `dev` when approved. Releasing `dev` → `main` (production) is a PR the team agrees on, usually after testing the `dev` preview.

Don't push straight to `dev` or `main` except for trivial fixes everyone knows about.

## Checks before every PR

Everyone:

```
npm run typecheck
npm run build
```

Plus your area's check:

| Area | Check |
| --- | --- |
| Data | `npm run validate` (invariants + scenario coverage) |
| Agent | run the example prompts on your preview, and the red-team cases in `docs/roles/agent.md` |
| UI | click through every page on your preview, on desktop and a phone-width window |
| Images | `npm run validate`, and spot-check images on the search page and item pages |

## Contracts: where areas meet

These files define shapes that two or more areas depend on. Changing one can break someone else's code without a merge conflict to warn them.

| Contract | Defines | Used by |
| --- | --- | --- |
| `lib/types.ts` | `Listing`, `Seller`, `Thread`, `ListingSnap`, conditions, categories | everyone |
| `lib/agent/brief.ts` | the extracted `Brief` | agent, UI |
| `lib/agent/events.ts` | the events `/api/agent` streams (`AgentEvent`, `PresentedOption`) | agent, UI |
| `/api/search`, `/api/seller` responses | what the search page and offer/message UI receive | data/agent, UI |
| `data/*.json` shapes | generated data | data, images, everything that reads listings |

Rules:
- **Add, don't change.** A new field should be optional (`image?: string`) so existing code keeps working. Rename or remove only with everyone affected on the PR.
- Say it in the PR title: `[contract] add Listing.image`.
- Never import `lib/data/*`, `lib/llm.ts`, `lib/seller-sim.ts` or `lib/agent/{tools,loop,intake}.ts` from a client component (`"use client"`). They're `server-only` on purpose: they hold sellers' floors and hidden facts, and the API key. The build fails if you try. Client code gets data through API routes or server components.

## Generated data

- `data/*.json` is produced by `npm run generate`. **Never edit it by hand and never hand-merge it.** On a merge conflict in `data/`, take either side, then run `npm run generate` and commit the result.
- Only the data person (or the images person, for `data/images.json`) regenerates in a PR. Others shouldn't commit changes to `data/`.
- Description rewrites (`data/polished.json`) cost money (about $0.003 each, about $15 for all 4,946). See `docs/roles/data.md` before changing the catalog.

## Spending

The Parley key is shared. Rough costs: a full Scout run is about $0.02, an intake call is about $0.0015, re-polishing every description is about $15. Before anything over about $1 (a full re-polish, a batch eval, image generation), say so in the group chat first.

## Security

- **Accounts.** Every page and API needs you to be signed in.
  - Each person creates an account with a name and a password. Creating one needs the shared site passcode (`SITE_PASSWORD`) as an invite code.
  - Accounts are stored in Upstash Redis, with passwords only as salted PBKDF2 hashes (`lib/accounts.ts`). Sessions are signed cookies (`lib/auth.ts`, `proxy.ts`).
  - Chats and purchases still live in each person's browser, separated by account.
- **Seller lab.** `/lab` also needs `LAB_PASSWORD`, because it shows every seller's floor and hidden facts. Only give it to the team.
- **Key protection** (`lib/ratelimit.ts`):
  - Each user can make 15 Scout requests and 60 manual seller messages per hour. Each network (IP address) gets double that.
  - The whole site has a daily AI budget of $5.
  - Login attempts are limited to 10 per 15 minutes per IP.
  - All of these can be tuned with env vars (see `.env.example`).
- **On Vercel, a missing `SITE_PASSWORD` or `LAB_PASSWORD` locks the site or the lab** (it fails closed). Locally, without them, sign-in needs only a name and the lab is open.
- **Upstash Redis** holds the accounts and all the counts.
  - On Vercel, it's required: without it, sign-up and sign-in refuse.
  - Locally, without the Redis env vars, accounts and counts live in memory and reset when the server restarts. That's fine for development.
  - To use the real store locally, run `npx vercel env pull .env.local`.
- Changing `SITE_PASSWORD` (or `SESSION_SECRET`) signs everyone out. Accounts stay.
