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

  // Commons has no usable free photo of a desktop monitor or a flat-screen TV
  // that isn't a studio audio monitor or a room of people. Text tile is honest.
  "monitor-u2720q": null,
  "lg-27uk850": null,
  "lg-c2-oled-55": null,
};

/** Attribution for plain-URL entries above (not needed for "commons:" ones). */
export const CREDIT_OVERRIDES: Record<string, { creator: string; license: string; licenseUrl: string; source: string }> = {};
