// eBay search: official Browse API when EBAY_CLIENT_ID is set, otherwise a
// realistic mock catalog so the grid works immediately. Also exposes item lookup
// so the frontend can resolve a pasted/shared URL or item ID to full gallery data.
const EBAY_OAUTH_URL = 'https://api.ebay.com/identity/v1/oauth2/token';
const EBAY_SEARCH_URL = 'https://api.ebay.com/buy/browse/v1/item_summary/search';
const EBAY_ITEM_URL = 'https://api.ebay.com/buy/browse/v1/item/';
const EBAY_SCOPE = 'https://api.ebay.com/oauth/api_scope';
const MAX_IMAGES = 10;

const DEMO_IMAGE_BASE =
  'https://nnsmhenyupwvntmppgbz.supabase.co/storage/v1/object/public/scan-screenshots';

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

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

function marketplaceFor(raw: string): 'EBAY_GB' | 'EBAY_US' {
  return /GB/i.test(raw) ? 'EBAY_GB' : 'EBAY_US';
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

interface EbayListing {
  itemId: string;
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
  provider: 'ebay' | 'rapidapi' | 'demo';
  demo?: boolean;
}

interface EbaySearchResult {
  results: {
    itemId: string;
    title: string;
    price: { value: string; currency: string } | null;
    condition: string | null;
    imageUrl: string | null;
    itemWebUrl: string | null;
    itemAffiliateWebUrl: string | null;
    seller: { username: string; feedbackPercentage: string; feedbackScore: string } | null;
  }[];
  provider: 'ebay' | 'demo';
  demo?: boolean;
}

// --- Official eBay Browse API ---

interface BrowseSummary {
  itemId?: string;
  title?: string;
  itemWebUrl?: string;
  itemAffiliateWebUrl?: string;
  condition?: string;
  price?: { value?: string; currency?: string };
  image?: { imageUrl?: string };
  seller?: { username?: string; feedbackPercentage?: string; feedbackScore?: string };
}

async function ebaySearch(
  query: string,
  marketplace: 'EBAY_GB' | 'EBAY_US',
  limit: number
): Promise<EbaySearchResult> {
  const clientId = Deno.env.get('EBAY_CLIENT_ID');
  const clientSecret = Deno.env.get('EBAY_CLIENT_SECRET');
  const token = await getAccessToken(clientId!, clientSecret!);
  const response = await fetch(
    `${EBAY_SEARCH_URL}?q=${encodeURIComponent(query)}&limit=${limit}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        'X-EBAY-C-MARKETPLACE-ID': marketplace,
        ...(enduserCtxHeader() ? { 'X-EBAY-C-ENDUSERCTX': enduserCtxHeader()! } : {}),
      },
    }
  );
  if (!response.ok) throw new Error(`eBay Browse search failed (${response.status}).`);
  const data = (await response.json()) as { itemSummaries?: BrowseSummary[] };
  return {
    provider: 'ebay',
    results: (data.itemSummaries ?? []).map((item) => {
      const itemWebUrl = item.itemWebUrl ?? null;
      return {
        itemId: item.itemId ?? '',
        title: item.title ?? '',
        price: item.price?.value
          ? { value: item.price.value, currency: item.price.currency ?? 'GBP' }
          : null,
        condition: item.condition ?? null,
        imageUrl: item.image?.imageUrl ?? null,
        itemWebUrl,
        itemAffiliateWebUrl: affiliateOrWrapped(
          item.itemAffiliateWebUrl,
          itemWebUrl ?? '',
          marketplace
        ),
        seller: item.seller
          ? {
              username: item.seller.username ?? '',
              feedbackPercentage: item.seller.feedbackPercentage ?? '',
              feedbackScore: item.seller.feedbackScore ?? '',
            }
          : null,
      };
    }),
  };
}

interface BrowseItem {
  title?: string;
  condition?: string;
  description?: string;
  itemWebUrl?: string;
  itemAffiliateWebUrl?: string;
  price?: { value?: string; currency?: string };
  image?: { imageUrl?: string };
  additionalImages?: { imageUrl?: string }[];
  localizedAspects?: { name?: string; value?: string }[];
  seller?: { username?: string; feedbackPercentage?: string; feedbackScore?: string };
}

function stripHtml(text: string): string {
  return text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 4000);
}

async function ebayGetItem(itemId: string, marketplace: 'EBAY_GB' | 'EBAY_US'): Promise<EbayListing> {
  const clientId = Deno.env.get('EBAY_CLIENT_ID');
  const clientSecret = Deno.env.get('EBAY_CLIENT_SECRET');
  const token = await getAccessToken(clientId!, clientSecret!);
  const response = await fetch(`${EBAY_ITEM_URL}v1%7C${itemId}%7C0`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'X-EBAY-C-MARKETPLACE-ID': marketplace,
      ...(enduserCtxHeader() ? { 'X-EBAY-C-ENDUSERCTX': enduserCtxHeader()! } : {}),
    },
  });
  if (!response.ok) throw new Error(`eBay Browse API failed (${response.status}) for item ${itemId}.`);
  const item = (await response.json()) as BrowseItem;
  const imageUrls = [item.image?.imageUrl, ...(item.additionalImages ?? []).map((i) => i.imageUrl)]
    .filter((u): u is string => typeof u === 'string');
  const images: string[] = [];
  for (const url of imageUrls.slice(0, MAX_IMAGES)) {
    try {
      const imgResponse = await fetch(url);
      if (!imgResponse.ok) continue;
      const buffer = await imgResponse.arrayBuffer();
      let binary = '';
      const bytes = new Uint8Array(buffer);
      for (let i = 0; i < bytes.length; i += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      }
      images.push(`data:${imgResponse.headers.get('content-type') ?? 'image/jpeg'};base64,${btoa(binary)}`);
    } catch {
      // skip broken image
    }
  }
  const aspects: Record<string, string> = {};
  for (const a of item.localizedAspects ?? []) {
    if (a.name && a.value) aspects[a.name] = a.value;
  }
  return {
    itemId,
    marketplace,
    title: item.title ?? '',
    price: item.price?.value ? { value: item.price.value, currency: item.price.currency ?? 'GBP' } : null,
    condition: item.condition ?? null,
    description: stripHtml(item.description ?? ''),
    aspects,
    seller: item.seller
      ? {
          username: item.seller.username ?? '',
          feedbackPercentage: item.seller.feedbackPercentage ?? '',
          feedbackScore: item.seller.feedbackScore ?? '',
        }
      : null,
    images,
    itemWebUrl: item.itemWebUrl ?? null,
    itemAffiliateWebUrl: affiliateOrWrapped(
      item.itemAffiliateWebUrl,
      item.itemWebUrl ?? `https://www.${marketplace === 'EBAY_GB' ? 'ebay.co.uk' : 'ebay.com'}/itm/${itemId}`,
      marketplace
    ),
    provider: 'ebay',
  };
}

