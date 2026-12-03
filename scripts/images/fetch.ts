// Finds a real product photo for each catalog family and commits it to
// public/listing-images/. Results go to data/images.json, an overlay the generator
// applies on every run. Progress is saved as it goes, so an interrupted run
// picks up where it stopped.
//
//   npm run images                       # dry run: searches, reports coverage, downloads nothing
//   npm run images -- --yes              # download what's missing
//   npm run images -- --yes --limit 10   # try a few first
//   npm run images -- --contact-sheet    # write an HTML sheet of every pick, to review by eye
//   npm run images -- --yes --refresh    # re-query families already in the manifest
//   npm run images -- --yes --only ipad-9th,sony-xm4   # redo just these, after reviewing the sheet
//
// Sources, in order: hand-curated overrides, then Wikimedia Commons, then
// Openverse, each tried first for the exact product and then for its category.
// Needs no API key and spends no tokens. Families with no acceptable photo keep
// the text tile that components/ItemImage.tsx already draws.

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { ImageRef, ImagesFile, MarketFamily } from "../../lib/data/gen-types";
import { CATEGORY_OVERRIDES, CREDIT_OVERRIDES, IMAGE_OVERRIDES } from "./overrides";

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const opt = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);

// One folder per family, as docs/roles/images.md lays out: a variant added
// later is a new file inside the family's folder, not a change of path.
const OUT_DIR = "public/listing-images";
const MANIFEST = "data/images.json";
// Served by the dev server so the images actually resolve: http://localhost:3000/_contact-sheet.html
const SHEET = "public/_contact-sheet.html";
const PER_FAMILY = Number(opt("--per-family") ?? 2);
const MAX_BYTES = 200 * 1024; // per image; PNG product shots on white run large
const TOTAL_BUDGET = 45 * 1024 * 1024; // whole folder, not just this run; docs/roles/images.md says move to
//                                      // Vercel Blob above ~55 MB, so stop short of that rather than bloat the repo
const THUMB_WIDTH = 500; // displayed at 200-320px; 500 covers retina without bloating the repo
// Wikimedia asks for a descriptive User-Agent; Openverse is happy with one too.
const UA = "RelistImageFetch/1.0 (course project; secondhand-marketplace test data)";

// ------------------------------------------------------------------ matching

const STOP = new Set(
  "the a and with for of in on at to edition generation gen series model kit set plus inch new".split(" "),
);
// Titles that are about a person or a scene rather than the product itself.
const OFF_TOPIC = [
  "selfie", "self portrait", "portrait of", "wedding", "my desk", "unboxing haul",
  " with ", "holding", "using a", "keynote", "press conference", "trade fair", "store",
];

function tokens(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter((t) => t && !STOP.has(t));
}

/** "Apple iPad Pro 11\" (M2)" -> "Apple iPad Pro 11". Model-number noise and
 *  parentheticals make the search worse, not better. */
