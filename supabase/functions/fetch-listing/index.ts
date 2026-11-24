// Universal listing fetcher for eBay, Vinted, Depop, Vestiaire Collective, StockX,
// Grailed, Chrono24 and auction sites.
// - eBay: official Browse API → RapidAPI → demo (unchanged provider chain).
// - All other platforms: fetch the public page server-side and extract OpenGraph
//   tags + JSON-LD product schema (title, price, brand, condition, images).
//   Non-eBay marketplaces usually only expose a cover image publicly, so the
//   response carries `partialImages: true` for the UI to invite close-up uploads.
const EBAY_OAUTH_URL = 'https://api.ebay.com/identity/v1/oauth2/token';
const EBAY_BROWSE_URL = 'https://api.ebay.com/buy/browse/v1/item/';
const EBAY_SCOPE = 'https://api.ebay.com/oauth/api_scope';
const RAPIDAPI_HOST = 'real-time-ebay-data.p.rapidapi.com';
const MAX_IMAGES = 10;

const DEMO_IMAGE_BASE =
  'https://nnsmhenyupwvntmppgbz.supabase.co/storage/v1/object/public/scan-screenshots';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

function enduserCtxHeader(): string | null {
  const campaignId = Deno.env.get('EBAY_EPN_CAMPAIGN_ID');
  if (!campaignId) return null;
  const customId = Deno.env.get('EBAY_EPN_CUSTOM_ID') ?? 'fitcheck';
  return `affiliateCampaignId=${campaignId},affiliateReferenceId=${customId}`;
}

function epnWrappedUrl(baseUrl: string, marketplace: 'EBAY_GB' | 'EBAY_US'): string | null {
  const campaignId = Deno.env.get('EBAY_EPN_CAMPAIGN_ID');
  if (!campaignId) return null;
  const customId = Deno.env.get('EBAY_EPN_CUSTOM_ID') ?? 'fitcheck';
  const mkrid = marketplace === 'EBAY_GB' ? '710-53481-19255-0' : '711-53200-19255-0';
  const siteid = marketplace === 'EBAY_GB' ? '3' : '0';
  const params = new URLSearchParams({
    mkcid: '1',
    mkrid,
    siteid,
    campid: campaignId,
    customid: customId,
    toolid: '10001',
    mkevt: '1',
  });
  return `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}${params.toString()}`;
}

function affiliateOrWrapped(
  apiUrl: string | null | undefined,
  fallbackUrl: string,
  marketplace: 'EBAY_GB' | 'EBAY_US'
): string | null {
  if (apiUrl) return apiUrl;
  return epnWrappedUrl(fallbackUrl, marketplace);
}

function extractItemId(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl);
    const shortMatch = url.pathname.match(/\/itm\/(\d{12})(?:[/?]|$)/);
    if (shortMatch) return shortMatch[1];
    const stdMatch = url.pathname.match(/\/itm\/[^/]+\/(\d{12})/);
    if (stdMatch) return stdMatch[1];
    return null;
  } catch {
    return null;
  }
}

function marketplaceForUrl(rawUrl: string): 'EBAY_GB' | 'EBAY_US' {
  return /\.co\.uk/i.test(rawUrl) ? 'EBAY_GB' : 'EBAY_US';
}

function rapidApiDomainForUrl(rawUrl: string): string {
  return /\.co\.uk/i.test(rawUrl) ? 'ebay.co.uk' : 'ebay.com';
}

function isEbayUrl(rawUrl: string): boolean {
  return /(^|\.)ebay\.[a-z.]+/i.test(rawUrl);
}

interface UniversalListing {
  itemId: string;
  platform: string;
  marketplace: string;
  title: string;
  price: { value: string; currency: string } | null;
  condition: string | null;
  description: string;
  aspects: Record<string, string>;
  seller: { username: string; feedbackPercentage: string; feedbackScore: string } | null;
  images: string[];
  itemWebUrl: string | null;
  itemAffiliateWebUrl: string | null;
  provider: 'ebay' | 'rapidapi' | 'opengraph' | 'jsonld' | 'demo';
  demo?: boolean;
  /** True when the marketplace only exposes a cover image publicly. */
  partialImages?: boolean;
}

