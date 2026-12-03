import Link from "next/link";
import { CONDITION_LABEL, type Listing, money } from "@/lib/types";
import { ItemImage } from "./ItemImage";

export function ListingCard({ listing }: { listing: Listing }) {
  return (
    <Link href={`/item/${listing.id}`} className="lcard">
      <ItemImage listing={listing} size="fill" />
      <div className="ltitle">{listing.title}</div>
      <div className="tiny muted">{CONDITION_LABEL[listing.condition]}</div>
      <div className="lprice">{money(listing.price)}</div>
      <div className="tiny muted">
        {listing.ship ? (listing.shipCost ? `+${money(listing.shipCost)} shipping` : "Free shipping") : "Local pickup only"} · {listing.town}
      </div>
    </Link>
  );
}
