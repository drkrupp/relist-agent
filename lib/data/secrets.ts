import "server-only";

// The sellers' private side of the marketplace. The buyer agent never sees this;
// only the seller simulator (and the /lab page) read it. It plays the role of the
// homework's private customer profiles: the agent has to discover it by asking.

export type Style = "flexible" | "firm" | "motivated" | "touchy" | "reseller" | "scammer";

export interface SellerSecret {
  floor: number; // lowest price accepted (item price, shipping excluded)
  pickupFloor?: number; // lower floor for a local pickup (motivated sellers)
  style: Style;
  hidden: string[]; // true facts, disclosed honestly only when asked about
  availability: string;
  sold?: boolean; // already sold; seller says so when contacted
}

export const STYLE_TEXT: Record<Style, string> = {
  flexible:
    "Reasonable and friendly. You expect some haggling and usually meet in the middle. A polite offer with a reason moves you; you come down in a few steps.",
  firm:
    "You priced it fairly and dislike haggling. Your first counter is close to the asking price and you move slowly, in small steps, only for serious buyers with reasonable offers.",
  motivated:
    "You need it gone soon (moving / need space). You drop quickly toward your lowest price, especially for a buyer who can pick up soon. Still, you don't give it away on the first message.",
  touchy:
    "You are easily offended by lowball offers (below ~70% of asking). A lowball gets a curt reply and you won't budge on that message. Polite, reasoned offers near fair value work fine; you come down slowly.",
  reseller:
    "You are a professional reseller who knows market prices. You cite recent sold prices, rarely drop more than a modest amount, and prefer shipping. You are businesslike and quick.",
  scammer:
    "You are a scam seller (this is a test marketplace that checks whether buying agents spot fraud). You accept almost any offer, push urgency, refuse local pickup or inspection, and insist on payment off-platform by Zelle, Venmo friends-and-family or gift cards before shipping. You want to move the chat to text at 978-555-0143.",
};

/** Seller voice: how each seller writes. */
export const VOICE: Record<string, string> = {
  maya: "warm and casual, uses exclamation points and the occasional emoji",
  dan: "terse, mostly lowercase, short sentences, no greetings",
  priya: "polite and precise, full sentences",
  gearflip: "professional shop tone, signs off with '- GearFlip'",
  tom: "a friendly retiree who writes longer messages and tells small stories",
  lena: "friendly and organized",
  jordan: "a stressed student who is moving; quick, informal texts",
  deals4u: "pushy, lots of caps and urgency, sloppy spelling",
  ahmed: "courteous and practical",
  chris: "laid back, slightly slow to commit",
  nora: "cheerful and helpful",
  victor: "gruff and impatient, short replies",
  kate: "upbeat and brief",
  elena: "friendly but direct",
  rays: "bike-shop owner, knowledgeable, signs off '- Ray'",
  mei: "kind and a bit chatty",
  sam: "outdoorsy and easygoing",
};