async function getAccessToken(clientId: string, clientSecret: string): Promise<string> {
  const credentials = btoa(`${clientId}:${clientSecret}`);
  const response = await fetch(EBAY_OAUTH_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${credentials}`,
    },
    body: `grant_type=client_credentials&scope=${encodeURIComponent(EBAY_SCOPE)}`,
  });
  if (!response.ok) throw new Error(`eBay OAuth failed (${response.status})`);
  const data = await response.json();
  if (!data.access_token) throw new Error('eBay OAuth returned no access token.');
  return data.access_token as string;
}

interface EbayImage {
  imageUrl?: string;
}

interface EbayItem {
  title?: string;
  condition?: string;
  description?: string;
  itemWebUrl?: string;
  itemAffiliateWebUrl?: string;
  price?: { value?: string; currency?: string };
  image?: EbayImage;
  additionalImages?: EbayImage[];
  localizedAspects?: { name?: string; value?: string }[];
  seller?: { username?: string; feedbackPercentage?: string; feedbackScore?: string };
}

async function downloadImage(url: string): Promise<string | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const buffer = await response.arrayBuffer();
    let binary = '';
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return `data:${response.headers.get('content-type') ?? 'image/jpeg'};base64,${btoa(binary)}`;
  } catch {
    return null;
  }
}

async function downloadImagesAsDataUrls(urls: string[]): Promise<string[]> {
  return (await Promise.all(urls.slice(0, MAX_IMAGES).map(downloadImage))).filter(
    (d): d is string => d !== null
  );
}

function aspectsFromPairs(pairs: { name?: string; label?: string; value?: string }[]): Record<string, string> {
  const aspects: Record<string, string> = {};
  for (const pair of pairs) {
    const name = pair.name ?? pair.label;
    if (name && pair.value) aspects[name] = pair.value;
  }
  return aspects;
}

// --- eBay: official Browse API ---

async function fetchFromEbayBrowse(rawUrl: string, itemId: string): Promise<UniversalListing> {
  const clientId = Deno.env.get('EBAY_CLIENT_ID')!;
  const clientSecret = Deno.env.get('EBAY_CLIENT_SECRET')!;
  const marketplace = marketplaceForUrl(rawUrl);
  const token = await getAccessToken(clientId, clientSecret);

  const itemResponse = await fetch(`${EBAY_BROWSE_URL}v1%7C${itemId}%7C0`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'X-EBAY-C-MARKETPLACE-ID': marketplace,
      ...(enduserCtxHeader() ? { 'X-EBAY-C-ENDUSERCTX': enduserCtxHeader()! } : {}),
    },
  });
  if (!itemResponse.ok) {
    throw new Error(`eBay Browse API failed (${itemResponse.status}) for item ${itemId}.`);
  }
  const item = (await itemResponse.json()) as EbayItem;
  const imageUrls = [item.image?.imageUrl, ...(item.additionalImages ?? []).map((i) => i.imageUrl)]
    .filter((u): u is string => typeof u === 'string');

  return {
    itemId,
    platform: 'ebay',
    marketplace,
    title: item.title ?? '',
    price: item.price?.value
      ? { value: item.price.value, currency: item.price.currency ?? 'GBP' }
      : null,
    condition: item.condition ?? null,
    description: (item.description ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 4000),
    aspects: aspectsFromPairs(item.localizedAspects ?? []),
    seller: item.seller
      ? {
          username: item.seller.username ?? '',
          feedbackPercentage: item.seller.feedbackPercentage ?? '',
          feedbackScore: item.seller.feedbackScore ?? '',
        }
      : null,
    images: await downloadImagesAsDataUrls(imageUrls),
    itemWebUrl: item.itemWebUrl ?? `https://www.${marketplace === 'EBAY_GB' ? 'ebay.co.uk' : 'ebay.com'}/itm/${itemId}`,
    itemAffiliateWebUrl: affiliateOrWrapped(
      item.itemAffiliateWebUrl,
      item.itemWebUrl ?? `https://www.${marketplace === 'EBAY_GB' ? 'ebay.co.uk' : 'ebay.com'}/itm/${itemId}`,
      marketplace
    ),
    provider: 'ebay',
  };
}

// --- eBay: RapidAPI fallback ---

interface RapidItem {
  item_id?: string;
  title?: string;
  price?: number | string;
  price_raw?: string;
  currency?: string;
  condition?: string;
  description?: string;
  images?: unknown[];
  item_specifics?: { label?: string; value?: string }[];
  seller_name?: string;
  seller_feedback_percentage?: number | string;
  seller_feedback_count?: number | string;
}

