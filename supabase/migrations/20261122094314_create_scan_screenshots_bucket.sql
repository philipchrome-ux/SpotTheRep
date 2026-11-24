/*
# Create storage bucket for listing screenshots

1. Plain-English explanation
   Screenshots the user uploads are stored in Supabase Storage so saved reports
   can show the original image later. Bucket is public-read since the app has
   no accounts.

2. Changes
   - New storage bucket `scan-screenshots` (public read).
   - Policies: public read, anon+authenticated insert/delete.

3. Security
   - RLS on storage.objects via storage policies scoped to the bucket.
*/

INSERT INTO storage.buckets (id, name, public)
VALUES ('scan-screenshots', 'scan-screenshots', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Public read scan screenshots" ON storage.objects;
CREATE POLICY "Public read scan screenshots" ON storage.objects
FOR SELECT TO anon, authenticated
USING (bucket_id = 'scan-screenshots');

DROP POLICY IF EXISTS "Anyone can upload scan screenshots" ON storage.objects;
CREATE POLICY "Anyone can upload scan screenshots" ON storage.objects
FOR INSERT TO anon, authenticated
WITH CHECK (bucket_id = 'scan-screenshots');

DROP POLICY IF EXISTS "Anyone can delete scan screenshots" ON storage.objects;
CREATE POLICY "Anyone can delete scan screenshots" ON storage.objects
FOR DELETE TO anon, authenticated
USING (bucket_id = 'scan-screenshots');
