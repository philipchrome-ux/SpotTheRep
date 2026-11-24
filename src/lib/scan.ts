import { analyseWithGemini, type GeminiPhase, type GeminiReport } from './gemini';
import { supabase } from './supabase';
import { saveCertificate } from './certificateStore';
import { scanLevelById, type ScanLevelId } from './scanLevels';
import type { CategoryKey } from './presets';
import type { EbayListing } from '@/components/LinkImporter';

export type ScanPhase =
  | 'reading-screenshots'
  | 'identifying'
  | 'authenticating'
  | 'high-traffic'
  | 'falling-back'
  | 'saving'
  | 'done';

export interface ScanOutput {
  report: GeminiReport;
  imageUrls: string[];
  localPreviews: string[];
  /** Unique certificate ID, e.g. "STR-2026-8492" */
  caseId: string;
  scannedAt: string;
}

const PHASE_TO_STAGE = {
  'reading-screenshots': 0,
  identifying: 1,
  authenticating: 2,
  'high-traffic': 2,
  'falling-back': 2,
} as const;

export type ScanStage = 0 | 1 | 2 | 3 | 4;

export function stageForPhase(phase: ScanPhase): ScanStage {
  if (phase in PHASE_TO_STAGE) return PHASE_TO_STAGE[phase as keyof typeof PHASE_TO_STAGE];
  return phase === 'saving' ? 3 : 4;
}

function buildMetadataText(listing: EbayListing): string {
  const lines: string[] = [
    'LISTING METADATA (from eBay Browse API):',
    `- Item ID: ${listing.itemId} (${listing.marketplace})`,
    `- Title: ${listing.title}`,
  ];
  if (listing.price) lines.push(`- Price: ${listing.price.value} ${listing.price.currency}`);
  if (listing.condition) lines.push(`- Condition: ${listing.condition}`);
  if (listing.seller) {
    lines.push(
      `- Seller: ${listing.seller.username} (feedback ${listing.seller.feedbackPercentage}%, score ${listing.seller.feedbackScore})`
    );
  }
  const aspectLines = Object.entries(listing.aspects).map(([k, v]) => `  - ${k}: ${v}`);
  if (aspectLines.length > 0) {
    lines.push('- Item specifics:');
    lines.push(...aspectLines);
  }
  if (listing.description) lines.push(`- Description: ${listing.description}`);
  return lines.join('\n');
}

async function uploadScreenshots(files: File[]): Promise<string[]> {
  const urls: string[] = [];
  for (const file of files) {
    const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const { error } = await supabase.storage
      .from('scan-screenshots')
      .upload(safeName, file, { contentType: file.type || 'image/png' });
    if (error) {
      urls.push(URL.createObjectURL(file));
      continue;
    }
    const { data } = supabase.storage.from('scan-screenshots').getPublicUrl(safeName);
    urls.push(data.publicUrl);
  }
  return urls;
}

export async function runScan(
  files: File[],
  apiKey: string,
  onPhase: (phase: ScanPhase) => void,
  listing?: EbayListing,
  options?: {
    category?: CategoryKey | null;
    presetRules?: string;
    levelId?: ScanLevelId;
  }
): Promise<ScanOutput> {
  onPhase('reading-screenshots');
  const level = scanLevelById(options?.levelId ?? 'standard');

  const listingContext = listing
    ? {
        imageDataUrls: listing.images,
        metadataText: buildMetadataText(listing),
      }
    : undefined;

  const report: GeminiReport = await analyseWithGemini(
    files,
    apiKey,
    onPhase as (phase: GeminiPhase) => void,
    listingContext,
    options?.presetRules,
    { model: level.model }
  );

  onPhase('saving');
  const imageUrls = await uploadScreenshots(files);

  const year = new Date().getFullYear();
  const caseId = `STR-${year}-${Math.floor(1000 + Math.random() * 9000)}`;

  // Public verification record (Supabase with localStorage mirror for offline/same-browser).
  await saveCertificate({
    caseId,
    scannedAt: new Date().toISOString(),
    itemIdentified: report.itemIdentified || 'Unidentified item',
    verdict: report.verdict,
    confidence: report.confidenceScore,
    summary: report.summary,
    positiveIndicators: report.positiveIndicators,
    redFlags: report.redFlags,
    recommendedNextSteps: report.recommendedNextSteps,
    callouts: report.annotatedCallouts,
    estimatedMarketValue: report.estimatedMarketValue,
    priceAnomalyAlert: report.priceAnomalyAlert,
    platformProtectionNote: report.platformProtectionNote,
    sellerRiskAssessment: report.sellerRiskAssessment,
    stockPhotoLevel: report.stolenOrStockPhotoRisk?.level ?? null,
    stockPhotoReason: report.stolenOrStockPhotoRisk?.reason ?? null,
    sellerMessageDraft: report.sellerMessageDraft,
    imageUrls: imageUrls.filter((u) => !u.startsWith('blob:')),
    listingUrl:
      listing?.itemAffiliateWebUrl ??
      listing?.itemWebUrl ??
      (listing?.itemId
        ? `https://www.${listing.marketplace === 'EBAY_GB' ? 'ebay.co.uk' : 'ebay.com'}/itm/${listing.itemId}`
        : null),
  }).catch(() => undefined);

  const { error: dbError } = await supabase.from('scans').insert({
    file_name: files[0]?.name ?? 'screenshots',
    image_url: imageUrls[0] ?? '',
    image_urls: imageUrls,
    listing_title: report.itemIdentified || null,
    brand: report.itemIdentified.split(',')[0]?.trim() || null,
    confidence: report.confidenceScore,
    verdict:
      report.verdict === 'Likely Authentic'
        ? 'authentic'
        : report.verdict === 'High Risk / Likely Counterfeit'
          ? 'suspicious'
          : 'review',
    summary: report.summary,
    red_flags: report.redFlags.map((detail) => ({ severity: 'high', title: detail, detail })),
    positive_signals: report.positiveIndicators.map((detail) => ({ title: detail, detail })),
    missing_photos: report.recommendedNextSteps,
  });
  if (dbError) throw dbError;

  onPhase('done');
  return {
    report,
    imageUrls,
    localPreviews: files.map((f) => URL.createObjectURL(f)),
    caseId,
    scannedAt: new Date().toISOString(),
  };
}

export interface ScanRecord {
  id: string;
  image_url: string;
  brand: string | null;
  category: string | null;
  confidence: number;
  verdict: 'authentic' | 'suspicious' | 'review';
  created_at: string;
}

export async function listScans(): Promise<ScanRecord[]> {
  const { data, error } = await supabase
    .from('scans')
    .select('id, image_url, brand, category, confidence, verdict, created_at')
    .order('created_at', { ascending: false })
    .limit(30);
  if (error) throw error;
  return (data ?? []) as ScanRecord[];
}

export async function deleteScan(id: string): Promise<void> {
  const { error } = await supabase.from('scans').delete().eq('id', id);
  if (error) throw error;
}
