// Hand-curated corrections for scripts/images/fetch.ts.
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

  // ---- the grown catalog (dev's 132 extra families) --------------------------
  //
  // Commons is rich in electronics and thin in modern household goods, so the
  // category search answered "sofa", "bed" and "stroller" with whatever carried
  // the word: a hospital bed frame, a pug in a pushchair, a 3D render of a
  // chest of drawers. These are real photographs of the right kind of thing.

  // "stroller" found a dog stroller, a doll's pushchair and a museum sled.
  // The baby-jogger photo goes to the Baby Jogger family, where the brand in
  // the title is its own rather than a rival's.
  // The only other free stroller photo is a black-and-white archive shot; on a
  // $600 listing it reads as the item, not as stock. Text tile instead.
  "uppababy-vista": null,
  "bugaboo-fox-5": ["commons:BabyCarriage 20210713 102412.jpg"],
  "city-mini-gt2": ["commons:Running with a baby jogger (jogging stroller).jpg"],

  // "cooler" found a 2700 BC Greek vessel, an office water cooler and a NASA
  // instrument sitting on the US Constitution.
  "yeti-tundra-45": ["commons:Malleys Esky-2.jpg", "commons:Malleys Esky-1.jpg"],
  "igloo-imx-70": ["commons:Large cooler box.jpg"],
  "rtic-45-cooler": ["commons:Rubbermaid DuraChill Cooler - Ice Chest (2613253830).jpg"],

  // Both bed families were given a pair of Linak hospital bed frames.
  "ikea-malm-bed": [
    "commons:Ren King Size Bed With Box Storage Two Bedside Tables In Wenge Finish (264058483).jpeg",
    "commons:Bed with modern wooden frame in a hotel. (51536557243).jpg",
  ],
  "thuma-the-bed": [
    "commons:Segur Solid Wood Queen Size Bed In Provincial Teak (264058903).jpeg",
    "commons:Bunked double bed with a wooden frame. (51539646151).jpg",
  ],

  // "blender" is Blender the 3D suite on Commons: both families were given a
  // screenshot of its interface, then a render made in it. Vitamix sells here,
  // so its photo cannot stand in for a rival's blender.
  "ninja-bl610": ["commons:Piña Coladas made in home kitchen blender - 3.jpg"],
  "blendtec-classic-575": ["commons:Piña Coladas made in home kitchen blender - 2.jpg"],

  // A 3D render, and a photo of a train arriving at Dresser, Wisconsin.
  "westelm-mc-dresser": ["commons:Dresser (366486720).jpg"],
  "ikea-hemnes-8": null,

  // Commons has no photograph of a flat-pack dining set that is not a museum
  // room; the two other dining families took the only usable ones.
  "ikea-ekedalen-set": null,
  // "The dining hall set for dinner, New College" is a college hall, not a
  // dining set; the walnut set was this family's second pick.
  "westelm-mc-dining": ["commons:Wooden-dining-table-set-design-in-walnut-finish.jpg"],

  // Searching the console name found its wordmark on black, twice.
  "xbox-series-x": ["commons:Xbox Series X 2.jpg"],
  "xbox-series-s": ["commons:Xbox Series XとSeries S.jpg"],

  // "Car Seat Headrest at The Showbox" is a band playing a gig.
  "graco-4ever": ["commons:Car seats at the ready (52082805431).jpg"],
  "nuna-rava": ["commons:Free car seat check (52081770712).jpg"],

  // "Galaxy Buds2 Pro" matched a group photo of Samsung tablets and phones.
  "galaxy-buds2-pro": ["commons:Technics-EAH-AZ60M2 09.jpg"],

  // "Haworth Fern" is also a street in Haworth, West Yorkshire.
  "haworth-fern": ["commons:Buerostuhl (fcm).jpg"],

  // "monitor" again: a US Navy riverine monitor (a gunboat) and a mixing desk.
  "asus-proart-pa278qv": ["commons:EIZO Foris FG2421 VGA computer monitor displaying test pattern.png"],
  "samsung-odyssey-g7-27": ["commons:Computer monitor screen image simulated.jpg"],

  // The second drone was Apis mellifera carnica: a male honey bee.
  "autel-evo-lite-plus": ["commons:A Drone Expo,Part of Tathva'24,NIT Calicut.jpg"],

  // Commons has toy soldiers and toy pony cycles, but no magnetic tiles.
  "magna-tiles-100": null,

  // "massage" found shea butter in a tin and a back rub at a spa. Commons has
  // exactly three massage-gun photos; one each, and the Theragun goes to the
  // Therabody family, where the brand on the device is its own.
  "theragun-prime": ["commons:Theragun (51818229810).jpg"],
  "hypervolt-2": ["commons:Physion Massage Gun.jpg"],
  "ekrin-b37": ["commons:Using a percution massage gun to do a foot massage.jpg"],

  // Both squat-rack families were given photos of someone doing kettlebell
  // squats, with no rack in frame.
  "rep-pr4000": ["commons:Power Rack.JPG"],
  "titan-t3-rack": ["commons:Powerrack.jpg"],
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
  // the grown catalog: all stand-ins for a kind of thing, never the model
  "bugaboo-fox-5",
  "city-mini-gt2",
  "yeti-tundra-45",
  "igloo-imx-70",
  "rtic-45-cooler",
  "ikea-malm-bed",
  "thuma-the-bed",
  "ninja-bl610",
  "blendtec-classic-575",
  "westelm-mc-dresser",
  "westelm-mc-dining",
  "graco-4ever",
  "nuna-rava",
  "galaxy-buds2-pro",
  "haworth-fern",
  "asus-proart-pa278qv",
  "samsung-odyssey-g7-27",
  "autel-evo-lite-plus",
  "hypervolt-2",
  "ekrin-b37",
  "rep-pr4000",
  "titan-t3-rack",
]);

/** Attribution for plain-URL entries above (not needed for "commons:" ones). */
export const CREDIT_OVERRIDES: Record<string, { creator: string; license: string; licenseUrl: string; source: string }> = {};
