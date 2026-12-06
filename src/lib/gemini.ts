export type CurrencyCode = 'GBP' | 'USD' | 'EUR' | 'AUD' | 'CAD' | 'JPY';
export type EngineMode = 'flash' | 'pro';
export type ReportDetailLevel = 'quick' | 'full';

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
  detailLevel: ReportDetailLevel;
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
  engineMode?: EngineMode;
  detailLevel?: ReportDetailLevel;
  modelPreset?: string;
}

function getModelFallbackChain(mode: EngineMode): string[] {
  if (mode === 'pro') {
    return ['gemini-2.5-pro', 'gemini-2.5-flash'];
  }
  return ['gemini-2.5-flash', 'gemini-2.5-pro'];
}

async function fetchImageAsInlinePart(
  url: string
): Promise<{ inlineData: { mimeType: string; data: string } } | null> {
  try {
    if (url.startsWith('data:')) {
      const match = url.match(/^data:([^;]+);base64,(.+)$/);
      if (!match) return null;
      return { inlineData: { mimeType: match[1], data: match[2] } };
    }
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const mimeType = blob.type || 'image/jpeg';
    const buffer = await blob.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return { inlineData: { mimeType, data: btoa(binary) } };
  } catch {
    return null;
  }
}

export async function analyzeItemAuthenticity(params: AnalyzeParams): Promise<ForensicResult> {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Missing VITE_GEMINI_API_KEY in environment variables.');
  }

  const mode: EngineMode = params.engineMode || 'flash';
  const detailLevel: ReportDetailLevel = params.detailLevel || 'full';
  const models = getModelFallbackChain(mode);
  const caseId = `STR-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

  const allUrls = [...(params.imageDataUrls || []), ...(params.imageUrls || [])].slice(0, 6);
  const imageParts = (await Promise.all(allUrls.map(fetchImageAsInlinePart))).filter(Boolean);

  const suppliedTitle = (params.title || '').trim();
  const titleLine = suppliedTitle
    ? suppliedTitle
    : 'Not supplied — automatically identify the exact brand, model, and edition from the attached photos.';

  const promptText = `You are SpotTheRep, a senior luxury, sneaker, watch, card, and designer apparel authentication specialist.
Inspect the listing details and attached photos carefully and return a strict JSON object with NO markdown fences.
If no listing title is supplied, automatically detect the exact brand, model, and colorway/edition from the visual evidence in the photos.

