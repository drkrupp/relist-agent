# Role: UI/UX

You own everything a person sees and clicks: the marketplace pages, the Scout agent page, the wording, the layout, and how the flows feel. Two kinds of users matter:
- **Shoppers**, who want Scout to feel trustworthy and easy.
- **Testers** (us), who need to see what Scout did and why.

## What you own

| Path | What it is |
| --- | --- |
| `app/page.tsx` | home |
| `app/search/` | search + filters (data comes from `/api/search`) |
| `app/item/[id]/` | listing page, make-offer and message flow (`ItemActions.tsx`) |
| `app/messages/` | inbox of all conversations, orders |
| `app/agent/AgentConsole.tsx` | the Scout page: request box, "What I understood" card, transcript, options, negotiations, cost |
| `app/agent/presets.ts` | example prompts. Shared with agent: wording is yours, and what each example tests is theirs |
| `app/lab/` | the tester view (floors, outcomes) |
| `components/*` | header, listing card, `ItemImage`, thread view, `store.ts` (localStorage state) |
| `app/globals.css` | all styling (sky blue / crimson / ivory theme) |

## What you read but don't own (contracts)

- `lib/agent/events.ts`: the events the agent streams (`status`, `brief`, `assistant`, `tool_call`, `tool_result`, `thread`, `options`, `error`, `done`). If you need a new event or field, ask the agent person.
- `lib/agent/brief.ts`: the `Brief` shown in the "What I understood" card.
- `lib/types.ts`: `Listing`, `ListingSnap`, `Thread`, and friends.
- `/api/search` response: `{ total, page, pages, hits: [{ listing, distance, seller }] }`.

**Don't import `lib/data/*` or other `server-only` modules in a `"use client"` file**: the build will fail. Server components (files without `"use client"`, such as `app/item/[id]/page.tsx`) can read data directly. Client components get it through API routes.

## Conventions

- **State** lives in the browser (`components/store.ts`, localStorage): threads, orders, the agent session, the chosen town. There's no database. "Reset test data" on Messages clears it.
- **Voice**: Scout talks in short, plain sentences. UI copy should sound the same: no jargon ("tool_call", "floor") outside `/lab` and the expandable trace.
- **Trust**: never show a price or status the platform hasn't verified. Option cards already use the platform-checked status (`verified`), so keep it that way.
- Test at desktop and phone width (Chrome DevTools → device toolbar) on your preview URL.

## Backlog (pick from here)

1. **Phone layout for the agent page.** It's three columns. On a phone, the brief card should collapse above the transcript and negotiations should go into a tab or drawer.
2. **Editable brief chips.** Clicking a chip ("Up to $280") could open a small inline editor that sends a follow-up like "actually my max is $300". Correcting by message already works, so this is a shortcut, not a form.
3. **Transcript readability.** The tool lines are dense. Consider grouping a negotiation into one card per seller, showing "Searching…" steps as a compact progress list, and making the final options the visual focus.
4. **Empty, loading and error states**: no results, a key error, Parley down, the agent stopping after 30 steps. Each should say what happened and what to do.
5. **Item page and search polish**: the image area will get real photos (see `docs/roles/images.md`; coordinate on `ItemImage`), plus filter usability and paging.
6. **Onboarding copy**: the first-visit explanation of what Relist and Scout are, and that sellers are simulated.
7. **Accessibility**: keyboard navigation, focus states, color contrast in the theme, and `aria` labels on icon-only buttons.
