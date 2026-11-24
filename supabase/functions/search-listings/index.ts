// Unified multi-marketplace search endpoint.
// - eBay: official Browse API when EBAY_CLIENT_ID/SECRET are set, else demo catalog.
// - Other platforms: demo catalog entries (live connectors activate when
//   RAPIDAPI_KEY / APIFY_TOKEN secrets are configured).
// - action:'item' resolves a saved result to full gallery data for scanning.
const EBAY_OAUTH_URL = 'https://api.ebay.com/identity/v1/oauth2/token';
const EBAY_SEARCH_URL = 'https://api.ebay.com/buy/browse/v1/item_summary/search';
const EBAY_ITEM_URL = 'https://api.ebay.com/buy/browse/v1/item/';
const EBAY_SCOPE = 'https://api.ebay.com/oauth/api_scope';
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

function marketplaceFor(raw: string): 'EBAY_GB' | 'EBAY_US' {
  return /GB/i.test(raw) ? 'EBAY_GB' : 'EBAY_US';
}

// --- Demo catalog (shared across platforms; platform field set per result) ---

interface DemoItem {
  id: string;
  title: string;
  price: string;
  condition: string;
  image: string;
  category: string;
  platforms: string[];
  seller: { username: string; feedbackPercentage: string; feedbackScore: string };
  aspects: Record<string, string>;
  description: string;
  gallery: string[];
}

