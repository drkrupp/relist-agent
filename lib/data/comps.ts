import type { Condition } from "../types";

// Market reference data: retail price and typical used prices by condition.
// Sold comps are generated deterministically from these, so price checks are
// stable across runs (useful when comparing agent versions).

export interface Family {
  key: string;
  name: string;
  retail: number;
  used: { like_new: number; good: number; fair: number };
  note?: string;
}

export const FAMILIES: Family[] = [
  { key: "switch-oled", name: "Nintendo Switch OLED", retail: 350, used: { like_new: 280, good: 245, fair: 200 }, note: "Each physical game adds ~$25-35." },
  { key: "switch-lite", name: "Nintendo Switch Lite", retail: 200, used: { like_new: 150, good: 125, fair: 100 } },
  { key: "ps5-disc", name: "PlayStation 5 Disc", retail: 500, used: { like_new: 420, good: 380, fair: 330 }, note: "An extra controller adds ~$35." },
  { key: "ps5-digital", name: "PlayStation 5 Digital / Slim Digital", retail: 450, used: { like_new: 370, good: 330, fair: 290 }, note: "New sealed units sell near retail. Far-below-market 'new' units are a common scam." },
  { key: "steam-deck-oled", name: "Steam Deck OLED 512GB", retail: 550, used: { like_new: 470, good: 430, fair: 380 } },
  { key: "macbook-air-m1", name: "MacBook Air M1 (8GB/256GB)", retail: 999, used: { like_new: 560, good: 480, fair: 400 }, note: "16GB/512GB configs sell ~$120-150 higher. Battery health under 85% knocks ~$40-60 off." },
  { key: "macbook-air-m2", name: "MacBook Air M2 (8GB/256GB)", retail: 1099, used: { like_new: 760, good: 680, fair: 600 } },
  { key: "macbook-pro-2019", name: "MacBook Pro 15\" 2019 (Intel)", retail: 2399, used: { like_new: 560, good: 470, fair: 380 }, note: "Intel Macs are losing value quickly; battery service and keyboard issues are common." },
  { key: "thinkpad-x1-g9", name: "ThinkPad X1 Carbon Gen 9", retail: 1600, used: { like_new: 640, good: 540, fair: 450 } },
  { key: "monitor-u2720q", name: "Dell U2720Q 27\" 4K", retail: 580, used: { like_new: 300, good: 240, fair: 190 } },
  { key: "ipad-air-5", name: "iPad Air 5 64GB", retail: 599, used: { like_new: 430, good: 380, fair: 320 }, note: "Apple Pencil 2 adds ~$60-70." },
  { key: "iphone-13", name: "iPhone 13 128GB", retail: 699, used: { like_new: 400, good: 350, fair: 290 }, note: "Carrier-locked phones sell ~$40-60 lower." },
  { key: "iphone-13-pro", name: "iPhone 13 Pro 256GB", retail: 1099, used: { like_new: 560, good: 490, fair: 420 }, note: "Non-genuine screen replacements knock ~$60-90 off." },
  { key: "iphone-13-mini", name: "iPhone 13 mini 128GB", retail: 599, used: { like_new: 320, good: 270, fair: 220 }, note: "Phones with a balance owed / locked to carrier sell ~$50+ lower." },
  { key: "sony-xm4", name: "Sony WH-1000XM4", retail: 350, used: { like_new: 170, good: 140, fair: 110 } },
  { key: "sony-xm5", name: "Sony WH-1000XM5", retail: 400, used: { like_new: 260, good: 225, fair: 190 } },
  { key: "airpods-pro-2", name: "AirPods Pro 2", retail: 249, used: { like_new: 160, good: 135, fair: 110 } },
  { key: "kindle-pw-sig", name: "Kindle Paperwhite Signature", retail: 190, used: { like_new: 105, good: 90, fair: 70 } },
  { key: "gopro-11", name: "GoPro HERO11 Black", retail: 400, used: { like_new: 260, good: 220, fair: 180 } },
  { key: "sony-a6400", name: "Sony a6400 (body)", retail: 900, used: { like_new: 600, good: 540, fair: 470 }, note: "16-50mm kit lens adds ~$60-80. Shutter count under 20k is normal." },
  { key: "fuji-x100v", name: "Fujifilm X100V", retail: 1399, used: { like_new: 1400, good: 1300, fair: 1150 }, note: "Scarce; used prices are at or above retail." },
  { key: "canon-r50", name: "Canon EOS R50 + 18-45mm", retail: 799, used: { like_new: 620, good: 550, fair: 480 } },
  { key: "aeron-remastered", name: "Herman Miller Aeron (Remastered)", retail: 1800, used: { like_new: 650, good: 520, fair: 400 }, note: "Fully loaded (PostureFit + adj. arms) adds ~$50." },
  { key: "aeron-classic", name: "Herman Miller Aeron Classic", retail: 1200, used: { like_new: 450, good: 350, fair: 260 }, note: "Damaged mesh needs a ~$150+ replacement." },
  { key: "steelcase-leap-v2", name: "Steelcase Leap V2", retail: 1300, used: { like_new: 450, good: 370, fair: 290 } },
  { key: "uplift-v2", name: "UPLIFT V2 standing desk 60x30", retail: 900, used: { like_new: 600, good: 450, fair: 350 } },
  { key: "ikea-bekant", name: "IKEA Bekant sit/stand", retail: 600, used: { like_new: 280, good: 210, fair: 150 } },
  { key: "westelm-harmony", name: "West Elm Harmony Sofa 82\"", retail: 2400, used: { like_new: 1100, good: 900, fair: 700 } },
  { key: "kallax-4x4", name: "IKEA Kallax 4x4", retail: 150, used: { like_new: 80, good: 60, fair: 40 } },
  { key: "oak-dining-set", name: "Solid oak dining set (table + 4)", retail: 1400, used: { like_new: 550, good: 400, fair: 300 } },
  { key: "trek-domane-al3", name: "Trek Domane AL 3", retail: 1350, used: { like_new: 900, good: 760, fair: 620 } },
  { key: "trek-domane-sl5", name: "Trek Domane SL 5", retail: 3300, used: { like_new: 1800, good: 1550, fair: 1300 } },
  { key: "specialized-allez", name: "Specialized Allez Sport", retail: 1300, used: { like_new: 700, good: 580, fair: 480 } },
  { key: "rockhopper-comp", name: "Specialized Rockhopper Comp 29", retail: 1100, used: { like_new: 650, good: 530, fair: 430 } },
  { key: "brompton-c", name: "Brompton C Line Explore", retail: 2100, used: { like_new: 1450, good: 1300, fair: 1100 } },
  { key: "radcity-5", name: "Rad Power RadCity 5 Plus", retail: 1999, used: { like_new: 1300, good: 1050, fair: 850 } },
  { key: "yamaha-p125", name: "Yamaha P-125", retail: 700, used: { like_new: 420, good: 360, fair: 300 }, note: "Matching wooden stand + bench add ~$60-90." },
  { key: "roland-fp30x", name: "Roland FP-30X", retail: 750, used: { like_new: 560, good: 500, fair: 430 } },
  { key: "casio-cdp-s160", name: "Casio CDP-S160", retail: 480, used: { like_new: 330, good: 280, fair: 230 } },
  { key: "fender-player-strat", name: "Fender Player Stratocaster", retail: 850, used: { like_new: 680, good: 600, fair: 520 } },
  { key: "squier-cv-60s", name: "Squier Classic Vibe '60s Strat", retail: 480, used: { like_new: 360, good: 320, fair: 280 } },
  { key: "martin-d15m", name: "Martin D-15M", retail: 1700, used: { like_new: 1250, good: 1100, fair: 950 } },
  { key: "breville-870", name: "Breville Barista Express", retail: 700, used: { like_new: 400, good: 330, fair: 260 }, note: "For-parts units sell for ~$80-110." },
  { key: "kitchenaid-artisan", name: "KitchenAid Artisan 5qt", retail: 450, used: { like_new: 250, good: 210, fair: 170 } },
  { key: "dyson-v11", name: "Dyson V11", retail: 600, used: { like_new: 300, good: 240, fair: 190 } },
  { key: "vitamix-5200", name: "Vitamix 5200", retail: 460, used: { like_new: 260, good: 210, fair: 170 } },
  { key: "rei-halfdome-2", name: "REI Half Dome SL 2+", retail: 330, used: { like_new: 200, good: 160, fair: 120 } },
  { key: "pelican-sentinel", name: "Pelican Sentinel 100X", retail: 450, used: { like_new: 300, good: 240, fair: 190 } },
];

export function getFamily(key: string): Family | undefined {
  return FAMILIES.find((f) => f.key === key);
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

export interface SoldComp {
  condition: Exclude<Condition, "new" | "for_parts">;
  price: number;
  soldDaysAgo: number;
}

/** Six recent sales for a product family, deterministic. */
export function soldComps(f: Family): SoldComp[] {
  const conds: SoldComp["condition"][] = ["like_new", "good", "good", "fair", "like_new", "good"];
  return conds.map((c, i) => {
    const noise = (hash(`${f.key}:${i}`) - 0.5) * 0.14; // ±7%
    return {
      condition: c,
      price: Math.round((f.used[c] * (1 + noise)) / 5) * 5,
      soldDaysAgo: 2 + Math.floor(hash(`${f.key}:d${i}`) * 40),
    };
  });
}
