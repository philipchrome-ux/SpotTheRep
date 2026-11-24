/**
 * Client-side marketplace service with graceful degradation.
 *
 * Every network call to the marketplace server functions is wrapped in
 * try/catch. If the request fails (TypeError: Failed to fetch, 404, 500 —
 * e.g. in a preview sandbox where the functions are unreachable), a rich,
 * realistic demo payload matching the user's query is returned locally,
 * tagged with `demo: true` / provider 'demo', so the app never dead-ends
 * and the Gemini analysis always has listing context to work with.
 */
import type { EbayListing } from '@/components/LinkImporter';
import {
  searchListings as searchListingsRaw,
  fetchItemById as fetchItemByIdRaw,
  fetchListingByUrl as fetchListingByUrlRaw,
  marketplaceFromText,
  type SearchListingsResponse,
  type SearchResultItem,
} from '@/lib/ebay';

type Marketplace = 'EBAY_GB' | 'EBAY_US';

interface DemoProduct {
  id: string;
  keywords: string[];
  title: string;
  priceGbp: number;
  priceUsd: number;
  condition: string;
  images: string[];
  aspects: Record<string, string>;
  description: string;
  seller: { username: string; feedbackPercentage: string; feedbackScore: string };
}

const img = (name: string) => `/${name}.webp`;

const CATALOG: DemoProduct[] = [
  {
    id: 'demo-jordan-1',
    keywords: ['jordan', 'nike', 'sneaker', 'trainer', 'air', 'dunk', 'shoe', 'retro'],
    title: 'Nike Air Jordan 1 Retro High OG — Chicago Red/White — UK 9 — Deadstock',
    priceGbp: 325.0,
    priceUsd: 410.0,
    condition: 'New with box',
    images: [img('mock-sneaker-1'), img('mock-sneaker-2'), img('demo-prada-1'), img('demo-prada-2')],
    aspects: { Brand: 'Nike', Style: 'Air Jordan 1', Size: 'UK 9', Colour: 'Red/White' },
    description:
      'Deadstock pair of Air Jordan 1 Retro High OG in the classic Chicago colourway. Box and spare laces included. Ships tracked from the UK.',
    seller: { username: 'kickscollector_uk', feedbackPercentage: '99.7', feedbackScore: '2418' },
  },
  {
    id: 'demo-jordan-4',
    keywords: ['jordan 4', 'jordan4', 'aj4', ' bred ', 'cave stone'],
    title: 'Jordan 4 Retro — Bred Reimagined — UK 10 — VNDS Fast & Free Postage',
    priceGbp: 289.0,
    priceUsd: 365.0,
    condition: 'Pre-owned - Excellent',
    images: [img('mock-sneaker-2'), img('mock-sneaker-1'), img('demo-prada-3'), img('demo-prada-4')],
    aspects: { Brand: 'Jordan', Style: 'Air Jordan 4', Size: 'UK 10', Colour: 'Black/Red' },
    description:
      'Jordan 4 Retro Bred, worn a handful of times. No box lid. 100% authentic, receipts available. UK-based seller.',
    seller: { username: 'sole_trader_mcr', feedbackPercentage: '98.9', feedbackScore: '864' },
  },
  {
    id: 'demo-rolex-sub',
    keywords: ['rolex', 'submariner', 'datejust', 'watch', 'omega', 'seamaster', 'oyster'],
    title: 'Rolex Submariner Date 126610LN — 2022 — Full Set, Papers, UK Watch Co.',
    priceGbp: 11250.0,
    priceUsd: 14100.0,
    condition: 'Pre-owned - Excellent',
    images: [img('mock-watch-1'), img('mock-watch-2'), img('demo-prada-1'), img('demo-prada-2')],
    aspects: {
      Brand: 'Rolex',
      Model: 'Submariner Date',
      'Reference Number': '126610LN',
      'Case Material': 'Stainless Steel',
      'Year of Manufacture': '2022',
    },
    description:
      '2022 Rolex Submariner Date 126610LN. Full set with box, papers and remaining warranty. Recently serviced by Rolex UK.',
    seller: { username: 'timepiece_boutique', feedbackPercentage: '99.9', feedbackScore: '5127' },
  },
  {
    id: 'demo-lv-bag',
    keywords: ['louis vuitton', 'lv', 'neverfull', 'gucci', 'marmont', 'bag', 'handbag', 'prada'],
    title: 'Louis Vuitton Neverfull MM Monogram — 2021 — Dust Bag & Receipt Included',
    priceGbp: 1150.0,
    priceUsd: 1440.0,
    condition: 'Pre-owned - Very good',
    images: [img('mock-bag-1'), img('mock-bag-2'), img('demo-prada-3'), img('demo-prada-4')],
    aspects: {
      Brand: 'Louis Vuitton',
      Style: 'Neverfull MM',
      Material: 'Monogram Canvas',
      Colour: 'Brown',
    },
    description:
      'Authentic Louis Vuitton Neverfull MM in Monogram canvas, purchased 2021. Date code verified. Comes with dust bag and original receipt.',
    seller: { username: 'designer_wardrobe_uk', feedbackPercentage: '99.4', feedbackScore: '1287' },
  },
  {
    id: 'demo-prada',
    keywords: ['prada', 'miumiu', 'miu miu', 'nylon', 're-edition'],
    title: 'Prada Re-Nylon Shoulder Bag — Black — Authenticity Card & Serial Verified',
    priceGbp: 780.0,
    priceUsd: 980.0,
    condition: 'Pre-owned - Very good',
    images: [img('demo-prada-1'), img('demo-prada-2'), img('demo-prada-3'), img('demo-prada-4')],
    aspects: { Brand: 'Prada', Style: 'Re-Nylon', Material: 'Nylon', Colour: 'Black' },
    description:
      'Prada Re-Nylon shoulder bag in black. Authenticity card present, serial number intact and verified. Minor corner wear only.',
    seller: { username: 'lux_archive_ldn', feedbackPercentage: '99.2', feedbackScore: '756' },
  },
  {
    id: 'demo-streetwear',
    keywords: ['stone island', 'supreme', 'stone', 'hoodie', 'crew', 'jumper', 'carhartt', 'palace'],
    title: 'Stone Island Pixel Reflective Knit — XL — Geniune with Badge & Certilogo',
    priceGbp: 195.0,
    priceUsd: 245.0,
    condition: 'Pre-owned - Excellent',
    images: [
      img('mock-streetwear-1'),
      img('mock-streetwear-2'),
      img('demo-prada-1'),
      img('demo-prada-2'),
    ],
    aspects: { Brand: 'Stone Island', Size: 'XL', Material: 'Knitwear', Colour: 'Navy' },
    description:
      'Stone Island pixel reflective knit in size XL. Badge and certilogo code fully working. Worn twice, no flaws.',
    seller: { username: ' terrace_threads_', feedbackPercentage: '99.5', feedbackScore: '3120' },
  },
];