const CATALOG: DemoItem[] = [
  {
    id: 'demo-jordan-1',
    title: 'Nike Air Jordan 1 Retro High OG - Chicago Red/White - UK 9 - Deadstock',
    price: '325.00',
    condition: 'New with box',
    image: `${DEMO_IMAGE_BASE}/mock-sneaker-1.jpg`,
    category: 'sneakers',
    platforms: ['ebay', 'stockx', 'grailed', 'depop'],
    seller: { username: 'kickscollector_uk', feedbackPercentage: '99.7', feedbackScore: '2418' },
    aspects: { Brand: 'Nike', Style: 'Air Jordan 1', Size: 'UK 9', Colour: 'Red/White' },
    description:
      'Deadstock pair of Air Jordan 1 Retro High OG in the classic Chicago colourway. Box and extra laces included. Size UK 9 / US 10. Stored in a smoke-free collection.',
    gallery: [`${DEMO_IMAGE_BASE}/mock-sneaker-1.jpg`, `${DEMO_IMAGE_BASE}/mock-sneaker-2.jpg`],
  },
  {
    id: 'demo-samba-og',
    title: 'Adidas Samba OG Gum Sole White/Black - UK 8 - Brand New In Box',
    price: '94.99',
    condition: 'New with box',
    image: `${DEMO_IMAGE_BASE}/mock-sneaker-2.jpg`,
    category: 'sneakers',
    platforms: ['ebay', 'vinted', 'depop'],
    seller: { username: 'sneakerroom_gb', feedbackPercentage: '98.9', feedbackScore: '10233' },
    aspects: { Brand: 'adidas', Style: 'Samba OG', Size: 'UK 8', Colour: 'White/Black' },
    description:
      'Brand new Adidas Samba OG with gum sole. White leather upper with black stripes. UK size 8. Box included, never worn.',
    gallery: [`${DEMO_IMAGE_BASE}/mock-sneaker-2.jpg`, `${DEMO_IMAGE_BASE}/mock-sneaker-1.jpg`],
  },
  {
    id: 'demo-lv-neverfull',
    title: 'Louis Vuitton Neverfull MM Monogram Canvas Tote - Excellent Condition + Dust Bag',
    price: '1145.00',
    condition: 'Pre-owned | Excellent',
    image: `${DEMO_IMAGE_BASE}/mock-bag-1.jpg`,
    category: 'bags',
    platforms: ['ebay', 'vestiaire', 'vinted'],
    seller: { username: 'luxuryauthentic_ldn', feedbackPercentage: '99.9', feedbackScore: '3871' },
    aspects: { Brand: 'Louis Vuitton', Style: 'Neverfull MM', Material: 'Monogram Canvas', Colour: 'Brown' },
    description:
      'Authentic Louis Vuitton Neverfull MM in monogram canvas. Date code verified. Excellent pre-owned condition with light patina on vachetta leather. Comes with original dust bag.',
    gallery: [`${DEMO_IMAGE_BASE}/mock-bag-1.jpg`, `${DEMO_IMAGE_BASE}/mock-bag-2.jpg`],
  },
  {
    id: 'demo-gucci-marmont',
    title: 'Gucci Marmont Matelasse Small Shoulder Bag - Black Leather - GG Hardware',
    price: '1489.00',
    condition: 'Pre-owned | Very Good',
    image: `${DEMO_IMAGE_BASE}/mock-bag-2.jpg`,
    category: 'bags',
    platforms: ['ebay', 'vestiaire'],
    seller: { username: 'designer_resale_co', feedbackPercentage: '99.2', feedbackScore: '1567' },
    aspects: { Brand: 'Gucci', Style: 'GG Marmont', Material: 'Leather', Colour: 'Black' },
    description:
      'Gucci GG Marmont small shoulder bag in black matelasse leather with antique gold GG hardware. Serial number present. Very good condition. Dust bag included.',
    gallery: [`${DEMO_IMAGE_BASE}/mock-bag-2.jpg`, `${DEMO_IMAGE_BASE}/mock-bag-1.jpg`],
  },
  {
    id: 'demo-supreme-hoodie',
    title: 'Supreme Box Logo Hooded Sweatshirt FW23 Black - M - Authentic With Receipt',
    price: '248.00',
    condition: 'New without tags',
    image: `${DEMO_IMAGE_BASE}/mock-streetwear-1.jpg`,
    category: 'streetwear',
    platforms: ['ebay', 'grailed', 'depop', 'vinted'],
    seller: { username: 'boxlogolooter', feedbackPercentage: '99.5', feedbackScore: '892' },
    aspects: { Brand: 'Supreme', Size: 'M', Colour: 'Black', Material: 'Cotton' },
    description:
      'Supreme box logo hoodie from FW23 in black, size medium. Bought directly from Supreme London with receipt. No fading or cracking on the logo.',
    gallery: [`${DEMO_IMAGE_BASE}/mock-streetwear-1.jpg`, `${DEMO_IMAGE_BASE}/mock-streetwear-2.jpg`],
  },
  {
    id: 'demo-stone-island',
    title: 'Stone Island Ghost Piece Overshirt - Vintage - Large - Compass Badge',
    price: '176.50',
    condition: 'Pre-owned | Very Good',
    image: `${DEMO_IMAGE_BASE}/mock-streetwear-2.jpg`,
    category: 'streetwear',
    platforms: ['ebay', 'vinted', 'grailed', 'depop'],
    seller: { username: 'vintage_terrace', feedbackPercentage: '98.4', feedbackScore: '3441' },
    aspects: { Brand: 'Stone Island', Size: 'L', Colour: 'Navy', Material: 'Cotton' },
    description:
      'Vintage Stone Island Ghost Piece overshirt in navy. Compass rose badge buttoned on sleeve. Certilogo tag present and checks out. Fits a modern large.',
    gallery: [`${DEMO_IMAGE_BASE}/mock-streetwear-2.jpg`, `${DEMO_IMAGE_BASE}/mock-streetwear-1.jpg`],
  },
  {
    id: 'demo-rolex-sub',
    title: 'Rolex Submariner Date 116610LN Stainless Steel Black Dial - 2019 - Box & Papers',
    price: '9450.00',
    condition: 'Pre-owned | Excellent',
    image: `${DEMO_IMAGE_BASE}/mock-watch-1.jpg`,
    category: 'watches',
    platforms: ['ebay', 'chrono24', 'auction'],
    seller: { username: 'watchmakers_uk', feedbackPercentage: '100', feedbackScore: '528' },
    aspects: { Brand: 'Rolex', Model: 'Submariner Date', Reference: '116610LN', 'Case Material': 'Stainless Steel' },
    description:
      'Rolex Submariner Date ref 116610LN purchased new in 2019. Full box and papers, warranty card stamped. Serial and model numbers intact. Recently serviced.',
    gallery: [`${DEMO_IMAGE_BASE}/mock-watch-1.jpg`, `${DEMO_IMAGE_BASE}/mock-watch-2.jpg`],
  },
  {
    id: 'demo-omega-seamaster',
    title: 'Omega Seamaster Diver 300M Co-Axial 41mm - Blue Wave Dial - Full Set',
    price: '3250.00',
    condition: 'Pre-owned | Very Good',
    image: `${DEMO_IMAGE_BASE}/mock-watch-2.jpg`,
    category: 'watches',
    platforms: ['ebay', 'chrono24', 'auction'],
    seller: { username: 'precisiontimepieces', feedbackPercentage: '99.8', feedbackScore: '1930' },
    aspects: { Brand: 'Omega', Model: 'Seamaster Diver 300M', 'Case Material': 'Stainless Steel' },
    description:
      'Omega Seamaster Diver 300M with blue wave dial and ceramic bezel. Co-axial automatic movement. Full set with box, cards and links.',
    gallery: [`${DEMO_IMAGE_BASE}/mock-watch-2.jpg`, `${DEMO_IMAGE_BASE}/mock-watch-1.jpg`],
  },
];

