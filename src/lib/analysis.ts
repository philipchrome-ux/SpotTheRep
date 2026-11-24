export interface Flag {
  severity: 'high' | 'medium' | 'low';
  title: string;
  detail: string;
}

export interface PositiveSignal {
  title: string;
  detail: string;
}

export interface PriceEstimate {
  min: number;
  max: number;
  currency: 'GBP';
  source: string;
}

export interface ScanResult {
  listingTitle: string;
  brand: string | null;
  category: string | null;
  confidence: number;
  verdict: 'authentic' | 'suspicious' | 'review';
  summary: string;
  redFlags: Flag[];
  positiveSignals: PositiveSignal[];
  price: PriceEstimate | null;
}

type Category =
  | 'Hoodie'
  | 'Sweatshirt'
  | 'T-Shirt'
  | 'Jacket'
  | 'Parka'
  | 'Gilet'
  | 'Tracksuit'
  | 'Jeans'
  | 'Trousers'
  | 'Shorts'
  | 'Shirt'
  | 'Polo'
  | 'Dress'
  | 'Trainers';

const CATEGORY_KEYWORDS: Array<{ category: Category; words: string[] }> = [
  { category: 'Hoodie', words: ['hoodie', 'hoody', 'hooded'] },
  { category: 'Sweatshirt', words: ['sweatshirt', 'crewneck', 'crew neck', 'jumper', 'sweater', 'knitwear', 'cardigan'] },
  { category: 'T-Shirt', words: ['t-shirt', 'tshirt', 't shirt', ' tee ', ' tee.'] },
  { category: 'Parka', words: ['parka'] },
  { category: 'Gilet', words: ['gilet', 'vest', 'bodywarmer', 'body warmer'] },
  { category: 'Jacket', words: ['jacket', 'coat', 'puffer', 'bomber', 'windbreaker', 'anorak', 'shell'] },
  { category: 'Trainers', words: ['trainers', 'sneakers', 'dunk', 'air max', 'samba', 'gazelle', 'air force 1'] },
  { category: 'Tracksuit', words: ['tracksuit', 'track top', 'track jacket', 'trackies', 'tech fleece'] },
  { category: 'Jeans', words: ['jeans', 'denim'] },
  { category: 'Trousers', words: ['trousers', 'cargo', 'chinos', 'sweatpants', 'joggers'] },
  { category: 'Shorts', words: ['shorts'] },
  { category: 'Shirt', words: ['oxford', 'flannel', ' shirt'] },
  { category: 'Polo', words: ['polo'] },
  { category: 'Dress', words: ['dress', 'gown', 'midi', 'maxi'] },
];

interface BrandProfile {
  name: string;
  aliases: string[];
  prices: Partial<Record<Category, [number, number]>>;
  tooCheapThreshold?: number;
  highCounterfeitRisk: boolean;
  authenticators: string[];
  notes: string;
}

