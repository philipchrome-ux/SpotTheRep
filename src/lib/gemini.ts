const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const PREFERRED_MODELS = ['gemini-3.8-flash'];
const FALLBACK_MODELS = ['gemini-3.5-flash-lite'];
const FAST_RETRY_DELAY_MS = 1500;
const MAX_IMAGE_DIMENSION = 1024;
const JPEG_QUALITY = 0.8;

export type Verdict =
  | 'Likely Authentic'
  | 'Inconclusive - More Photos Needed'
  | 'High Risk / Likely Counterfeit';

export interface StockPhotoRisk {
  level: 'Low' | 'Medium' | 'High';
  reason: string;
}

export interface AnnotatedCallout {
  area: string;
  finding: string;
  severity: 'ok' | 'warning' | 'critical';
}

export interface GeminiReport {
  verdict: Verdict;
  confidenceScore: number;
  itemIdentified: string;
  summary: string;
  positiveIndicators: string[];
  redFlags: string[];
  recommendedNextSteps: string[];
  /** e.g. "£280 - £340 resale value" */
  estimatedMarketValue: string | null;
  /** Flag if the listing price is suspiciously below market value or a known scam pricing pattern. */
  priceAnomalyAlert: string | null;
  /** Whether the item qualifies for eBay Authenticity Guarantee, Vinted Verification, or PayPal G&S. */
  platformProtectionNote: string;
  /** Signs of stock photography, screenshot-of-screenshot, mismatched backgrounds, cropped watermarks. */
  stolenOrStockPhotoRisk: StockPhotoRisk;
  /** Analysis of seller feedback score, account signals and listing behaviour (when visible). */
  sellerRiskAssessment: string;
  /** Ready-to-send message asking the seller for the exact missing photos, when verdict is inconclusive. */
  sellerMessageDraft: string | null;
  /** Specific visual zones inspected, e.g. "Heel Tab Stitching", "Dial Font Weight". */
  annotatedCallouts: AnnotatedCallout[];
  /** Proprietary SpotTheRep Authenticity Index (0-1000) with sub-scores. */
  authenticityIndex: {
    total: number;
    visualCraftsmanship: number; // 0-400
    tagSerialProvenance: number; // 0-250
    sellerTrust: number; // 0-200
    marketPriceAlignment: number; // 0-150
  };
  /** How heavily this brand/model is counterfeited + common batch tells. */
  counterfeitThreat: {
    level: 'Low' | 'Medium' | 'High';
    note: string;
  };
  /** Buyer-protection guardrails that apply to this listing. */
  buyerProtection: {
    ebayAuthenticityGuarantee: boolean;
    ebayMoneyBackGuarantee: boolean;
    vintedVerification: boolean;
    cardSection75: boolean;
    note: string;
  };
  /** Price intelligence: RRP, cross-platform range, sold comps, value score. */
  priceIntelligence: {
    originalRrp: number | null;
    crossPlatformLow: number | null;
    crossPlatformHigh: number | null;
    recentSoldComps: { title: string; price: number; dateApprox: string }[];
    valueForMoneyScore: number; // 1-10
  };
}

export const SCAN_SCHEMA_PROPERTIES = {
  authenticityIndex: {
    type: 'OBJECT',
    properties: {
      total: { type: 'INTEGER' },
      visualCraftsmanship: { type: 'INTEGER' },
      tagSerialProvenance: { type: 'INTEGER' },
      sellerTrust: { type: 'INTEGER' },
      marketPriceAlignment: { type: 'INTEGER' },
    },
    required: ['total', 'visualCraftsmanship', 'tagSerialProvenance', 'sellerTrust', 'marketPriceAlignment'],
  },
  counterfeitThreat: {
    type: 'OBJECT',
    properties: {
      level: { type: 'STRING', enum: ['Low', 'Medium', 'High'] },
      note: { type: 'STRING' },
    },
    required: ['level', 'note'],
  },
  buyerProtection: {
    type: 'OBJECT',
    properties: {
      ebayAuthenticityGuarantee: { type: 'BOOLEAN' },
      ebayMoneyBackGuarantee: { type: 'BOOLEAN' },
      vintedVerification: { type: 'BOOLEAN' },
      cardSection75: { type: 'BOOLEAN' },
      note: { type: 'STRING' },
    },
    required: [
      'ebayAuthenticityGuarantee',
      'ebayMoneyBackGuarantee',
      'vintedVerification',
      'cardSection75',
      'note',
    ],
  },
  priceIntelligence: {
    type: 'OBJECT',
    properties: {
      originalRrp: { type: 'NUMBER', nullable: true },
      crossPlatformLow: { type: 'NUMBER', nullable: true },
      crossPlatformHigh: { type: 'NUMBER', nullable: true },
      recentSoldComps: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            title: { type: 'STRING' },
            price: { type: 'NUMBER' },
            dateApprox: { type: 'STRING' },
          },
          required: ['title', 'price', 'dateApprox'],
        },
      },
      valueForMoneyScore: { type: 'INTEGER' },
    },
    required: ['originalRrp', 'crossPlatformLow', 'crossPlatformHigh', 'recentSoldComps', 'valueForMoneyScore'],
  },
} as const;

