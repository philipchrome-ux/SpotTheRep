// eBay search: official Browse API when EBAY_CLIENT_ID is set, otherwise a
// realistic multi-region catalog fallback so the grid works immediately.
const EBAY_OAUTH_URL = 'https://api.ebay.com/identity/v1/oauth2/token';
const EBAY_SEARCH_URL = 'https://api.ebay.com/buy/browse/v1/item_summary/search';
const EBAY_SCOPE = 'https://api.ebay.com/oauth/api_scope';

const DEMO_IMAGE_BASE =
  'https://nnsmhenyupwvntmppgbz.supabase.co/storage/v1/object/public/scan-screenshots';

type SupportedMarketplace = 'EBAY_GB' | 'EBAY_US' | 'EBAY_DE' | 'EBAY_AU' | 'EBAY_CA';
type SupportedCurrency = 'GBP' | 'USD' | 'EUR' | 'AUD' | 'CAD';

interface RegionMeta {
  marketplace: SupportedMarketplace;
  currency: SupportedCurrency;
  domain: string;
  mkrid: string;
  siteid: string;
  rateFromGBP: number;
}

const REGION_CONFIG: Record<SupportedMarketplace, RegionMeta> = {
  EBAY_GB: {
    marketplace: 'EBAY_GB',
    currency: 'GBP',
    domain: 'www.ebay.co.uk',
    mkrid: '710-53481-19255-0',
    siteid: '3',
    rateFromGBP: 1.0,
  },
  EBAY_US: {
    marketplace: 'EBAY_US',
    currency: 'USD',
    domain: 'www.ebay.com',
    mkrid: '711-53200-19255-0',
    siteid: '0',
    rateFromGBP: 1.29,
  },
  EBAY_DE: {
    marketplace: 'EBAY_DE',
    currency: 'EUR',
    domain: 'www.ebay.de',
    mkrid: '707-53477-19255-0',
    siteid: '77',
    rateFromGBP: 1.18,
  },
  EBAY_AU: {
    marketplace: 'EBAY_AU',
    currency: 'AUD',
    domain: 'www.ebay.com.au',
    mkrid: '705-53470-19255-0',
    siteid: '15',
    rateFromGBP: 1.96,
  },
  EBAY_CA: {
    marketplace: 'EBAY_CA',
    currency: 'CAD',
    domain: 'www.ebay.ca',
    mkrid: '706-53473-19255-0',
    siteid: '2',
    rateFromGBP: 1.78,
  },
};

function marketplaceFor(raw: string): SupportedMarketplace {
  const upper = (raw || '').toUpperCase().trim();
  if (upper.includes('US')) return 'EBAY_US';
  if (upper.includes('DE') || upper.includes('EU') || upper.includes('FR') || upper.includes('IT') || upper.includes('ES')) {
    return 'EBAY_DE';
  }
  if (upper.includes('AU')) return 'EBAY_AU';
  if (upper.includes('CA')) return 'EBAY_CA';
  return 'EBAY_GB';
}

function enduserCtxHeader(): string | null {
  const campaignId = Deno.env.get('EBAY_EPN_CAMPAIGN_ID');
  if (!campaignId) return null;
  const customId = Deno.env.get('EBAY_EPN_CUSTOM_ID') ?? 'spottherep';
  return `affiliateCampaignId=${campaignId},affiliateReferenceId=${customId}`;
}

