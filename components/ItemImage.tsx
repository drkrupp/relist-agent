import type { Listing } from "@/lib/types";

const GRADIENTS: Record<string, [string, string]> = {
  gaming: ["#ffe1e1", "#ffd0b8"],
  computers: ["#e6ecf5", "#cfd9ea"],
  electronics: ["#e7e4fb", "#d3e3fb"],
  cameras: ["#ece9e4", "#dcd5ca"],
  furniture: ["#f3eadc", "#e8d8bd"],
  bikes: ["#dff3ea", "#c9ead9"],
  music: ["#f6e3f0", "#e6d3f2"],
  home: ["#fff3d6", "#fde2b8"],
  outdoor: ["#dcf0f5", "#cbe6d6"],
};

/** Listings have no photos; a category-tinted tile stands in for one. */
export function ItemImage({ listing, size = 200, children }: { listing: Listing; size?: number | "fill"; children?: React.ReactNode }) {
  const [a, b] = GRADIENTS[listing.category] ?? ["#eee", "#ddd"];
  const px = size === "fill" ? undefined : size;
  return (
    <div
      className="img"
      style={{
        width: px ?? "100%",
        height: px ?? undefined,
        aspectRatio: size === "fill" ? "1 / 1" : undefined,
        background: `linear-gradient(135deg, ${a}, ${b})`,
      }}
    >
      <span className="emoji" style={{ fontSize: px ? px * 0.42 : 140 }}>
        {listing.emoji}
      </span>
      {children}
    </div>
  );
}
