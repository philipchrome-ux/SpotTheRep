const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

const EBAY_API_BASE = 'https://api.ebay.com';
const EBAY_AUTH_BASE = 'https://auth.ebay.com/oauth2/authorize';
const EBAY_TOKEN_URL = 'https://api.ebay.com/identity/v1/oauth2/token';

const OAUTH_SCOPES = [
  'https://api.ebay.com/oauth/api_scope',
  'https://api.ebay.com/oauth/api_scope/buy.offer.auction',
].join(' ');

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const authHeader = req.headers.get('Authorization') || '';

    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        Authorization: authHeader,
        apikey: anonKey,
      },
    });
    if (!userRes.ok) {
      return new Response(JSON.stringify({ error: 'Sign in to link your eBay account.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const user = await userRes.json();
    if (!user?.id) {
      return new Response(JSON.stringify({ error: 'Sign in to link your eBay account.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const dbHeaders = {
      Authorization: authHeader,
      apikey: anonKey,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=representation',
    };

    const body = await req.json();
    const { action } = body;

    // 1. Generate 1-Click eBay OAuth Consent URL
    if (action === 'get_oauth_url') {
      const clientId = Deno.env.get('EBAY_CLIENT_ID')?.trim();
      const ruName = Deno.env.get('EBAY_RU_NAME')?.trim();
      if (!clientId || !ruName) {
        throw new Error('Missing EBAY_CLIENT_ID or EBAY_RU_NAME in Supabase Edge Function Secrets.');
      }

      const state = crypto.randomUUID();
      const params = new URLSearchParams({
        client_id: clientId,
        response_type: 'code',
        redirect_uri: ruName,
        scope: OAUTH_SCOPES,
        state,
      });

      return new Response(
        JSON.stringify({ url: `${EBAY_AUTH_BASE}?${params.toString()}`, state }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 2. Exchange ?code=... from eBay redirect for Access & Refresh Tokens
    if (action === 'exchange_code') {
      const clientId = Deno.env.get('EBAY_CLIENT_ID')?.trim();
      const clientSecret = Deno.env.get('EBAY_CLIENT_SECRET')?.trim();
      const ruName = Deno.env.get('EBAY_RU_NAME')?.trim();
      const code = String(body.code || '').trim();

      if (!clientId || !clientSecret || !ruName) {
        throw new Error('Missing EBAY_CLIENT_ID, EBAY_CLIENT_SECRET, or EBAY_RU_NAME in Secrets.');
      }
      if (!code) {
        throw new Error('Missing authorization code from eBay redirect.');
      }

      const basicAuth = btoa(`${clientId}:${clientSecret}`);
      const tokenRes = await fetch(EBAY_TOKEN_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Basic ${basicAuth}`,
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: ruName,
        }).toString(),
      });

      const tokenData = await tokenRes.json().catch(() => ({}));
      if (!tokenRes.ok || !tokenData.access_token) {
        throw new Error(
          tokenData.error_description || tokenData.error || `eBay token exchange failed (${tokenRes.status})`
        );
      }

      let ebayUsername = body.ebayUsername || 'eBay_Member';
      try {
        const idRes = await fetch('https://apiz.ebay.com/commerce/identity/v1/user/', {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        });
        if (idRes.ok) {
          const idJson = await idRes.json();
          if (idJson?.username) ebayUsername = idJson.username;
        }
      } catch {
        // Identity scope optional; fallback username is used
      }

      const marketplace = body.marketplace || 'EBAY_GB';
      const expiresIn = Number(tokenData.expires_in) || 7200;

      const upsertRes = await fetch(`${supabaseUrl}/rest/v1/ebay_connections?on_conflict=user_id`, {
        method: 'POST',
        headers: dbHeaders,
        body: JSON.stringify({
          user_id: user.id,
          ebay_username: ebayUsername,
          access_token: tokenData.access_token,
          refresh_token: tokenData.refresh_token || null,
          expires_at: new Date(Date.now() + expiresIn * 1000).toISOString(),
          marketplace,
          updated_at: new Date().toISOString(),
        }),
      });

      if (!upsertRes.ok) {
        const errText = await upsertRes.text();
        throw new Error(`Database save failed: ${errText.slice(0, 120)}`);
      }

      return new Response(
        JSON.stringify({
          connected: true,
          connection: { ebay_username: ebayUsername, marketplace },
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 3. Manual Token Fallback
    if (action === 'connect_token') {
      const accessToken = body.accessToken || body.access_token;
      const refreshToken = body.refreshToken || body.refresh_token || null;
      const ebayUsername = body.ebayUsername || body.ebay_username || 'linked_ebay_user';

      if (!accessToken) {
        throw new Error('Missing eBay OAuth access token.');
      }

      const upsertRes = await fetch(`${supabaseUrl}/rest/v1/ebay_connections?on_conflict=user_id`, {
        method: 'POST',
        headers: dbHeaders,
        body: JSON.stringify({
          user_id: user.id,
          ebay_username: ebayUsername,
          access_token: accessToken,
          refresh_token: refreshToken,
          expires_at: new Date(Date.now() + 7200 * 1000).toISOString(),
          marketplace: body.marketplace || 'EBAY_GB',
          updated_at: new Date().toISOString(),
        }),
      });
      if (!upsertRes.ok) {
        const errText = await upsertRes.text();
        throw new Error(`Database save failed: ${errText.slice(0, 120)}`);
      }
      return new Response(
        JSON.stringify({
          connected: true,
          connection: { ebay_username: ebayUsername, marketplace: body.marketplace || 'EBAY_GB' },
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 4. Load Saved eBay Token for Sync / Bidding
    const connRes = await fetch(
      `${supabaseUrl}/rest/v1/ebay_connections?user_id=eq.${encodeURIComponent(user.id)}&select=*`,
      { headers: dbHeaders }
    );
    const rows = connRes.ok ? await connRes.json() : [];
    const conn = Array.isArray(rows) ? rows[0] : null;

    if (!conn?.access_token) {
      return new Response(
        JSON.stringify({ items: [], error: 'No linked eBay account found. Connect eBay first.' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const ebayHeaders = {
      Authorization: `Bearer ${conn.access_token}`,
      'X-EBAY-C-MARKETPLACE-ID': conn.marketplace || 'EBAY_GB',
      'Content-Type': 'application/json',
    };

    // 5. Sync Active Bids
    if (action === 'sync_all') {
      const items: any[] = [];
      const bidRes = await fetch(`${EBAY_API_BASE}/buy/offer/v1_beta/bidding`, {
        headers: ebayHeaders,
      }).catch(() => null);

      if (bidRes && bidRes.ok) {
        const bidData = await bidRes.json();
        for (const b of bidData.biddingSummaries || []) {
          items.push({
            id: b.itemId,
            title: b.title || `eBay Item #${b.itemId}`,
            condition: 'Pre-owned',
            priceLocal: Number(b.currentPrice?.value ?? 0),
            currency: b.currentPrice?.currency || 'GBP',
            postageLocal: 0,
            freePostage: true,
            authenticityGuarantee: false,
            returnsAccepted: true,
            buyingFormat: 'Auction',
            imageUrl: b.image?.imageUrl || '',
            itemUrl: b.itemWebUrl || `https://www.ebay.co.uk/itm/${b.itemId}`,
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

    // 6. Place Proxy Bid
    if (action === 'place_bid') {
      const targetItemId = body.itemId || body.item_id;
      const bidValue = body.amount ?? body.max_bid_amount;
      const bidRes = await fetch(
        `${EBAY_API_BASE}/buy/offer/v1_beta/bidding/${encodeURIComponent(targetItemId)}/place_proxy_bid`,
        {
          method: 'POST',
          headers: ebayHeaders,
          body: JSON.stringify({
            maxAmount: { value: String(bidValue), currency: body.currency || 'GBP' },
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
