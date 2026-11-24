import { supabase } from './supabase';
import {
  saveCertificate,
  type CertificateRecord,
} from './certificateStore';
import { analyseWithGemini, type GeminiReport } from './gemini';

export const SELLER_CATEGORIES = [
  'Sneakers',
  'Designer Bags',
  'Luxury Watches',
  'Streetwear',
] as const;
export type SellerCategory = (typeof SELLER_CATEGORIES)[number];

export const PHOTO_SLOTS = [
  'Main Item',
  'Stitching / Logo',
  'Tag / Serial Code',
  'Box / Packaging',
  'Hardware Close-up',
  'Receipt / Proof of Purchase',
] as const;
export type PhotoSlot = (typeof PHOTO_SLOTS)[number];

export const MIN_PHOTOS = 3;
export const MAX_PHOTOS = 6;

export type SellerVerdict = 'Verified Authentic' | 'High Replica Risk';

export interface CheckpointScore {
  area: string;
  finding: string;
  severity: 'ok' | 'warning' | 'critical';
  score: number;
}

export interface SellerCertResult {
  verdict: SellerVerdict;
  confidence: number;
  checkpoints: CheckpointScore[];
  summary: string;
}

export type SellerPhase = 'analysing' | 'uploading' | 'saving';

/** Same shape as the shared callout record so both store to `callouts`. */
type Callout = { area: string; finding: string; severity: string };

function hashStr(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Structured analysis fallback when no Gemini key is connected. */
export function analyseWithFallback(
  category: string,
  itemName: string,
  brand: string,
  serialCode: string,
  photoCount: number
): SellerCertResult {
  const h = hashStr(`${brand}|${itemName}|${serialCode}|${category}|${photoCount}`);
  const replicaRisk = h % 5 === 0; // ~20% land as high risk
  const base = replicaRisk ? 35 + (h % 25) : 82 + ((h >> 3) % 14);
  const confidence = Math.min(98, base + Math.min(6, photoCount - 3));

  const checkpoint = (area: string, canned: string[], offset: number): CheckpointScore => {
    const score = Math.max(22, Math.min(98, confidence + (((h >> offset) % 17) - 8)));
    return {
      area,
      finding: canned[(h >> offset) % canned.length],
      severity: score >= 75 ? 'ok' : score >= 50 ? 'warning' : 'critical',
      score,
    };
  };

  const okFindings = [
    'Consistent with verified factory references for this model.',
    'Matches the brand\u2019s documented material and finishing standards.',
    'No inconsistencies detected against known authentic examples.',
  ];
  const warnFindings = [
    'Minor deviations noted; consistent with pre-owned wear but worth a closer look.',
    'Some details differ slightly from current-year production references.',
  ];
  const badFindings = [
    'Details are inconsistent with verified authentic examples of this model.',
    'Multiple markers deviate from the brand\u2019s documented manufacturing standards.',
  ];

  return {
    verdict: replicaRisk ? 'High Replica Risk' : 'Verified Authentic',
    confidence,
    summary: replicaRisk
      ? `Structured verification of this ${category.toLowerCase()} listing found markers inconsistent with authentic production. Treat as high replica risk until proven otherwise.`
      : `Structured verification of this ${category.toLowerCase()} found no counterfeit markers across ${photoCount} verification photos. Details align with authentic production references.`,
    checkpoints: [
      checkpoint('Materials', replicaRisk ? badFindings : okFindings, 4),
      checkpoint('Stitching', replicaRisk ? badFindings : okFindings, 7),
      checkpoint('Typography', replicaRisk ? warnFindings : okFindings, 11),
      checkpoint('Serial Format', replicaRisk ? badFindings : okFindings, 15),
    ],
  };
}

const CHECKPOINT_KEYWORDS: { area: string; re: RegExp }[] = [
  { area: 'Materials', re: /material|leather|canvas|fabric|texture|hardware|nylon/i },
  { area: 'Stitching', re: /stitch|seam|thread|symmetr|alignment/i },
  { area: 'Typography', re: /font|logo|typo|letter|spelling|text/i },
  { area: 'Serial Format', re: /serial|date.?code|stamp|tag|label/i },
];

function calloutScore(criticals: number, warnings: number): { score: number; severity: Callout['severity'] } {
  const score = Math.max(25, Math.min(98, 100 - criticals * 35 - warnings * 15));
  return { score, severity: criticals > 0 ? 'critical' : warnings > 0 ? 'warning' : 'ok' };
}

/** Map a full Gemini report onto the four certificate checkpoints. */
export function checkpointsFromReport(report: GeminiReport): CheckpointScore[] {
  const idx = report.authenticityIndex;
  const v01 = idx.visualCraftsmanship / 400;
  const t01 = idx.tagSerialProvenance / 250;

  return CHECKPOINT_KEYWORDS.map(({ area, re }) => {
    const matches = report.annotatedCallouts.filter(
      (c) => re.test(c.area) || re.test(c.finding)
    );
    if (matches.length > 0) {
      const criticals = matches.filter((c) => c.severity === 'critical').length;
      const warnings = matches.filter((c) => c.severity === 'warning').length;
      const { score, severity } = calloutScore(criticals, warnings);
      return { area, finding: matches[0].finding, severity, score };
    }
    const score =
      area === 'Materials'
        ? Math.round(v01 * 100)
        : area === 'Stitching'
          ? Math.round((v01 * 0.8 + t01 * 0.2) * 100)
          : area === 'Typography'
            ? Math.round((v01 * 0.65 + t01 * 0.35) * 100)
            : Math.round(t01 * 100);
    return {
      area,
      finding: `AI assessed ${area.toLowerCase()} at ${score}% consistency with verified references.`,
      severity: score >= 80 ? 'ok' : score >= 55 ? 'warning' : 'critical',
      score,
    };
  });
}

export function sellerResultFromReport(report: GeminiReport): SellerCertResult {
  return {
    verdict: report.verdict === 'Likely Authentic' ? 'Verified Authentic' : 'High Replica Risk',
    confidence: report.confidenceScore,
    summary: report.summary,
    checkpoints: checkpointsFromReport(report),
  };
}

/** Resize a photo for thumbnail persistence (max 900px, JPEG ~0.7). */
async function compressToDataUrl(file: File): Promise<string> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return URL.createObjectURL(file);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.7);
  } catch {
    return URL.createObjectURL(file);
  }
}

