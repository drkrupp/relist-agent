import { CATEGORIES } from "@/lib/types";

function shortLabel(title: string) {
  const head = title.split(/\s[–—-]\s|,|\(/)[0].trim();
  return head.length > 34 ? `${head.slice(0, 32).trimEnd()}…` : head;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * The listing's picture.
 *
 * Listings carry a *stock* photo of the product (fetched by scripts/images/fetch.ts),
 * never a photo of the particular second-hand item: there is no photo of the
 * Aeron with the torn mesh. The badge says so, and it matters — everything the
 * buyer can learn about this item's real condition lives in the description, the
 * specs and the seller's answers, which is the whole point of the exercise. An
 * unlabelled pristine photo would quietly contradict that.
 *
 * Families with no acceptable photo fall back to the lettered tile, which also
 * sits behind every photo as its loading and error state.
 */
export function ItemImage({
  listing,
  size = 200,
  children,
}: {
  listing: { category: string; title: string; image?: string };
  size?: number | "fill";
  children?: React.ReactNode;
}) {
  const px = size === "fill" ? undefined : size;
  const compact = px !== undefined && px < 120;
  const category = CATEGORIES.find((c) => c.id === listing.category)?.label;
  const fontSize = px ? Math.max(10, Math.round(px * 0.13)) : 22;

  // Up to three listings in a family share a photo. A small deterministic shift
  // keeps a grid of them from looking like one image pasted in a row.
  const h = hash(listing.title);
  const photoStyle = listing.image
    ? { transform: `scale(${1.04 + ((h >> 3) % 7) / 100}) rotate(${(((h >> 7) % 5) - 2) * 0.35}deg)` }
    : undefined;

  return (
    <div
      className={`img${compact ? " compact" : ""}${listing.image ? " hasphoto" : ""}`}
      role="img"
      aria-label={listing.image ? `${listing.title} (stock photo)` : `${listing.title} (no photo)`}
      style={{
        width: px ?? "100%",
        height: px ?? undefined,
        aspectRatio: size === "fill" ? "1 / 1" : undefined,
      }}
    >
      {!compact && category && <span className="imgcat">{category}</span>}
      <span className="imglabel" style={{ fontSize }}>
        {shortLabel(listing.title)}
      </span>
      {listing.image && (
        <>
          <img className="imgphoto" src={listing.image} alt="" loading="lazy" decoding="async" style={photoStyle} />
          {!compact && <span className="imgstock">stock photo</span>}
        </>
      )}
      {children}
    </div>
  );
}
