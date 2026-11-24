/*
# Add Gemini report fields to scans

1. Plain-English explanation
   The app now analyses listings with the Google Gemini API, which returns a
   richer report: the exact item model and era, signs of authenticity, and a
   list of extra photos the buyer should request from the seller. Listings can
   also include up to 5 screenshots instead of 1.

2. Modified Tables
   - `scans`
     - ADD `image_urls` (jsonb, default '[]') - all screenshot URLs (up to 5)
     - ADD `missing_photos` (jsonb, default '[]') - photos to request from seller
     - ADD `model_name` (text) - exact item model identified
     - ADD `era` (text) - estimated era of the item
     - Existing `image_url` keeps the first screenshot for compatibility with
       the history thumbnails.

3. Security
   - No policy changes; existing RLS policies cover the new columns.
*/

ALTER TABLE scans ADD COLUMN IF NOT EXISTS image_urls jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE scans ADD COLUMN IF NOT EXISTS missing_photos jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE scans ADD COLUMN IF NOT EXISTS model_name text;
ALTER TABLE scans ADD COLUMN IF NOT EXISTS era text;
