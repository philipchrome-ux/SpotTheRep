export type CurrencyCode = 'GBP' | 'USD' | 'EUR' | 'AUD' | 'CAD' | 'JPY';
export type SearchDepth = 1 | 2 | 3;

export interface SupportedCurrency {
  code: CurrencyCode;
  symbol: string;
  label: string;
  rateFromGBP: number;
}

export const SUPPORTED_CURRENCIES: SupportedCurrency[] = [
  { code: 'GBP', symbol: '£', label: 'British Pound', rateFromGBP: 1 },
  { code: 'USD', symbol: '$', label: 'US Dollar', rateFromGBP: 1.27 },
  { code: 'EUR', symbol: '€', label: 'Euro', rateFromGBP: 1.17 },
  { code: 'AUD', symbol: 'A$', label: 'Australian Dollar', rateFromGBP: 1.94 },
  { code: 'CAD', symbol: 'C$', label: 'Canadian Dollar', rateFromGBP: 1.75 },
  { code: 'JPY', symbol: '¥', label: 'Japanese Yen', rateFromGBP: 192 },
];

export function formatMoney(amountGBP: number, currency: CurrencyCode = 'GBP'): string {
  const cfg = SUPPORTED_CURRENCIES.find((c) => c.code === currency) || SUPPORTED_CURRENCIES[0];
  const converted = (Number(amountGBP) || 0) * cfg.rateFromGBP;
  if (currency === 'JPY') {
    return `${cfg.symbol}${Math.round(converted).toLocaleString()}`;
  }
  return `${cfg.symbol}${converted.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export function convertToGBP(amountLocal: number, localCurrency: string): number {
  const code = (localCurrency || 'GBP').toUpperCase() as CurrencyCode;
  const cfg = SUPPORTED_CURRENCIES.find((c) => c.code === code);
  if (!cfg || cfg.rateFromGBP <= 0) return Number(amountLocal) || 0;
  return (Number(amountLocal) || 0) / cfg.rateFromGBP;
}

export interface ComponentCheck {
  component: string;
  status: 'Pass' | 'Warning' | 'Fail';
  detail: string;
}

export interface SoldComp {
  title: string;
  priceGBP: number;
  date: string;
}

export interface ForensicResult {
  caseId: string;
  consensusCount: number;
  consensusBadge: string;
  identifiedItem: string;
  marketplaceTag?: string;
  verdict: 'Authentic' | 'Likely Authentic' | 'Inconclusive' | 'High Risk' | 'Likely Counterfeit';
  confidencePct: number;
  authenticityScore: number;
  summary: string;
  subScores: {
    visualCraftsmanship: number;
    tagAndSerialProvenance: number;
    sellerTrust: number;
    marketPriceAlignment: number;
  };
  counterfeitThreat: {
    level: 'LOW' | 'MODERATE' | 'HIGH';
    note: string;
  };
  stolenPhotoCheck: {
    risk: 'Low' | 'Moderate' | 'High';
    note: string;
  };
  buyerProtection: {
    ebayAuthenticityGuarantee: boolean;
    ebayMoneyBackGuarantee: boolean;
    vintedVerification: boolean;
    section75Applies: boolean;
    advice: string;
  };
  sellerRiskAssessment: string;
  componentBreakdown: ComponentCheck[];
  positiveMarkers: string[];
  redFlags: string[];
  priceAnalysis: {
    listingPriceGBP: number;
    estimatedMarketValueGBP: number;
    rrpGBP: number;
    secondhandLowGBP: number;
    secondhandHighGBP: number;
    valueForMoneyScore: number;
    trendPoints: number[];
    recentSoldComps: SoldComp[];
    anomalyAlert?: string;
    assessment: 'Fair Market' | 'Underpriced / Suspicious' | 'Overpriced' | 'Unknown';
    note: string;
  };
  imageObservations: string[];
  questionsForSeller: string[];
  recommendations: string[];
}

export interface AnalyzeParams {
  title?: string;
  category?: string;
  condition?: string;
  listingPriceGBP?: number;
  listingUrl?: string;
  sellerUsername?: string;
  sellerFeedbackPct?: number;
  sellerFeedbackScore?: number;
  marketplace?: string;
  buyingFormat?: string;
  authenticityGuarantee?: boolean;
  returnsAccepted?: boolean;
  description?: string;
  imageUrls?: string[];
  imageDataUrls?: string[];
  searchDepth?: SearchDepth;
}

interface EngineProfile {
  model: string;
  focusRole: string;
  temperature: number;
}

function getEngineProfiles(depth: SearchDepth): EngineProfile[] {
  const pool: EngineProfile[] = [
    {
      model: 'gemini-3.8-flash',
      focusRole: 'Primary Visual Craftsmanship, Typography & Hardware Specialist',
      temperature: 0.15,
    },
    {
      model: 'gemini-3.5-flash',
      focusRole: 'Secondary Label Provenance, Serial Formatting & Era Consistency Auditor',
      temperature: 0.25,
    },
    {
      model: 'gemini-3.8-flash',
      focusRole: 'Tertiary Adversarial Counterfeit Tell & Market Anomaly Specialist',
      temperature: 0.35,
    },
  ];
  return pool.slice(0, Math.max(1, Math.min(3, depth)));
}

async function compressDataUrl(dataUrl: string, maxDim = 1280, quality = 0.82): Promise<{ inlineData: { mimeType: string; data: string } } | null> {
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          const fallback = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
          resolve(fallback ? { inlineData: { mimeType: fallback[1], data: fallback[2] } } : null);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        const match = compressed.match(/^data:([^;]+);base64,(.+)$/);
        resolve(match ? { inlineData: { mimeType: match[1], data: match[2] } } : null);
      };
      img.onerror = () => {
        const fallback = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
        resolve(fallback ? { inlineData: { mimeType: fallback[1], data: fallback[2] } } : null);
      };
      img.src = dataUrl;
    } catch {
      resolve(null);
    }
  });
}

async function fetchImageAsInlinePart(url: string): Promise<{ inlineData: { mimeType: string; data: string } } | null> {
  try {
    if (url.startsWith('data:')) {
      return await compressDataUrl(url);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const blob = await res.blob();
    const reader = new FileReader();
    const asDataUrl: string = await new Promise((resolve, reject) => {
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Read error'));
      reader.readAsDataURL(blob);
    });
    return await compressDataUrl(asDataUrl);
  } catch {
    return null;
  }
}

async function executeSingleEnginePass(
  apiKey: string,
  profile: EngineProfile,
  params: AnalyzeParams,
  imageParts: Array<{ inlineData: { mimeType: string; data: string } }>
): Promise<any> {
  const promptText = `You are a senior luxury, sneaker, watch, card, electronics, and designer apparel authentication specialist acting as: ${profile.focusRole}.
Inspect all listing details and attached photos carefully. If no item title is provided, identify the exact brand, model, and colorway directly from the photos or URL.
Return ONLY a valid JSON object with NO markdown fences.

Listing Title: ${params.title || 'Auto-detect from photos / URL'}
Listing URL: ${params.listingUrl || 'Not provided'}
Category: ${params.category || 'General'}
Condition: ${params.condition || 'Pre-owned'}
Asking Price (GBP): £${params.listingPriceGBP ?? 0}
Marketplace: ${params.marketplace || 'EBAY_GB'}
Seller: ${params.sellerUsername || 'Unknown'} (${params.sellerFeedbackPct ?? 99}% positive, ${params.sellerFeedbackScore ?? 0} feedback)
eBay Authenticity Guarantee: ${params.authenticityGuarantee ? 'Yes' : 'No'}
Returns Accepted: ${params.returnsAccepted ? 'Yes' : 'No'}
${params.description ? `Seller Claims / Notes: ${params.description}` : ''}

Return ONLY valid JSON matching this exact structure:
{
  "identifiedItem": "Exact brand, model, colorway/material",
  "verdict": "Authentic" | "Likely Authentic" | "Inconclusive" | "High Risk" | "Likely Counterfeit",
  "confidencePct": 0-100,
  "authenticityScore": 0-1000,
  "summary": "2-4 sentence forensic verdict explaining key typography, stitching, hardware, label, and pricing findings.",
  "subScores": {
    "visualCraftsmanship": 0-400,
    "tagAndSerialProvenance": 0-250,
    "sellerTrust": 0-200,
    "marketPriceAlignment": 0-150
  },
  "counterfeitThreat": {
    "level": "LOW" | "MODERATE" | "HIGH",
    "note": "1-2 sentences on how heavily replicated this exact model is and primary factory tells."
  },
  "stolenPhotoCheck": {
    "risk": "Low" | "Moderate" | "High",
    "note": "1 sentence assessing whether photos look original domestic shots or stock/stolen catalog photos."
  },
  "sellerRiskAssessment": "1-2 sentence assessment of seller feedback profile and listing risk.",
  "componentBreakdown": [
    { "component": "INNER WASH TAG / LABEL TYPOGRAPHY", "status": "Pass" | "Warning" | "Fail", "detail": "Specific observation" },
    { "component": "MAIN BRAND LABEL & STITCHING", "status": "Pass" | "Warning" | "Fail", "detail": "Specific observation" },
    { "component": "PRIMARY LOGO / HARDWARE / PRINT", "status": "Pass" | "Warning" | "Fail", "detail": "Specific observation" },
    { "component": "MATERIAL & CONSTRUCTION", "status": "Pass" | "Warning" | "Fail", "detail": "Specific observation" }
  ],
  "positiveMarkers": ["Specific verified authentic marker 1", "Specific verified authentic marker 2"],
  "redFlags": ["Specific counterfeit tell or concern 1", "Specific concern 2"],
  "priceAnalysis": {
    "listingPriceGBP": ${Number(params.listingPriceGBP) || 0},
    "estimatedMarketValueGBP": 0,
    "rrpGBP": 0,
    "secondhandLowGBP": 0,
    "secondhandHighGBP": 0,
    "valueForMoneyScore": 5,
    "trendPoints": [310, 330, 315, 345, 335, 350],
    "recentSoldComps": [
      { "title": "Comparable sold listing 1", "priceGBP": 0, "date": "Recent" },
      { "title": "Comparable sold listing 2", "priceGBP": 0, "date": "Recent" }
    ],
    "anomalyAlert": "",
    "assessment": "Fair Market" | "Underpriced / Suspicious" | "Overpriced" | "Unknown",
    "note": "Brief market comparison note"
  },
  "imageObservations": ["Macro photo finding 1", "Macro photo finding 2"],
  "questionsForSeller": ["Specific action or macro photo request 1", "Specific question 2", "Specific question 3"],
  "recommendations": ["Actionable next step 1", "Actionable next step 2"]
}`;

  const fallbackModels = [profile.model, 'gemini-3.5-flash'];
  let lastErr: Error | null = null;

  for (const modelName of fallbackModels) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 25000);

    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ parts: [{ text: promptText }, ...imageParts] }],
            generationConfig: {
              temperature: profile.temperature,
              responseMimeType: 'application/json',
            },
          }),
        }
      );

      clearTimeout(timeoutId);

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw new Error(`Forensic engine unavailable (${res.status}): ${errBody.slice(0, 120)}`);
      }

      const data = await res.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      return JSON.parse(cleaned);
    } catch (err: any) {
      clearTimeout(timeoutId);
      if (err?.name === 'AbortError') {
        lastErr = new Error('Forensic inspection timed out. Please retry with fewer or clearer photos.');
      } else {
        lastErr = err instanceof Error ? err : new Error('Forensic engine pass failed.');
      }
    }
  }

  throw lastErr || new Error('Forensic engine pass failed.');
}

function dedupeStrings(lists: string[][]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      const clean = String(item || '').trim();
      const key = clean.toLowerCase();
      if (clean && !seen.has(key)) {
        seen.add(key);
        out.push(clean);
      }
    }
  }
  return out;
}

export async function analyzeItemAuthenticity(params: AnalyzeParams): Promise<ForensicResult> {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Missing API configuration in environment variables.');
  }

  const depth: SearchDepth = params.searchDepth || 1;
  const profiles = getEngineProfiles(depth);
  const caseId = `STR-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

  const allUrls = [...(params.imageDataUrls || []), ...(params.imageUrls || [])].slice(0, 6);
  const resolvedParts = await Promise.all(allUrls.map(fetchImageAsInlinePart));
  const imageParts = resolvedParts.filter(
    (p): p is { inlineData: { mimeType: string; data: string } } => p !== null
  );

  const settled = await Promise.allSettled(
    profiles.map((profile) => executeSingleEnginePass(apiKey, profile, params, imageParts))
  );

  const successful = settled
    .filter((r): r is PromiseFulfilledResult<any> => r.status === 'fulfilled')
    .map((r) => r.value);

  if (successful.length === 0) {
    const firstRejected = settled.find((r): r is PromiseRejectedResult => r.status === 'rejected');
    throw firstRejected?.reason || new Error('Forensic verification could not be completed. Please retry.');
  }

  const primary = successful[0];
  const count = successful.length;

  const avgScore = Math.round(
    successful.reduce((acc, r) => acc + (Number(r.authenticityScore) || 500), 0) / count
  );
  const avgConfidence = Math.round(
    successful.reduce((acc, r) => acc + (Number(r.confidencePct) || 80), 0) / count
  );

  const avgVisual = Math.round(
    successful.reduce((acc, r) => acc + (Number(r?.subScores?.visualCraftsmanship) || 200), 0) / count
  );
  const avgTag = Math.round(
    successful.reduce((acc, r) => acc + (Number(r?.subScores?.tagAndSerialProvenance) || 125), 0) / count
  );
  const avgSeller = Math.round(
    successful.reduce((acc, r) => acc + (Number(r?.subScores?.sellerTrust) || 100), 0) / count
  );
  const avgMarket = Math.round(
    successful.reduce((acc, r) => acc + (Number(r?.subScores?.marketPriceAlignment) || 75), 0) / count
  );

  const verdict: ForensicResult['verdict'] =
    avgScore >= 820
      ? 'Authentic'
      : avgScore >= 700
      ? 'Likely Authentic'
      : avgScore >= 480
      ? 'Inconclusive'
      : avgScore >= 300
      ? 'High Risk'
      : 'Likely Counterfeit';

  const priceGBP =
    Number(params.listingPriceGBP) || Number(primary?.priceAnalysis?.listingPriceGBP) || 0;
  const isEbay =
    (params.marketplace || '').toUpperCase().includes('EBAY') ||
    (params.listingUrl || '').toLowerCase().includes('ebay') ||
    !params.marketplace;

  const estMarket =
    Math.round(
      successful.reduce(
        (acc, r) => acc + (Number(r?.priceAnalysis?.estimatedMarketValueGBP) || priceGBP),
        0
      ) / count
    ) || priceGBP;

  const consensusBadge =
    count === 1
      ? '1-Engine Scan'
      : count === 2
      ? '2-Engine Cross-Check'
      : '3-Engine Deep Consensus';

  return {
    caseId,
    consensusCount: count,
    consensusBadge,
    identifiedItem: primary.identifiedItem || params.title || 'Inspected Item',
    marketplaceTag: isEbay ? 'EBAY' : 'MARKETPLACE',
    verdict,
    confidencePct: Math.min(99, Math.max(50, avgConfidence)),
    authenticityScore: Math.min(1000, Math.max(0, avgScore)),
    summary: primary.summary || 'Forensic inspection completed.',
    subScores: {
      visualCraftsmanship: Math.min(400, Math.max(0, avgVisual)),
      tagAndSerialProvenance: Math.min(250, Math.max(0, avgTag)),
      sellerTrust: Math.min(200, Math.max(0, avgSeller)),
      marketPriceAlignment: Math.min(150, Math.max(0, avgMarket)),
    },
    counterfeitThreat: {
      level: primary?.counterfeitThreat?.level || 'MODERATE',
      note:
        primary?.counterfeitThreat?.note ||
        'Standard replica vigilance advised for this category.',
    },
    stolenPhotoCheck: {
      risk: primary?.stolenPhotoCheck?.risk || 'Low',
      note:
        primary?.stolenPhotoCheck?.note ||
        'Photos appear consistent with an individual seller listing.',
    },
    buyerProtection: {
      ebayAuthenticityGuarantee: Boolean(params.authenticityGuarantee),
      ebayMoneyBackGuarantee: isEbay,
      vintedVerification: (params.listingUrl || '').toLowerCase().includes('vinted'),
      section75Applies: priceGBP >= 100,
      advice:
        'eBay Money Back Guarantee applies to standard purchases, while UK credit card payments over £100 provide Section 75 protection. Never pay via PayPal Friends & Family or bank transfer.',
    },
    sellerRiskAssessment:
      primary.sellerRiskAssessment ||
      `Seller ${params.sellerUsername || 'listed'} holds ${params.sellerFeedbackPct ?? 99}% feedback (${params.sellerFeedbackScore ?? 0} reviews). Always verify macro tag details.`,
    componentBreakdown: Array.isArray(primary.componentBreakdown) ? primary.componentBreakdown : [],
    positiveMarkers: dedupeStrings(successful.map((r) => r.positiveMarkers)),
    redFlags: dedupeStrings(successful.map((r) => r.redFlags)),
    priceAnalysis: {
      listingPriceGBP: priceGBP,
      estimatedMarketValueGBP: estMarket,
      rrpGBP:
        Number(primary?.priceAnalysis?.rrpGBP) || Math.round(estMarket * 1.4),
      secondhandLowGBP:
        Number(primary?.priceAnalysis?.secondhandLowGBP) || Math.round(estMarket * 0.75),
      secondhandHighGBP:
        Number(primary?.priceAnalysis?.secondhandHighGBP) || Math.round(estMarket * 1.2),
      valueForMoneyScore: Math.min(
        10,
        Math.max(1, Number(primary?.priceAnalysis?.valueForMoneyScore) || 5)
      ),
      trendPoints:
        Array.isArray(primary?.priceAnalysis?.trendPoints) &&
        primary.priceAnalysis.trendPoints.length >= 4
          ? primary.priceAnalysis.trendPoints.map(Number)
          : [320, 340, 310, 355, 330, 345],
      recentSoldComps: Array.isArray(primary?.priceAnalysis?.recentSoldComps)
        ? primary.priceAnalysis.recentSoldComps
        : [],
      anomalyAlert: primary?.priceAnalysis?.anomalyAlert || '',
      assessment: primary?.priceAnalysis?.assessment || 'Fair Market',
      note: primary?.priceAnalysis?.note || 'Compare against verified sold listings.',
    },
    imageObservations: dedupeStrings(successful.map((r) => r.imageObservations)),
    questionsForSeller: dedupeStrings(successful.map((r) => r.questionsForSeller)).slice(0, 5),
    recommendations: dedupeStrings(successful.map((r) => r.recommendations)).slice(0, 5),
  };
}
