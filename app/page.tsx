import Link from "next/link";
import { ListingCard } from "@/components/ListingCard";
import { LISTINGS } from "@/lib/data/listings";
import { CATEGORIES } from "@/lib/types";

export default function Home() {
  const fresh = [...LISTINGS].sort((a, b) => a.postedDaysAgo - b.postedDaysAgo).slice(0, 15);
  return (
    <>
      <section className="hero">
        <div>
          <h1>Let Scout do the haggling.</h1>
          <p>
            Tell the agent what you want, your budget, and whether you can pick up. It searches every listing, asks sellers the
            questions that matter, negotiates, and comes back with options you can confirm in one click.
          </p>
        </div>
        <Link href="/agent" className="btn">
          ✨ Start with Scout
        </Link>
      </section>

      <div className="cats">
        {CATEGORIES.map((c) => (
          <Link key={c.id} href={`/search?category=${c.id}`} className="cat">
            <span className="circle">{c.emoji}</span>
            {c.label}
          </Link>
        ))}
      </div>

      <div className="spread" style={{ marginBottom: 14 }}>
        <h2>Fresh listings near you</h2>
        <Link href="/search">See all {LISTINGS.length} →</Link>
      </div>
      <div className="grid">
        {fresh.map((l) => (
          <ListingCard key={l.id} listing={l} />
        ))}
      </div>
    </>
  );
}
