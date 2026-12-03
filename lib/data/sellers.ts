import type { Seller } from "../types";

export const SELLERS: Seller[] = [
  { id: "maya", name: "Maya R.", rating: 4.9, sales: 42, joined: "2019", responseTime: "within an hour" },
  { id: "dan", name: "Dan K.", rating: 4.6, sales: 17, joined: "2021", responseTime: "within a few hours" },
  { id: "priya", name: "Priya S.", rating: 5.0, sales: 9, joined: "2022", responseTime: "within an hour" },
  { id: "gearflip", name: "GearFlip Boston", rating: 4.8, sales: 1250, joined: "2016", responseTime: "within minutes", badge: "Pro reseller" },
  { id: "tom", name: "Tom W.", rating: 4.9, sales: 61, joined: "2014", responseTime: "within a day" },
  { id: "lena", name: "Lena M.", rating: 4.7, sales: 23, joined: "2020", responseTime: "within a few hours" },
  { id: "jordan", name: "Jordan T.", rating: 4.5, sales: 6, joined: "2024", responseTime: "within an hour" },
  { id: "deals4u", name: "deals4u_2026", rating: null, sales: 0, joined: "2 weeks ago", responseTime: "within minutes" },
  { id: "ahmed", name: "Ahmed B.", rating: 4.8, sales: 31, joined: "2018", responseTime: "within a few hours" },
  { id: "chris", name: "Chris P.", rating: 4.4, sales: 12, joined: "2023", responseTime: "within a day" },
  { id: "nora", name: "Nora L.", rating: 5.0, sales: 15, joined: "2021", responseTime: "within an hour" },
  { id: "victor", name: "Victor H.", rating: 4.3, sales: 27, joined: "2017", responseTime: "within a day" },
  { id: "kate", name: "Kate D.", rating: 4.9, sales: 8, joined: "2023", responseTime: "within a few hours" },
  { id: "elena", name: "Elena G.", rating: 4.8, sales: 19, joined: "2020", responseTime: "within a few hours" },
  { id: "rays", name: "Ray's Cycle Exchange", rating: 4.7, sales: 640, joined: "2015", responseTime: "within an hour", badge: "Pro reseller" },
  { id: "mei", name: "Mei C.", rating: 4.9, sales: 11, joined: "2022", responseTime: "within an hour" },
  { id: "sam", name: "Sam O.", rating: 4.6, sales: 20, joined: "2019", responseTime: "within a few hours" },
];

export function getSeller(id: string): Seller {
  const s = SELLERS.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown seller ${id}`);
  return s;
}
