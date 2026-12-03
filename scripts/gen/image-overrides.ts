// Hand-curated corrections for scripts/gen/images.ts.
//
// The search gets most families right, but not all: it has offered a Game Boy
// for a PlayStation 5, a USB-C cable for a MacBook Pro, and a pack of audio
// monitors for a computer monitor. Review the contact sheet
// (npm run images -- --contact-sheet, then http://localhost:3000/_contact-sheet.html)
// and fix what it got wrong here, then re-fetch just those families:
//
//   npm run images -- --yes --only ps5-disc,ps5-digital
//
//   "family-key": ["commons:Some File.jpg"]  use these, in this order. A
//                                            "commons:" entry brings its own
//                                            licence and photographer.
//   "family-key": ["https://...jpg"]         a direct URL; add the credit to
//                                            CREDIT_OVERRIDES below.
//   "family-key": null                       no image; keep the text tile.
//
// Anything added here must be CC0 / public domain / CC BY / CC BY-SA.

export const IMAGE_OVERRIDES: Record<string, string[] | null> = {
  // Searching the product name found the wrong console generation entirely.
  "ps5-disc": ["commons:Immagine Playstation 5.jpg", "commons:PlayStation 5 and DualSense with transparent background.png"],
  "ps5-digital": ["commons:PS5DigitalEdition.png", "commons:PS5Digitalprerefined.jpg"],

  // "MacBook Pro 15 2019" matched a photo of its charging cable.
  "macbook-pro-2019": ['commons:Apple MacBook Pro 15" (2017).jpg', "commons:Late 2016 MacBook Pro.jpg"],

  // The silicon die of the Steam Deck's APU is not a handheld console.
  "steam-deck-lcd": ["commons:Steam Deck (front).png"],

  // "Dutch oven" found a 1900s magazine illustration; "intensive mixer" found
  // industrial plant machinery.
  "le-creuset-dutch-oven": ["commons:Le Creuset Enamel Cast Iron Cookware.jpg"],
  "kitchenaid-artisan": ["commons:KitchenAid Stand Mixer.jpg", "commons:Green Apple KitchenAid.jpg"],

  // The only "Vertuo" hit was a photo of the coffee pods, not a machine.
  "nespresso-vertuo": ["commons:Machine Nespresso professionnelle -10.JPG"],

  // "monitor" first found studio audio monitors. These are real displays; the
  // Dell gets unbranded ones, since an LG photo on a Dell listing would be a
  // claim about the wrong product.
  "monitor-u2720q": ["commons:Computer monitor.jpg", "commons:Computer monitors.JPG"],
  "lg-27uk850": ["commons:LG UltraWide monitors.jpg", "commons:LG 19M35A-B.jpg"],
  "lg-c2-oled-55": [
    "commons:IFA 2012 LG전자 OLED TV (1).jpg",
    "commons:LG전자, 깜빡임 없는 55인치 3D OLED TV 공개(2).jpg",
  ],

  // These four found candidates but every one failed the size cap or was a
  // close-up of a part rather than the product.
  "iphone-13-mini": ["commons:IPhone 13 Mini Grün Freigestellt.png", "commons:IPhone 13 mini display.jpg"],
  "gopro-11": ["commons:GoPro Hero 8 Black and Hero 11 Black.JPG", "commons:GoPro Hero (8009036215).jpg"],
  "kawai-es120": ["commons:KAWAI, Digital Piano, Concert Artist CA95,.jpg", "commons:Kawai mp9000.jpg"],
  "squier-cv-60s": ["commons:Squier Fender Stratocaster.jpg", "commons:Squier Fender Stratocaster guitar.jpg"],

  // Openverse found a Brompton photographed on a train, which reads as a train.
  "brompton-c": ["commons:Brompton, Velo 24, Berlin (VB243556).jpg", "commons:Brompton bicycle folded.jpg"],

  // The category search found a street musician and a headstock close-up; these
  // are whole guitars. (Both are other brands, but neither is sold here.)
  "martin-d15m": ["commons:Matao MW-401 Dreadnought acoustic 01.jpg", "commons:Ervin-Somogyi-Modified-Dreadnought.jpg"],
  "yamaha-fg800": ["commons:00 Walden D640T acoustic guitar.jpg", "commons:Standar Acoustic Guitar (6 stringed).jpg"],
};

/** Families whose override image is a stand-in — the right kind of thing, often
 *  the right brand, but not that exact model. They are shown and credited as
 *  category photos, because claiming otherwise is the one thing the photo
 *  labelling exists to prevent. */
export const CATEGORY_OVERRIDES = new Set<string>([
  "monitor-u2720q", // an unbranded desktop monitor
  "lg-27uk850", // LG monitors, not the 27UK850
  "lg-c2-oled-55", // an LG OLED TV from an earlier range
  "macbook-pro-2019", // the 2017 15-inch, the nearest free photo
  "nespresso-vertuo", // a Nespresso machine, not a Vertuo
  "le-creuset-dutch-oven",
  "kitchenaid-artisan",
  "kawai-es120", // a Kawai digital piano, different model
  "squier-cv-60s", // a Squier Stratocaster, different series
  "brompton-c", // a Brompton, not necessarily the C Line
  "martin-d15m",
  "yamaha-fg800",
]);

/** Attribution for plain-URL entries above (not needed for "commons:" ones). */
export const CREDIT_OVERRIDES: Record<string, { creator: string; license: string; licenseUrl: string; source: string }> = {};