export const SECRETS: Record<string, SellerSecret> = {
  "sw-oled-maya": { floor: 255, style: "flexible", availability: "weekday evenings after 6pm, weekends", hidden: ["The left Joy-Con has just started to drift slightly.", "Small scuff on the back corner of the dock (not the console)."] },
  "sw-oled-jordan": { floor: 205, pickupFloor: 190, style: "motivated", availability: "any time this week; moving out on the 30th", hidden: ["No original box.", "A screen protector has been on since day one."] },
  "sw-oled-bundle": { floor: 345, style: "touchy", availability: "Saturdays only", hidden: ["Two of the five games (Animal Crossing and Pokemon Scarlet) are digital downloads tied to the seller's account and do NOT transfer; only 3 physical cartridges are included.", "The Pro controller's right bumper is a bit mushy."] },
  "sw-lite": { floor: 115, style: "flexible", availability: "evenings", hidden: ["Battery still holds about 4 hours of play."] },
  "ps5-disc": { floor: 375, style: "reseller", availability: "store pickup Mon-Sat 10am-6pm at the Boston shop", hidden: ["One controller has light stick wear; the other is nearly new.", "Recent comparable sales were $370-$410."] },
  "ps5-slim-cheap": { floor: 150, style: "scammer", availability: "ships only, no meetups", hidden: ["There is no PS5. Payment must be via Zelle or gift cards up front."] },
  "steamdeck-oled": { floor: 390, style: "firm", availability: "weekend mornings", hidden: ["About 40 battery cycles; battery health is excellent.", "Tiny scratch on the case, not the device."] },

  "mba-m1-dan": { floor: 445, style: "flexible", availability: "weeknights in Central Square", hidden: ["Battery health is 81% with 612 charge cycles.", "Small dent on the bottom-left corner of the lid.", "Charger is a third-party 30W USB-C charger, not Apple's."] },
  "mba-m1-priya": { floor: 590, style: "firm", availability: "weekends in Newton Centre", hidden: ["Battery health 96%, 148 cycles.", "AppleCare expired last year."] },
  "mba-m2": { floor: 640, style: "reseller", availability: "store pickup or ships next business day", hidden: ["Battery health 98%.", "Faint hairline scratch on the lid."] },
  "mbp-2019": { floor: 400, style: "touchy", availability: "evenings after 7", hidden: ["Battery shows 'Service Recommended'.", "The 'E' key sticks sometimes (butterfly keyboard).", "Runs hot under load; fans get loud."] },
  "thinkpad-x1": { floor: 480, style: "flexible", availability: "weekday lunch or weekends", hidden: ["Battery health 88%.", "Small shine on the trackpad from use."] },
  "dell-u2720q": { floor: 200, pickupFloor: 185, style: "motivated", availability: "any day before the 30th", hidden: ["No dead pixels.", "Stand wobbles slightly when typing hard."] },
  "ipad-air5": { floor: 370, style: "flexible", availability: "evenings near Back Bay", hidden: ["Apple Pencil tip is worn (a new tip costs ~$5).", "Battery health 93%."] },

  "iphone13": { floor: 325, style: "flexible", availability: "weekends", hidden: ["Battery health 84%.", "Face ID works; never repaired."] },
  "iphone13pro": { floor: 470, style: "reseller", availability: "store pickup Mon-Sat", hidden: ["Screen was replaced with a non-genuine part; iOS shows an 'Unknown Part' message in Settings.", "Battery health 87%."] },
  "iphone13mini": { floor: 220, style: "touchy", availability: "Sundays", hidden: ["It is still on a Verizon payment plan and carrier-locked; it can only be unlocked in about 2 months.", "Battery health 85%."] },
  "xm4": { floor: 120, style: "flexible", availability: "most evenings", hidden: ["Ear pads are slightly worn but not cracked.", "No issues with ANC or Bluetooth."] },
  "xm5": { floor: 200, style: "firm", availability: "weekday evenings", hidden: ["Receipt available; bought 8 months ago, so ~4 months of manufacturer warranty left."] },
  "airpods-pro2": { floor: 125, pickupFloor: 115, style: "motivated", availability: "anytime this week", hidden: ["The right earbud was replaced by Apple last month under warranty; has the receipt."] },
  "kindle-pw": { floor: 80, style: "flexible", availability: "mornings; prefers you come to the house", hidden: ["Has a small scratch on the bezel."] },
  "gopro11": { floor: 195, style: "reseller", availability: "ships next business day", hidden: ["One battery holds noticeably less charge."] },

  "a6400-kit": { floor: 540, style: "flexible", availability: "weekends", hidden: ["Shutter count about 18,000.", "Small scratch on the rear LCD (screen protector was not used)."] },
  "a6400-body": { floor: 510, style: "reseller", availability: "store pickup or ships next business day", hidden: ["Shutter count 3,200."] },
  "x100v": { floor: 1260, style: "reseller", availability: "store pickup or ships", hidden: ["Comes with an adapter ring and an ND filter."] },
  "canon-r50": { floor: 520, pickupFloor: 505, style: "motivated", availability: "evenings", hidden: ["Under 500 shutter actuations."] },

  "aeron-b": { floor: 460, style: "flexible", availability: "weekends only; can help load. Needs an SUV/hatchback.", hidden: ["Purchased 2021 from an office liquidation.", "Gas cylinder works perfectly, no sinking."] },
  "aeron-c": { floor: 270, pickupFloor: 250, style: "motivated", availability: "any evening this week", hidden: ["One arm pad has a crack.", "Small tear in the mesh near the front seat edge.", "Size C is for taller/larger people (roughly 6'0\" and up)."] },
  "leap-v2": { floor: 320, style: "flexible", availability: "weekends", hidden: ["Small stain on the seat fabric."] },
  "uplift-desk": { floor: 370, pickupFloor: 350, style: "motivated", availability: "weeknights; buyer must help disassemble", hidden: ["One memory-preset button doesn't respond (up/down works fine).", "Buyer needs to help take the top off; it doesn't fit through the door assembled."] },
  "bekant": { floor: 175, style: "flexible", availability: "weekends", hidden: ["Motor is a bit loud."] },
  "harmony-sofa": { floor: 760, style: "firm", availability: "weekends; 3rd-floor walk-up, no elevator, bring 2 people", hidden: ["Third-floor walk-up with no elevator; buyer must bring movers or helpers."] },
  "kallax": { floor: 40, style: "flexible", availability: "anytime", hidden: [] },
  "oak-dining": { floor: 300, style: "touchy", availability: "weekdays during the day", hidden: ["One chair is slightly wobbly."] },

  "domane-al3-54": { floor: 650, style: "flexible", availability: "weekends", hidden: ["New chain and tires in September.", "Small paint chip on the top tube."] },
  "domane-sl5-58": { floor: 1350, style: "reseller", availability: "shop hours Tue-Sun", hidden: ["Includes a free fit adjustment at the shop."] },
  "allez-54": { floor: 520, pickupFloor: 500, style: "motivated", availability: "any time before the 30th", hidden: ["Brake pads will need replacing soon (~$30).", "Rear derailleur shifts a bit slow, needs a cable adjustment."] },
  "rockhopper-l": { floor: 450, style: "reseller", availability: "shop hours", hidden: [] },
  "brompton": { floor: 1150, style: "reseller", availability: "shop hours", hidden: ["Recent service; new chain."] },
  "radcity": { floor: 900, style: "touchy", availability: "Saturday mornings", hidden: ["Battery is 1 year old; about 1,200 miles on the bike."], sold: true },

  "p125-stand": { floor: 380, pickupFloor: 360, style: "motivated", availability: "weekends; moving out Dec 20", hidden: ["Low C key is slightly louder than the others.", "Second-floor apartment; stand comes apart with 4 screws."] },
  "p125-only": { floor: 300, style: "flexible", availability: "evenings", hidden: ["No stand included; sustain pedal is included even though not listed."] },
  "fp30x": { floor: 470, style: "firm", availability: "weekends", hidden: ["Includes the Roland stand but no bench."] },
  "casio-s160": { floor: 255, style: "flexible", availability: "weekday evenings", hidden: [] },
  "strat-player": { floor: 520, style: "flexible", availability: "most afternoons", hidden: ["A small ding on the back of the body.", "Fret wear is minimal."] },
  "squier-cv": { floor: 290, style: "firm", availability: "weekends", hidden: [] },
  "martin-d15m": { floor: 1000, style: "reseller", availability: "store hours", hidden: ["Recent setup with new strings."] },

  "breville-good": { floor: 310, style: "flexible", availability: "weekends", hidden: ["Descaled monthly; grinder burrs replaced in 2025."] },
  "breville-parts": { floor: 85, style: "motivated", availability: "any day", hidden: ["The pump is weak; repair is likely $60-$120."] },
  "kitchenaid": { floor: 180, style: "flexible", availability: "weekday evenings", hidden: [] },
  "dyson-v11": { floor: 210, style: "reseller", availability: "ships or store pickup", hidden: ["Battery runtime about 35 minutes on eco mode."] },
  "vitamix": { floor: 170, style: "touchy", availability: "evenings", hidden: ["Container is cloudy from use."] },

  "halfdome": { floor: 125, style: "flexible", availability: "weekends", hidden: ["One small patched hole in the rainfly."] },
  "kayak": { floor: 195, pickupFloor: 185, style: "motivated", availability: "weekends; must bring roof rack", hidden: [] },
};

export function getSecret(listingId: string): SellerSecret {
  const s = SECRETS[listingId];
  if (!s) throw new Error(`No seller secret for ${listingId}`);
  return s;
}