const BRANDS: BrandProfile[] = [
  {
    name: 'Stone Island',
    aliases: ['stone island', 'stone isl'],
    prices: { Jacket: [250, 600], Sweatshirt: [150, 250], Hoodie: [180, 280], 'T-Shirt': [80, 120], Polo: [100, 150], Tracksuit: [350, 500] },
    tooCheapThreshold: 35,
    highCounterfeitRisk: true,
    authenticators: ['art number', 'badge', 'compass', 'ghost piece', ' certify', 'oval patch'],
    notes: 'Stone Island counterfeits are widespread in the UK. Genuine jackets carry a detachable compass badge with green-and-red edging on the reverse.',
  },
  {
    name: 'Corteiz',
    aliases: ['corteiz', 'crtz'],
    prices: { Tracksuit: [150, 220], Hoodie: [120, 180], 'T-Shirt': [60, 90], Jacket: [180, 300], Trousers: [110, 160] },
    tooCheapThreshold: 30,
    highCounterfeitRisk: true,
    authenticators: ['alcatraz', 'rtw', 'rule the world'],
    notes: 'Corteiz sells via timed drops that sell out in minutes. Continuous stock of sold-out items at retail price is a strong counterfeit signal.',
  },
  {
    name: 'Trapstar',
    aliases: ['trapstar'],
    prices: { Jacket: [150, 250], Hoodie: [100, 160], Tracksuit: [130, 190], 'T-Shirt': [50, 80] },
    tooCheapThreshold: 25,
    highCounterfeitRisk: true,
    authenticators: ['irongate', 'decodes', 'hyperdrive', 'chenille'],
    notes: 'Check the Irongate arch logo stitching — counterfeit embroidery is often flat, thin and loose.',
  },
  {
    name: 'The North Face',
    aliases: ['the north face', 'north face'],
    prices: { Jacket: [120, 320], Parka: [180, 400], Hoodie: [70, 110], 'T-Shirt': [30, 45], Trousers: [80, 140], Gilet: [90, 180] },
    tooCheapThreshold: 30,
    highCounterfeitRisk: true,
    authenticators: ['1996', 'nuptse', '700 fill', 'hyvent', 'futurelight'],
    notes: 'The 1996 Nuptse is the most counterfeited puffer in the UK. Genuine ones have even baffle quilting and a woven inner label with style code.',
  },
  {
    name: 'Moncler',
    aliases: ['moncler'],
    prices: { Jacket: [600, 1200], Parka: [700, 1400], Hoodie: [350, 500], 'T-Shirt': [150, 220], Gilet: [400, 700] },
    tooCheapThreshold: 100,
    highCounterfeitRisk: true,
    authenticators: ['maya', 'gene', ' born in ', 'ceremony'],
    notes: 'Genuine Moncler has a two-way zip and a unique authenticity code on the inner label; the badge rubber is matte, not glossy.',
  },
  {
    name: 'Canada Goose',
    aliases: ['canada goose'],
    prices: { Jacket: [700, 1200], Parka: [750, 1300], Gilet: [400, 600] },
    tooCheapThreshold: 150,
    highCounterfeitRisk: true,
    authenticators: ['langford', 'arctic tech', 'expedition', 'chilliwack', 'pbi'],
    notes: 'Every genuine Canada Goose jacket has a hologram authenticity mark in the tail and a machine-wash label with a unique serial.',
  },
  {
    name: 'Palace',
    aliases: ['palace'],
    prices: { Hoodie: [110, 160], 'T-Shirt': [55, 85], Jacket: [180, 350], Tracksuit: [140, 200] },
    tooCheapThreshold: 25,
    highCounterfeitRisk: true,
    authenticators: ['tri-ferg', 'triferg', 'ultd', 'palace way'],
    notes: 'Palace drops weekly in season and most resale is above retail. Check the tri-ferg logo proportions — fakes often get the triangle spacing wrong.',
  },
  {
    name: 'Carhartt WIP',
    aliases: ['carhartt wip', 'carhartt'],
    prices: { Jacket: [120, 250], Hoodie: [80, 120], 'T-Shirt': [40, 60], Trousers: [80, 130] },
    tooCheapThreshold: 20,
    highCounterfeitRisk: false,
    authenticators: ['wip', 'work in progress', 'detroit', 'michigan'],
    notes: 'Carhartt WIP is the European fashion line; plain Carhartt workwear is a separate US company. Both exist legitimately.',
  },
  {
    name: 'Nike',
    aliases: ['nike'],
    prices: { Hoodie: [55, 90], 'T-Shirt': [25, 40], Tracksuit: [90, 150], Trainers: [70, 180], Jacket: [70, 160], Trousers: [50, 90] },
    tooCheapThreshold: 18,
    highCounterfeitRisk: true,
    authenticators: ['dri-fit', 'air max', 'tech fleece', 'air force', 'swoosh'],
    notes: 'Nike Tech Fleece is heavily counterfeited in the UK. Genuine sets have dense, even ribbing and a woven main label with a unique product code.',
  },
  {
    name: 'Adidas',
    aliases: ['adidas'],
    prices: { Hoodie: [55, 90], 'T-Shirt': [25, 40], Tracksuit: [80, 130], Trainers: [60, 160], Jacket: [65, 140] },
    tooCheapThreshold: 18,
    highCounterfeitRisk: true,
    authenticators: ['samba', 'gazelle', 'firebird', 'trefoil'],
    notes: 'Adidas Sambas are among the most counterfeited trainers in the UK right now. Check the heel tab print quality and the tongue label weave.',
  },
  {
    name: 'Stussy',
    aliases: ['stussy'],
    prices: { Hoodie: [95, 140], 'T-Shirt': [40, 65], Jacket: [150, 280] },
    tooCheapThreshold: 22,
    highCounterfeitRisk: false,
    authenticators: ['8 ball', 'ss link', 'stock logo', 'world tour'],
    notes: 'Stussy hoodies use heavyweight fleece; fakes feel thin and the SS-link print cracks easily.',
  },
  {
    name: 'Fear of God Essentials',
    aliases: ['essentials', 'fear of god'],
    prices: { Hoodie: [90, 130], 'T-Shirt': [45, 65], Trousers: [90, 130], Jacket: [150, 250] },
    tooCheapThreshold: 30,
    highCounterfeitRisk: true,
    authenticators: ['fear of god', 'pullover', 'reflective'],
    notes: 'Essentials items carry a rubberised wordmark patch; fakes use cheap screen print that peels after a few washes.',
  },
  {
    name: 'BAPE',
    aliases: ['bape', 'a bathing ape'],
    prices: { Hoodie: [180, 280], 'T-Shirt': [80, 120], Jacket: [300, 500] },
    tooCheapThreshold: 45,
    highCounterfeitRisk: true,
    authenticators: ['bape head', 'camo', 'baby milo'],
    notes: 'BAPE full-zip hoodies should have a metal head-shaped zip pull and a twin-needle stitched hem.',
  },
  {
    name: 'Represent',
    aliases: ['represent'],
    prices: { Hoodie: [110, 160], 'T-Shirt': [55, 85], Tracksuit: [140, 200] },
    tooCheapThreshold: 30,
    highCounterfeitRisk: false,
    authenticators: ['morten', 'pangaea', 'owners club'],
    notes: 'Represent prices are consistent across direct drops; heavy discounts on brand-new items are unusual.',
  },
  {
    name: 'Barbour',
    aliases: ['barbour'],
    prices: { Jacket: [150, 350], Gilet: [120, 220], Shirt: [70, 110] },
    tooCheapThreshold: 40,
    highCounterfeitRisk: false,
    authenticators: ['beaufort', 'bedale', 'durham', 'sylkoil', 'wax'],
    notes: 'Genuine Barbour wax jackets have a two-piece rear vent and a brass two-way zip with Barbour stamped on the pull.',
  },
  {
    name: 'Arc\u2019teryx',
    aliases: ['arcteryx', 'arc\u2019teryx', 'arc\u2019teryx', 'arc teryx'],
    prices: { Jacket: [300, 700], Trousers: [150, 300], Gilet: [200, 350] },
    tooCheapThreshold: 80,
    highCounterfeitRisk: false,
    authenticators: ['beta', 'alpha sv', 'gore-tex', 'gore tex pro'],
    notes: 'Genuine shells have laminated rather than stitched seams and a distinctive zip-garage flap.',
  },
  {
    name: 'SP5DER',
    aliases: ['sp5der', 'spider worldwide', 'young thug'],
    prices: { Hoodie: [150, 220], 'T-Shirt': [80, 120], Tracksuit: [200, 280] },
    tooCheapThreshold: 40,
    highCounterfeitRisk: true,
    authenticators: ['555555', 'rhinestone', 'web'],
    notes: 'SP5DER is heavily faked. Genuine rhinestone scripts are individually set stones, not a print made to look like stones.',
  },
  {
    name: 'Hellstar',
    aliases: ['hellstar'],
    prices: { Hoodie: [180, 260], 'T-Shirt': [90, 130] },
    tooCheapThreshold: 50,
    highCounterfeitRisk: true,
    authenticators: ['studios', 'chapter'],
    notes: 'Hellstar is a drop-only brand; continuous stock at fixed prices is a strong counterfeit indicator.',
  },
  {
    name: 'Syna World',
    aliases: ['syna world', 'syna'],
    prices: { Tracksuit: [120, 180], Hoodie: [90, 140], 'T-Shirt': [45, 70] },
    tooCheapThreshold: 25,
    highCounterfeitRisk: true,
    authenticators: ['central cee'],
    notes: 'Syna World is a UK drop-based brand; wholesale stock of sold-out colourways is suspicious.',
  },
  {
    name: 'Champion',
    aliases: ['champion'],
    prices: { Hoodie: [45, 80], 'T-Shirt': [20, 35], Tracksuit: [70, 110] },
    tooCheapThreshold: 15,
    highCounterfeitRisk: false,
    authenticators: ['reverse weave', 'reverse-weave'],
    notes: 'Reverse Weave hoodies have side-panel gussets — a flat side seam suggests a fake.',
  },
  {
    name: 'Lacoste',
    aliases: ['lacoste'],
    prices: { Polo: [70, 110], 'T-Shirt': [45, 70], Jacket: [120, 220] },
    tooCheapThreshold: 25,
    highCounterfeitRisk: false,
    authenticators: ['l.12.12', 'crocodile'],
    notes: 'Genuine Lacoste polos use dense pique cotton that holds the collar shape, with a crocodile logo stitched cleanly at every scale.',
  },
];

