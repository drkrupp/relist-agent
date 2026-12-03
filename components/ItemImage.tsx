import { CATEGORIES } from "@/lib/types";

function shortLabel(title: string) {
  const head = title.split(/\s[–—-]\s|,|\(/)[0].trim();
  return head.length > 34 ? `${head.slice(0, 32).trimEnd()}…` : head;
}

/** Listings have no photos; a neutral tile with the product name stands in for one. */
export function ItemImage({ listing, size = 200, children }: { listing: { category: string; title: string }; size?: number | "fill"; children?: React.ReactNode }) {
  const px = size === "fill" ? undefined : size;
  const compact = px !== undefined && px < 120;
  const category = CATEGORIES.find((c) => c.id === listing.category)?.label;
  const fontSize = px ? Math.max(10, Math.round(px * 0.13)) : 22;
  return (
    <div
      className={`img${compact ? " compact" : ""}`}
      role="img"
      aria-label={`${listing.title} (no photo)`}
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
      {children}
    </div>
  );
}