Listing Title: ${titleLine}
Category: ${params.category || 'General'}
Condition: ${params.condition || 'Pre-owned'}
Asking Price (GBP): £${params.listingPriceGBP ?? 0}
Marketplace: ${params.marketplace || 'EBAY_GB'}
Seller: ${params.sellerUsername || 'Unknown'} (${params.sellerFeedbackPct ?? 99}% positive, ${params.sellerFeedbackScore ?? 0} feedback)
eBay Authenticity Guarantee: ${params.authenticityGuarantee ? 'Yes' : 'No'}
Returns Accepted: ${params.returnsAccepted ? 'Yes' : 'No'}
${params.modelPreset ? `Target Model Rulebook: ${params.modelPreset}` : ''}
${params.description ? `Notes/Description: ${params.description}` : ''}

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
  "positiveMarkers": ["Specific verified authentic marker 1", "Specific verified marker 2"],
  "redFlags": ["Specific counterfeit tell or concern 1", "Specific concern 2"],
  "priceAnalysis": {
    "listingPriceGBP": ${Number(params.listingPriceGBP) || 0},
    "estimatedMarketValueGBP": number,
    "rrpGBP": number,
    "secondhandLowGBP": number,
    "secondhandHighGBP": number,
    "valueForMoneyScore": 1-10,
    "trendPoints": [6 realistic monthly GBP price points],
    "recentSoldComps": [
      { "title": "Comparable sold listing 1", "priceGBP": number, "date": "Recent" },
      { "title": "Comparable sold listing 2", "priceGBP": number, "date": "Recent" }
    ],
    "anomalyAlert": "Optional warning string if asking price is suspiciously below market value, or empty string",
    "assessment": "Fair Market" | "Underpriced / Suspicious" | "Overpriced" | "Unknown",
    "note": "Brief market comparison note"
  },
  "imageObservations": ["Macro photo finding 1", "Macro photo finding 2"],
  "questionsForSeller": ["Specific action or macro photo request 1", "Specific question 2", "Specific question 3"],
  "recommendations": ["Actionable next step 1", "Actionable next step 2"]
}`;

  let lastError: Error | null = null;

  for (const model of models) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: promptText }, ...imageParts] }],
            generationConfig: {
              temperature: 0.2,
              responseMimeType: 'application/json',
            },
          }),
        }
      );

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw new Error(`Engine error (${res.status}): ${errBody.slice(0, 180)}`);
      }

      const data = await res.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      const parsed = JSON.parse(cleaned);

      const priceGBP =
        Number(params.listingPriceGBP) || Number(parsed?.priceAnalysis?.listingPriceGBP) || 0;
      const isEbay = (params.marketplace || '').toUpperCase().includes('EBAY') || !params.marketplace;

      return {
        caseId,
        detailLevel,
        identifiedItem: parsed.identifiedItem || suppliedTitle || 'Identified Item',
        marketplaceTag: isEbay ? 'EBAY' : 'MARKETPLACE',
        verdict: parsed.verdict || 'Inconclusive',
        confidencePct: Math.min(99, Math.max(50, Number(parsed.confidencePct) || 85)),
        authenticityScore: Math.min(1000, Math.max(0, Number(parsed.authenticityScore) || 500)),
        summary: parsed.summary || 'Forensic inspection completed.',
        subScores: {
          visualCraftsmanship: Math.min(
            400,
            Math.max(0, Number(parsed?.subScores?.visualCraftsmanship) || 200)
          ),
          tagAndSerialProvenance: Math.min(
            250,
            Math.max(0, Number(parsed?.subScores?.tagAndSerialProvenance) || 125)
          ),
          sellerTrust: Math.min(200, Math.max(0, Number(parsed?.subScores?.sellerTrust) || 100)),
          marketPriceAlignment: Math.min(
            150,
            Math.max(0, Number(parsed?.subScores?.marketPriceAlignment) || 75)
          ),
        },
        counterfeitThreat: {
          level: parsed?.counterfeitThreat?.level || 'MODERATE',
          note:
            parsed?.counterfeitThreat?.note ||
            'Standard replica vigilance advised for this category.',
        },
        stolenPhotoCheck: {
          risk: parsed?.stolenPhotoCheck?.risk || 'Low',
          note:
            parsed?.stolenPhotoCheck?.note ||
            'Photos appear consistent with an individual seller listing.',
        },
        buyerProtection: {
          ebayAuthenticityGuarantee: Boolean(params.authenticityGuarantee),
          ebayMoneyBackGuarantee: isEbay,
          vintedVerification: false,
          section75Applies: priceGBP >= 100,
          advice:
            'eBay Money Back Guarantee applies to standard purchases, while UK credit card payments over £100 provide Section 75 protection. Never pay via PayPal Friends & Family or bank transfer.',
        },
        sellerRiskAssessment:
          parsed.sellerRiskAssessment ||
          `Seller ${params.sellerUsername || 'listed'} holds ${params.sellerFeedbackPct ?? 99}% feedback (${params.sellerFeedbackScore ?? 0} reviews). Always verify macro tag details.`,
        componentBreakdown: Array.isArray(parsed.componentBreakdown)
          ? parsed.componentBreakdown
          : [],
        positiveMarkers: Array.isArray(parsed.positiveMarkers) ? parsed.positiveMarkers : [],
        redFlags: Array.isArray(parsed.redFlags) ? parsed.redFlags : [],
        priceAnalysis: {
          listingPriceGBP: priceGBP,
          estimatedMarketValueGBP:
            Number(parsed?.priceAnalysis?.estimatedMarketValueGBP) || priceGBP,
          rrpGBP:
            Number(parsed?.priceAnalysis?.rrpGBP) ||
            Math.round((Number(parsed?.priceAnalysis?.estimatedMarketValueGBP) || priceGBP) * 1.4),
          secondhandLowGBP:
            Number(parsed?.priceAnalysis?.secondhandLowGBP) ||
            Math.round((Number(parsed?.priceAnalysis?.estimatedMarketValueGBP) || priceGBP) * 0.75),
          secondhandHighGBP:
            Number(parsed?.priceAnalysis?.secondhandHighGBP) ||
            Math.round((Number(parsed?.priceAnalysis?.estimatedMarketValueGBP) || priceGBP) * 1.2),
          valueForMoneyScore: Math.min(
            10,
            Math.max(1, Number(parsed?.priceAnalysis?.valueForMoneyScore) || 5)
          ),
          trendPoints:
            Array.isArray(parsed?.priceAnalysis?.trendPoints) &&
            parsed.priceAnalysis.trendPoints.length >= 4
              ? parsed.priceAnalysis.trendPoints.map(Number)
              : [320, 340, 310, 355, 330, 345],
          recentSoldComps: Array.isArray(parsed?.priceAnalysis?.recentSoldComps)
            ? parsed.priceAnalysis.recentSoldComps
            : [],
          anomalyAlert: parsed?.priceAnalysis?.anomalyAlert || '',
          assessment: parsed?.priceAnalysis?.assessment || 'Fair Market',
          note: parsed?.priceAnalysis?.note || 'Compare against verified sold listings.',
        },
        imageObservations: Array.isArray(parsed.imageObservations) ? parsed.imageObservations : [],
        questionsForSeller: Array.isArray(parsed.questionsForSeller)
          ? parsed.questionsForSeller
          : [],
        recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations : [],
      };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('Forensic scan failed');
    }
  }

  throw lastError || new Error('All AI forensic engines were unavailable. Please retry.');
}