const SCORE_FIELD_NAMES = [
  'total',
  'visualCraftsmanship',
  'tagSerialProvenance',
  'sellerTrust',
  'marketPriceAlignment',
] as const;

export const VERDICTS: Verdict[] = [
  'Likely Authentic',
  'Inconclusive - More Photos Needed',
  'High Risk / Likely Counterfeit',
];

const SYSTEM_INSTRUCTION_BASE =
  'You are an expert luxury and streetwear authenticator. Analyze the provided eBay listing screenshots carefully. Inspect brand logos, typography, stitching quality, care tags, neck labels, hardware, packaging, and listing red flags (such as stock photos, inconsistent backgrounds, or suspiciously low pricing). Be objective, specific, and cite exact visual details from the screenshots. ' +
  'Also estimate a fair resale market value range for the item and compare it against any listing price you can see: if the price is suspiciously below market value or follows a common scam pricing pattern, say so explicitly in priceAnomalyAlert (otherwise null). ' +
  'CURRENCY RULE: detect the listing\'s country/currency from the listing URL, price symbol or seller location (e.g. ebay.co.uk / £ → GBP; ebay.com / $ → USD; € → EUR). State estimatedMarketValue, originalRrp, crossPlatformLow/High and recentSoldComps in that detected currency with the correct symbol (£ / $ / €), and never mix currencies. ' +
  'In platformProtectionNote state which buyer protection applies: eBay Authenticity Guarantee (eligible categories over the threshold), Vinted Verification, or recommend PayPal Goods & Services - never recommend Friends & Family. ' +
  'Forensic photo checks: for stolenOrStockPhotoRisk, assess whether the photos look like stock photography, screenshots of another screen (moiré bands, status bars, rounded corners), photos with mismatched backgrounds across the set, or cropped watermarks from another seller or retailer; set level Low, Medium or High with a one-sentence reason citing what you see. ' +
  'For sellerRiskAssessment, analyse any visible seller signals (feedback score, percentage positive, member since date, listing behaviour, price history cues) and summarise the risk in one or two sentences - say if no seller signals are visible. ' +
  'In annotatedCallouts, list the specific visual zones you inspected (3 to 6 entries) with area names like "Heel Tab Stitching", "Dial Font Weight", "Interior Date Stamp", "Neck Label Weave", a specific finding for each, and a severity of ok, warning or critical. ' +
  'If the verdict is "Inconclusive - More Photos Needed", sellerMessageDraft must contain a polite, ready-to-send message to the seller asking for the exact missing tag, serial, date-code or stitching macro photos (reference the item by name, be courteous, and keep it under 120 words); if the verdict is conclusive, set sellerMessageDraft to null. ' +
  'Proprietary scoring: fill authenticityIndex with a 0-1000 total broken into visualCraftsmanship (0-400: stitch quality, materials, symmetry, hardware finishing, typography), tagSerialProvenance (0-250: label fonts, date codes, serial formats, hologram/authenticity tags), sellerTrust (0-200: feedback score, account age, listing behaviour) and marketPriceAlignment (0-150: how plausible the asking price is vs true market value). ' +
  'For counterfeitThreat, judge how heavily this exact brand/model is copied (Low / Medium / High) and name the most common counterfeit batch tells for it in note (e.g. "UA batches often get the heel tab font wrong"). ' +
  'In buyerProtection, set each boolean for the protections that genuinely apply to this listing: eBay Authenticity Guarantee (eligible category + price threshold), eBay Money Back Guarantee, Vinted Verification, and UK Section 75 credit-card protection (note when the price is over £100 and paid by credit card); add one practical sentence in note. ' +
  'For priceIntelligence: originalRrp is the item\'s original retail price in the listing\'s detected currency (null if unknown); crossPlatformLow/High give a realistic current secondhand price band across eBay, Vinted, StockX, Depop and Grailed in the same detected currency; recentSoldComps should list up to 4 typical recently-sold examples with approximate dates in that currency (use your market knowledge, mark approximations clearly); valueForMoneyScore is 1-10 judging the asking price vs that band.';

