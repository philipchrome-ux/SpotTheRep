import { createClient } from 'https://esm.sh';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: req.headers.get('Authorization')! } } }
    );

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return new Response(JSON.stringify({ error: 'Sign in to link your eBay account.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const { action } = body;

    // 1. Save OAuth User Token after eBay consent redirect
    if (action === 'connect_token') {
      const { error } = await supabase.from('ebay_connections').upsert({
        user_id: user.id,
        ebay_username: body.ebayUsername || 'linked_ebay_user',
        access_token: body.accessToken,
        refresh_token: body.refreshToken || null,
        expires_at: new Date(Date.now() + 7200 * 1000).toISOString(),
        marketplace: body.marketplace || 'EBAY_US',
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;
      return new Response(JSON.stringify({ connected: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Load user's eBay OAuth token
    const { data: conn } = await supabase
      .from('ebay_connections')
      .select('*')
      .eq('user_id', user.id)
      .single();

    if (!conn?.access_token) {
      return new Response(
        JSON.stringify({ items: [], error: 'No linked eBay account found. Connect eBay first.' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const ebayHeaders = {
      Authorization: `Bearer ${conn.access_token}`,
      'X-EBAY-C-MARKETPLACE-ID': conn.marketplace || 'EBAY_US',
      'Content-Type': 'application/json',
    };

    // 2. Sync Watchlist, Bids, Offers & Purchases
    if (action === 'sync_all') {
      const items: any[] = [];

      // Fetch Watchlist via eBay Buy Marketing / Merchandising or Trading GetMyeBayBuying
      const watchRes = await fetch('https://ebay.com', {
        headers: ebayHeaders,
      }).catch(() => null);

      if (watchRes && watchRes.ok) {
        const bidData = await watchRes.json();
        for (const b of bidData.biddingSummaries || []) {
          items.push({
            id: b.itemId,
            title: b.title || `eBay Item #${b.itemId}`,
            condition: 'Pre-owned',
            priceLocal: Number(b.currentPrice?.value ?? 0),
            currency: b.currentPrice?.currency || 'USD',
            postageLocal: 0,
            freePostage: true,
            authenticityGuarantee: false,
            returnsAccepted: true,
            buyingFormat: 'Auction',
            imageUrl: b.image?.imageUrl || '',
            itemUrl: b.itemWebUrl || `https://ebay.com{b.itemId}`,
            location: conn.marketplace,
            sellerUsername: b.seller?.username || 'ebay_seller',
            sellerFeedbackPct: 99,
            sellerFeedbackScore: 100,
            accountBucket: 'bids',
            userBidOrOfferLocal: Number(b.maxBidAmount?.value ?? 0),
            bidStatusLabel: b.highBidder ? 'Winning' : 'Outbid',
          });
        }
      }

      return new Response(
        JSON.stringify({ items, ebayUsername: conn.ebay_username }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 3. Place Proxy Bid via eBay Buy Offer API
    if (action === 'place_bid') {
      const bidRes = await fetch(
        `https://ebay.com/${encodeURIComponent(body.itemId)}/place_proxy_bid`,
        {
          method: 'POST',
          headers: ebayHeaders,
          body: JSON.stringify({
            maxAmount: { value: String(body.amount), currency: body.currency || 'USD' },
          }),
        }
      );
      const result = await bidRes.json().catch(() => ({}));
      if (!bidRes.ok) {
        throw new Error(result.errors?.[0]?.message || `eBay bid failed (${bidRes.status})`);
      }
      return new Response(JSON.stringify({ success: true, result }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Unsupported action' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'eBay sync error' }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