const QUICK_SEARCH_CARDS = (query: string) => {
  const q = encodeURIComponent(query);
  return [
    { platform: 'vinted', label: 'Vinted UK', url: `https://www.vinted.co.uk/catalog?search_text=${q}` },
    { platform: 'depop', label: 'Depop', url: `https://www.depop.com/search/?q=${q}` },
    { platform: 'vestiaire', label: 'Vestiaire Collective', url: `https://www.vestiairecollective.com/search/?q=${q}` },
    { platform: 'chrono24', label: 'Chrono24', url: `https://www.chrono24.com/search/index.htm?dosearch=true&query=${q}` },
    { platform: 'auction', label: 'The Saleroom', url: `https://www.thesaleroom.com/en-gb/auctions?search=${q}` },
    { platform: 'auction', label: 'LiveAuctioneers', url: `https://www.liveauctioneers.com/all/?q=${q}` },
  ];
};

const PLATFORM_SEARCH_URL: Record<string, (q: string) => string> = {
  vinted: (q) => `https://www.vinted.co.uk/catalog?search_text=${encodeURIComponent(q)}`,
  depop: (q) => `https://www.depop.com/search/?q=${encodeURIComponent(q)}`,
  vestiaire: (q) => `https://www.vestiairecollective.com/search/?q=${encodeURIComponent(q)}`,
  stockx: (q) => `https://stockx.com/search?s=${encodeURIComponent(q)}`,
  grailed: (q) => `https://www.grailed.com/search?q=${encodeURIComponent(q)}`,
  chrono24: (q) => `https://www.chrono24.com/search/index.htm?dosearch=true&query=${encodeURIComponent(q)}`,
  auction: (q) => `https://www.liveauctioneers.com/all/?q=${encodeURIComponent(q)}`,
};

function usdPrice(gbp: string): string {
  return (parseFloat(gbp) * 1.27).toFixed(2);
}

function demoResult(item: DemoItem, platform: string, marketplace: 'EBAY_GB' | 'EBAY_US') {
  const currency = marketplace === 'EBAY_GB' ? 'GBP' : 'USD';
  const value = marketplace === 'EBAY_US' ? usdPrice(item.price) : item.price;
  const itemWebUrl =
    platform === 'ebay'
      ? `https://www.${marketplace === 'EBAY_GB' ? 'ebay.co.uk' : 'ebay.com'}/itm/${item.id}`
      : (PLATFORM_SEARCH_URL[platform] ?? (() => item.image))(item.title);
  return {
    itemId: item.id,
    platform,
    title: item.title,
    price: { value, currency },
    condition: item.condition,
    imageUrl: item.image,
    itemWebUrl,
    itemAffiliateWebUrl:
      platform === 'ebay' ? epnWrappedUrl(itemWebUrl, marketplace) : null,
    seller: item.seller,
  };
}

function demoSearch(query: string, platform: string, marketplace: 'EBAY_GB' | 'EBAY_US') {
  const q = query.trim().toLowerCase();
  const categoryMap: Record<string, string> = {
    sneaker: 'sneakers', trainers: 'sneakers', shoe: 'sneakers', jordan: 'sneakers',
    bag: 'bags', handbag: 'bags', tote: 'bags', purse: 'bags',
    supreme: 'streetwear', hoodie: 'streetwear', jacket: 'streetwear', streetwear: 'streetwear',
    watch: 'watches', rolex: 'watches', omega: 'watches',
  };
  let items = CATALOG.filter((i) => i.platforms.includes(platform));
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
  return {
    provider: 'demo' as const,
    demo: true,
    results: items.map((item) => demoResult(item, platform, marketplace)),
  };
}

function demoGetItem(itemId: string, platform: string, marketplace: 'EBAY_GB' | 'EBAY_US') {
  const item = CATALOG.find((m) => m.id === itemId) ?? CATALOG[0];
  const currency = marketplace === 'EBAY_GB' ? 'GBP' : 'USD';
  const platformResolved = item.platforms.includes(platform) ? platform : item.platforms[0];
  const itemWebUrl =
    platformResolved === 'ebay'
      ? `https://www.${marketplace === 'EBAY_GB' ? 'ebay.co.uk' : 'ebay.com'}/itm/${item.id}`
      : (PLATFORM_SEARCH_URL[platformResolved] ?? ((q: string) => q))(item.title);
  return {
    itemId: item.id,
    platform: platformResolved,
    marketplace,
    title: item.title,
    price: { value: marketplace === 'EBAY_US' ? usdPrice(item.price) : item.price, currency },
    condition: item.condition,
    description: item.description,
    aspects: item.aspects,
    seller: item.seller,
    images: item.gallery,
    itemWebUrl,
    itemAffiliateWebUrl:
      platformResolved === 'ebay' ? epnWrappedUrl(itemWebUrl, marketplace) : null,
    provider: 'demo' as const,
    demo: true,
  };
}