function epnWrappedUrl(baseUrl: string, marketplace: SupportedMarketplace): string | null {
  const campaignId = Deno.env.get('EBAY_EPN_CAMPAIGN_ID');
  if (!campaignId) return null;
  const customId = Deno.env.get('EBAY_EPN_CUSTOM_ID') ?? 'spottherep';
  const meta = REGION_CONFIG[marketplace];
  const params = new URLSearchParams({
    mkcid: '1',
    mkrid: meta.mkrid,
    siteid: meta.siteid,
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
  marketplace: SupportedMarketplace
): string {
  if (apiUrl) return apiUrl;
  return epnWrappedUrl(fallbackUrl, marketplace) || fallbackUrl;
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

async function getAccessToken(clientId: string, clientSecret: string): Promise<string> {
  const credentials = btoa(`${clientId.trim()}:${clientSecret.trim()}`);
  const response = await fetch(EBAY_OAUTH_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${credentials}`,
    },
    body: `grant_type=client_credentials&scope=${encodeURIComponent(EBAY_SCOPE)}`,
  });
  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    throw new Error(`eBay OAuth failed (${response.status}): ${errBody.slice(0, 120)}`);
  }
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

async function ebaySearch(
  query: string,
  marketplace: SupportedMarketplace,
  limit: number,
  sort?: string,
  condition?: string
) {
  const clientId = Deno.env.get('EBAY_CLIENT_ID')!;
  const clientSecret = Deno.env.get('EBAY_CLIENT_SECRET')!;
  const token = await getAccessToken(clientId, clientSecret);
  const meta = REGION_CONFIG[marketplace];

  const params = new URLSearchParams({
    q: query,
    limit: String(Math.min(20, Math.max(1, limit || 12))),
  });

  if (sort === 'price' || sort === '-price' || sort === 'newlyListed') {
    params.set('sort', sort);
  }
  if (condition === 'NEW') {
    params.set('filter', 'conditions:{NEW}');
  } else if (condition === 'USED') {
    params.set('filter', 'conditions:{USED}');
  }

  const response = await fetch(`${EBAY_SEARCH_URL}?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'X-EBAY-C-MARKETPLACE-ID': marketplace,
      ...(enduserCtxHeader() ? { 'X-EBAY-C-ENDUSERCTX': enduserCtxHeader()! } : {}),
    },
  });

  if (!response.ok) {
    throw new Error(`eBay Browse search failed (${response.status}).`);
  }

  const data = (await response.json()) as { itemSummaries?: BrowseSummary[] };
  const summaries = data.itemSummaries ?? [];

  const items = summaries.map((item) => {
    const itemWebUrl =
      item.itemWebUrl ??
      `https://${meta.domain}/sch/i.html?_nkw=${encodeURIComponent(item.title ?? query)}`;
    const finalUrl = affiliateOrWrapped(item.itemAffiliateWebUrl, itemWebUrl, marketplace);
    return {
      id: item.itemId ?? '',
      itemId: item.itemId ?? '',
      title: item.title ?? '',
      price: item.price?.value ? Number(item.price.value) : 0,
      currency: item.price?.currency ?? meta.currency,
      marketplace,
      condition: item.condition ?? 'Pre-owned',
      image: item.image?.imageUrl ?? null,
      imageUrl: item.image?.imageUrl ?? null,
      url: finalUrl,
      itemWebUrl: finalUrl,
      seller: item.seller ?? null,
    };
  });

  return {
    provider: 'ebay',
    demo: false,
    marketplace,
    currency: meta.currency,
    items,
    results: items.map((i) => ({
      itemId: i.itemId,
      title: i.title,
      price: { value: i.price.toFixed(2), currency: i.currency },
      condition: i.condition,
      imageUrl: i.imageUrl,
      itemWebUrl: i.itemWebUrl,
      itemAffiliateWebUrl: i.itemWebUrl,
      seller: i.seller,
    })),
  };
}

interface MockItem {
  id: string;
  title: string;
  priceGBP: number;
  condition: string;
  image: string;
  category: string;
  seller: { username: string; feedbackPercentage: string; feedbackScore: string };
}

const MOCK_CATALOG: MockItem[] = [
  {
    id: '195612384702',
    title: 'Nike Air Jordan 1 Retro High OG - Chicago Red/White - UK 9 / US 10 - Deadstock',
    priceGBP: 325.0,
    condition: 'New with box',
    image: `${DEMO_IMAGE_BASE}/mock-sneaker-1.jpg`,
    category: 'sneakers',
    seller: { username: 'kickscollector_uk', feedbackPercentage: '99.7', feedbackScore: '2418' },
  },
  {
    id: '196724519038',
    title: 'Nike Dunk Low Retro Panda Black White - UK 8.5 / US 9.5 - Brand New In Box',
    priceGBP: 105.0,
    condition: 'New with box',
    image: `${DEMO_IMAGE_BASE}/mock-sneaker-2.jpg`,
    category: 'sneakers',
    seller: { username: 'sneakerroom_gb', feedbackPercentage: '98.9', feedbackScore: '10233' },
  },
  {
    id: '194831256704',
    title: 'Louis Vuitton Neverfull MM Monogram Canvas Tote - Excellent + Dust Bag',
    priceGBP: 1145.0,
    condition: 'Pre-owned | Excellent',
    image: `${DEMO_IMAGE_BASE}/mock-bag-1.jpg`,
    category: 'bags',
    seller: { username: 'luxuryauthentic_ldn', feedbackPercentage: '99.9', feedbackScore: '3871' },
  },
  {
    id: '195204918476',
    title: 'Prada Re-Edition 2005 Re-Nylon Shoulder Bag - Black - Authenticity Card',
    priceGBP: 980.0,
    condition: 'Pre-owned | Very Good',
    image: `${DEMO_IMAGE_BASE}/mock-bag-2.jpg`,
    category: 'bags',
    seller: { username: 'designer_resale_co', feedbackPercentage: '99.2', feedbackScore: '1567' },
  },
  {
    id: '197530921847',
    title: 'Supreme Box Logo Hooded Sweatshirt FW23 Black - Size M - With Receipt',
    priceGBP: 248.0,
    condition: 'New without tags',
    image: `${DEMO_IMAGE_BASE}/mock-streetwear-1.jpg`,
    category: 'streetwear',
    seller: { username: 'boxlogolooter', feedbackPercentage: '99.5', feedbackScore: '892' },
  },
  {
    id: '196614072539',
    title: 'Stone Island Ghost Piece Overshirt - Navy - Large - Compass Badge CLG',
    priceGBP: 176.5,
    condition: 'Pre-owned | Very Good',
    image: `${DEMO_IMAGE_BASE}/mock-streetwear-2.jpg`,
    category: 'streetwear',
    seller: { username: 'vintageterrace_uk', feedbackPercentage: '98.4', feedbackScore: '3441' },
  },
  {
    id: '198307564121',
    title: 'Rolex Submariner Date 116610LN Stainless Steel Black Dial - Box & Papers',
    priceGBP: 9450.0,
    condition: 'Pre-owned | Excellent',
    image: `${DEMO_IMAGE_BASE}/mock-watch-1.jpg`,
    category: 'watches',
    seller: { username: 'watchmakers_uk', feedbackPercentage: '100', feedbackScore: '528' },
  },
  {
    id: '197902134658',
    title: 'Omega Seamaster Diver 300M Co-Axial 41mm - Blue Wave Dial - Full Set',
    priceGBP: 3250.0,
    condition: 'Pre-owned | Very Good',
    image: `${DEMO_IMAGE_BASE}/mock-watch-2.jpg`,
    category: 'watches',
    seller: { username: 'precisiontimepieces', feedbackPercentage: '99.8', feedbackScore: '1930' },
  },
];

function mockSearchResult(
  query: string,
  marketplace: SupportedMarketplace,
  sort?: string,
  condition?: string,
  warningNote?: string
) {
  const meta = REGION_CONFIG[marketplace];
  const q = query.trim().toLowerCase();
  let list = [...MOCK_CATALOG];

  if (condition === 'NEW') {
    list = list.filter((i) => i.condition.toLowerCase().includes('new'));
  } else if (condition === 'USED') {
    list = list.filter((i) => i.condition.toLowerCase().includes('pre-owned'));
  }

  if (q) {
    const words = q.split(/\s+/);
    const matched = list.filter((item) => {
      const hay = `${item.title} ${item.category}`.toLowerCase();
      return words.some((w) => hay.includes(w));
    });
    if (matched.length > 0) list = matched;
  }

  if (sort === 'price') {
    list.sort((a, b) => a.priceGBP - b.priceGBP);
  } else if (sort === '-price') {
    list.sort((a, b) => b.priceGBP - a.priceGBP);
  }

  const items = list.map((item) => {
    const convertedPrice = Math.round(item.priceGBP * meta.rateFromGBP * 100) / 100;
    const baseUrl = `https://${meta.domain}/itm/${item.id}`;
    const url = affiliateOrWrapped(null, baseUrl, marketplace);
    return {
      id: item.id,
      itemId: item.id,
      title: item.title,
      price: convertedPrice,
      currency: meta.currency,
      marketplace,
      condition: item.condition,
      image: item.image,
      imageUrl: item.image,
      url,
      itemWebUrl: url,
      seller: item.seller,
    };
  });

  return {
    provider: 'demo',
    demo: true,
    marketplace,
    currency: meta.currency,
    warning: warningNote || null,
    items,
    results: items.map((i) => ({
      itemId: i.itemId,
      title: i.title,
      price: { value: i.price.toFixed(2), currency: i.currency },
      condition: i.condition,
      imageUrl: i.imageUrl,
      itemWebUrl: i.itemWebUrl,
      itemAffiliateWebUrl: i.itemWebUrl,
      seller: i.seller,
    })),
  };
}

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
      limit?: number;
      sort?: string;
      condition?: string;
    };

    const marketplace = marketplaceFor(body.marketplace ?? 'EBAY_GB');
    const query = typeof body.query === 'string' ? body.query.trim() : '';

    if (!query) {
      return new Response(
        JSON.stringify({
          items: [],
          results: [],
          marketplace,
          currency: REGION_CONFIG[marketplace].currency,
          error: 'Missing search query.',
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const clientId = Deno.env.get('EBAY_CLIENT_ID');
    const clientSecret = Deno.env.get('EBAY_CLIENT_SECRET');

    if (clientId && clientSecret) {
      try {
        const result = await ebaySearch(
          query,
          marketplace,
          body.limit ?? 12,
          body.sort,
          body.condition
        );
        return new Response(JSON.stringify(result), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'eBay API error';
        return new Response(
          JSON.stringify(mockSearchResult(query, marketplace, body.sort, body.condition, msg)),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    return new Response(
      JSON.stringify(mockSearchResult(query, marketplace, body.sort, body.condition)),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (e) {
    return new Response(
      JSON.stringify({
        items: [],
        results: [],
        error: e instanceof Error ? e.message : 'eBay search failed.',
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
