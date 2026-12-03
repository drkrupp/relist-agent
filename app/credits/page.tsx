import Link from "next/link";
import { allCredits } from "@/lib/data/images";

export const metadata = { title: "Photo credits · Relist" };

// CC BY and CC BY-SA require attribution, so every listing photo is named here
// with its photographer, licence and original page.
export default function CreditsPage() {
  const credits = allCredits();
  const licences = credits.reduce<Record<string, number>>((acc, c) => {
    acc[c.ref.license] = (acc[c.ref.license] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div className="stack" style={{ gap: 24 }}>
      <div>
        <h1>Photo credits</h1>
        <p className="muted" style={{ maxWidth: 820 }}>
          Relist is a test marketplace: the listings are generated, and their photos are freely licensed stock images of
          the product, taken from Wikimedia Commons and Openverse. <strong>No photo shows the actual second-hand item
          being sold</strong> — what each item is really like is in its description, its specs and what the seller tells
          you. {credits.length} photos, all CC0, public domain, CC BY or CC BY-SA.
        </p>
        <p className="tiny muted">
          {Object.entries(licences)
            .sort((a, b) => b[1] - a[1])
            .map(([l, n]) => `${l}: ${n}`)
            .join(" · ")}
        </p>
      </div>

      {!credits.length && (
        <p className="muted">
          No photos yet. Run <code>npm run images -- --yes</code>, then <code>npm run generate</code>.
        </p>
      )}

      <table className="table">
        <thead>
          <tr>
            <th>Photo</th>
            <th>Product</th>
            <th>Photographer</th>
            <th>Licence</th>
            <th>Source</th>
          </tr>
        </thead>
        <tbody>
          {credits.map(({ family, ref }) => (
            <tr key={ref.file}>
              <td>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={ref.file} alt="" width={56} height={42} style={{ objectFit: "cover", borderRadius: 4 }} />
              </td>
              <td>
                <code className="tiny">{family}</code>
                {ref.match === "category" && <div className="tiny muted">photo of the category, not this model</div>}
              </td>
              <td>{ref.creator}</td>
              <td>
                {ref.licenseUrl ? (
                  <a href={ref.licenseUrl} target="_blank" rel="noreferrer noopener">
                    {ref.license}
                  </a>
                ) : (
                  ref.license
                )}
              </td>
              <td>
                <a href={ref.source} target="_blank" rel="noreferrer noopener" className="tiny">
                  original
                </a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="tiny muted">
        Something mis-attributed or wrongly licensed? It is picked automatically by <code>scripts/gen/images.ts</code>;
        correct it in <code>scripts/gen/image-overrides.ts</code>. <Link href="/">Back to the marketplace</Link>
      </p>
    </div>
  );
}
