import { supabase } from './supabase';

export interface CertificateRecord {
  caseId: string;
  scannedAt: string;
  itemIdentified: string;
  verdict: string;
  confidence: number;
  summary: string;
  positiveIndicators: string[];
  redFlags: string[];
  recommendedNextSteps: string[];
  callouts: { area: string; finding: string; severity: string }[];
  estimatedMarketValue: string | null;
  priceAnomalyAlert: string | null;
  platformProtectionNote: string | null;
  sellerRiskAssessment: string | null;
  stockPhotoLevel: string | null;
  stockPhotoReason: string | null;
  sellerMessageDraft: string | null;
  imageUrls: string[];
  listingUrl: string | null;
}

const LS_KEY = 'ror-certificates';
const MAX_LOCAL = 200;

function readLocal(): CertificateRecord[] {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? (JSON.parse(raw) as CertificateRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocal(records: CertificateRecord[]): void {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(records.slice(0, MAX_LOCAL)));
  } catch {
    // Storage full or unavailable - verification falls back to "not found".
  }
}

/** Save a verification record. Tries Supabase first; always mirrors to localStorage. */
export async function saveCertificate(record: CertificateRecord): Promise<'db' | 'local'> {
  writeLocal([record, ...readLocal().filter((r) => r.caseId !== record.caseId)]);

  const { error } = await supabase.from('certificates').insert({
    case_id: record.caseId,
    scanned_at: record.scannedAt,
    item_identified: record.itemIdentified,
    verdict: record.verdict,
    confidence: record.confidence,
    summary: record.summary,
    positive_indicators: record.positiveIndicators,
    red_flags: record.redFlags,
    recommended_next_steps: record.recommendedNextSteps,
    callouts: record.callouts,
    estimated_market_value: record.estimatedMarketValue,
    price_anomaly_alert: record.priceAnomalyAlert,
    platform_protection_note: record.platformProtectionNote,
    seller_risk_assessment: record.sellerRiskAssessment,
    stock_photo_level: record.stockPhotoLevel,
    stock_photo_reason: record.stockPhotoReason,
    seller_message_draft: record.sellerMessageDraft,
    image_urls: record.imageUrls,
    listing_url: record.listingUrl,
  });
  return error ? 'local' : 'db';
}

export async function getCertificate(caseId: string): Promise<CertificateRecord | null> {
  const { data, error } = await supabase
    .from('certificates')
    .select('*')
    .eq('case_id', caseId)
    .maybeSingle();

  if (!error && data) {
    return {
      caseId: data.case_id,
      scannedAt: data.scanned_at,
      itemIdentified: data.item_identified,
      verdict: data.verdict,
      confidence: data.confidence,
      summary: data.summary,
      positiveIndicators: data.positive_indicators ?? [],
      redFlags: data.red_flags ?? [],
      recommendedNextSteps: data.recommended_next_steps ?? [],
      callouts: data.callouts ?? [],
      estimatedMarketValue: data.estimated_market_value,
      priceAnomalyAlert: data.price_anomaly_alert,
      platformProtectionNote: data.platform_protection_note,
      sellerRiskAssessment: data.seller_risk_assessment,
      stockPhotoLevel: data.stock_photo_level,
      stockPhotoReason: data.stock_photo_reason,
      sellerMessageDraft: data.seller_message_draft,
      imageUrls: data.image_urls ?? [],
      listingUrl: data.listing_url,
    };
  }

  // Fallback: same-browser verification before the database has the record.
  return readLocal().find((r) => r.caseId === caseId) ?? null;
}

export function recordToCertificate(record: CertificateRecord) {
  return { record };
}
