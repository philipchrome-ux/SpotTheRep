const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

interface CheckoutBody {
  plan?: 'monthly' | 'yearly';
  demo?: boolean;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as CheckoutBody;
    const stripeKey = Deno.env.get('STRIPE_SECRET_KEY');

    // Demo mode: no Stripe keys connected (or caller explicitly asks) - grant a
    // local Pro unlock so the whole Pro flow can be exercised before billing.
    if (body.demo || !stripeKey) {
      return new Response(
        JSON.stringify({
          demo: true,
          message: !stripeKey
            ? 'Stripe is not connected yet - Pro unlocked in Demo Mode.'
            : 'Demo Mode unlock.',
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Live Stripe path: create a real Checkout Session.
    const origin = req.headers.get('origin') ?? 'https://spottherep.app';
    const priceData =
      body.plan === 'yearly'
        ? { amount: 4900, interval: 'year' as const, label: 'SpotTheRep Pro — Annual' }
        : { amount: 699, interval: 'month' as const, label: 'SpotTheRep Pro — Monthly' };

    const params = new URLSearchParams();
    params.set('mode', 'subscription');
    params.set('success_url', `${origin}/?pro=success`);
    params.set('cancel_url', `${origin}/?pro=cancelled`);
    params.set('line_items[0][quantity]', '1');
    params.set('line_items[0][price_data][currency]', 'gbp');
    params.set('line_items[0][price_data][unit_amount]', String(priceData.amount));
    params.set('line_items[0][price_data][recurring][interval]', priceData.interval);
    params.set('line_items[0][price_data][product_data][name]', priceData.label);

    const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });

    const session = (await stripeRes.json()) as { url?: string; error?: { message?: string } };
    if (!stripeRes.ok || !session.url) {
      return new Response(
        JSON.stringify({ error: session.error?.message ?? 'Stripe checkout failed.' }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(JSON.stringify({ url: session.url, demo: false }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : 'Unexpected error.' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