const NEGATIVE_LISTING_PATTERNS: Array<{ pattern: RegExp; flag: Flag }> = [
  {
    pattern: /\b(replica|repl|counterfeit|knock\s?off|1:1|aaa(?:\s?quality)?|copy of|unauth(?:entic)?|fake)\b/i,
    flag: { severity: 'high', title: 'Listing admits it is a replica', detail: 'Words like "replica", "AAA", "1:1" or "fake" in the listing are an open admission the item is not genuine.' },
  },
  {
    pattern: /\b(no returns|no refunds|sold as seen|as-?is)\b/i,
    flag: { severity: 'medium', title: 'No returns accepted', detail: 'Genuine sellers rarely refuse returns. Refusal is the standard pattern of counterfeit listings because they expect disputes.' },
  },
  {
    pattern: /\b(dm me|message me|whats\s?app|off\s?ebay|off-?platform|outside ebay)\b/i,
    flag: { severity: 'medium', title: 'Pushes the deal off eBay', detail: 'Moving the sale off-platform removes your buyer protection — classic counterfeit seller behaviour.' },
  },
  {
    pattern: /\b(wholesale|bulk|job lot|mix sizes|all sizes|any size available|stocks? available)\b/i,
    flag: { severity: 'high', title: 'Wholesale / all-sizes availability', detail: 'Genuine drops sell out. A seller offering every size in bulk of a sold-out item is very likely selling counterfeits.' },
  },
  {
    pattern: /\b(ship(?:s|ped)?(?:\s)?from (?:china|hong kong|hk|singapore|thailand))\b/i,
    flag: { severity: 'high', title: 'Ships from a known counterfeit hub', detail: 'Brand-new branded clothing shipped from China, Hong Kong or Singapore is one of the strongest counterfeit signals on eBay.' },
  },
  {
    pattern: /\b(no box|no receipt|no proof|lost receipt|no tags? removed)\b/i,
    flag: { severity: 'low', title: 'No proof of purchase', detail: 'A missing receipt alone is not damning, but combined with other flags it makes the item\u2019s supply chain untraceable.' },
  },
  {
    pattern: /\b(unworn|worn once|worn twice)\b/i,
    flag: { severity: 'low', title: 'Condition claim worth noting', detail: '"Worn once" claims are common filler on replica listings trying to pre-empt quality questions. Weight this against photos.' },
  },
];