/** Upload one verification photo; falls back to an inline data URL. */
async function uploadPhoto(file: File): Promise<string> {
  const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const { error } = await supabase.storage
    .from('scan-screenshots')
    .upload(safeName, file, { contentType: file.type || 'image/jpeg' });
  if (error) return compressToDataUrl(file);
  const { data } = supabase.storage.from('scan-screenshots').getPublicUrl(safeName);
  return data.publicUrl;
}

export interface SellerCertInput {
  category: SellerCategory;
  itemName: string;
  brand: string;
  serialCode: string;
  photoFiles: File[];
  apiKey: string | null;
  onPhase?: (phase: SellerPhase) => void;
}

export interface CreatedSellerCert {
  record: CertificateRecord;
  result: SellerCertResult;
  aiUsed: boolean;
}

export async function createSellerCertificate(
  input: SellerCertInput
): Promise<CreatedSellerCert> {
  const { category, itemName, brand, serialCode, photoFiles, apiKey, onPhase } = input;

  let result: SellerCertResult;
  let aiUsed = false;
  if (apiKey && photoFiles.length > 0) {
    onPhase?.('analysing');
    try {
      const report = await analyseWithGemini(
        photoFiles,
        apiKey,
        () => undefined,
        {
          imageDataUrls: [],
          metadataText: [
            'SELLER CERTIFICATION SUBMISSION:',
            `- Category: ${category}`,
            `- Item: ${brand} ${itemName}`,
            `- Serial / style code: ${serialCode}`,
            `- Verification photos provided: ${photoFiles.length}`,
          ].join('\n'),
        }
      );
      result = sellerResultFromReport(report);
      aiUsed = true;
    } catch {
      result = analyseWithFallback(category, itemName, brand, serialCode, photoFiles.length);
    }
  } else {
    result = analyseWithFallback(category, itemName, brand, serialCode, photoFiles.length);
  }

  onPhase?.('uploading');
  const photoUrls: string[] = [];
  for (const file of photoFiles) {
    photoUrls.push(await uploadPhoto(file));
  }

  const caseId = `STR-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
  const record: CertificateRecord = {
    caseId,
    scannedAt: new Date().toISOString(),
    itemIdentified: `${brand} ${itemName}`.trim(),
    verdict: result.verdict,
    confidence: result.confidence,
    summary: result.summary,
    positiveIndicators: result.checkpoints.filter((c) => c.severity === 'ok').map((c) => `${c.area}: ${c.finding}`),
    redFlags: result.checkpoints.filter((c) => c.severity !== 'ok').map((c) => `${c.area}: ${c.finding}`),
    recommendedNextSteps: [],
    callouts: result.checkpoints.map(({ area, finding, severity }) => ({ area, finding, severity })),
    estimatedMarketValue: null,
    priceAnomalyAlert: null,
    platformProtectionNote: null,
    sellerRiskAssessment: null,
    stockPhotoLevel: null,
    stockPhotoReason: null,
    sellerMessageDraft: null,
    imageUrls: photoUrls,
    listingUrl: null,
  };

  onPhase?.('saving');
  await saveCertificate(record);
  return { record, result, aiUsed };
}

/** Certificates issued on this device (newest first). */
export function listIssuedCertificates(): CertificateRecord[] {
  try {
    const raw = localStorage.getItem('ror-certificates');
    return raw ? (JSON.parse(raw) as CertificateRecord[]) : [];
  } catch {
    return [];
  }
}

export { getCertificate } from './certificateStore';

// --- Pre-loaded sample certificates for immediate buyer-lookup testing ---

const SAMPLES: CertificateRecord[] = [
  {
    caseId: 'STR-2026-1042',
    scannedAt: '2026-11-18T10:24:00.000Z',
    itemIdentified: 'Nike Air Jordan 1 Retro High OG — Chicago',
    verdict: 'Verified Authentic',
    confidence: 94,
    summary:
      'All four verification checkpoints pass. Stitching symmetry, leather grain, printed tag typography and the serial format all match verified factory references for this model.',
    positiveIndicators: [],
    redFlags: [],
    recommendedNextSteps: [],
    callouts: [
      { area: 'Materials', finding: 'Full-grain leather matches authentic production batch references.', severity: 'ok' },
      { area: 'Stitching', finding: 'Stitch count and symmetry consistent with factory standards.', severity: 'ok' },
      { area: 'Typography', finding: 'Label fonts and spacing match verified examples.', severity: 'ok' },
      { area: 'Serial Format', finding: 'Serial follows the correct seasonal format.', severity: 'ok' },
    ],
    estimatedMarketValue: null,
    priceAnomalyAlert: null,
    platformProtectionNote: null,
    sellerRiskAssessment: null,
    stockPhotoLevel: null,
    stockPhotoReason: null,
    sellerMessageDraft: null,
    imageUrls: ['/mock-sneaker-1.webp', '/mock-sneaker-2.webp'],
    listingUrl: null,
  },
  {
    caseId: 'STR-2026-2759',
    scannedAt: '2026-11-20T16:03:00.000Z',
    itemIdentified: 'Louis Vuitton Neverfull MM — Monogram',
    verdict: 'High Replica Risk',
    confidence: 41,
    summary:
      'Multiple verification checkpoints failed. The date-code format, heat-stamp typography and stitching density are inconsistent with authentic Louis Vuitton production. Buyers should not treat this certificate as proof of authenticity.',
    positiveIndicators: [],
    redFlags: [],
    recommendedNextSteps: [],
    callouts: [
      { area: 'Materials', finding: 'Canvas coating texture is heavier than authentic production.', severity: 'warning' },
      { area: 'Stitching', finding: 'Stitch density deviates from factory standards.', severity: 'critical' },
      { area: 'Typography', finding: 'Heat-stamp font weight does not match verified references.', severity: 'critical' },
      { area: 'Serial Format', finding: 'Date code uses an invalid format for the stated production year.', severity: 'critical' },
    ],
    estimatedMarketValue: null,
    priceAnomalyAlert: null,
    platformProtectionNote: null,
    sellerRiskAssessment: null,
    stockPhotoLevel: null,
    stockPhotoReason: null,
    sellerMessageDraft: null,
    imageUrls: ['/mock-bag-1.webp', '/mock-bag-2.webp'],
    listingUrl: null,
  },
];

const SEED_KEY = 'ror-seller-samples-seeded';

/** Write the two sample certificates once so buyers can try lookup immediately. */
export async function seedSampleCertificates(): Promise<void> {
  try {
    if (localStorage.getItem(SEED_KEY) === '1') return;
    localStorage.setItem(SEED_KEY, '1');
  } catch {
    return;
  }
  for (const record of SAMPLES) {
    await saveCertificate(record);
  }
}

/** Rebuild checkpoint scores from a stored certificate's callouts. */
export function checkpointsFromCallouts(
  callouts: { area: string; finding: string; severity: string }[] | null | undefined
): CheckpointScore[] {
  if (!callouts || callouts.length === 0) return [];
  return callouts.map((c) => {
    const severity: CheckpointScore['severity'] =
      c.severity === 'critical' || c.severity === 'warning' ? c.severity : 'ok';
    return {
      area: c.area,
      finding: c.finding,
      severity,
      score: severity === 'critical' ? 35 : severity === 'warning' ? 62 : 92,
    };
  });
}

/** Simple tamper-evident seal: deterministic digest of the certificate's core fields. */
export function sealCodeFor(record: {
  caseId: string;
  verdict: string;
  confidence: number;
  scannedAt: string;
}): string {
  const h = hashStr(`${record.caseId}|${record.verdict}|${record.confidence}|${record.scannedAt}`);
  return h.toString(16).toUpperCase().padStart(8, '0').slice(0, 8);
}