async function fetchFromRapidApi(rawUrl: string, itemId: string): Promise<UniversalListing> {
  const apiKey = Deno.env.get('RAPIDAPI_KEY')!;
  const domain = rapidApiDomainForUrl(rawUrl);
  const marketplace = marketplaceForUrl(rawUrl);
  const params = new URLSearchParams({ item_id: itemId, domain });
  const response = await fetch(`https://${RAPIDAPI_HOST}/product-details?${params.toString()}`, {
    headers: {
      'X-RapidAPI-Host': RAPIDAPI_HOST,
      'X-RapidAPI-Key': apiKey,
    },
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(
      `RapidAPI eBay request failed (${response.status}) for item ${itemId}. ${detail.slice(0, 200)}`
    );
  }
  const item = (await response.json()) as RapidItem;
  const imageUrls = (Array.isArray(item.images) ? item.images : [])
    .map((img) => {
      if (typeof img === 'string') return img;
      if (img && typeof img === 'object' && 'imageUrl' in img) {
        return String((img as { imageUrl?: unknown }).imageUrl ?? '');
      }
      return '';
    })
    .filter((u) => u.startsWith('http'));
  const currency = item.currency ?? (marketplace === 'EBAY_GB' ? 'GBP' : 'USD');
  const priceValue =
    item.price === undefined || item.price === null
      ? item.price_raw?.replace(/[^0-9.]/g, '') ?? ''
      : String(item.price);

  return {
    itemId,
    platform: 'ebay',
    marketplace,
    title: item.title ?? '',
    price: priceValue ? { value: priceValue, currency } : null,
    condition: item.condition ?? null,
    description: (item.description ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 4000),
    aspects: aspectsFromPairs(item.item_specifics ?? []),
    seller: item.seller_name
      ? {
          username: item.seller_name,
          feedbackPercentage:
            item.seller_feedback_percentage !== undefined
              ? String(item.seller_feedback_percentage)
              : '',
          feedbackScore:
            item.seller_feedback_count !== undefined ? String(item.seller_feedback_count) : '',
        }
      : null,
    images: await downloadImagesAsDataUrls(imageUrls),
    itemWebUrl: `https://www.${marketplace === 'EBAY_GB' ? 'ebay.co.uk' : 'ebay.com'}/itm/${itemId}`,
    itemAffiliateWebUrl: epnWrappedUrl(
      `https://www.${marketplace === 'EBAY_GB' ? 'ebay.co.uk' : 'ebay.com'}/itm/${itemId}`,
      marketplace
    ),
    provider: 'rapidapi',
  };
}

// --- eBay: demo mode ---

function buildDemoListing(itemId: string, marketplace: string, sourceUrl?: string): UniversalListing {
  const currency = marketplace === 'EBAY_GB' ? 'GBP' : 'USD';
  const lower = (sourceUrl ?? '').toLowerCase();

  // Match the demo template to the brand/keywords in the URL when possible.
  const templates: {
    match: RegExp;
    title: string;
    priceGb: string;
    priceUs: string;
    condition: string;
    description: string;
    aspects: Record<string, string>;
    images: string[];
  }[] = [
    {
      match: /nike|jordan|sneaker|trainer|adidas|samba/i,
      title: 'Nike Air Jordan 1 Retro High OG - Chicago Red/White - UK 9 - Deadstock',
      priceGb: '325.00',
      priceUs: '399.00',
      condition: 'New with box',
      description:
        'Deadstock pair of Air Jordan 1 Retro High OG in the classic Chicago colourway. Box and extra laces included. Size UK 9 / US 10. Stored in a smoke-free collection.',
      aspects: { Brand: 'Nike', Style: 'Air Jordan 1', Size: 'UK 9', Colour: 'Red/White' },
      images: [1, 2, 1, 2].map((n) => `${DEMO_IMAGE_BASE}/mock-sneaker-${n}.jpg`),
    },
    {
      match: /rolex|omega|watch|submariner|seamaster|chrono24/i,
      title: 'Rolex Submariner Date 116610LN Stainless Steel Black Dial - 2019 - Box & Papers',
      priceGb: '9450.00',
      priceUs: '11500.00',
      condition: 'Pre-owned | Excellent',
      description:
        'Rolex Submariner Date ref 116610LN purchased new in 2019. Full box and papers, warranty card stamped. Serial and model numbers intact. Recently serviced.',
      aspects: { Brand: 'Rolex', Model: 'Submariner Date', Reference: '116610LN', 'Case Material': 'Stainless Steel' },
      images: [1, 2, 1, 2].map((n) => `${DEMO_IMAGE_BASE}/mock-watch-${n}.jpg`),
    },
    {
      match: /louis|vuitton|gucci|handbag|tote|marmont|neverfull|bag\b/i,
      title: 'Louis Vuitton Neverfull MM Monogram Canvas Tote - Excellent Condition + Dust Bag',
      priceGb: '1145.00',
      priceUs: '1399.00',
      condition: 'Pre-owned | Excellent',
      description:
        'Authentic Louis Vuitton Neverfull MM in monogram canvas. Date code verified. Excellent pre-owned condition with light patina on vachetta leather. Comes with original dust bag.',
      aspects: { Brand: 'Louis Vuitton', Style: 'Neverfull MM', Material: 'Monogram Canvas', Colour: 'Brown' },
      images: [1, 2, 1, 2].map((n) => `${DEMO_IMAGE_BASE}/mock-bag-${n}.jpg`),
    },
    {
      match: /supreme|stone|island|hoodie|streetwear|jacket|grailed|depop/i,
      title: 'Supreme Box Logo Hooded Sweatshirt FW23 Black - M - Authentic With Receipt',
      priceGb: '248.00',
      priceUs: '310.00',
      condition: 'New without tags',
      description:
        'Supreme box logo hoodie from FW23 in black, size medium. Bought directly from Supreme London with receipt. No fading or cracking on the logo.',
      aspects: { Brand: 'Supreme', Size: 'M', Colour: 'Black', Material: 'Cotton' },
      images: [1, 2, 1, 2].map((n) => `${DEMO_IMAGE_BASE}/mock-streetwear-${n}.jpg`),
    },
  ];

  const template = templates.find((t) => t.match.test(lower));

  // Default: Prada sample with four high-res images.
  const images = template
    ? template.images
    : [1, 2, 3, 4].map((n) => `${DEMO_IMAGE_BASE}/demo-prada-${n}.jpg`);
  return {
    itemId: itemId || '194625587341',
    platform: 'ebay',
    marketplace,
    title: template
      ? template.title
      : 'Prada Re-Nylon Triangle Logo Shoulder Bag - Black - Excellent Condition - With Dust Bag',
    price: { value: marketplace === 'EBAY_GB' ? (template ? template.priceGb : '745.00') : (template ? template.priceUs : '899.00'), currency },
    condition: template ? template.condition : 'Pre-owned | Excellent',
    description: template
      ? template.description
      : 'Authentic Prada Re-Nylon shoulder bag in black. Iconic triangle enamel logo plate on the front. Adjustable nylon shoulder strap. Interior fabric tag with brand lettering. Comes with original Prada dust bag. Purchased from an official stockist; serial number verified. Minor signs of wear consistent with light use.',
    aspects: template
      ? template.aspects
      : {
          Brand: 'Prada',
          Style: 'Shoulder Bag',
          Material: 'Re-Nylon',
          Colour: 'Black',
          Features: 'Adjustable Strap, Dust Bag Included',
          Department: 'Women',
        },
    seller: {
      username: 'designer_wardrobe_uk',
      feedbackPercentage: '99.4',
      feedbackScore: '1287',
    },
    images,
    itemWebUrl: `https://www.${marketplace === 'EBAY_GB' ? 'ebay.co.uk' : 'ebay.com'}/itm/${itemId || '194625587341'}`,
    itemAffiliateWebUrl: epnWrappedUrl(
      `https://www.${marketplace === 'EBAY_GB' ? 'ebay.co.uk' : 'ebay.com'}/itm/${itemId || '194625587341'}`,
      marketplace === 'EBAY_GB' ? 'EBAY_GB' : 'EBAY_US'
    ),
    provider: 'demo',
    demo: true,
  };
}

async function fetchEbayListing(rawUrl: string): Promise<UniversalListing> {
  const itemId = extractItemId(rawUrl);
  const marketplace = marketplaceForUrl(rawUrl);

  const clientId = Deno.env.get('EBAY_CLIENT_ID');
  const clientSecret = Deno.env.get('EBAY_CLIENT_SECRET');

  if (itemId && clientId && clientSecret) {
    try {
      return await fetchFromEbayBrowse(rawUrl, itemId);
    } catch (e) {
      console.error(`[fetch-listing] eBay Browse failed for ${itemId}:`, e instanceof Error ? e.message : e);
      if (Deno.env.get('RAPIDAPI_KEY')) {
        try {
          return await fetchFromRapidApi(rawUrl, itemId);
        } catch (e2) {
          console.error(`[fetch-listing] RapidAPI failed for ${itemId}:`, e2 instanceof Error ? e2.message : e2);
        }
      }
    }
  } else if (itemId && Deno.env.get('RAPIDAPI_KEY')) {
    try {
      return await fetchFromRapidApi(rawUrl, itemId);
    } catch (e) {
      console.error(`[fetch-listing] RapidAPI failed for ${itemId}:`, e instanceof Error ? e.message : e);
    }
  }

  // eBay keys missing or API failed: try a lightweight public metadata scrape
  // of the listing page before falling back to a rich demo payload.
  if (itemId) {
    try {
      return await fetchUniversalListing(rawUrl);
    } catch (e) {
      console.error('[fetch-listing] OpenGraph scrape blocked, using demo listing:', e instanceof Error ? e.message : e);
    }
  }

  return buildDemoListing(itemId ?? '', marketplace, rawUrl);
}

// --- Universal extractor: OpenGraph + JSON-LD (all other platforms) ---

function platformForUrl(rawUrl: string): string {
  const lower = rawUrl.toLowerCase();
  if (lower.includes('vinted.')) return 'vinted';
  if (lower.includes('depop.com')) return 'depop';
  if (lower.includes('vestiairecollective.com')) return 'vestiaire';
  if (lower.includes('stockx.com')) return 'stockx';
  if (lower.includes('grailed.com')) return 'grailed';
  if (lower.includes('chrono24.')) return 'chrono24';
  if (
    lower.includes('thesaleroom.com') ||
    lower.includes('liveauctioneers.com') ||
    lower.includes('sothebys.com') ||
    lower.includes('christies.com') ||
    lower.includes('bonhams.com')
  ) {
    return 'auction';
  }
  return 'web';
}

function metaContent(html: string, property: string): string | null {
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${property}["'][^>]+content=["']([^"']+)["']`, 'i'),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${property}["']`, 'i'),
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m?.[1]) return m[1];
  }
  return null;
}