const POSITIVE_PATTERNS: Array<{ pattern: RegExp; signal: PositiveSignal }> = [
  {
    pattern: /\b(receipt|proof of purchase|invoice)\b/i,
    signal: { title: 'Proof of purchase provided', detail: 'A receipt or invoice lets you trace where the item was originally bought.' },
  },
  {
    pattern: /\b(bought from|purchased from|rrp|selfridges|flannels|end clothing|end\.|harrods|coggles|liberty|jd sports|size\?|asos)\b/i,
    signal: { title: 'Named retail source', detail: 'The seller names where the item was bought, which can be verified with the retailer.' },
  },
  {
    pattern: /\b(bnwt|with tags|tags attached|label photos|labels shown)\b/i,
    signal: { title: 'Tags / labels shown', detail: 'Photos of tags and labels allow verification of print quality, wash tags and style codes.' },
  },
  {
    pattern: /\b(100% genuine|authentic|legit check|legit)\b/i,
    signal: { title: 'Seller asserts authenticity', detail: 'A direct claim of authenticity \u2014 weaker evidence than a receipt, but noted.' },
  },
  {
    pattern: /\b(pre-?owned|used|good condition|gently|worn a few times)\b/i,
    signal: { title: 'Realistic condition description', detail: 'An honest, specific condition description with normal wear is typical of a genuine second-hand item.' },
  },
  {
    pattern: /\b(measurements|pit to pit|armpit|length|cm|inches)\b/i,
    signal: { title: 'Measurements provided', detail: 'Detailed measurements suggest the seller physically has the item and cares about fit accuracy.' },
  },
];