function buildSystemInstruction(presetRules?: string): string {
  if (!presetRules) return SYSTEM_INSTRUCTION_BASE;
  return (
    SYSTEM_INSTRUCTION_BASE +
    '\n\nApply these additional model-specific authentication rules with priority:\n' +
    presetRules
  );
}

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    verdict: {
      type: 'STRING',
      enum: VERDICTS,
    },
    confidenceScore: { type: 'INTEGER' },
    itemIdentified: { type: 'STRING' },
    summary: { type: 'STRING' },
    positiveIndicators: { type: 'ARRAY', items: { type: 'STRING' } },
    redFlags: { type: 'ARRAY', items: { type: 'STRING' } },
    recommendedNextSteps: { type: 'ARRAY', items: { type: 'STRING' } },
    estimatedMarketValue: { type: 'STRING', nullable: true },
    priceAnomalyAlert: { type: 'STRING', nullable: true },
    platformProtectionNote: { type: 'STRING' },
    stolenOrStockPhotoRisk: {
      type: 'OBJECT',
      properties: {
        level: { type: 'STRING', enum: ['Low', 'Medium', 'High'] },
        reason: { type: 'STRING' },
      },
      required: ['level', 'reason'],
    },
    sellerRiskAssessment: { type: 'STRING' },
    sellerMessageDraft: { type: 'STRING', nullable: true },
    annotatedCallouts: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          area: { type: 'STRING' },
          finding: { type: 'STRING' },
          severity: { type: 'STRING', enum: ['ok', 'warning', 'critical'] },
        },
        required: ['area', 'finding', 'severity'],
      },
    },
    ...SCAN_SCHEMA_PROPERTIES,
  },
  required: [
    'verdict',
    'confidenceScore',
    'itemIdentified',
    'summary',
    'positiveIndicators',
    'redFlags',
    'recommendedNextSteps',
    'estimatedMarketValue',
    'priceAnomalyAlert',
    'platformProtectionNote',
    'stolenOrStockPhotoRisk',
    'sellerRiskAssessment',
    'sellerMessageDraft',
    'annotatedCallouts',
    'authenticityIndex',
    'counterfeitThreat',
    'buyerProtection',
    'priceIntelligence',
  ],
  propertyOrdering: [
    'verdict',
    'confidenceScore',
    'itemIdentified',
    'summary',
    'positiveIndicators',
    'redFlags',
    'recommendedNextSteps',
    'estimatedMarketValue',
    'priceAnomalyAlert',
    'platformProtectionNote',
    'stolenOrStockPhotoRisk',
    'sellerRiskAssessment',
    'sellerMessageDraft',
    'annotatedCallouts',
    'authenticityIndex',
    'counterfeitThreat',
    'buyerProtection',
    'priceIntelligence',
  ],
} as const;

interface Part {
  text?: string;
  inlineData?: { mimeType: string; data: string };
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      resolve(stripDataUrlPrefix(result));
    };
    reader.onerror = () => reject(new Error('Could not read one of the images.'));
    reader.readAsDataURL(file);
  });
}

const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

/** Strip any data-URL prefix and keep only base64 payload characters. */
function stripDataUrlPrefix(dataUrl: string): string {
  const commaIdx = dataUrl.indexOf(',');
  const raw = commaIdx !== -1 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  return raw.replace(/[^A-Za-z0-9+/=]/g, '');
}

/** Coerce a mime type to one Gemini accepts; defaults to image/jpeg. */
function safeImageMime(mime: string | undefined | null): string {
  const m = (mime ?? '').split(';')[0].trim().toLowerCase();
  return ALLOWED_IMAGE_MIME.has(m) ? m : 'image/jpeg';
}

