/*
# Create certificates and expert_reviews tables

1. New Tables
- `certificates`: public verification records for scan certificates. Keyed by the
  human-readable `case_id` (e.g. "ROR-2026-8492"). Holds everything the public
  verification page renders: item name, verdict, confidence, summary, evidence
  arrays (positive indicators, red flags, callouts), market value, protection note,
  and the gallery of authenticated image URLs.
  - `case_id` (text, primary key)
  - `scanned_at` (timestamptz, not null)
  - `item_identified` (text, not null)
  - `verdict` (text, not null) - full Gemini verdict string
  - `confidence` (integer, not null, 0-100)
  - `summary` (text, not null)
  - `positive_indicators`, `red_flags`, `recommended_next_steps`, `callouts` (jsonb arrays)
  - `estimated_market_value`, `price_anomaly_alert`, `platform_protection_note` (text, nullable)
  - `seller_risk_assessment` (text, nullable)
  - `stock_photo_level` (text, nullable) - Low/Medium/High
  - `stock_photo_reason` (text, nullable)
  - `seller_message_draft` (text, nullable)
  - `image_urls` (jsonb array of authenticated image URLs)
  - `listing_url` (text, nullable)
  - `created_at` (timestamptz default now())
- `expert_reviews`: human master-authenticator second-opinion requests.
  - `id` (uuid, primary key)
  - `case_id` (text, not null) - links to the AI pre-scan certificate
  - `email` (text, not null)
  - `notes` (text, nullable)
  - `item_identified` (text, nullable)
  - `image_urls` (jsonb array)
  - `ai_verdict`, `ai_confidence` (snapshot of the AI pre-scan)
  - `status` (text, default 'requested') - requested | in_review | completed
  - `created_at` (timestamptz default now())

2. Modified Tables
- none

3. Security
- RLS enabled on both tables.
- `certificates`: anyone (anon + authenticated) can INSERT verification records and
  SELECT them - the /verify/:caseId page is intentionally public so a QR scan on a
  seller certificate resolves for any visitor. Writes are limited to rows whose
  case_id the writer supplies; there is no user-scoped data here, this is a public
  verification registry by design.
- `expert_reviews`: INSERT allowed for anon + authenticated (customers submit
  review requests); SELECT restricted to service_role only (admin-side), so
  requesters cannot read other people's submissions.
- Grants: SELECT/INSERT on certificates to anon, authenticated; INSERT on
  expert_reviews to anon, authenticated; service_role full access (edge functions).

4. Important Notes
- No user_id / auth.uid() scoping: the app has no sign-in and both tables are
  single-tenant by design (public registry + request drop-box).
- The existing `scans` table is untouched.
*/

CREATE TABLE IF NOT EXISTS certificates (
  case_id text PRIMARY KEY,
  scanned_at timestamptz NOT NULL,
  item_identified text NOT NULL,
  verdict text NOT NULL,
  confidence integer NOT NULL CHECK (confidence >= 0 AND confidence <= 100),
  summary text NOT NULL,
  positive_indicators jsonb NOT NULL DEFAULT '[]'::jsonb,
  red_flags jsonb NOT NULL DEFAULT '[]'::jsonb,
  recommended_next_steps jsonb NOT NULL DEFAULT '[]'::jsonb,
  callouts jsonb NOT NULL DEFAULT '[]'::jsonb,
  estimated_market_value text,
  price_anomaly_alert text,
  platform_protection_note text,
  seller_risk_assessment text,
  stock_photo_level text,
  stock_photo_reason text,
  seller_message_draft text,
  image_urls jsonb NOT NULL DEFAULT '[]'::jsonb,
  listing_url text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE certificates ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS expert_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id text NOT NULL,
  email text NOT NULL,
  notes text,
  item_identified text,
  image_urls jsonb NOT NULL DEFAULT '[]'::jsonb,
  ai_verdict text,
  ai_confidence integer,
  status text NOT NULL DEFAULT 'requested',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE expert_reviews ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON certificates TO anon, authenticated;
GRANT ALL ON certificates TO service_role;
GRANT INSERT ON expert_reviews TO anon, authenticated;
GRANT ALL ON expert_reviews TO service_role;

DROP POLICY IF EXISTS "Public can read certificates" ON certificates;
CREATE POLICY "Public can read certificates"
ON certificates FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Public can create certificates" ON certificates;
CREATE POLICY "Public can create certificates"
ON certificates FOR INSERT
TO anon, authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can request expert review" ON expert_reviews;
CREATE POLICY "Anyone can request expert review"
ON expert_reviews FOR INSERT
TO anon, authenticated
WITH CHECK (true);
