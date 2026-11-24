// eBay listing fetcher with dual-provider setup:
//   1. Official eBay Browse API (EBAY_CLIENT_ID + EBAY_CLIENT_SECRET)
//   2. RapidAPI Real-Time eBay Data (RAPIDAPI_KEY)
//   3. Demo mode: realistic sample listing so the UI can be tested without keys
// Output shape is identical regardless of provider, so switching providers needs no UI changes.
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

// eBay Partner Network: when a campaign id is configured, attach affiliate context
// to Browse API calls and wrap outbound links that lack an API-provided affiliate URL.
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
    // short form: ebay.co.uk/itm/123456789012
    const shortMatch = url.pathname.match(/\/itm\/(\d{12})(?:[/?]|$)/);
    if (shortMatch) return shortMatch[1];
    // standard form: /itm/some-title/123456789012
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
  if (!response.ok) {
    throw new Error(`eBay OAuth failed (${response.status})`);
  }
  const data = await response.json();
  if (!data.access_token) {
    throw new Error('eBay OAuth returned no access token.');
  }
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

export interface EbayListing {
  itemId: string;
  marketplace: string;
  title: string;
  price: { value: string; currency: string } | null;
  condition: string | null;
  description: string;
  aspects: Record<string, string>;
  seller: { username: string; feedbackPercentage: string; feedbackScore: string } | null;
  images: string[]; // data URLs (base64) or public image URLs (demo mode)
  itemWebUrl: string | null;
  itemAffiliateWebUrl: string | null;
  provider: 'ebay' | 'rapidapi' | 'demo';
  demo?: boolean;
}

async function downloadImage(url: string): Promise<string | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const buffer = await response.arrayBuffer();
    let binary = '';
    const bytes = new Uint8Array(buffer);
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    const contentType = response.headers.get('content-type') ?? 'image/jpeg';
    return `data:${contentType};base64,${btoa(binary)}`;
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

// --- Provider 1: official eBay Browse API ---

async function fetchFromEbayBrowse(rawUrl: string, itemId: string): Promise<EbayListing> {
  const clientId = Deno.env.get('EBAY_CLIENT_ID');
  const clientSecret = Deno.env.get('EBAY_CLIENT_SECRET');
  const marketplace = marketplaceForUrl(rawUrl);
  const token = await getAccessToken(clientId!, clientSecret!);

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

// --- Provider 2: RapidAPI Real-Time eBay Data (OpenWeb Ninja) ---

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
  brand?: string;
  seller_name?: string;
  seller_feedback_percentage?: number | string;
  seller_feedback_count?: number | string;
}

async function fetchFromRapidApi(rawUrl: string, itemId: string): Promise<EbayListing> {
  const apiKey = Deno.env.get('RAPIDAPI_KEY');
  const domain = rapidApiDomainForUrl(rawUrl);
  const marketplace = marketplaceForUrl(rawUrl);

  const params = new URLSearchParams({ item_id: itemId, domain });
  const response = await fetch(`https://${RAPIDAPI_HOST}/product-details?${params.toString()}`, {
    headers: {
      'X-RapidAPI-Host': RAPIDAPI_HOST,
      'X-RapidAPI-Key': apiKey!,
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

// --- Provider 3: demo mode (no keys configured) ---

function buildDemoListing(itemId: string, marketplace: string): EbayListing {
  const currency = marketplace === 'EBAY_GB' ? 'GBP' : 'USD';
  const images = [1, 2, 3, 4].map((n) => `${DEMO_IMAGE_BASE}/demo-prada-${n}.jpg`);
  return {
    itemId: itemId || '194625587341',
    marketplace,
    title:
      'Prada Re-Nylon Triangle Logo Shoulder Bag - Black - Excellent Condition - With Dust Bag',
    price: { value: marketplace === 'EBAY_GB' ? '745.00' : '899.00', currency },
    condition: 'Pre-owned | Excellent',
    description:
      'Authentic Prada Re-Nylon shoulder bag in black. Iconic triangle enamel logo plate on the front. Adjustable nylon shoulder strap. Interior fabric tag with brand lettering. Comes with original Prada dust bag. Purchased from an official stockist; serial number verified. Minor signs of wear consistent with light use.',
    aspects: {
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

async function fetchEbayListing(rawUrl: string): Promise<EbayListing> {
  const itemId = extractItemId(rawUrl);
  if (!itemId) {
    throw new Error(
      'That does not look like a valid eBay item URL. Expected something like ebay.co.uk/itm/123456789012.'
    );
  }
  const marketplace = marketplaceForUrl(rawUrl);

  const clientId = Deno.env.get('EBAY_CLIENT_ID');
  const clientSecret = Deno.env.get('EBAY_CLIENT_SECRET');
  if (clientId && clientSecret) {
    try {
      return await fetchFromEbayBrowse(rawUrl, itemId);
    } catch (e) {
      const rapidApiKey = Deno.env.get('RAPIDAPI_KEY');
      if (!rapidApiKey) throw e;
      // fall through to RapidAPI
    }
  }

  const rapidApiKey = Deno.env.get('RAPIDAPI_KEY');
  if (rapidApiKey) {
    return await fetchFromRapidApi(rawUrl, itemId);
  }

  return buildDemoListing(itemId, marketplace);
}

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

    const listing = await fetchEbayListing(url.trim());
    return new Response(JSON.stringify(listing), {
      headers: { ...corsHeaders, 'Content-Type': 'application/fetch-ebay-listing+json' },
    });
  } catch (e) {
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : 'Failed to fetch the eBay listing.' }),
      { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
