import type { Town } from "./types";

// Greater Boston plus a few towns further out (Worcester, Providence, Lowell)
// so distance actually matters for pickup.
export const TOWNS: Town[] = [
  { name: "Cambridge", lat: 42.3736, lng: -71.1097 },
  { name: "Somerville", lat: 42.3876, lng: -71.0995 },
  { name: "Boston", lat: 42.3601, lng: -71.0589 },
  { name: "Brookline", lat: 42.3318, lng: -71.1212 },
  { name: "Medford", lat: 42.4184, lng: -71.1062 },
  { name: "Arlington", lat: 42.4154, lng: -71.1565 },
  { name: "Malden", lat: 42.4251, lng: -71.0662 },
  { name: "Everett", lat: 42.4084, lng: -71.0537 },
  { name: "Chelsea", lat: 42.3918, lng: -71.0328 },
  { name: "Watertown", lat: 42.3709, lng: -71.1828 },
  { name: "Belmont", lat: 42.3959, lng: -71.1787 },
  { name: "Newton", lat: 42.337, lng: -71.2092 },
  { name: "Waltham", lat: 42.3765, lng: -71.2356 },
  { name: "Quincy", lat: 42.2529, lng: -71.0023 },
  { name: "Milton", lat: 42.2495, lng: -71.0662 },
  { name: "Dedham", lat: 42.2418, lng: -71.1662 },
  { name: "Needham", lat: 42.2809, lng: -71.2378 },
  { name: "Wellesley", lat: 42.2968, lng: -71.2924 },
  { name: "Lexington", lat: 42.4473, lng: -71.2245 },
  { name: "Winchester", lat: 42.4523, lng: -71.1376 },
  { name: "Woburn", lat: 42.4793, lng: -71.1523 },
  { name: "Burlington", lat: 42.5048, lng: -71.1956 },
  { name: "Revere", lat: 42.4084, lng: -71.012 },
  { name: "Lynn", lat: 42.4668, lng: -70.9495 },
  { name: "Salem", lat: 42.5195, lng: -70.8967 },
  { name: "Peabody", lat: 42.5279, lng: -70.9287 },
  { name: "Beverly", lat: 42.5584, lng: -70.88 },
  { name: "Braintree", lat: 42.2079, lng: -71.0046 },
  { name: "Weymouth", lat: 42.2181, lng: -70.941 },
  { name: "Hingham", lat: 42.2418, lng: -70.8898 },
  { name: "Natick", lat: 42.2834, lng: -71.3495 },
  { name: "Framingham", lat: 42.2793, lng: -71.4162 },
  { name: "Concord", lat: 42.4604, lng: -71.3489 },
  { name: "Billerica", lat: 42.5584, lng: -71.2689 },
  { name: "Andover", lat: 42.6583, lng: -71.137 },
  { name: "Lowell", lat: 42.6334, lng: -71.3162 },
  { name: "Norwood", lat: 42.1945, lng: -71.1995 },
  { name: "Marlborough", lat: 42.3459, lng: -71.5523 },
  { name: "Worcester", lat: 42.2626, lng: -71.8023 },
  { name: "Providence", lat: 41.824, lng: -71.4128 },
];

export const DEFAULT_TOWN = "Cambridge";

export function town(name: string): Town {
  return TOWNS.find((t) => t.name === name) ?? TOWNS[0];
}

/** Approximate driving miles between two towns, rounded to one decimal. */
export function milesBetween(a: string, b: string): number {
  const p = town(a);
  const q = town(b);
  const R = 3958.8;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(q.lat - p.lat);
  const dLng = toRad(q.lng - p.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(p.lat)) * Math.cos(toRad(q.lat)) * Math.sin(dLng / 2) ** 2;
  // driving is ~1.3x straight-line; a same-town pickup is still a short drive
  const miles = 2 * R * Math.asin(Math.sqrt(h)) * 1.3;
  return Math.max(1, Math.round(miles * 10) / 10);
}