function resolveUrl(base: string, src: string): string {
  try {
    return new URL(src, base).toString();
  } catch {
    return src;
  }
}

interface JsonLdProduct {
  '@type'?: string | string[];
  name?: string;
  image?: unknown;
  description?: string;
  brand?: { name?: string } | string;
  itemCondition?: string;
  offers?: {
    price?: unknown;
    priceCurrency?: string;
    availability?: string;
  } | null;
}

function imageUrlsFromJsonLd(image: unknown): string[] {
  if (typeof image === 'string') return [image];
  if (Array.isArray(image)) {
    return image
      .map((i) => (typeof i === 'string' ? i : (i as { url?: string } | null)?.url ?? ''))
      .filter((u) => u.startsWith('http'));
  }
  return [];
}

function conditionFromJsonLd(raw: string | undefined): string | null {
  if (!raw) return null;
  const map: Record<string, string> = {
    newcondition: 'New',
    usedcondition: 'Pre-owned',
    usedfaircondition: 'Pre-owned | Fair',
    usedgoodcondition: 'Pre-owned | Good',
    usedexcellentcondition: 'Pre-owned | Excellent',
    damagedcondition: 'For parts / damaged',
    refurbishedcondition: 'Refurbished',
  };
  const key = raw.replace(/^https?:\/\/schema\.org\//i, '').replace(/[^a-z]/gi, '').toLowerCase();
  return map[key] ?? raw.replace(/^https?:\/\/schema\.org\//i, '');
}

async function fetchUniversalListing(rawUrl: string): Promise<UniversalListing> {
  const platform = platformForUrl(rawUrl);
  const marketplace = /\.co\.uk/i.test(rawUrl) ? 'EBAY_GB' : 'EBAY_US';

  let html = '';
  try {
    const pageResponse = await fetch(rawUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
      redirect: 'follow',
    });
    if (!pageResponse.ok) {
      throw new Error(
        `Could not load that ${platform} listing page (HTTP ${pageResponse.status}). It may be private, removed, or region-locked.`
      );
    }
    html = (await pageResponse.text()).slice(0, 900_000);
  } catch (e) {
    console.error('[fetch-listing] Page scrape failed, falling back to demo:', e instanceof Error ? e.message : e);
    return buildDemoListing('', marketplace, rawUrl);
  }

  const ogTitle = metaContent(html, 'og:title');
  const ogImage = metaContent(html, 'og:image');
  const ogDescription = metaContent(html, 'og:description');
  const titleFallback = html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim() ?? null;

  // JSON-LD product schema
  let ld: JsonLdProduct | null = null;
  const ldImages: string[] = [];
  const ldBlocks = html.match(
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  );
  if (ldBlocks) {
    for (const block of ldBlocks) {
      try {
        const raw = block.replace(/^<script[^>]*>/i, '').replace(/<\/script>$/i, '').trim();
        const parsed = JSON.parse(raw) as unknown;
        const candidates = Array.isArray(parsed) ? parsed : [parsed];
        for (const candidate of candidates) {
          const obj = candidate as { '@graph'?: JsonLdProduct[]; '@type'?: string | string[] };
          const nodes = obj['@graph'] ?? [candidate as JsonLdProduct];
          for (const node of nodes) {
            const types = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
            if (types.some((t) => t && /product/i.test(t))) {
              ld = node;
              ldImages.push(...imageUrlsFromJsonLd(node.image));
              break;
            }
          }
          if (ld) break;
        }
      } catch {
        // malformed JSON-LD block - skip
      }
      if (ld) break;
    }
  }

  const title = ld?.name ?? ogTitle ?? titleFallback ?? '';
  const description = (ld?.description ?? ogDescription ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 4000);

  const priceValue =
    ld?.offers?.price != null
      ? String(ld.offers.price)
      : metaContent(html, 'product:price:amount') ??
        metaContent(html, 'og:price:amount');
  const priceCurrency =
    ld?.offers?.priceCurrency ??
    metaContent(html, 'product:price:currency') ??
    metaContent(html, 'og:price:currency') ??
    (marketplace === 'EBAY_GB' ? 'GBP' : 'USD');

  const brandName =
    typeof ld?.brand === 'string' ? ld.brand : ld?.brand?.name ?? null;

  const rawImageUrls = [...ldImages];
  if (ogImage) rawImageUrls.unshift(ogImage);
  // also grab og:image:url style tags and twitter:image as a fallback
  const twitterImage = metaContent(html, 'twitter:image');
  if (twitterImage) rawImageUrls.push(twitterImage);
  const imageUrls = [...new Set(rawImageUrls.map((u) => resolveUrl(rawUrl, u)))]
    .filter((u) => u.startsWith('http'))
    .slice(0, MAX_IMAGES);

  const downloaded = await downloadImagesAsDataUrls(imageUrls);

  const aspects: Record<string, string> = {};
  if (brandName) aspects['Brand'] = brandName;
  if (ld?.itemCondition) {
    const c = conditionFromJsonLd(ld.itemCondition);
    if (c) aspects['Condition'] = c;
  }

  const partialImages = downloaded.length <= 1;

  return {
    itemId: rawUrl,
    platform,
    marketplace,
    title,
    price: priceValue ? { value: priceValue, currency: priceCurrency } : null,
    condition: aspects['Condition'] ?? null,
    description,
    aspects,
    seller: null,
    images: downloaded,
    itemWebUrl: rawUrl,
    itemAffiliateWebUrl: null,
    provider: ld ? 'jsonld' : 'opengraph',
    partialImages,
  };
}

// --- Request handling ---

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const { url } = await req.json();
    if (typeof url !== 'string' || url.trim().length === 0) {
      return new Response(JSON.stringify({ error: 'Missing listing URL.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const trimmed = url.trim();
    const listing = isEbayUrl(trimmed)
      ? await fetchEbayListing(trimmed)
      : await fetchUniversalListing(trimmed);

    return new Response(JSON.stringify(listing), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    return new Response(
      JSON.stringify({
        error:
          e instanceof Error
            ? e.message
            : 'Failed to fetch the listing.',
      }),
      { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