// --- Mock catalog (demo mode) ---

interface MockItem {
  id: string;
  title: string;
  price: string;
  condition: string;
  image: string;
  category: string;
  seller: { username: string; feedbackPercentage: string; feedbackScore: string };
  aspects: Record<string, string>;
  description: string;
  gallery: string[];
}

const MOCK_CATALOG: MockItem[] = [
  {
    id: '195612384702',
    title: 'Nike Air Jordan 1 Retro High OG - Chicago Red/White - UK 9 - Deadstock',
    price: '325.00',
    condition: 'New with box',
    image: `${DEMO_IMAGE_BASE}/mock-sneaker-1.jpg`,
    category: 'sneakers',
    seller: { username: 'kickscollector_uk', feedbackPercentage: '99.7', feedbackScore: '2418' },
    aspects: { Brand: 'Nike', Style: 'Air Jordan 1', Size: 'UK 9', Colour: 'Red/White', Department: 'Men' },
    description:
      'Deadstock pair of Air Jordan 1 Retro High OG in the classic Chicago colourway. Box and extra laces included. Size UK 9 / US 10. Stored in a smoke-free collection. photos are of the actual pair you will receive.',
    gallery: [`${DEMO_IMAGE_BASE}/mock-sneaker-1.jpg`, `${DEMO_IMAGE_BASE}/mock-sneaker-2.jpg`],
  },
  {
    id: '196724519038',
    title: 'Adidas Samba OG Gum Sole White/Black - UK 8 - Brand New In Box',
    price: '94.99',
    condition: 'New with box',
    image: `${DEMO_IMAGE_BASE}/mock-sneaker-2.jpg`,
    category: 'sneakers',
    seller: { username: 'sneakerroom_gb', feedbackPercentage: '98.9', feedbackScore: '10233' },
    aspects: { Brand: 'adidas', Style: 'Samba OG', Size: 'UK 8', Colour: 'White/Black', Department: 'Unisex Adults' },
    description:
      'Brand new Adidas Samba OG with gum sole. White leather upper with black stripes. UK size 8. Box included, never worn, only tried on indoors.',
    gallery: [`${DEMO_IMAGE_BASE}/mock-sneaker-2.jpg`, `${DEMO_IMAGE_BASE}/mock-sneaker-1.jpg`],
  },
  {
    id: '194831256704',
    title: 'Louis Vuitton Neverfull MM Monogram Canvas Tote - Excellent Condition + Dust Bag',
    price: '1145.00',
    condition: 'Pre-owned | Excellent',
    image: `${DEMO_IMAGE_BASE}/mock-bag-1.jpg`,
    category: 'bags',
    seller: { username: 'luxuryauthentic_ldn', feedbackPercentage: '99.9', feedbackScore: '3871' },
    aspects: { Brand: 'Louis Vuitton', Style: 'Neverfull MM', Material: 'Monogram Canvas', Colour: 'Brown', Department: 'Women' },
    description:
      'Authentic Louis Vuitton Neverfull MM in monogram canvas. Date code verified. Excellent pre-owned condition with light patina on vachetta leather. Comes with original dust bag.',
    gallery: [`${DEMO_IMAGE_BASE}/mock-bag-1.jpg`, `${DEMO_IMAGE_BASE}/mock-bag-2.jpg`],
  },
  {
    id: '195204918476',
    title: 'Gucci Marmont Matelasse Small Shoulder Bag - Black Leather - GG Hardware',
    price: '1489.00',
    condition: 'Pre-owned | Very Good',
    image: `${DEMO_IMAGE_BASE}/mock-bag-2.jpg`,
    category: 'bags',
    seller: { username: 'designer_resale_co', feedbackPercentage: '99.2', feedbackScore: '1567' },
    aspects: { Brand: 'Gucci', Style: 'GG Marmont', Material: 'Leather', Colour: 'Black', Department: 'Women' },
    description:
      'Gucci GG Marmont small shoulder bag in black matelasse leather with antique gold GG hardware. Serial number present. Very good condition, minor wear on base corners. Dust bag included.',
    gallery: [`${DEMO_IMAGE_BASE}/mock-bag-2.jpg`, `${DEMO_IMAGE_BASE}/mock-bag-1.jpg`],
  },
  {
    id: '197530921847',
    title: 'Supreme Box Logo Hooded Sweatshirt FW23 Black - M - Authentic With Receipt',
    price: '248.00',
    condition: 'New without tags',
    image: `${DEMO_IMAGE_BASE}/mock-streetwear-1.jpg`,
    category: 'streetwear',
    seller: { username: 'boxlogolooter', feedbackPercentage: '99.5', feedbackScore: '892' },
    aspects: { Brand: 'Supreme', Size: 'M', Colour: 'Black', Material: 'Cotton', Type: 'Hoodie' },
    description:
      'Supreme box logo hoodie from FW23 in black, size medium. Bought directly from Supreme London with receipt. Worn once, washed once, no fading or cracking on the logo.',
    gallery: [`${DEMO_IMAGE_BASE}/mock-streetwear-1.jpg`, `${DEMO_IMAGE_BASE}/mock-streetwear-2.jpg`],
  },
  {
    id: '196614072539',
    title: 'Stone Island Ghost Piece Overshirt - Vintage - Large - Compass Badge',
    price: '176.50',
    condition: 'Pre-owned | Very Good',
    image: `${DEMO_IMAGE_BASE}/mock-streetwear-2.jpg`,
    category: 'streetwear',
    seller: { username: 'vintage terrace', feedbackPercentage: '98.4', feedbackScore: '3441' },
    aspects: { Brand: 'Stone Island', Size: 'L', Colour: 'Navy', Material: 'Cotton', Type: 'Overshirt' },
    description:
      'Vintage Stone Island Ghost Piece overshirt in navy. Compass rose badge buttoned on sleeve. Certilogo tag present and checks out. Fits a modern large.',
    gallery: [`${DEMO_IMAGE_BASE}/mock-streetwear-2.jpg`, `${DEMO_IMAGE_BASE}/mock-streetwear-1.jpg`],
  },
  {
    id: '198307564121',
    title: 'Rolex Submariner Date 116610LN Stainless Steel Black Dial - 2019 - Box & Papers',
    price: '9450.00',
    condition: 'Pre-owned | Excellent',
    image: `${DEMO_IMAGE_BASE}/mock-watch-1.jpg`,
    category: 'watches',
    seller: { username: 'watchmakers_uk', feedbackPercentage: '100', feedbackScore: '528' },
    aspects: { Brand: 'Rolex', Model: 'Submariner Date', Reference: '116610LN', Colour: 'Black', 'Case Material': 'Stainless Steel' },
    description:
      'Rolex Submariner Date ref 116610LN purchased new in 2019. Full box and papers, warranty card stamped. Serial and model numbers intact. Recently serviced, keeps excellent time.',
    gallery: [`${DEMO_IMAGE_BASE}/mock-watch-1.jpg`, `${DEMO_IMAGE_BASE}/mock-watch-2.jpg`],
  },
  {
    id: '197902134658',
    title: 'Omega Seamaster Diver 300M Co-Axial 41mm - Blue Wave Dial - Full Set',
    price: '3250.00',
    condition: 'Pre-owned | Very Good',
    image: `${DEMO_IMAGE_BASE}/mock-watch-2.jpg`,
    category: 'watches',
    seller: { username: 'precisiontimepieces', feedbackPercentage: '99.8', feedbackScore: '1930' },
    aspects: { Brand: 'Omega', Model: 'Seamaster Diver 300M', 'Case Material': 'Stainless Steel', Colour: 'Blue' },
    description:
      'Omega Seamaster Diver 300M with blue wave dial and ceramic bezel. Co-axial automatic movement. Full set with box, cards and links. Very good condition with light desk-diving marks on the clasp.',
    gallery: [`${DEMO_IMAGE_BASE}/mock-watch-2.jpg`, `${DEMO_IMAGE_BASE}/mock-watch-1.jpg`],
  },
];

