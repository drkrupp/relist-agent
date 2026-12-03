import Link from "next/link";
import { notFound } from "next/navigation";
import { ItemImage } from "@/components/ItemImage";
import { creditFor } from "@/lib/data/images";
import { getListing, LISTINGS } from "@/lib/data/listings";
import { getSeller } from "@/lib/data/sellers";
import { CATEGORIES, CONDITION_LABEL } from "@/lib/types";
import { ItemActions } from "./ItemActions";

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const l = getListing(id);
  if (!l) notFound();
  const s = getSeller(l.sellerId);
  const cat = CATEGORIES.find((c) => c.id === l.category)!;
  const similar = LISTINGS.filter((x) => x.family === l.family && x.id !== l.id).slice(0, 8);
  const credit = creditFor(l.image);

  return (
    <>
      <div className="small muted" style={{ marginBottom: 12 }}>
        <Link href="/">Home</Link> › <Link href={`/search?category=${cat.id}`}>{cat.label}</Link> › {l.title}
      </div>
      <div className="itemlayout">
        <div className="stack" style={{ gap: 20 }}>
          <ItemImage listing={l} size="fill" />
          {credit && (
            <p className="tiny muted" style={{ marginTop: -12 }}>
              Stock photo of the product, not of this item. Photo:{" "}
              <a href={credit.source} target="_blank" rel="noreferrer noopener">
                {credit.creator}
              </a>{" "}
              ({credit.license})
            </p>
          )}
          <div>
            <h2>Item specifics</h2>
            <table className="specs">
              <tbody>
                <tr>
                  <td>Condition</td>
                  <td>{CONDITION_LABEL[l.condition]}</td>
                </tr>
                {Object.entries(l.specs).map(([k, v]) => (
                  <tr key={k}>
                    <td>{k}</td>
                    <td>{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div>
            <h2>Seller's description</h2>
            <p style={{ whiteSpace: "pre-wrap" }}>{l.description}</p>
          </div>
        </div>

        <div className="stack" style={{ gap: 16 }}>
          <h1>{l.title}</h1>
          <div className="row small">
            <span className="pill">{CONDITION_LABEL[l.condition]}</span>
            <span className="muted">Listed {l.postedDaysAgo} day{l.postedDaysAgo === 1 ? "" : "s"} ago</span>
          </div>
          <ItemActions listing={l} sellerName={s.name} />
          <div className="card" style={{ padding: 14 }}>
            <div className="spread">
              <div>
                <div className="bold">
                  {s.name} {s.badge && <span className="pill info">{s.badge}</span>}
                </div>
                <div className="small muted">
                  {s.rating ? `★ ${s.rating} · ${s.sales} sales` : "No ratings yet · 0 sales"} · member since {s.joined}
                </div>
                <div className="small muted">Usually replies {s.responseTime}</div>
              </div>
            </div>
          </div>
          {similar.length > 0 && (
            <div>
              <h3>Similar listings</h3>
              <div className="stack small">
                {similar.map((x) => (
                  <Link key={x.id} href={`/item/${x.id}`}>
                    {x.title}: ${x.price} ({CONDITION_LABEL[x.condition]}, {x.town})
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
