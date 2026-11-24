import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export interface ScanRecord {
  id: string;
  created_at: string;
  category: 'sneakers' | 'bags' | 'watches';
  item_title: string;
  listing_url?: string;
  serial_or_sku?: string;
  verdict: 'AUTHENTIC' | 'REP' | 'INCONCLUSIVE';
  confidence: number;
  flags: string[];
  image_urls: string[];
  is_paid: boolean;
}

export interface CertificateRecord {
  id: string;
  certificate_code: string;
  created_at: string;
  scan_id: string;
  seller_note?: string;
  status: string;
  scans?: ScanRecord;
}

export async function uploadItemPhotos(files: File[]): Promise<string[]> {
  const uploadedUrls: string[] = [];

  for (const file of files) {
    const ext = file.name.split('.').pop() || 'jpg';
    const fileName = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}.${ext}`;

    const { error } = await supabase.storage
      .from('item-photos')
      .upload(fileName, file, { cacheControl: '3600', upsert: false });

    if (error) throw new Error(`Photo upload failed: ${error.message}`);

    const { data } = supabase.storage.from('item-photos').getPublicUrl(fileName);
    uploadedUrls.push(data.publicUrl);
  }

  return uploadedUrls;
}

export async function createCertificate(
  scanId: string,
  sellerNote?: string,
  stripeSessionId?: string
): Promise<CertificateRecord> {
  const randomDigits = Math.floor(10000 + Math.random() * 90000);
  const certificateCode = `STR-${randomDigits}`;

  const { data, error } = await supabase
    .from('certificates')
    .insert({
      certificate_code: certificateCode,
      scan_id: scanId,
      seller_note: sellerNote || null,
      stripe_session_id: stripeSessionId || null,
      status: 'ACTIVE',
    })
    .select()
    .single();

  if (error) throw new Error(`Certificate creation failed: ${error.message}`);
  return data as CertificateRecord;
}

export async function lookupCertificate(code: string): Promise<CertificateRecord | null> {
  const formattedCode = code.trim().toUpperCase();

  const { data, error } = await supabase
    .from('certificates')
    .select('*, scans(*)')
    .eq('certificate_code', formattedCode)
    .eq('status', 'ACTIVE')
    .single();

  if (error || !data) return null;
  return data as CertificateRecord;
}