const MOCK_CURRENCY = { EBAY_GB: 'GBP', EBAY_US: 'USD' } as const;

function mockSearchResult(query: string, marketplace: 'EBAY_GB' | 'EBAY_US'): EbaySearchResult {
  const q = query.trim().toLowerCase();
  const categoryMap: Record<string, string> = {
    sneaker: 'sneakers',
    trainers: 'sneakers',
    shoe: 'sneakers',
    jordan: 'sneakers',
    bag: 'bags',
    handbag: 'bags',
    tote: 'bags',
    purse: 'bags',
    supreme: 'streetwear',
    hoodie: 'streetwear',
    jacket: 'streetwear',
    streetwear: 'streetwear',
    watch: 'watches',
    rolex: 'watches',
    omega: 'watches',
  };
  let items = MOCK_CATALOG;
  if (q) {
    const words = q.split(/\s+/);
    const matched = items.filter((item) => {
      const haystack = `${item.title} ${item.category} ${Object.values(item.aspects).join(' ')}`.toLowerCase();
      return words.some((w) => {
        const cat = categoryMap[w];
        return haystack.includes(w) || (cat && item.category === cat);
      });
    });
    if (matched.length > 0) items = matched;
  }
  const currency = MOCK_CURRENCY[marketplace];
  return {
    provider: 'demo',
    demo: true,
    results: items.map((item) => {
      const itemWebUrl = `https://www.${marketplace === 'EBAY_GB' ? 'ebay.co.uk' : 'ebay.com'}/itm/${item.id}`;
      return {
        itemId: item.id,
        title: item.title,
        price: { value: marketplace === 'EBAY_US' ? usdPrice(item.price) : item.price, currency },
        condition: item.condition,
        imageUrl: item.image,
        itemWebUrl,
        itemAffiliateWebUrl: epnWrappedUrl(itemWebUrl, marketplace),
        seller: item.seller,
      };
    }),
  };
}

