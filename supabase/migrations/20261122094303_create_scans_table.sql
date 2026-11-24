/*
# Create scans table for eBay listing authenticity reports

1. Plain-English explanation
   A user uploads a screenshot of an eBay clothing listing. The app reads the
   text in the screenshot with in-browser OCR, analyses it against a built-in
   knowledge base of brand red flags, and shows a report card. Each completed
   scan is saved so the user can revisit past reports.

2. New Tables
   - `scans`
     - `id` (uuid, primary key)
     - `file_name` (text, not null) - original upload filename
     - `image_url` (text, not null) - Supabase Storage URL of the screenshot
     - `listing_title` (text) - listing title extracted via OCR
     - `brand` (text) - detected brand name
     - `category` (text) - detected clothing category
     - `confidence` (integer 0-100) - overall authenticity confidence score
     - `verdict` (text, not null, one of 'authentic' | 'suspicious' | 'review') - verdict label
     - `summary` (text, not null) - one-sentence verdict explanation
     - `red_flags` (jsonb, not null) - array of { severity, title, detail }
     - `positive_signals` (jsonb, not null) - array of { title, detail }
     - `estimated_price_min` (numeric 10,2) - estimated UK retail low, GBP
     - `estimated_price_max` (numeric 10,2) - estimated UK retail high, GBP
     - `created_at` (timestamptz, default now())

3. Modified Tables
   - None.

4. Security
   - RLS enabled on `scans`.
   - No sign-in exists, so policies target `anon, authenticated` (single-tenant,
     intentionally shared data - anyone with the link can see saved reports).
   - Grants: SELECT/INSERT/DELETE for anon + authenticated; UPDATE is not used.
*/

CREATE TABLE IF NOT EXISTS scans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  file_name text NOT NULL,
  image_url text NOT NULL,
  listing_title text,
  brand text,
  category text,
  confidence integer NOT NULL DEFAULT 0 CHECK (confidence >= 0 AND confidence <= 100),
  verdict text NOT NULL DEFAULT 'review' CHECK (verdict IN ('authentic', 'suspicious', 'review')),
  summary text NOT NULL,
  red_flags jsonb NOT NULL DEFAULT '[]'::jsonb,
  positive_signals jsonb NOT NULL DEFAULT '[]'::jsonb,
  estimated_price_min numeric(10, 2),
  estimated_price_max numeric(10, 2),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE scans ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON scans TO anon, authenticated;

DROP POLICY IF EXISTS "Anyone can view scans" ON scans;
CREATE POLICY "Anyone can view scans" ON scans
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can save scans" ON scans
;
CREATE POLICY "Anyone can save scans" ON scans
FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can delete scans" ON scans;
CREATE POLICY "Anyone can delete scans" ON scans
FOR DELETE TO anon, authenticated USING (true);
