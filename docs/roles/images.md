# Role: listing images

You give every listing a believable photo. Today each listing shows a text tile with the product name (`components/ItemImage.tsx`).

## Is it possible? Yes, with one small data change

- **Shape change:** one optional field. `Listing` gets `image?: string`, a path like `/listing-images/switch-oled/white-2.webp`, and so does `ListingSnap`, so threads and option cards can show it. Being optional, nothing breaks before images exist, and any listing without one keeps the text tile.
- **Storage:** none needed for the first version. The images are static files in `public/listing-images/`, served by Vercel like any asset. A manifest, `data/images.json`, maps products to files. The generator copies the path onto each listing, the same way it applies the description rewrites.
- **Size budget:** keep each image around 60 KB (WebP, about 640 px). 250 images is about 15 MB, fine in git. Per-listing images (900 or more) would be about 55 MB and up; at that point move them to **Vercel Blob** and store URLs instead of paths. Nothing else changes.

## Where images come from

**Recommended: AI-generated photos, a few per product variant.**
- Generate them per family × visible variant (for example, Switch OLED White vs. Neon), with 2–3 "scenes" each: on a desk, on a couch, a slightly cluttered background.
- Each listing then picks one deterministically, for example from a hash of its id. That's about 250–350 images in total, instead of 900.
- Style prompt: *an amateur phone photo for a secondhand marketplace listing, natural indoor light, slightly off-center, home background*. Not a studio product shot.
- **Check first** whether Parley offers an image model (`GET /v1/models`, or try `/v1/images/generations` with our key). If it doesn't, use another provider with its own key; agree on the spend first (see CONTRIBUTING.md → Spending).
- Generate 10, look at them, then do the rest. Write a script with a dry run, like `polish.ts`, that's resumable and saves as it goes.

**Alternative: openly licensed real photos** (Wikimedia Commons, Openverse).
- Only use CC0, CC BY or CC BY-SA images, and store the license and author in `data/images.json` so they can be credited.
- **Don't** use photos from retail sites, eBay or manufacturers. They're copyrighted.
- Coverage will be patchy, so plan to mix this with generated images.

## Rules that keep the market fair

- **A photo must never reveal a hidden fact.** If a listing's secret is a cracked screen or a missing piece, its photo stays generic. Scout can't see images anyway, so a giveaway would only help human testers.
- Photos may match the **condition**: a "fair" listing can show visible wear, and a "like new" one can't.
- **Scam listings**: give them glossy, stock-looking press images. Recycled stock photos are a real scam tell, and that rewards attentive humans (and a future vision-capable Scout).
- Colors and variants must match the listing's specs: the "Neon" Switch photo should show neon Joy-Cons.

## What you own

| Path | What it is |
| --- | --- |
| `scripts/images/**` | your generation or collection scripts |
| `public/listing-images/**` | the image files |
| `data/images.json` | the manifest: family + variant (+ scene) → path, plus license info if sourced |

And two small hand-offs to other areas, done through PRs reviewed by their owners:
1. **Data**: add `image?: string` to `Listing` and `ListingSnap` in `lib/types.ts` (a `[contract]` PR), and a few lines in `scripts/gen/generate.ts` that read `data/images.json` and set `listing.image`. Use a hash of the listing id, not the shared random sequence: drawing from the sequence would change every listing and invalidate the description rewrites (see `docs/roles/data.md`).
2. **UI**: have `ItemImage` render the photo (Next's `<Image>` component, with `sizes` set) when `image` is present, and fall back to the current tile otherwise.

## Steps

1. Spike: generate or collect 10 images for 3 families, wire up one listing end to end, and check it on your preview.
2. Agree on style, cost and sizes with the team.
3. Do every family and variant, run `npm run generate`, then `npm run validate`, and spot-check `/search`.

## If images turn out not to work

If no usable image source exists, or the cost isn't approved, a good alternative role is **evaluation & QA**: build the eval harness from PLAN.md Phase 4.
- Run every example prompt N times against a preview.
- Score discount captured vs floor, constraint violations, scams avoided, messages used and cost.
- Show the results in `/lab`.

It measures everyone else's work, so it's valuable from week one. It's also a good second project once the images are done.
