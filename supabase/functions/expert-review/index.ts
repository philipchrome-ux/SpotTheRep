const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

interface ReviewBody {
  caseId?: string;
  email?: string;
  notes?: string;
  itemIdentified?: string;
  imageUrls?: string[];
  aiVerdict?: string;
  aiConfidence?: number;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as ReviewBody;

    if (!body.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) {
      return new Response(JSON.stringify({ error: 'A valid email address is required.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    if (!body.caseId) {
      return new Response(JSON.stringify({ error: 'Case ID is required.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    // Persist the review request via the service role (bypasses RLS drop-box insert-only grant).
    const insertRes = await fetch(`${supabaseUrl}/rest/v1/expert_reviews`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        case_id: body.caseId,
        email: body.email,
        notes: body.notes ?? null,
        item_identified: body.itemIdentified ?? null,
        image_urls: body.imageUrls ?? [],
        ai_verdict: body.aiVerdict ?? null,
        ai_confidence: body.aiConfidence ?? null,
      }),
    });

    if (!insertRes.ok) {
      const detail = await insertRes.text();
      return new Response(
        JSON.stringify({ error: `Could not save the review request: ${detail.slice(0, 200)}` }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Optional operator webhook (e.g. email/Slack) for manual specialist triage.
    const webhook = Deno.env.get('EXPERT_REVIEW_WEBHOOK_URL');
    if (webhook) {
      await fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: `New SpotTheRep Human Master Review request — Case #${body.caseId} (${body.aiVerdict ?? 'unknown verdict'}) from ${body.email}`,
          body,
        }),
      }).catch(() => undefined);
    }

    return new Response(JSON.stringify({ ok: true, caseId: body.caseId }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : 'Unexpected error.' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