function productQuery(f: MarketFamily): string {
  const name = f.name.replace(/\(.*?\)/g, "").replace(/["“”]/g, "").trim();
  const head = name.split(/\s+/).slice(0, 4).join(" ");
  const branded = name.toLowerCase().startsWith(f.brand.toLowerCase()) || f.brand === "Unbranded";
  return branded ? head : `${f.brand} ${head}`;
}

function score(title: string, want: string[]): number {
  if (!want.length) return 0;
  const lower = title.toLowerCase();
  const have = new Set(tokens(title));
  let hit = 0;
  for (const w of want) if (have.has(w)) hit++;
  let s = hit / want.length;
  if (OFF_TOPIC.some((p) => lower.includes(p))) s -= 0.4;
  // "Apple iPhone 15 Pro.jpg" is a product shot; "Steve Jobs with iPad.jpg" is a
  // photo of a person. The product shot names the product first.
  const first = tokens(title)[0];
  if (first && want.includes(first)) s += 0.2;
  return s;
}

const IMAGE_EXT = /\.(jpe?g|png|webp)$/i;

/** Commons carries a lot that is nominally "about" a product but is not a photo
 *  of one: bulk street-level Mapillary uploads, wallpapers, screenshots, logos,
 *  maps and box art. These never make a usable listing photo, whatever they
 *  score, so drop them outright. */
const NOT_A_PRODUCT_SHOT = [
  "mapillary", "wallpaper", "screenshot", "screen shot", "logo", "icon", "wordmark",
  "map of", "diagram", "chart", "poster", "box art", "advertisement", "billboard",
  "street view", "panorama", "aerial",
  // drawings, not photographs: "(PSF)" marks the pdclipart line art Commons is
  // full of, and a vector sticker of a handheld console is not a product shot.
  "illustration", "vector", "infographic", "clipart", "clip art", "(psf)", "sketch",
];

/** A photo whose own title says the thing is broken. The marketplace's whole
 *  design is that a listing's condition lives in its text and the seller's
 *  answers, not in a picture: a cracked screen on a stock photo would be a
 *  defect nobody wrote, contradicting the description and the hidden facts. */
const DAMAGED = /\bbroken\b|\bdamaged\b|\bcracked\b|\bsmashed\b|\brepair\b|\bfaulty\b|\bdefect|\bfor parts\b/i;

/** Museum catalogue photographs. Commons holds thousands, and because they are
 *  clean studio shots of a named object they beat real product photos on every
 *  text score — which is how a Metropolitan Museum settee ended up illustrating
 *  a West Elm sofa, and a Bashkortostan National Museum sled a baby stroller.
 *  The object is the right *kind*, two centuries out. */
const MUSEUM_PIECE = /\bmuseum\b|\bmusée\b|\bmuseo\b|\bantique\b|\bvintage\b|\b1[6-9]\d\d\b|\bcentury\b|\bpalace\b|\bmanor\b/i;
/** Case-sensitive: "Sofa MET DP171097.jpg" is a Metropolitan Museum accession
 *  photo, while a lowercase "met" is just Dutch for "with". */
const MET_ACCESSION = /\bMET\b/;

/** Software named after the thing it is not: Blender the 3D suite answers a
 *  search for a kitchen blender, GIMP for a camera, and so on. */
const SOFTWARE_VERSION = /\b\d+\.\d+\b.*\b(ui|gui|interface|release|beta)\b|^blender[ _]\d/i;

function isProductShot(title: string): boolean {
  const t = title.toLowerCase();
  if (NOT_A_PRODUCT_SHOT.some((w) => t.includes(w))) return false;
  if (MUSEUM_PIECE.test(title) || MET_ACCESSION.test(title)) return false;
  if (DAMAGED.test(title)) return false;
  if (SOFTWARE_VERSION.test(title)) return false;
  return true;
}

/** CC0, public domain, CC BY and CC BY-SA only: no NC, no ND. */
function licenceOk(code: string): boolean {
  const c = code.toLowerCase();
  if (c.includes("nc") || c.includes("nd")) return false;
  return c.startsWith("cc0") || c.startsWith("cc-by") || c.startsWith("by") || c === "pd" || c === "pdm" || c.includes("publicdomain");
}

// ------------------------------------------------------------------- sources

export interface Candidate {
  url: string; // direct image (already thumbnailed where possible)
  title: string;
  source: string;
  creator: string;
  license: string;
  licenseUrl: string;
  score: number;
  via: "commons" | "openverse";
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Openverse allows 100/min and 1000/day anonymously. A 429 must never be read
 *  as "no results" — that silently destroys coverage. But once the daily quota
 *  is gone, every further call is 30s of pointless backoff, so after a few
 *  consecutive 429s we switch the source off and say so in the report. */
const openverse = { throttled: 0, off: false };

async function getJson(url: string, opts: { source: "commons" | "openverse" }, tries = 3): Promise<any | null> {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" } });
      if (res.status === 429) {
        if (opts.source === "openverse") {
          openverse.throttled++;
          if (openverse.throttled >= 3) {
            openverse.off = true;
            return null;
          }
        }
        await sleep(3000 * (i + 1));
        continue;
      }
      if (!res.ok) return null;
      if (opts.source === "openverse") openverse.throttled = 0;
      return await res.json();
    } catch {
      await sleep(1000 * (i + 1));
    }
  }
  return null;
}

function stripHtml(s: string): string {
  return s.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
}

/** Commons often stores "No machine-readable author provided. Foo assumed (based
 *  on copyright claims)." Keep the name, drop the apparatus. */
function cleanCreator(raw: string): string {
  let c = stripHtml(raw);
  c = c.replace(/No machine-readable author provided\.?\s*/i, "");
  c = c.replace(/\s*assumed\s*\(based on copyright claims\)\.?/i, "");
  c = c.replace(/\s*\(talk\)/gi, "").trim();
  return c || "Unknown";
}

async function searchCommons(query: string, want: string[]): Promise<Candidate[]> {
  const u = new URL("https://commons.wikimedia.org/w/api.php");
  u.searchParams.set("action", "query");
  u.searchParams.set("format", "json");
  u.searchParams.set("generator", "search");
  u.searchParams.set("gsrsearch", query);
  u.searchParams.set("gsrnamespace", "6"); // File:
  u.searchParams.set("gsrlimit", "15");
  u.searchParams.set("prop", "imageinfo");
  u.searchParams.set("iiprop", "url|extmetadata|size");
  u.searchParams.set("iiurlwidth", String(THUMB_WIDTH));
  u.searchParams.set("iiextmetadatafilter", "License|LicenseShortName|LicenseUrl|Artist");
  const j = await getJson(u.toString(), { source: "commons" });
  await sleep(200); // be polite to Wikimedia
  const pages = j?.query?.pages;
  if (!pages) return [];
  const out: Candidate[] = [];
  for (const p of Object.values<any>(pages)) {
    const info = p.imageinfo?.[0];
    if (!info) continue;
    const title = String(p.title ?? "").replace(/^File:/, "");
    if (!IMAGE_EXT.test(title)) continue; // skip svg/tif/video
    if (!isProductShot(title)) continue;
    const meta = info.extmetadata ?? {};
    const code = String(meta.License?.value ?? "");
    if (!licenceOk(code)) continue;
    out.push({
      url: info.thumburl || info.url,
      title,
      source: info.descriptionurl ?? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(title)}`,
      creator: cleanCreator(String(meta.Artist?.value ?? "")),
      license: String(meta.LicenseShortName?.value ?? code).trim(),
      licenseUrl: String(meta.LicenseUrl?.value ?? ""),
      score: score(title, want),
      via: "commons",
    });
  }
  return out;
}

async function searchOpenverse(query: string, want: string[]): Promise<Candidate[]> {
  const u = new URL("https://api.openverse.org/v1/images/");
  u.searchParams.set("q", query);
  u.searchParams.set("page_size", "12");
  u.searchParams.set("license", "cc0,pdm,by,by-sa");
  if (openverse.off) return [];
  const j = await getJson(u.toString(), { source: "openverse" });
  await sleep(800); // stay under 100 req/min
  if (!j?.results) return [];
  return j.results
    .filter((r: any) => licenceOk(String(r.license ?? "")) && isProductShot(String(r.title ?? "")))
    .map((r: any) => ({
      url: r.thumbnail || r.url,
      title: String(r.title ?? ""),
      source: r.foreign_landing_url ?? r.url,
      creator: String(r.creator ?? "Unknown") || "Unknown",
      license: `CC ${String(r.license).toUpperCase()} ${r.license_version ?? ""}`.trim(),
      licenseUrl: r.license_url ?? "",
      score: score(String(r.title ?? ""), want),
      via: "openverse" as const,
    }));
}

/** Resolve "commons:Some File.jpg" from the override list into a real candidate,
 *  so a hand-picked image still carries its licence and photographer. */
async function resolveCommonsFile(name: string): Promise<Candidate | null> {
  const u = new URL("https://commons.wikimedia.org/w/api.php");
  u.searchParams.set("action", "query");
  u.searchParams.set("format", "json");
  u.searchParams.set("titles", name.startsWith("File:") ? name : `File:${name}`);
  u.searchParams.set("prop", "imageinfo");
  u.searchParams.set("iiprop", "url|extmetadata");
  u.searchParams.set("iiurlwidth", String(THUMB_WIDTH));
  u.searchParams.set("iiextmetadatafilter", "License|LicenseShortName|LicenseUrl|Artist");
  const j = await getJson(u.toString(), { source: "commons" });
  await sleep(200);
  const page = Object.values<any>(j?.query?.pages ?? {})[0];
  const info = page?.imageinfo?.[0];
  if (!info) return null;
  const meta = info.extmetadata ?? {};
  return {
    url: info.thumburl || info.url,
    title: String(page.title ?? "").replace(/^File:/, ""),
    source: info.descriptionurl,
    creator: cleanCreator(String(meta.Artist?.value ?? "")),
    license: String(meta.LicenseShortName?.value ?? meta.License?.value ?? "").trim(),
    licenseUrl: String(meta.LicenseUrl?.value ?? ""),
    score: 1,
    via: "commons",
  };
}

// ------------------------------------------------------------------ download

/** Every file under public/listing-images/, as "<family>/<n>.<ext>". */
function storedFiles(): string[] {
  if (!existsSync(OUT_DIR)) return [];
  return readdirSync(OUT_DIR).flatMap((fam) =>
    statSync(`${OUT_DIR}/${fam}`).isDirectory() ? readdirSync(`${OUT_DIR}/${fam}`).map((f) => `${fam}/${f}`) : [],
  );
}

// Counts what is already in public/listing-images/ as well as this run, so the
// cap is on the folder the repo carries, not on one run's downloads.
let spent = storedFiles().reduce((n, f) => n + statSync(`${OUT_DIR}/${f}`).size, 0);
const spentAtStart = spent;

async function download(url: string, destNoExt: string, shrunk = false): Promise<{ file: string; bytes: number } | null> {
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA } });
    if (!res.ok) return null;
    const type = res.headers.get("content-type") ?? "";
    const ext = type.includes("png") ? "png" : type.includes("webp") ? "webp" : type.includes("jpeg") || type.includes("jpg") ? "jpg" : null;
    if (!ext) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    // A cut-out PNG on white can be several hundred KB at 500px. Rather than
    // lose the best photo of a product to the size cap, ask Wikimedia's thumbnailer
    // for a narrower one — it is still sharp at the sizes we display.
    if (buf.length > MAX_BYTES && !shrunk && url.includes(`/${THUMB_WIDTH}px-`)) {
      return download(url.replace(`/${THUMB_WIDTH}px-`, "/320px-"), destNoExt, true);
    }
    if (buf.length > MAX_BYTES || buf.length < 2000) return null;
    if (spent + buf.length > TOTAL_BUDGET) throw new Error("budget");
    mkdirSync(dirname(destNoExt), { recursive: true });
    // On --refresh this slot may already hold a file, possibly under a different
    // extension. Drop it first, so the folder keeps no orphans and the budget
    // counts what is actually on disk.
    for (const e of ["jpg", "png", "webp"]) {
      const old = `${destNoExt}.${e}`;
      if (existsSync(old)) {
        spent -= statSync(old).size;
        rmSync(old);
      }
    }
    writeFileSync(`${destNoExt}.${ext}`, buf);
    spent += buf.length;
    return { file: `${destNoExt}.${ext}`, bytes: buf.length };
  } catch (e: any) {
    if (e?.message === "budget") throw e;
    return null;
  }
}

// ---------------------------------------------------------------------- main

const PRODUCT_THRESHOLD = 0.5;
const CATEGORY_THRESHOLD = 0.5;

/** Every brand sold on this marketplace, lowercased. A category photo must not
 *  show a *rival* brand's product: a Milwaukee listing illustrated with a DeWalt
 *  driver is a specific, misleading claim, not a generic stand-in. Brands we
 *  don't sell (an Aria acoustic standing in for a Martin) are fine under the
 *  "stock photo" badge. */
let RIVAL_BRANDS: Set<string> = new Set();

function brandSafe(title: string, own: string): boolean {
  const own4 = own.toLowerCase();
  return !tokens(title).some((t) => RIVAL_BRANDS.has(t) && t !== own4 && !own4.includes(t));
}

async function candidatesFor(f: MarketFamily): Promise<{ list: Candidate[]; match: "product" | "category" } | null> {
  const pq = productQuery(f);
  const pWant = tokens(pq);

  const commons = (await searchCommons(pq, pWant)).filter((c) => c.score >= PRODUCT_THRESHOLD);
  if (commons.length) return { list: commons.sort((a, b) => b.score - a.score), match: "product" };

  const open = (await searchOpenverse(pq, pWant)).filter((c) => c.score >= PRODUCT_THRESHOLD);
  if (open.length) return { list: open.sort((a, b) => b.score - a.score), match: "product" };

  // Nothing of this exact product: a correct photo of the category beats a tile,
  // as long as it isn't a rival brand's product.
  const cWant = tokens(f.kind);
  const ok = (c: Candidate) => c.score >= CATEGORY_THRESHOLD && brandSafe(c.title, f.brand);

  const cCommons = (await searchCommons(f.kind, cWant)).filter(ok);
  if (cCommons.length) return { list: cCommons.sort((a, b) => b.score - a.score), match: "category" };

  const cOpen = (await searchOpenverse(f.kind, cWant)).filter(ok);
  if (cOpen.length) return { list: cOpen.sort((a, b) => b.score - a.score), match: "category" };

  return null;
}

function creditLine(c: { creator: string; license: string }): string {
  return `${c.creator} (${c.license})`;
}

async function main() {
  const families = JSON.parse(readFileSync("data/catalog.json", "utf8")) as MarketFamily[];
  RIVAL_BRANDS = new Set(
    families.flatMap((f) => (f.brand === "Unbranded" ? [] : tokens(f.brand))).filter((b) => b.length > 2),
  );
  const manifest: ImagesFile = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, "utf8")) : {};
  const save = () => writeFileSync(MANIFEST, JSON.stringify(manifest, null, 1) + "\n");

  if (flag("--contact-sheet")) {
    mkdirSync("public", { recursive: true });
    writeContactSheet(families, manifest);
    return;
  }

  const refresh = flag("--refresh");
  const only = (opt("--only") ?? "").split(",").map((k) => k.trim()).filter(Boolean);
  if (only.length) {
    const unknown = only.filter((k) => !families.some((f) => f.key === k));
    if (unknown.length) throw new Error(`Unknown family key(s): ${unknown.join(", ")}`);
  }
  let todo = only.length
    ? families.filter((f) => only.includes(f.key))
    : families.filter((f) => refresh || manifest[f.key] === undefined);
  const already = families.length - todo.length;
  const limit = Number(opt("--limit") ?? 0);
  if (limit) todo = todo.slice(0, limit);

  console.log(
    `${families.length} families; ${already} already decided, ${todo.length} to look up` +
      (limit && already + todo.length < families.length ? ` (--limit ${limit})` : "") + ".",
  );
  if (!todo.length) {
    report(families, manifest);
    return;
  }
  const dry = !flag("--yes");
  if (dry) console.log("Dry run: searching but downloading nothing. Re-run with --yes to fetch.\n");

  let product = 0;
  let category = 0;
  let none = 0;
  const overrideFailures: string[] = [];

  // Many families share a kind — five laptops, four cordless drills — and the
  // category search answers all of them with the same two or three best-known
  // Commons files. A grid of listings then looks like one photo pasted in a
  // row. So a photo another family has already taken goes to the back of the
  // queue; it is still used if nothing else qualifies, because a repeated photo
  // beats a text tile.
  const taken = new Set<string>();
  for (const [key, refs] of Object.entries(manifest)) {
    if (todo.some((t) => t.key === key)) continue; // being re-decided this run
    for (const r of refs) taken.add(r.source);
  }

  for (const [i, f] of todo.entries()) {
    const override = IMAGE_OVERRIDES[f.key];
    let picked: ImageRef[] = [];

    if (override === null) {
      manifest[f.key] = [];
      none++;
      console.log(`  ${f.key.padEnd(24)} text tile (override)`);
      if (!dry) save();
      continue;
    }

    if (override) {
      const credit = CREDIT_OVERRIDES[f.key];
      const overrideMatch: "product" | "category" = CATEGORY_OVERRIDES.has(f.key) ? "category" : "product";
      for (const entry of override.slice(0, PER_FAMILY)) {
        // "commons:Steam Deck (front).png" carries its own licence and author;
        // a bare URL needs CREDIT_OVERRIDES to supply them.
        const c = entry.startsWith("commons:") ? await resolveCommonsFile(entry.slice(8)) : null;
        if (entry.startsWith("commons:") && !c) {
          console.log(`  ${f.key.padEnd(24)} override not found on Commons: ${entry}`);
          continue;
        }
        const url = c?.url ?? entry;
        const meta = c ?? {
          source: credit?.source ?? entry,
          creator: credit?.creator ?? "Unknown",
          license: credit?.license ?? "see source",
          licenseUrl: credit?.licenseUrl ?? "",
        };
        if (dry) {
          picked.push({ file: "(dry run)", match: overrideMatch, source: meta.source, creator: meta.creator, license: meta.license, licenseUrl: meta.licenseUrl, attribution: "" });
          continue;
        }
        const got = await download(url, `${OUT_DIR}/${f.key}/${picked.length + 1}`);
        if (!got) continue;
        picked.push({
          file: got.file.replace(/^public/, ""),
          match: overrideMatch,
          source: meta.source,
          creator: meta.creator,
          license: meta.license,
          licenseUrl: meta.licenseUrl,
          attribution: creditLine(meta),
        });
      }
    } else {
      const found = await candidatesFor(f);
      if (!found) {
        manifest[f.key] = [];
        none++;
        console.log(`  ${f.key.padEnd(24)} no match -> text tile`);
        if (!dry) save();
        continue;
      }
      const fresh = found.list.filter((c) => !taken.has(c.source));
      const reused = found.list.filter((c) => taken.has(c.source));
      for (const c of [...fresh, ...reused]) {
        if (picked.length >= PER_FAMILY) break;
        if (dry) {
          taken.add(c.source);
          picked.push({ file: "(dry run)", match: found.match, source: c.source, creator: c.creator, license: c.license, licenseUrl: c.licenseUrl, attribution: creditLine(c) });
          continue;
        }
        const got = await download(c.url, `${OUT_DIR}/${f.key}/${picked.length + 1}`);
        if (!got) continue;
        taken.add(c.source);
        picked.push({
          file: got.file.replace(/^public/, ""),
          match: found.match,
          source: c.source,
          creator: c.creator,
          license: c.license,
          licenseUrl: c.licenseUrl,
          attribution: creditLine(c),
        });
      }
      if (picked.length) {
        if (found.match === "product") product++;
        else category++;
      }
    }

    if (!picked.length) {
      if (override) {
        // A hand-picked image failing is a problem to fix, not a decision.
        // Leave the family undecided so the next run retries it.
        console.log(`  ${f.key.padEnd(24)} OVERRIDE FAILED - left undecided, re-run --only ${f.key}`);
        overrideFailures.push(f.key);
        continue;
      }
      none++;
      manifest[f.key] = [];
      console.log(`  ${f.key.padEnd(24)} download failed -> text tile`);
    } else {
      if (override) {
        // hand-picked entries bypass the search counters
        if (CATEGORY_OVERRIDES.has(f.key)) category++;
        else product++;
      }
      manifest[f.key] = picked;
      const tag = picked[0].match === "product" ? "product" : "category";
      console.log(`  ${f.key.padEnd(24)} ${String(picked.length).padStart(2)} ${tag.padEnd(8)} ${picked[0].license.slice(0, 18).padEnd(18)} ${picked[0].source.slice(0, 54)}`);
    }
    if (!dry) save();
    if ((i + 1) % 20 === 0) console.log(`  … ${i + 1}/${todo.length}  (+${((spent - spentAtStart) / 1024 / 1024).toFixed(1)} MB, ${(spent / 1024 / 1024).toFixed(1)} MB total)`);
  }

  if (!dry) save();

  // A family that drops to one photo, or to a text tile, leaves its old files
  // behind. The manifest is the whole catalog on every run, so anything in
  // public/listing-images/ it does not name is no longer in use.
  if (!dry && existsSync(OUT_DIR)) {
    const used = new Set(Object.values(manifest).flat().map((r) => r.file.replace("/listing-images/", "")));
    const orphans = storedFiles().filter((f) => !used.has(f));
    for (const f of orphans) {
      spent -= statSync(`${OUT_DIR}/${f}`).size;
      rmSync(`${OUT_DIR}/${f}`);
    }
    // A family that lost every photo leaves an empty folder behind.
    const empty = readdirSync(OUT_DIR).filter((fam) => statSync(`${OUT_DIR}/${fam}`).isDirectory() && !readdirSync(`${OUT_DIR}/${fam}`).length);
    for (const fam of empty) rmSync(`${OUT_DIR}/${fam}`, { recursive: true });
    if (orphans.length) console.log(`removed ${orphans.length} file(s) no longer used`);
  }

  console.log(
    `\nexact product photo: ${product}   category photo: ${category}   text tile: ${none}   ${((spent - spentAtStart) / 1024 / 1024).toFixed(1)} MB written, ${(spent / 1024 / 1024).toFixed(1)} MB in public/listing-images (budget ${(TOTAL_BUDGET / 1024 / 1024).toFixed(0)} MB)`,
  );
  if (overrideFailures.length) {
    console.log(`\n${overrideFailures.length} hand-picked override(s) could not be fetched: ${overrideFailures.join(", ")}`);
    console.log(`Usually a transient Commons error. Retry: npm run images -- --yes --only ${overrideFailures.join(",")}`);
  }
  if (openverse.off) {
    console.log(
      "\nNote: Openverse hit its anonymous quota (100/min, 1000/day) and was switched off for this run.\n" +
        "      Only Wikimedia Commons was searched. Re-run tomorrow with --refresh to try the rest.",
    );
  }
  if (dry) console.log("Dry run. Re-run with --yes to download.");
  else {
    report(families, manifest);
    console.log("Review them:  npm run images -- --contact-sheet");
    console.log("Then apply:   npm run generate");
  }
}

function report(families: MarketFamily[], manifest: ImagesFile) {
  const withImg = families.filter((f) => manifest[f.key]?.length);
  const prod = withImg.filter((f) => manifest[f.key][0].match === "product");
  const files = withImg.reduce((n, f) => n + manifest[f.key].length, 0);
  console.log(
    `\nmanifest: ${withImg.length}/${families.length} families have a photo ` +
      `(${prod.length} exact product, ${withImg.length - prod.length} category), ${files} files.`,
  );
}

function writeContactSheet(families: MarketFamily[], manifest: ImagesFile) {
  const cards = families
    .map((f) => {
      const imgs = manifest[f.key] ?? [];
      const shots = imgs.length
        ? imgs.map((i) => `<img src="${i.file}" loading="lazy">`).join("")
        : `<div class="tile">text tile</div>`;
      const badge = imgs.length ? imgs[0].match : "none";
      return `<figure class="${badge}"><div class="shots">${shots}</div>
        <figcaption><b>${f.key}</b><br>${f.brand} ${f.name}<br>
        <span class="m">${badge}${imgs[0] ? ` · ${imgs[0].license} · ${imgs[0].creator.slice(0, 40)}` : ""}</span></figcaption></figure>`;
    })
    .join("\n");
  const html = `<!doctype html><meta charset="utf-8"><title>Relist image contact sheet</title>
<style>
body{font:13px/1.4 system-ui;margin:24px;background:#fafafa}
h1{font-size:18px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:16px}
figure{margin:0;background:#fff;border:1px solid #e3e3e3;border-radius:8px;padding:10px}
figure.category{border-color:#e0a800;background:#fffdf5}
figure.none{border-color:#ccc;background:#f3f3f3}
.shots{display:flex;gap:6px;height:120px;overflow:hidden}
.shots img{height:120px;width:auto;object-fit:cover;border-radius:4px}
.tile{display:flex;align-items:center;justify-content:center;width:100%;height:120px;color:#999;background:#eee;border-radius:4px}
figcaption{margin-top:8px}
.m{color:#777;font-size:11px}
</style>
<h1>Relist image contact sheet</h1>
<p>White = exact product photo. Yellow = category photo. Grey = text tile.
Fix the wrong ones in <code>scripts/images/overrides.ts</code>, then re-run with <code>--refresh</code>.</p>
<div class="grid">
${cards}
</div>`;
  writeFileSync(SHEET, html);
  console.log(`Wrote ${SHEET} — open http://localhost:3000/_contact-sheet.html (npm run dev).`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
