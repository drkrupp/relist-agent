import "server-only";
import data from "@/data/images.json";
import type { ImageRef, ImagesFile } from "./gen-types";

// Where the listing photos came from. The photos themselves are static files in
// public/listing-images/; this is only the paperwork — CC BY and CC BY-SA oblige us to
// name the photographer and the licence, which /credits does.
//
// Listings already carry their chosen photo path (baked in by npm run generate),
// so nothing on the hot path needs this file.

export const IMAGES = data as unknown as ImagesFile;

/** Every photo in use, with its family, ordered for display. */
export function allCredits(): { family: string; ref: ImageRef }[] {
  return Object.entries(IMAGES)
    .flatMap(([family, refs]) => refs.map((ref) => ({ family, ref })))
    .sort((a, b) => a.family.localeCompare(b.family));
}

/** The credit line for one listing's photo, or null if it has no photo. */
export function creditFor(image: string | undefined): ImageRef | null {
  if (!image) return null;
  for (const refs of Object.values(IMAGES)) {
    const hit = refs.find((r) => r.file === image);
    if (hit) return hit;
  }
  return null;
}