function usdPrice(gbp: string): string {
  return (parseFloat(gbp) * 1.27).toFixed(2);
}

function mockGetItem(itemId: string, marketplace: 'EBAY_GB' | 'EBAY_US'): EbayListing {
  const item =
    MOCK_CATALOG.find((m) => m.id === itemId) ??
    MOCK_CATALOG[0];
  const currency = MOCK_CURRENCY[marketplace];
  const itemWebUrl = `https://www.${marketplace === 'EBAY_GB' ? 'ebay.co.uk' : 'ebay.com'}/itm/${item.id}`;
  return {
    itemId: item.id,
    marketplace,
    title: item.title,
    price: { value: marketplace === 'EBAY_US' ? usdPrice(item.price) : item.price, currency },
    condition: item.condition,
    description: item.description,
    aspects: item.aspects,
    seller: item.seller,
    images: item.gallery,
    itemWebUrl,
    itemAffiliateWebUrl: epnWrappedUrl(itemWebUrl, marketplace),
    provider: 'demo',
    demo: true,
  };
}

// --- Request handling ---

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      action?: string;
      query?: string;
      itemId?: string;
      marketplace?: string;
    };
    const marketplace = marketplaceFor(body.marketplace ?? 'EBAY_GB');

    if (body.action === 'item') {
      const itemId = (body.itemId ?? '').replace(/\D/g, '');
      if (itemId.length !== 12) {
        return new Response(JSON.stringify({ error: 'A valid 12-digit eBay item ID is required.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const clientId = Deno.env.get('EBAY_CLIENT_ID');
      const clientSecret = Deno.env.get('EBAY_CLIENT_SECRET');
      const listing =
        clientId && clientSecret
          ? await ebayGetItem(itemId, marketplace)
          : mockGetItem(itemId, marketplace);
      return new Response(JSON.stringify(listing), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const query = typeof body.query === 'string' ? body.query.trim() : '';
    if (!query) {
      return new Response(JSON.stringify({ error: 'Missing search query.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const clientId = Deno.env.get('EBAY_CLIENT_ID');
    const clientSecret = Deno.env.get('EBAY_CLIENT_SECRET');
    if (clientId && clientSecret) {
      try {
        const result = await ebaySearch(query, marketplace, 12);
        return new Response(JSON.stringify(result), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      } catch {
        // fall through to demo catalog
      }
    }
    return new Response(JSON.stringify(mockSearchResult(query, marketplace)), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : 'eBay search failed.' }),
      { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