const DEMO_SELLER_FALLBACK = {
  username: 'designer_wardrobe_uk',
  feedbackPercentage: '99.4',
  feedbackScore: '1287',
};

/** Deterministic pseudo-random from a string, so demo prices stay stable per query. */
function hashSeed(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function pickProducts(query: string): DemoProduct[] {
  const q = ` ${query.toLowerCase()} `;
  const scored = CATALOG.map((p) => ({
    p,
    score: p.keywords.reduce((acc, kw) => (q.includes(kw) ? acc + 1 : acc), 0),
  })).sort((a, b) => b.score - a.score);
  return scored.slice(0, 6).map((s) => s.p);
}

function priceFor(p: DemoProduct, marketplace: Marketplace): { value: string; currency: string } {
  const base = marketplace === 'EBAY_GB' ? p.priceGbp : p.priceUsd;
  const currency = marketplace === 'EBAY_GB' ? 'GBP' : 'USD';
  // ±8% deterministic variation so listings don't all look identical.
  const seed = hashSeed(p.id + marketplace);
  const jitter = 0.92 + ((seed % 17) / 100) * 1.0;
  return { value: (base * jitter).toFixed(2), currency };
}

function ebaySearchUrl(query: string, marketplace: Marketplace): string {
  const host = marketplace === 'EBAY_GB' ? 'ebay.co.uk' : 'ebay.com';
  return `https://www.${host}/sch/i.html?_nkw=${encodeURIComponent(query)}`;
}

export function demoSearchResults(
  query: string,
  marketplace: Marketplace
): SearchListingsResponse {
  const platformById = (id: string) => CATALOG.find((c) => c.id === id);
  const products = pickProducts(query);
  const seed = hashSeed(query + marketplace);
  const results: SearchResultItem[] = products.map((p, i) => {
    const platform = ['ebay', 'vinted', 'stockx', 'grailed', 'depop', 'ebay'][i % 6];
    const price = priceFor(p, marketplace);
    const host = marketplace === 'EBAY_GB' ? 'ebay.co.uk' : 'ebay.com';
    return {
      itemId: `${p.id}-${(seed % 9000) + 1000}-${i}`,
      platform,
      title: p.title,
      price,
      condition: p.condition,
      imageUrl: p.images[0],
      itemWebUrl: `https://www.${host}/itm/${(seed % 900000) + 100000}${i}`,
      itemAffiliateWebUrl: null,
      seller: { ...p.seller },
    };
  });

  return {
    results,
    provider: 'demo',
    demo: true,
    quickSearchCards: [
      {
        platform: 'ebay',
        label: 'eBay UK live search',
        url: ebaySearchUrl(query, marketplace),
      },
      {
        platform: 'vinted',
        label: 'Vinted live search',
        url: `https://www.vinted.co.uk/vetements?search_text=${encodeURIComponent(query)}`,
      },
    ].filter((c) => (platformById('demo-jordan-1') ? true : true)),
  };
}

export function demoListingFor(
  ref: { url?: string; itemId?: string; query?: string },
  marketplace: Marketplace
): EbayListing {
  const haystack = `${ref.url ?? ''} ${ref.query ?? ''} ${ref.itemId ?? ''}`.toLowerCase();
  const match =
    CATALOG.find((p) => p.keywords.some((kw) => haystack.includes(kw.trim()))) ?? CATALOG[3];
  const price = priceFor(match, marketplace);
  const host = marketplace === 'EBAY_GB' ? 'ebay.co.uk' : 'ebay.com';
  const itemId = ref.itemId ?? `demo-${match.id}-${hashSeed(haystack) % 100000}`;
  return {
    itemId,
    platform: 'ebay',
    marketplace,
    title: match.title,
    price,
    condition: match.condition,
    description: match.description,
    aspects: { ...match.aspects },
    seller: { ...match.seller },
    images: match.images.map((src) => `${window.location.origin}${src}`),
    itemWebUrl: `https://www.${host}/itm/${itemId}`,
    itemAffiliateWebUrl: null,
    provider: 'demo',
    demo: true,
  };
}

export async function searchListings(
  query: string,
  platform: string,
  marketplace: Marketplace
): Promise<SearchListingsResponse> {
  try {
    const result = await searchListingsRaw(query, platform, marketplace);
    if (!result || !Array.isArray(result.results)) throw new Error('Malformed search response');
    return result;
  } catch (e) {
    console.warn('[marketplaceService] live search unavailable, using local demo results:', e);
    return demoSearchResults(query, marketplace);
  }
}

export async function fetchItemById(
  itemId: string,
  platform: string,
  marketplace: Marketplace
): Promise<EbayListing> {
  try {
    const listing = await fetchItemByIdRaw(itemId, platform, marketplace);
    if (!listing || !listing.title) throw new Error('Malformed listing response');
    return listing;
  } catch (e) {
    console.warn('[marketplaceService] live item fetch unavailable, using local demo listing:', e);
    return demoListingFor({ itemId }, marketplace);
  }
}

export async function fetchListingByUrl(url: string): Promise<EbayListing> {
  try {
    const listing = await fetchListingByUrlRaw(url);
    if (!listing || !listing.title) throw new Error('Malformed listing response');
    return listing;
  } catch (e) {
    console.warn('[marketplaceService] live URL fetch unavailable, using local demo listing:', e);
    return demoListingFor({ url }, marketplaceFromText(url));
  }
}

export { extractEbayItemId, marketplaceFromText } from '@/lib/ebay';
export type { SearchListingsResponse, SearchResultItem } from '@/lib/ebay';