// --- Official eBay Browse API ---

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

async function ebaySearchLive(
  query: string,
  marketplace: 'EBAY_GB' | 'EBAY_US',
  limit: number
) {
  const clientId = Deno.env.get('EBAY_CLIENT_ID')!;
  const clientSecret = Deno.env.get('EBAY_CLIENT_SECRET')!;
  const token = await getAccessToken(clientId, clientSecret);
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
    provider: 'ebay' as const,
    results: (data.itemSummaries ?? []).map((item) => ({
      itemId: item.itemId ?? '',
      platform: 'ebay',
      title: item.title ?? '',
      price: item.price?.value
        ? { value: item.price.value, currency: item.price.currency ?? 'GBP' }
        : null,
      condition: item.condition ?? null,
      imageUrl: item.image?.imageUrl ?? null,
      itemWebUrl: item.itemWebUrl ?? null,
      itemAffiliateWebUrl: affiliateOrWrapped(
        item.itemAffiliateWebUrl,
        item.itemWebUrl ?? '',
        marketplace
      ),
      seller: item.seller
        ? {
            username: item.seller.username ?? '',
            feedbackPercentage: item.seller.feedbackPercentage ?? '',
            feedbackScore: item.seller.feedbackScore ?? '',
          }
        : null,
    })),
  };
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

async function ebayGetItemLive(itemId: string, marketplace: 'EBAY_GB' | 'EBAY_US') {
  const clientId = Deno.env.get('EBAY_CLIENT_ID')!;
  const clientSecret = Deno.env.get('EBAY_CLIENT_SECRET')!;
  const token = await getAccessToken(clientId, clientSecret);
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
    const dataUrl = await downloadImage(url);
    if (dataUrl) images.push(dataUrl);
  }
  const aspects: Record<string, string> = {};
  for (const a of item.localizedAspects ?? []) {
    if (a.name && a.value) aspects[a.name] = a.value;
  }
  return {
    itemId,
    platform: 'ebay',
    marketplace,
    title: item.title ?? '',
    price: item.price?.value
      ? { value: item.price.value, currency: item.price.currency ?? 'GBP' }
      : null,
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
    provider: 'ebay' as const,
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
      platform?: string;
      marketplace?: string;
    };
    const platform = body.platform ?? 'all';
    const marketplace = marketplaceFor(body.marketplace ?? 'EBAY_GB');

    if (body.action === 'item') {
      const itemId = (body.itemId ?? '').trim();
      if (!itemId) {
        return new Response(JSON.stringify({ error: 'Missing item ID.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const resolvedPlatform = platform === 'all' ? 'ebay' : platform;
      const clientId = Deno.env.get('EBAY_CLIENT_ID');
      const clientSecret = Deno.env.get('EBAY_CLIENT_SECRET');
      if (resolvedPlatform === 'ebay' && clientId && clientSecret) {
        try {
          const listing = await ebayGetItemLive(itemId, marketplace);
          return new Response(JSON.stringify(listing), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        } catch {
          // fall through to demo
        }
      }
      return new Response(JSON.stringify(demoGetItem(itemId, resolvedPlatform, marketplace)), {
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

    const wantsEbay = platform === 'all' || platform === 'ebay';
    const clientId = Deno.env.get('EBAY_CLIENT_ID');
    const clientSecret = Deno.env.get('EBAY_CLIENT_SECRET');
    if (wantsEbay && clientId && clientSecret) {
      try {
        const result = await ebaySearchLive(query, marketplace, 12);
        return new Response(
          JSON.stringify({ ...result, quickSearchCards: QUICK_SEARCH_CARDS(query) }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      } catch {
        // fall through to demo catalog
      }
    }

    const resolvedPlatform = wantsEbay ? 'ebay' : platform;
    return new Response(
      JSON.stringify({
        ...demoSearch(query, resolvedPlatform, marketplace),
        quickSearchCards: QUICK_SEARCH_CARDS(query),
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (e) {
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : 'Search failed.' }),
      { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
