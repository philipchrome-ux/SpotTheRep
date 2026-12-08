import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};

const EBAY_SCOPES = [
  'https://api.ebay.com/oauth/api_scope',
  'https://api.ebay.com/oauth/api_scope/sell.inventory',
  'https://api.ebay.com/oauth/api_scope/sell.account',
  'https://api.ebay.com/oauth/api_scope/sell.fulfillment.readonly',
  'https://api.ebay.com/oauth/api_scope/commerce.identity.readonly',
].join(' ');

function getEbayHosts(isSandbox: boolean) {
  return isSandbox
    ? {
        auth: 'https://auth.sandbox.ebay.com',
        api: 'https://api.sandbox.ebay.com',
      }
    : {
        auth: 'https://auth.ebay.com',
        api: 'https://api.ebay.com',
      };
}

async function refreshEbayAccessToken(
  refreshToken: string,
  clientId: string,
  clientSecret: string,
  isSandbox: boolean
) {
  const { api } = getEbayHosts(isSandbox);
  const basicAuth = btoa(`${clientId}:${clientSecret}`);
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    scope: EBAY_SCOPES,
  });

  const res = await fetch(`${api}/identity/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basicAuth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`eBay token refresh failed (${res.status}): ${errText.slice(0, 160)}`);
  }

  return await res.json();
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const ebayClientId = Deno.env.get('EBAY_CLIENT_ID') || '';
    const ebayClientSecret = Deno.env.get('EBAY_CLIENT_SECRET') || '';
    const ebayRuName = Deno.env.get('EBAY_RUNAME') || '';
    const isSandbox = (Deno.env.get('EBAY_ENV') || '').toLowerCase() === 'sandbox';
    const hosts = getEbayHosts(isSandbox);

    const authHeader = req.headers.get('Authorization') || '';
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);
    const supabaseUser = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY') || supabaseServiceKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user },
      error: authError,
    } = await supabaseUser.auth.getUser();

    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized user session' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const payload = await req.json().catch(() => ({}));
    const action = payload.action || 'status';

    // 1. STATUS CHECK
    if (action === 'status') {
      const { data: conn } = await supabaseAdmin
        .from('ebay_connections')
        .select('ebay_username, marketplace, updated_at')
        .eq('user_id', user.id)
        .maybeSingle();

      return new Response(
        JSON.stringify({
          connected: Boolean(conn),
          ebayUsername: conn?.ebay_username || null,
          marketplace: conn?.marketplace || 'EBAY_GB',
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 2. GENERATE 1-CLICK EBAY OAUTH URL
    if (action === 'get_auth_url') {
      if (!ebayClientId || !ebayRuName) {
        return new Response(
          JSON.stringify({ error: 'Server missing EBAY_CLIENT_ID or EBAY_RUNAME secrets.' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const marketplace = payload.marketplace || 'EBAY_GB';
      const state = encodeURIComponent(JSON.stringify({ uid: user.id, marketplace }));
      const authUrl =
        `${hosts.auth}/oauth2/authorize?` +
        `client_id=${encodeURIComponent(ebayClientId)}` +
        `&response_type=code` +
        `&redirect_uri=${encodeURIComponent(ebayRuName)}` +
        `&scope=${encodeURIComponent(EBAY_SCOPES)}` +
        `&state=${state}`;

      return new Response(JSON.stringify({ authUrl }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // 3. EXCHANGE OAUTH AUTHORIZATION CODE
    if (action === 'exchange_code') {
      const code = payload.code;
      if (!code) {
        return new Response(JSON.stringify({ error: 'Missing OAuth code' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const basicAuth = btoa(`${ebayClientId}:${ebayClientSecret}`);
      const tokenBody = new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: ebayRuName,
      });

      const tokenRes = await fetch(`${hosts.api}/identity/v1/oauth2/token`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: tokenBody.toString(),
      });

      const tokenData = await tokenRes.json();
      if (!tokenRes.ok || !tokenData.access_token) {
        return new Response(
          JSON.stringify({ error: tokenData.error_description || 'Failed to exchange eBay code' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Fetch eBay username
      let ebayUsername = 'eBay Member';
      try {
        const idRes = await fetch(`${hosts.api}/commerce/identity/v1/user/`, {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        });
        if (idRes.ok) {
          const idJson = await idRes.json();
          ebayUsername = idJson.username || ebayUsername;
        }
      } catch {
        // fallback username
      }

      const expiresAt = new Date(Date.now() + (Number(tokenData.expires_in) || 7200) * 1000).toISOString();
      const marketplace = payload.marketplace || 'EBAY_GB';

      await supabaseAdmin.from('ebay_connections').upsert(
        {
          user_id: user.id,
          ebay_username: ebayUsername,
          access_token: tokenData.access_token,
          refresh_token: tokenData.refresh_token || '',
          expires_at: expiresAt,
          marketplace,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );

      return new Response(
        JSON.stringify({ connected: true, ebayUsername, marketplace }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 4. DISCONNECT
    if (action === 'disconnect') {
      await supabaseAdmin.from('ebay_connections').delete().eq('user_id', user.id);
      return new Response(JSON.stringify({ connected: false }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Load active connection & refresh token if needed
    const { data: conn } = await supabaseAdmin
      .from('ebay_connections')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!conn) {
      return new Response(JSON.stringify({ error: 'eBay account not connected.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let accessToken = conn.access_token;
    const isExpired = conn.expires_at && new Date(conn.expires_at).getTime() < Date.now() + 60_000;
    if (isExpired && conn.refresh_token) {
      const refreshed = await refreshEbayAccessToken(
        conn.refresh_token,
        ebayClientId,
        ebayClientSecret,
        isSandbox
      );
      accessToken = refreshed.access_token;
      await supabaseAdmin
        .from('ebay_connections')
        .update({
          access_token: accessToken,
          expires_at: new Date(Date.now() + (Number(refreshed.expires_in) || 7200) * 1000).toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', user.id);
    }

    const marketplace = conn.marketplace || 'EBAY_GB';

    // 5. SYNC ALL USER ACTIVITY: PURCHASES, BIDS, OFFERS & WATCHLIST
    if (action === 'sync_all') {
      const items: any[] = [];
      let tradingDebugError: string | null = null;

      // Refresh username if still set to default 'eBay Member'
      let currentUsername = conn.ebay_username;
      if (!currentUsername || currentUsername === 'eBay Member') {
        try {
          const idRes = await fetch(`${hosts.api}/commerce/identity/v1/user/`, {
            headers: { Authorization: `Bearer ${accessToken}` },
          });
          if (idRes.ok) {
            const idJson = await idRes.json();
            if (idJson.username) {
              currentUsername = idJson.username;
              await supabaseAdmin
                .from('ebay_connections')
                .update({ ebay_username: currentUsername, updated_at: new Date().toISOString() })
                .eq('user_id', user.id);
            }
          }
        } catch {
          // ignore identity fallback
        }
      }

      // A. Trading API GetMyeBayBuying (OAuth IAF Token only - no RequesterCredentials block)
      try {
        const xmlBody = `<?xml version="1.0" encoding="utf-8"?>
<GetMyeBayBuyingRequest xmlns="urn:ebay:apis:eBLBaseComponents">
  <DetailLevel>ReturnAll</DetailLevel>
  <BidList><Include>true</Include><Pagination><EntriesPerPage>25</EntriesPerPage></Pagination></BidList>
  <BestOfferList><Include>true</Include><Pagination><EntriesPerPage>25</EntriesPerPage></Pagination></BestOfferList>
  <WatchList><Include>true</Include><Pagination><EntriesPerPage>25</EntriesPerPage></Pagination></WatchList>
  <WonList><Include>true</Include><Pagination><EntriesPerPage>25</EntriesPerPage></Pagination></WonList>
</GetMyeBayBuyingRequest>`;

        const tradingRes = await fetch(`${hosts.api}/ws/api.dll`, {
          method: 'POST',
          headers: {
            'X-EBAY-API-SITEID': marketplace === 'EBAY_US' ? '0' : '3',
            'X-EBAY-API-COMPATIBILITY-LEVEL': '1271',
            'X-EBAY-API-CALL-NAME': 'GetMyeBayBuying',
            'X-EBAY-API-IAF-TOKEN': accessToken,
            'Content-Type': 'text/xml',
          },
          body: xmlBody,
        });

        if (tradingRes.ok) {
          const xml = await tradingRes.text();
          const ack = xml.match(/<Ack>([^<]+)<\/Ack>/)?.[1];
          if (ack === 'Failure') {
            const longMsg = xml.match(/<LongMessage>([^<]+)<\/LongMessage>/)?.[1];
            const shortMsg = xml.match(/<ShortMessage>([^<]+)<\/ShortMessage>/)?.[1];
            tradingDebugError = longMsg || shortMsg || 'eBay Trading API returned Failure';
            console.error('GetMyeBayBuying Failure:', tradingDebugError);
          }

          const extractBucket = (sectionTag: string, bucketLabel: string) => {
            const sectionMatch = xml.match(new RegExp(`<${sectionTag}>([\s\S]*?)</${sectionTag}>`));
            if (!sectionMatch) return;
            const itemMatches = sectionMatch[1].matchAll(/<Item>([\s\S]*?)<\/Item>/g);
            for (const m of itemMatches) {
              const block = m[1];
              const id = block.match(/<ItemID>([^<]+)<\/ItemID>/)?.[1] || crypto.randomUUID();
              const title = block.match(/<Title>([^<]+)<\/Title>/)?.[1] || 'eBay Item';
              const priceMatch = block.match(/<CurrentPrice currencyID="([^"]+)">([^<]+)<\/CurrentPrice>/);
              const pic = block.match(/<GalleryURL>([^<]+)<\/GalleryURL>/)?.[1] || '';
              const url = block.match(/<ViewItemURL>([^<]+)<\/ViewItemURL>/)?.[1] || `https://www.ebay.co.uk/itm/${id}`;
              const seller = block.match(/<UserID>([^<]+)<\/UserID>/)?.[1] || 'eBay Seller';
              const fbPct = Number(block.match(/<PositiveFeedbackPercent>([^<]+)<\/PositiveFeedbackPercent>/)?.[1] || 99);
              const fbScore = Number(block.match(/<FeedbackScore>([^<]+)<\/FeedbackScore>/)?.[1] || 0);
              const cond = block.match(/<ConditionDisplayName>([^<]+)<\/ConditionDisplayName>/)?.[1] || 'Pre-owned';
              const listingType = block.match(/<ListingType>([^<]+)<\/ListingType>/)?.[1] || '';
              const myMaxBid = Number(block.match(/<MaxBid[^>]*>([^<]+)<\/MaxBid>/)?.[1] || 0);

              if (!items.some((existing) => existing.id === id && existing.accountBucket === bucketLabel)) {
                items.push({
                  id,
                  title: title.replace(/&amp;/g, '&').replace(/&quot;/g, '"'),
                  condition: cond,
                  priceLocal: Number(priceMatch?.[2] || 0),
                  currency: priceMatch?.[1] || 'GBP',
                  postageLocal: 0,
                  freePostage: true,
                  authenticityGuarantee: false,
                  returnsAccepted: true,
                  buyingFormat: listingType.toLowerCase().includes('chinese') ? 'Auction' : 'Buy It Now',
                  imageUrl: pic,
                  itemUrl: url,
                  sellerUsername: seller,
                  sellerFeedbackPct: fbPct,
                  sellerFeedbackScore: fbScore,
                  accountBucket: bucketLabel,
                  userBidOrOfferLocal: myMaxBid > 0 ? myMaxBid : undefined,
                  bidStatusLabel: bucketLabel,
                });
              }
            }
          };

          extractBucket('BidList', 'Active Bid');
          extractBucket('BestOfferList', 'Offer');
          extractBucket('WatchList', 'Watchlist');
          extractBucket('WonList', 'Purchase');
        } else {
          tradingDebugError = `Trading API HTTP ${tradingRes.status}`;
          console.error(tradingDebugError);
        }
      } catch (err: any) {
        tradingDebugError = err?.message || 'Trading API request error';
        console.error('GetMyeBayBuying exception:', tradingDebugError);
      }

      // B. Also check Buy Order API for recent guest/member orders (if scope granted)
      try {
        const orderRes = await fetch(`${hosts.api}/buy/order/v2/purchase_order?limit=20`, {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'X-EBAY-C-MARKETPLACE-ID': marketplace,
          },
        });
        if (orderRes.ok) {
          const orderJson = await orderRes.json();
          for (const ord of orderJson.purchaseOrders || []) {
            for (const li of ord.lineItems || []) {
              const id = li.legacyItemId || li.itemId || crypto.randomUUID();
              if (!items.some((x) => x.id === id && x.accountBucket === 'Purchase')) {
                items.push({
                  id,
                  title: li.title || 'Purchased Item',
                  condition: 'Purchased',
                  priceLocal: Number(li.netPrice?.value || 0),
                  currency: li.netPrice?.currency || 'GBP',
                  postageLocal: 0,
                  freePostage: true,
                  authenticityGuarantee: false,
                  returnsAccepted: true,
                  buyingFormat: 'Purchased',
                  imageUrl: li.image?.imageUrl || '',
                  itemUrl: `https://www.ebay.co.uk/itm/${id}`,
                  sellerUsername: li.seller?.username || 'eBay Seller',
                  sellerFeedbackPct: 99,
                  sellerFeedbackScore: 0,
                  accountBucket: 'Purchase',
                  bidStatusLabel: 'Purchased',
                });
              }
            }
          }
        }
      } catch {
        // Order API optional scope fallback
      }

      return new Response(
        JSON.stringify({
          ebayUsername: currentUsername,
          marketplace,
          items,
          ...(tradingDebugError ? { warning: tradingDebugError } : {}),
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 6. PLACE PROXY BID ON EBAY ITEM
    if (action === 'place_bid') {
      const { itemId, amount, currency = 'GBP' } = payload;
      if (!itemId || !amount || Number(amount) <= 0) {
        return new Response(JSON.stringify({ error: 'Valid itemId and bid amount are required.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const legacyId = String(itemId).includes('|') ? String(itemId).split('|')[1] : String(itemId);
      const bidRes = await fetch(
        `${hosts.api}/buy/offer/v1_beta/bidding/v1|${legacyId}|0/place_proxy_bid`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'X-EBAY-C-MARKETPLACE-ID': marketplace,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            maxAmount: {
              currency,
              value: Number(amount).toFixed(2),
            },
          }),
        }
      );

      const bidJson = await bidRes.json().catch(() => ({}));
      if (!bidRes.ok) {
        const msg =
          bidJson?.errors?.[0]?.message ||
          `eBay rejected bid (${bidRes.status}). Ensure your eBay account has a verified payment method on file.`;
        return new Response(JSON.stringify({ error: msg }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(
        JSON.stringify({
          success: true,
          proxyBidId: bidJson.proxyBidId || 'placed',
          status: bidJson.proxyBidStatus || 'ACTIVE',
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 7. CREATE & PUBLISH LISTING ON USER'S EBAY ACCOUNT
    if (action === 'create_listing') {
      const {
        title,
        description,
        price,
        currency = 'GBP',
        condition = 'USED_EXCELLENT',
        categoryId = '11450',
        imageUrls = [],
        quantity = 1,
        caseId,
      } = payload;

      if (!title || !price || Number(price) <= 0) {
        return new Response(JSON.stringify({ error: 'Listing title and price are required.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const sku = `STR-${Date.now()}`;
      const certFooter = caseId
        ? `<br/><p><strong>Verified via SpotTheRep Forensic Certificate:</strong> Case #${caseId}</p>`
        : '';

      const invRes = await fetch(`${hosts.api}/sell/inventory/v1/inventory_item/${sku}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'Content-Language': 'en-GB',
        },
        body: JSON.stringify({
          availability: {
            shipToLocationAvailability: { quantity: Number(quantity) || 1 },
          },
          condition,
          product: {
            title: String(title).slice(0, 80),
            description: `${description || title}${certFooter}`,
            imageUrls: Array.isArray(imageUrls) && imageUrls.length > 0 ? imageUrls.slice(0, 12) : undefined,
          },
        }),
      });

      if (!invRes.ok) {
        const errText = await invRes.text();
        return new Response(
          JSON.stringify({
            error: `Could not create eBay inventory item (${invRes.status}): ${errText.slice(0, 180)}`,
          }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const offerRes = await fetch(`${hosts.api}/sell/inventory/v1/offer`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'Content-Language': 'en-GB',
        },
        body: JSON.stringify({
          sku,
          marketplaceId: marketplace,
          format: 'FIXED_PRICE',
          availableQuantity: Number(quantity) || 1,
          categoryId: String(categoryId || '11450'),
          listingDescription: `${description || title}${certFooter}`,
          pricingSummary: {
            price: {
              value: Number(price).toFixed(2),
              currency,
            },
          },
        }),
      });

      const offerJson = await offerRes.json().catch(() => ({}));
      if (!offerRes.ok || !offerJson.offerId) {
        return new Response(
          JSON.stringify({
            error:
              offerJson?.errors?.[0]?.message ||
              'Inventory created, but eBay requires Seller Business Policies (payment/shipping/return) configured on your eBay account before publishing.',
            sku,
          }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const pubRes = await fetch(`${hosts.api}/sell/inventory/v1/offer/${offerJson.offerId}/publish`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      });

      const pubJson = await pubRes.json().catch(() => ({}));
      if (!pubRes.ok) {
        return new Response(
          JSON.stringify({
            error:
              pubJson?.errors?.[0]?.message ||
              'Draft offer saved on your eBay Seller Hub, but publish requires business policy setup on eBay.',
            offerId: offerJson.offerId,
          }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const listingId = pubJson.listingId;
      return new Response(
        JSON.stringify({
          success: true,
          listingId,
          listingUrl: listingId ? `https://www.ebay.co.uk/itm/${listingId}` : null,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(JSON.stringify({ error: `Unknown action: ${action}` }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || 'Internal edge function error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