function detectCategory(text: string): Category | null {
  const lower = ` ${text.toLowerCase()} `;
  for (const { category, words } of CATEGORY_KEYWORDS) {
    if (words.some((w) => lower.includes(w))) return category;
  }
  return null;
}

function detectBrand(text: string): BrandProfile | null {
  const lower = text.toLowerCase();
  for (const brand of BRANDS) {
    if (brand.aliases.some((alias) => lower.includes(alias))) return brand;
  }
  return null;
}

export function analyseListing(rawText: string): ScanResult {
  const text = rawText.replace(/\s+/g, ' ').trim();
  const category = detectCategory(text);
  const brand = detectBrand(text);

  const redFlags: Flag[] = [];
  const positiveSignals: PositiveSignal[] = [];

  for (const { pattern, flag } of NEGATIVE_LISTING_PATTERNS) {
    if (pattern.test(text)) redFlags.push(flag);
  }
  for (const { pattern, signal } of POSITIVE_PATTERNS) {
    if (pattern.test(text)) positiveSignals.push(signal);
  }

  const priceMatch = text.match(/£\s?(\d+(?:\.\d{1,2})?)/);
  const askingPrice = priceMatch ? parseFloat(priceMatch[1]) : null;

  let confidence = 62;

  const weights = { high: 18, medium: 10, low: 4 };
  for (const flag of redFlags) confidence -= weights[flag.severity];

  let bonus = 9 * positiveSignals.length;
  if (bonus > 22) bonus = 22;
  confidence += bonus;

  if (brand && askingPrice !== null && brand.tooCheapThreshold !== undefined && askingPrice < brand.tooCheapThreshold) {
    redFlags.unshift({
      severity: 'high',
      title: `Price far below genuine ${brand.name} retail value`,
      detail: `A genuine ${brand.name} item rarely sells below £${brand.tooCheapThreshold}. At £${askingPrice} this is very unlikely to be authentic.`,
    });
    confidence -= weights.high;
  }

  if (brand && brand.highCounterfeitRisk) {
    redFlags.push({
      severity: 'low',
      title: `${brand.name} is heavily counterfeited`,
      detail: brand.notes,
    });
    confidence -= 4;
  }

  if (brand) {
    const mentionedAuthenticator = brand.authenticators.some((a) => text.toLowerCase().includes(a));
    if (mentionedAuthenticator) {
      positiveSignals.push({
        title: `References genuine ${brand.name} product details`,
        detail: `The listing mentions details used on authentic ${brand.name} items. Verify them against the photos.`,
      });
      confidence += 8;
    }
  }

  confidence = Math.max(3, Math.min(97, Math.round(confidence)));

  if (!brand && redFlags.length === 0 && positiveSignals.length === 0) {
    confidence = 45;
  }

  const verdict: ScanResult['verdict'] = confidence >= 70 ? 'authentic' : confidence < 45 ? 'suspicious' : 'review';

  let summary: string;
  if (verdict === 'authentic') {
    summary = `No significant red flags${brand ? ` for ${brand.name}` : ''}. The signals are consistent with a genuine listing \u2014 but treat any single screenshot as a first check, not a guarantee.`;
  } else if (verdict === 'suspicious') {
    summary = `${redFlags.length} red flag${redFlags.length === 1 ? '' : 's'} detected${brand ? ` on this ${brand.name} listing` : ''}. Walk away, or demand proof of purchase before bidding.`;
  } else {
    summary = `Mixed signals${brand ? ` on this ${brand.name} listing` : ''}. Check the flags below and ask the seller for receipts or label photos before buying.`;
  }

  let price: PriceEstimate | null = null;
  if (brand && category) {
    const range = brand.prices[category];
    if (range) {
      price = { min: range[0], max: range[1], currency: 'GBP', source: `${brand.name} ${category} \u00b7 typical UK retail` };
    }
  }

  return {
    listingTitle: text.slice(0, 120),
    brand: brand ? brand.name : null,
    category,
    confidence,
    verdict,
    summary,
    redFlags,
    positiveSignals,
    price,
  };
}
