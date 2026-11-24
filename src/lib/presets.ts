/**
 * Guided category photo slots (Legit App style) and the model-specific
 * authentication tell library (Poizon style) injected into the Gemini prompt.
 */

export type CategoryKey = 'sneakers' | 'handbags' | 'watches' | 'clothing';

export interface CategoryDef {
  key: CategoryKey;
  label: string;
  slots: string[];
}

export const CATEGORIES: CategoryDef[] = [
  {
    key: 'sneakers',
    label: 'Sneakers',
    slots: ['Outer Profile', 'Size Tag', 'Insole & Stitching', 'Box Label'],
  },
  {
    key: 'handbags',
    label: 'Handbags',
    slots: ['Front Silhouette', 'Interior Brand Stamp', 'Date Code / Serial', 'Zipper & Hardware'],
  },
  {
    key: 'watches',
    label: 'Watches',
    slots: ['Dial & Hands', 'Caseback & Engravings', 'Crown & Clasp', 'Movement / Lume'],
  },
  {
    key: 'clothing',
    label: 'Clothing & Streetwear',
    slots: ['Front Garment', 'Neck Label', 'Care / Wash Tag', 'Logo / Badge Close-up'],
  },
];

export function categoryByKey(key: CategoryKey | null): CategoryDef | null {
  if (!key) return null;
  return CATEGORIES.find((c) => c.key === key) ?? null;
}

export interface ModelPreset {
  id: string;
  label: string;
  /** Model-specific authentication rules injected verbatim into the Gemini system prompt. */
  rules: string;
}

export const MODEL_PRESETS: ModelPreset[] = [
  {
    id: 'nike-dunk-jordan',
    label: 'Nike Dunk / Jordan',
    rules: `Nike Dunk / Jordan specific tells:
- Size tag: check the font of "MADE IN" + factory codes (e.g. XC, FT, VT), the alignment of the size grid, and that the date code format matches the era (post-2016 tags use a two-row layout).
- Stitching: Jordan 1s use a specific 9-stitch-per-inch count on the Swoosh; counterfeits often have loose or uneven double-stitching near the collar.
- Tongue label: check the stacked "NIKE AIR" / Jumpman embroidery density and the thin nylon edge fold.
- Midsole: authentic paint lines between the midsole and upper are crisp; check the shape of the toe-box perforation pattern.
- Box label: verify the style code + colourway matches the shoe, and the barcode/size run is consistent.`,
  },
  {
    id: 'lv-canvas',
    label: 'Louis Vuitton Canvas',
    rules: `Louis Vuitton coated-canvas specific tells:
- Canvas pattern: authentic Monogram/Damier is symmetrical across the bag, the pattern is mirrored and aligned on the front, and the LV monograms are never cut off at the seams on the front panel.
- Heat stamps: check the font of "LOUIS VUITTON PARIS made in France/USA/Spain/Italy" - the "O"s are very round, the letters have thin serifs, and the stamp sits level.
- Date code / microchip: verify era-correct formats (early 2-letter+4-digit, post-2021 microchip with no code on many styles).
- Hardware: LV zips (Eclair/ YKK era-correct), brass engraving depth, rivet stamp on the reverse.
- Smell & texture of the canvas: authentic coated canvas is matte with a slight texture; fakes are glossy or plastic-feeling.`,
  },
  {
    id: 'rolex-omega',
    label: 'Rolex / Omega',
    rules: `Rolex / Omega specific tells:
- Dial: check the printing quality of the brand name under magnification - authentic dials use perfect kerning and no paint bleed; check the crown logo shape at 6 or 12.
- Hands & lume: verify era-correct hand styles (Mercedes, Alpha, Sword), lume colour (Super-LumiNova vs tritium patina) and even application.
- Caseback: authentic modern Rolexes have a smooth caseback with no exhibition window (except rare models); check engraved serials on the case side / between lugs.
- Crown & clasp: the crown should screw down smoothly with fine threads; the clasp engraving and code should match the model era.
- Rehaut: post-2007 Rolexes have a laser-engraved "ROLEXROLEX" rehaut with the serial at 6 matching the papers.`,
  },
  {
    id: 'stone-island',
    label: 'Stone Island Compass Badge',
    rules: `Stone Island specific tells:
- Compass badge: the badge should be detachable with black buttons (text on the reverse in the correct font), green edging on the back, and the embroidery must be dense with no loose threads.
- Badge button font: "Stone Island -art number on the back" - check letter spacing and the badge's art number against the garment's season.
- Art number on the inner label: 9-digit format (season/style) that should be consistent with the badge's own art number.
- Garment dye pieces: check for the characteristic dye speckling and the "Type 3" / "T CO 'OLD'" treatment labels where applicable.`,
  },
  {
    id: 'arcteryx-shell',
    label: "Arc'teryx Shell",
    rules: `Arc'teryx shell specific tells:
- Care label: check the multi-language wash tag layout, the style/colour/SKU block under the barcode, and the "ART #" matching the hangtag.
- Seams: genuine Gore-Tex pieces have heat-taped seams with the Arc'teryx logo on the tape; stitching is extremely uniform with no puckering.
- Zippers: WaterTight / RS Curve zips with the correct laminate pull; no cheap unbranded zips on Beta/Alpha jackets.
- Logo embroidery: the dead-bird logo must be crisp with a specific curve; fakes often have a stretched or distorted bird.
- Hood & laminated brim construction, and the laminated chin guard, are common weak points on counterfeits.`,
  },
  {
    id: 'chanel-flap',
    label: 'Chanel Flap Bag',
    rules: `Chanel classic flap specific tells:
- Quilting: diamond quilting must be perfectly aligned and symmetrical across the flap and body; the CC turn-lock must line up with the quilting.
- CC turn-lock: the right C overlaps the left at the top; the screw heads on the lock plate should match the hardware finish.
- Authenticity card & serial sticker: verify era-correct serial formats (white sticker pre-2021, metal plate post-2021) and that the card font matches known genuine fonts.
- Chain: leather interlaced through the chain links evenly, with flat circular links on classic flaps.
- Interior stamp: "CHANEL MADE IN" font depth and spacing; the stamp's gold should match the hardware colourway.`,
  },
];

export function presetById(id: string | null): ModelPreset | null {
  if (!id) return null;
  return MODEL_PRESETS.find((p) => p.id === id) ?? null;
}
