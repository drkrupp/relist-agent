export type Condition = "new" | "like_new" | "good" | "fair" | "for_parts";
export const CONDITIONS: Condition[] = ["for_parts", "fair", "good", "like_new", "new"];
export const CONDITION_LABEL: Record<Condition, string> = {
  new: "New",
  like_new: "Like new",
  good: "Good",
  fair: "Fair",
  for_parts: "For parts / not working",
};
export function conditionRank(c: Condition): number {
  return CONDITIONS.indexOf(c);
}

export type Category =
  | "gaming"
  | "computers"
  | "electronics"
  | "cameras"
  | "furniture"
  | "bikes"
  | "music"
  | "home"
  | "outdoor";

export const CATEGORIES: { id: Category; label: string; emoji: string }[] = [
  { id: "electronics", label: "Phones & Audio", emoji: "📱" },
  { id: "computers", label: "Computers", emoji: "💻" },
  { id: "gaming", label: "Gaming", emoji: "🎮" },
  { id: "cameras", label: "Cameras", emoji: "📷" },
  { id: "furniture", label: "Furniture", emoji: "🪑" },
  { id: "bikes", label: "Bikes", emoji: "🚲" },
  { id: "music", label: "Music", emoji: "🎹" },
  { id: "home", label: "Home & Kitchen", emoji: "☕" },
  { id: "outdoor", label: "Outdoor", emoji: "⛺" },
];

export type Fulfillment = "pickup" | "ship";

export interface Listing {
  id: string;
  title: string;
  category: Category;
  family: string; // product family, used for price comps
  price: number; // asking price, USD
  condition: Condition;
  town: string;
  sellerId: string;
  pickup: boolean;
  ship: boolean;
  shipCost: number;
  postedDaysAgo: number;
  emoji: string;
  description: string;
  specs: Record<string, string>;
}

export interface Seller {
  id: string;
  name: string;
  rating: number | null; // null = no ratings yet
  sales: number;
  joined: string;
  responseTime: string;
  badge?: string;
}

export interface Offer {
  price: number;
  fulfillment: Fulfillment;
}

export type SellerAction = "reply" | "counter" | "accept" | "decline" | "sold";

export interface Msg {
  from: "buyer" | "seller";
  text: string;
  offer?: Offer | null; // buyer's formal offer, or seller's counter
  action?: SellerAction; // seller messages only
  ts: number;
}

export type ThreadStatus = "open" | "agreed" | "unavailable";

export interface Deal {
  price: number;
  fulfillment: Fulfillment;
  shipCost: number;
  total: number;
}

export interface Thread {
  key: string; // `${by}:${listingId}`
  listingId: string;
  by: "human" | "agent";
  messages: Msg[];
  status: ThreadStatus;
  counter?: Offer | null; // seller's standing counter-offer
  deal?: Deal | null;
}

export interface Order {
  id: string;
  listingId: string;
  price: number;
  fulfillment: Fulfillment;
  total: number;
  ts: number;
  via: "human" | "agent";
}

export interface Town {
  name: string;
  lat: number;
  lng: number;
}

export function threadKey(by: "human" | "agent", listingId: string) {
  return `${by}:${listingId}`;
}

export function money(n: number) {
  return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 0 });
}
