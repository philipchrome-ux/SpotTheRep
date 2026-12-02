const EBAY_OAUTH_URL = 'https://ebay.com';
const EBAY_SEARCH_URL = 'https://ebay.com';
const EBAY_SCOPE = 'https://ebay.com';

type SupportedMarketplace = 'EBAY_GB' | 'EBAY_US' | 'EBAY_DE' | 'EBAY_AU' | 'EBAY_CA';

const MARKETPLACE_CURRENCY: Record<SupportedMarketplace, string> = {
  EBAY_GB: 'GBP',
  EBAY_US: 'USD',
  EBAY_DE: 'EUR',
  EBAY_AU: 'AUD',
  EBAY_CA: 'CAD',
};

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

async function getAppToken(clientId: string, clientSecret: string): Promise<string> {
  const credentials = btoa(`${clientId.trim()}:${clientSecret.trim()}`);
  const res = await fetch(EBAY_OAUTH_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${credentials}`,
    },
    body: `grant_type=client_credentials&scope=${encodeURIComponent(EBAY_SCOPE)}`,
  });
  if (!res.ok) throw new Error(`eBay OAuth failed (${res.status})`);
  const data = await res.json();
  return data.access_token as string;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const marketplace = (body.marketplace || 'EBAY_US') as SupportedMarketplace;
    const currency = MARKETPLACE_CURRENCY[marketplace] || 'USD';
    const query = String(body.query || '').trim();
    const categoryId = body.categoryId && body.categoryId !== 'all' ? String(body.categoryId) : '';

    if (!query && !categoryId) {
      return new Response(
        JSON.stringify({ items: [], total: 0, error: 'Enter a search term or choose a category.' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const clientId = Deno.env.get('EBAY_CLIENT_ID');
    const clientSecret = Deno.env.get('EBAY_CLIENT_SECRET');
    if (!clientId || !clientSecret) {
      return new Response(
        JSON.stringify({
          items: [],
          total: 0,
          error: 'Missing EBAY_CLIENT_ID or EBAY_CLIENT_SECRET in Supabase Edge Function secrets.',
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const token = await getAppToken(clientId, clientSecret);
    const params = new URLSearchParams({
      limit: String(Math.min(50, Math.max(1, Number(body.limit) || 24))),
      offset: String(Math.max(0, Number(body.offset) || 0)),
    });

    if (query) params.set('q', query);
    if (categoryId) params.set('category_ids', categoryId);

    // Sort mapping
    if (body.sort === 'price_asc') params.set('sort', 'price');
    else if (body.sort === 'price_desc') params.set('sort', '-price');
    else if (body.sort === 'newly_listed') params.set('sort', 'newlyListed');
    else if (body.sort === 'ending_soonest') params.set('sort', 'endingSoonest');

    // Dynamic Browse API filters
    const filters: string[] = [];
    if (body.buyingFormat === 'buy_it_now') filters.push('buyingOptions:{FIXED_PRICE}');
    else if (body.buyingFormat === 'auction') filters.push('buyingOptions:{AUCTION}');
    else if (body.buyingFormat === 'best_offer') filters.push('buyingOptions:{BEST_OFFER}');

    if (body.condition === 'new') filters.push('conditions:{NEW}');
    else if (body.condition === 'open_box') filters.push('conditions:{OPEN_BOX}');
    else if (body.condition === 'used') filters.push('conditions:{USED}');
    else if (body.condition === 'parts') filters.push('conditions:{FOR_PARTS_OR_NOT_WORKING}');

    if (body.minPrice || body.maxPrice) {
      const min = body.minPrice ? Number(body.minPrice) : '';
      const max = body.maxPrice ? Number(body.maxPrice) : '';
      filters.push(`price:[${min}..${max}]`);
      filters.push(`priceCurrency:${currency}`);
    }

    if (body.freePostageOnly) filters.push('maxDeliveryCost:0');
    if (body.returnsOnly) filters.push('returnsAccepted:true');
    if (body.deliveryPostalCode) {
      filters.push(`deliveryPostalCode:${String(body.deliveryPostalCode).replace(/\s+/g, '')}`);
    }

    if (filters.length > 0) {
      params.set('filter', filters.join(','));
    }

    const res = await fetch(`${EBAY_SEARCH_URL}?${params.toString()}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        'X-EBAY-C-MARKETPLACE-ID': marketplace,
      },
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`eBay Browse API error (${res.status}): ${errText.slice(0, 140)}`);
    }

    const data = await res.json();
    const summaries = Array.isArray(data.itemSummaries) ? data.itemSummaries : [];

    const items = summaries.map((item: any) => {
      const shippingOption = Array.isArray(item.shippingOptions) ? item.shippingOptions[0] : null;
      const shippingCost = Number(shippingOption?.shippingCost?.value ?? 0);
      const buyingOptions: string[] = Array.isArray(item.buyingOptions) ? item.buyingOptions : [];

      return {
        id: item.itemId,
        title: item.title,
        categoryId: item.categories?.[0]?.categoryId,
        categoryName: item.categories?.[0]?.categoryName || 'General',
        condition: item.condition || 'Pre-owned',
        priceLocal: Number(item.price?.value ?? 0),
        currency: item.price?.currency || currency,
        postageLocal: shippingCost,
        freePostage: shippingCost === 0,
        authenticityGuarantee: Boolean(item.qualifiedPrograms?.includes('AUTHENTICITY_GUARANTEE')),
        returnsAccepted: Boolean(item.returnTerms?.returnsAccepted),
        buyingFormat: buyingOptions.includes('AUCTION')
          ? 'Auction'
          : buyingOptions.includes('BEST_OFFER')
          ? 'Best Offer'
          : 'Buy It Now',
        bidsCount: item.bidCount ?? 0,
        timeLeft: item.itemEndDate || undefined,
        watchersCount: item.watchCount ?? undefined,
        imageUrl: item.image?.imageUrl || '',
        itemUrl: item.itemAffiliateWebUrl || item.itemWebUrl || '',
        location: [item.itemLocation?.city, item.itemLocation?.country].filter(Boolean).join(', '),
        sellerUsername: item.seller?.username || 'ebay_seller',
        sellerFeedbackPct: Number(item.seller?.feedbackPercentage ?? 99),
        sellerFeedbackScore: Number(item.seller?.feedbackScore ?? 0),
      };
    });

    return new Response(
      JSON.stringify({ items, total: data.total ?? items.length, marketplace, currency }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        items: [],
        total: 0,
        error: err instanceof Error ? err.message : 'Failed to query eBay.',
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