/** Resize to max 1024px on the long edge and re-encode as JPEG to cut payload size. */
async function compressImage(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  try {
    const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.type === 'image/jpeg') return file;

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    // JPEG has no alpha - fill transparent PNGs with white so text stays readable
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY)
    );
    if (!blob) return file;
    return new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.jpg`, { type: 'image/jpeg' });
  } finally {
    bitmap.close();
  }
}

interface GeminiErrorBody {
  error?: { message?: string; status?: string };
}

function extractApiError(body: unknown): string {
  const err = (body as GeminiErrorBody)?.error;
  const message = err?.message?.trim();
  return message && message.length > 0 ? message : 'Unknown Google API error';
}

async function callModel(
  model: string,
  apiKey: string,
  parts: Part[],
  systemInstruction: string
): Promise<{ ok: true; text: string } | { ok: false; status: number; apiMessage: string; rawBody: string }> {
  const url = `${GEMINI_BASE}/${model}:generateContent`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      systemInstruction: { parts: [{ text: systemInstruction }] },
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA,
      },
    }),
  });

  const rawBody = await response.text();
  let parsedBody: unknown = null;
  try {
    parsedBody = rawBody ? JSON.parse(rawBody) : null;
  } catch {
    parsedBody = null;
  }

  if (!response.ok) {
    // Surface the full provider error so any invalid field is immediately visible.
    console.error(
      `[Gemini] ${response.status} from ${model}\n` +
        `Google error: ${extractApiError(parsedBody ?? rawBody)}\n` +
        `Raw response body: ${rawBody || '(empty body)'}\n` +
        `Request payload (minus image data): ${JSON.stringify({
          model,
          generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
          partTypes: parts.map((p) => (p.text !== undefined ? 'text' : `inlineData:${p.inlineData?.mimeType}`)),
        })}`
    );
    return {
      ok: false,
      status: response.status,
      apiMessage: extractApiError(parsedBody ?? rawBody),
      rawBody,
    };
  }

  const text: string | undefined = (
    parsedBody as { candidates?: { content?: { parts?: { text?: string }[] } }[] } | null
  )?.candidates?.[0]?.content?.parts
    ?.map((p) => p.text ?? '')
    .join('');

  if (!text) {
    return {
      ok: false,
      status: 502,
      apiMessage: 'Google API returned a response with no text content.',
      rawBody,
    };
  }
  return { ok: true, text };
}

interface ModelListEntry {
  name?: string;
  supportedGenerationMethods?: string[];
}

/** Resolve a specific requested model, falling back to pickModel if unavailable. */
async function ensureModel(requested: string, apiKey: string): Promise<string> {
  try {
    const response = await fetch(`${GEMINI_BASE}?pageSize=1000`, {
      headers: { 'x-goog-api-key': apiKey },
    });
    if (!response.ok) return requested;
    const data = (await response.json()) as { models?: ModelListEntry[] };
    const available = (data.models ?? [])
      .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
      .map((m) => m.name!.replace(/^models\//, ''));
    return available.includes(requested) ? requested : await pickModel(apiKey);
  } catch {
    return requested;
  }
}

async function pickModel(apiKey: string): Promise<string> {
  const response = await fetch(`${GEMINI_BASE}?pageSize=1000`, {
    headers: { 'x-goog-api-key': apiKey },
  });
  if (!response.ok) {
    const rawBody = await response.text();
    let parsed: unknown = null;
    try {
      parsed = rawBody ? JSON.parse(rawBody) : null;
    } catch {
      parsed = null;
    }
    throw new Error(
      `Could not fetch the Gemini model list (${response.status}): ${extractApiError(parsed ?? rawBody)}`
    );
  }

  const data = (await response.json()) as { models?: ModelListEntry[] };
  const flashModels = (data.models ?? [])
    .filter(
      (m) =>
        m.supportedGenerationMethods?.includes('generateContent') &&
        (m.name ?? '').includes('flash')
    )
    .map((m) => m.name!.replace(/^models\//, ''));

  if (flashModels.length === 0) {
    throw new Error('No flash model with generateContent support is available for this API key.');
  }

  return PREFERRED_MODELS.find((p) => flashModels.includes(p)) ?? flashModels[0];
}

export class HighDemandError extends Error {
  constructor() {
    super('HIGH_DEMAND');
  }
}

export interface ListingContext {
  metadataText: string;
  imageDataUrls?: string[];
}

async function toInlineData(
  src: string
): Promise<{ mimeType: string; data: string } | null> {
  if (src.startsWith('data:')) {
    const mimeMatch = src.match(/^data:([^;]+);base64,(.*)$/s);
    if (!mimeMatch) return null;
    const data = stripDataUrlPrefix(mimeMatch[2]);
    if (!data) return null;
    return { mimeType: safeImageMime(mimeMatch[1]), data };
  }
  if (!src.startsWith('http')) return null;
  try {
    const response = await fetch(src);
    if (!response.ok) return null;
    const blob = await response.blob();
    const dataUrl = await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
    return toInlineData(dataUrl ?? '');
  } catch {
    return null;
  }
}

export type GeminiPhase = 'high-traffic' | 'falling-back' | 'authenticating';

/** Lightweight text-only Gemini check (used by the Code & Serial Decoder). */
export async function verifyCodeWithGemini(
  code: string,
  decoderLabel: string,
  itemContext: string,
  apiKey: string,
  onPhase?: (phase: GeminiPhase) => void
): Promise<string> {
  const systemInstruction =
    'You are a luxury goods forensic authenticator specialising in serial numbers, date codes and batch codes. ' +
    'The user gives you a code and optional context about the item it came from. Reply in 3-5 short plain-text sentences: state what the code decodes to (factory, date/era), whether the code format and any date/factory combination is plausible for the item described, and any counterfeit tells to check (stamp depth, font, placement). Never invent factory codes you are not confident about - say when you are unsure.';
  const userText = `Code type: ${decoderLabel}\nCode: ${code}\nItem context: ${itemContext || 'not provided'}`;

  const model = await pickModel(apiKey);
  const isBusy = (r: Awaited<ReturnType<typeof callModel>>) =>
    !r.ok && (r.status === 503 || r.status === 429);

  const callWithFastFailover = async (m: string) => {
    let result = await callModel(m, apiKey, [{ text: userText }], systemInstruction);
    if (isBusy(result)) {
      onPhase?.('high-traffic');
      await new Promise((resolve) => setTimeout(resolve, FAST_RETRY_DELAY_MS));
      result = await callModel(m, apiKey, [{ text: userText }], systemInstruction);
    }
    if (!isBusy(result)) onPhase?.('authenticating');
    return result;
  };

  let result = await callWithFastFailover(model);
  if (isBusy(result)) {
    for (const fallback of FALLBACK_MODELS) {
      if (fallback === model) continue;
      onPhase?.('falling-back');
      result = await callWithFastFailover(fallback);
      if (!isBusy(result)) break;
    }
  }

  if (result.ok) return result.text;
  if (result.status === 503) throw new HighDemandError();
  throw new Error(
    `Gemini request failed (${result.status}) for model: ${model}\n` +
      `Google error message: ${result.apiMessage}`
  );
}

export async function analyseWithGemini(
  files: File[],
  apiKey: string,
  onPhase?: (phase: GeminiPhase) => void,
  listingContext?: ListingContext,
  presetRules?: string,
  options?: { model?: string }
): Promise<GeminiReport> {
  const promptText = listingContext
    ? `Authenticate this eBay clothing listing. The listing's official photos are attached as images, followed by the listing's metadata. Cross-reference the visual evidence with the listing metadata: flag if the price is suspiciously below market value, if the seller has low or new feedback, or if the item specifics contradict the tags in the photos.\n\n${listingContext.metadataText}`
    : 'Authenticate this eBay clothing listing from these screenshots.';

  const parts: Part[] = [{ text: promptText }];

  for (const file of files) {
    const compressed = await compressImage(file);
    const data = await fileToBase64(compressed);
    if (!data) continue; // never send an empty inlineData part
    parts.push({
      inlineData: {
        mimeType: safeImageMime(compressed.type),
        data,
      },
    });
  }

  if (listingContext?.imageDataUrls) {
    const inlines = await Promise.all(
      listingContext.imageDataUrls.map((dataUrl) => toInlineData(dataUrl))
    );
    for (const inline of inlines) {
      if (inline) parts.push({ inlineData: inline });
    }
  }

  const requested = options?.model;
  const model = requested ? await ensureModel(requested, apiKey) : await pickModel(apiKey);
  const systemInstruction = buildSystemInstruction(presetRules);

  const isBusy = (r: Awaited<ReturnType<typeof callModel>>) =>
    !r.ok && (r.status === 503 || r.status === 429);

  // Fast failover: one quick retry on the same model, then hand off to fallback.
  const callWithFastFailover = async (m: string) => {
    let result = await callModel(m, apiKey, parts, systemInstruction);
    if (isBusy(result)) {
      onPhase?.('high-traffic');
      await new Promise((resolve) => setTimeout(resolve, FAST_RETRY_DELAY_MS));
      result = await callModel(m, apiKey, parts, systemInstruction);
    }
    if (!isBusy(result)) onPhase?.('authenticating');
    return result;
  };

  let result = await callWithFastFailover(model);

  if (isBusy(result)) {
    for (const fallback of FALLBACK_MODELS) {
      if (fallback === model) continue;
      onPhase?.('falling-back');
      result = await callWithFastFailover(fallback);
      if (!isBusy(result)) break;
    }
  }

  if (result.ok) {
    return parseReport(result.text);
  }

  if (result.status === 503) {
    throw new HighDemandError();
  }

  let hint = '';
  if (result.status === 400 || result.status === 403) {
    hint = ' Check that your API key is valid and has the Generative Language API enabled.';
  } else if (result.status === 429) {
    hint = ' Your key has hit its rate limit - wait a moment and try again.';
  }
  throw new Error(
    `Gemini request failed (${result.status}) for model: ${model}\n` +
      `Google error message: ${result.apiMessage}\n` +
      `Raw response: ${result.rawBody || '(empty body)'}` +
      (hint ? `\nHint:${hint}` : '')
  );
}

function parseReport(text: string): GeminiReport {
  let raw: GeminiReport;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('Gemini gave back a malformed report. Please try again.');
  }

  if (!raw.verdict || typeof raw.confidenceScore !== 'number' || !Array.isArray(raw.redFlags)) {
    throw new Error('Gemini gave back a report we could not read. Please try again.');
  }

  const verdict = VERDICTS.includes(raw.verdict)
    ? raw.verdict
    : 'Inconclusive - More Photos Needed';

  const stockRisk = (
    raw as { stolenOrStockPhotoRisk?: { level?: unknown; reason?: unknown } }
  ).stolenOrStockPhotoRisk;
  const stockLevel = stockRisk?.level;

  const report: GeminiReport = {
    verdict,
    confidenceScore: Math.max(0, Math.min(100, Math.round(raw.confidenceScore))),
    itemIdentified: typeof raw.itemIdentified === 'string' ? raw.itemIdentified : '',
    summary: typeof raw.summary === 'string' ? raw.summary : '',
    positiveIndicators: (raw.positiveIndicators ?? []).filter((s) => typeof s === 'string'),
    redFlags: (raw.redFlags ?? []).filter((s) => typeof s === 'string'),
    recommendedNextSteps: (raw.recommendedNextSteps ?? []).filter((s) => typeof s === 'string'),
    estimatedMarketValue:
      typeof (raw as { estimatedMarketValue?: unknown }).estimatedMarketValue === 'string'
        ? (raw.estimatedMarketValue as string)
        : null,
    priceAnomalyAlert:
      typeof (raw as { priceAnomalyAlert?: unknown }).priceAnomalyAlert === 'string'
        ? (raw.priceAnomalyAlert as string)
        : null,
    platformProtectionNote:
      typeof (raw as { platformProtectionNote?: unknown }).platformProtectionNote === 'string'
        ? (raw.platformProtectionNote as string)
        : 'PayPal Goods & Services recommended for buyer protection.',
    stolenOrStockPhotoRisk: {
      level:
        stockLevel === 'Low' || stockLevel === 'Medium' || stockLevel === 'High'
          ? stockLevel
          : 'Low',
      reason: typeof stockRisk?.reason === 'string' ? stockRisk.reason : '',
    },
    sellerRiskAssessment:
      typeof (raw as { sellerRiskAssessment?: unknown }).sellerRiskAssessment === 'string'
        ? (raw.sellerRiskAssessment as string)
        : 'No seller signals were visible in the provided material.',
    sellerMessageDraft: null,
    annotatedCallouts: [],
    authenticityIndex: {
      total: 0,
      visualCraftsmanship: 0,
      tagSerialProvenance: 0,
      sellerTrust: 0,
      marketPriceAlignment: 0,
    },
    counterfeitThreat: { level: 'Medium' as const, note: '' },
    buyerProtection: {
      ebayAuthenticityGuarantee: false,
      ebayMoneyBackGuarantee: false,
      vintedVerification: false,
      cardSection75: false,
      note: '',
    },
    priceIntelligence: {
      originalRrp: null,
      crossPlatformLow: null,
      crossPlatformHigh: null,
      recentSoldComps: [],
      valueForMoneyScore: 0,
    },
  };

  const msgDraft = (raw as { sellerMessageDraft?: unknown }).sellerMessageDraft;
  if (typeof msgDraft === 'string' && msgDraft.trim()) report.sellerMessageDraft = msgDraft;

  const rawCallouts = (raw as { annotatedCallouts?: unknown }).annotatedCallouts;
  if (Array.isArray(rawCallouts)) {
    report.annotatedCallouts = rawCallouts
      .filter(
        (c: unknown): c is AnnotatedCallout =>
          !!c &&
          typeof c === 'object' &&
          typeof (c as AnnotatedCallout).area === 'string' &&
          typeof (c as AnnotatedCallout).finding === 'string'
      )
      .map((c: AnnotatedCallout) => ({
        area: c.area,
        finding: c.finding,
        severity:
          c.severity === 'ok' || c.severity === 'warning' || c.severity === 'critical'
            ? c.severity
            : ('warning' as const),
      }));
  }

  // Proprietary scoring — normalized with graceful fallbacks.
  const idx = (raw as { authenticityIndex?: Record<string, unknown> }).authenticityIndex ?? {};
  const num = (v: unknown, max: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : 0;
  report.authenticityIndex = {
    total: num(idx.total, 1000),
    visualCraftsmanship: num(idx.visualCraftsmanship, 400),
    tagSerialProvenance: num(idx.tagSerialProvenance, 250),
    sellerTrust: num(idx.sellerTrust, 200),
    marketPriceAlignment: num(idx.marketPriceAlignment, 150),
  };

  const threat = (raw as { counterfeitThreat?: { level?: unknown; note?: unknown } })
    .counterfeitThreat;
  report.counterfeitThreat = {
    level:
      threat?.level === 'Low' || threat?.level === 'Medium' || threat?.level === 'High'
        ? threat.level
        : 'Medium',
    note: typeof threat?.note === 'string' ? threat.note : '',
  };

  const prot = (raw as { buyerProtection?: Record<string, unknown> }).buyerProtection ?? {};
  const bool = (v: unknown) => v === true;
  report.buyerProtection = {
    ebayAuthenticityGuarantee: bool(prot.ebayAuthenticityGuarantee),
    ebayMoneyBackGuarantee: bool(prot.ebayMoneyBackGuarantee),
    vintedVerification: bool(prot.vintedVerification),
    cardSection75: bool(prot.cardSection75),
    note: typeof prot.note === 'string' ? prot.note : '',
  };

  const pi = (raw as { priceIntelligence?: Record<string, unknown> }).priceIntelligence ?? {};
  const money = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null;
  const comps = Array.isArray(pi.recentSoldComps) ? pi.recentSoldComps : [];
  report.priceIntelligence = {
    originalRrp: money(pi.originalRrp),
    crossPlatformLow: money(pi.crossPlatformLow),
    crossPlatformHigh: money(pi.crossPlatformHigh),
    recentSoldComps: comps
      .filter(
        (c: unknown): c is { title: string; price: number; dateApprox: string } =>
          !!c &&
          typeof (c as { title?: unknown }).title === 'string' &&
          typeof (c as { price?: unknown }).price === 'number'
      )
      .slice(0, 5)
      .map((c) => ({
        title: c.title,
        price: c.price,
        dateApprox: typeof c.dateApprox === 'string' ? c.dateApprox : '',
      })),
    valueForMoneyScore: num(pi.valueForMoneyScore, 10),
  };

  return report;
}
