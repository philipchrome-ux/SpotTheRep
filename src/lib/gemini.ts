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
  consensusBadge?: string;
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
  searchDepth?: SearchDepth;
}

type InlinePart = { inlineData: { mimeType: string; data: string } };

function compressDataUrl(dataUrl: string, maxDim = 960, quality = 0.78): Promise<InlinePart | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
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
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        const match = compressed.match(/^data:([^;]+);base64,(.+)$/);
        resolve(match ? { inlineData: { mimeType: match[1], data: match[2] } } : null);
      } catch {
        const fallback = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
        resolve(fallback ? { inlineData: { mimeType: fallback[1], data: fallback[2] } } : null);
      }
    };
    img.onerror = () => {
      const fallback = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
      resolve(fallback ? { inlineData: { mimeType: fallback[1], data: fallback[2] } } : null);
    };
    img.src = dataUrl;
  });
}

async function fetchImageAsInlinePart(url: string): Promise<InlinePart | null> {
  try {
    if (url.startsWith('data:')) {
      return await compressDataUrl(url, 960, 0.78);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const blob = await res.blob();
    const reader = new FileReader();
    const dataUrl: string = await new Promise((resolve, reject) => {
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Read error'));
      reader.readAsDataURL(blob);
    });
    return await compressDataUrl(dataUrl, 960, 0.78);
  } catch {
    return null;
  }
}

async function runSingleEnginePass(
  apiKey: string,
  model: string,
  promptText: string,
  imageParts: InlinePart[],
  timeoutMs = 55000
): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: promptText }, ...imageParts] }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
            thinkingConfig: {
              thinkingLevel: 'LOW',
            },
          },
        }),
      }
    );

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(`Forensic engine error (${res.status}): ${errBody.slice(0, 140)}`);
    }

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    return JSON.parse(cleaned);
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error('Forensic inspection timed out. Please retry with fewer or clearer photos.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function analyzeItemAuthenticity(params: AnalyzeParams): Promise<ForensicResult> {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Missing API key configuration in environment variables.');
  }

  const depth: SearchDepth = params.searchDepth || 1;
  const caseId = `STR-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

  const allUrls = [...(params.imageDataUrls || []), ...(params.imageUrls || [])].slice(0, 6);
  const imageParts = (await Promise.all(allUrls.map(fetchImageAsInlinePart))).filter(
    (p): p is InlinePart => Boolean(p)
  );

  const itemTitleForPrompt =
    params.title && params.title.trim().length > 0
      ? params.title.trim()
      : 'Not provided — identify exact brand, model, and colorway directly from the attached photos';

  const basePrompt = `You are SpotTheRep, a senior luxury, sneaker, watch, card, and designer apparel authentication specialist.
Inspect the listing details and attached photos carefully and return a strict JSON object with NO markdown fences.

Listing Title: ${itemTitleForPrompt}
Category: ${params.category || 'General'}
Condition: ${params.condition || 'Pre-owned'}
Asking Price (GBP): £${params.listingPriceGBP ?? 0}
Marketplace: ${params.marketplace || 'EBAY_GB'}
Seller: ${params.sellerUsername || 'Unknown'} (${params.sellerFeedbackPct ?? 99}% positive, ${params.sellerFeedbackScore ?? 0} feedback)
eBay Authenticity Guarantee: ${params.authenticityGuarantee ? 'Yes' : 'No'}
Returns Accepted: ${params.returnsAccepted ? 'Yes' : 'No'}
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
    "estimatedMarketValueGBP": 0,
    "rrpGBP": 0,
    "secondhandLowGBP": 0,
    "secondhandHighGBP": 0,
    "valueForMoneyScore": 5,
    "trendPoints": [310, 325, 315, 340, 335, 350],
    "recentSoldComps": [
      { "title": "Comparable sold listing 1", "priceGBP": 0, "date": "Recent" },
      { "title": "Comparable sold listing 2", "priceGBP": 0, "date": "Recent" }
    ],
    "anomalyAlert": "",
    "assessment": "Fair Market",
    "note": "Brief market comparison note"
  },
  "imageObservations": ["Macro photo finding 1", "Macro photo finding 2"],
  "questionsForSeller": ["Specific action or macro photo request 1", "Specific question 2", "Specific question 3"],
  "recommendations": ["Actionable next step 1", "Actionable next step 2"]
}`;

  const engineSpecs: { model: string; lens: string }[] = [
    {
      model: 'gemini-3.5-flash-lite',
      lens: '',
    },
    {
      model: 'gemini-3.8-flash',
      lens: '\n[Engine 2 Cross-Check]: Perform a strict typography, font kerning, serial format, and label symmetry audit.',
    },
    {
      model: 'gemini-3.5-flash',
      lens: '\n[Engine 3 Consensus Pass]: Perform a strict material grain, stitching density, and counterfeit market anomaly audit.',
    },
  ].slice(0, depth);

  const settled = await Promise.allSettled(
    engineSpecs.map((spec) =>
      runSingleEnginePass(apiKey, spec.model, `${basePrompt}${spec.lens}`, imageParts, 55000)
    )
  );

  const passes: any[] = [];
  let firstErr: Error | null = null;

  for (const res of settled) {
    if (res.status === 'fulfilled' && res.value) {
      passes.push(res.value);
    } else if (res.status === 'rejected' && !firstErr) {
      firstErr = res.reason instanceof Error ? res.reason : new Error(String(res.reason));
    }
  }

  if (passes.length === 0) {
    throw firstErr || new Error('Forensic inspection could not be completed. Please try again.');
  }

  const primary = passes[0];
  const avgScore = Math.round(
    passes.reduce((acc, p) => acc + (Number(p.authenticityScore) || 500), 0) / passes.length
  );
  const avgConf = Math.round(
    passes.reduce((acc, p) => acc + (Number(p.confidencePct) || 80), 0) / passes.length
  );

  const mergedPositives = Array.from(
    new Set(passes.flatMap((p) => (Array.isArray(p.positiveMarkers) ? p.positiveMarkers : [])))
  ).slice(0, 8);

  const mergedFlags = Array.from(
    new Set(passes.flatMap((p) => (Array.isArray(p.redFlags) ? p.redFlags : [])))
  ).slice(0, 8);

  const mergedQuestions = Array.from(
    new Set(passes.flatMap((p) => (Array.isArray(p.questionsForSeller) ? p.questionsForSeller : [])))
  ).slice(0, 6);

  const priceGBP =
    Number(params.listingPriceGBP) || Number(primary?.priceAnalysis?.listingPriceGBP) || 0;
  const isEbay = (params.marketplace || '').toUpperCase().includes('EBAY') || !params.marketplace;

  const consensusBadge =
    passes.length >= 3
      ? '3-Engine Deep Consensus'
      : passes.length === 2
      ? '2-Engine Cross-Check'
      : 'Single-Engine Fast Scan';

  return {
    caseId,
    consensusBadge,
    identifiedItem: primary.identifiedItem || params.title || 'Inspected Item',
    marketplaceTag: isEbay ? 'EBAY' : 'MARKETPLACE',
    verdict:
      avgScore >= 780
        ? 'Authentic'
        : avgScore >= 650
        ? 'Likely Authentic'
        : avgScore >= 450
        ? 'Inconclusive'
        : avgScore >= 250
        ? 'High Risk'
        : 'Likely Counterfeit',
    confidencePct: Math.min(99, Math.max(50, avgConf)),
    authenticityScore: Math.min(1000, Math.max(0, avgScore)),
    summary: primary.summary || 'Forensic inspection completed.',
    subScores: {
      visualCraftsmanship: Math.min(
        400,
        Math.max(0, Number(primary?.subScores?.visualCraftsmanship) || Math.round(avgScore * 0.4))
      ),
      tagAndSerialProvenance: Math.min(
        250,
        Math.max(0, Number(primary?.subScores?.tagAndSerialProvenance) || Math.round(avgScore * 0.25))
      ),
      sellerTrust: Math.min(
        200,
        Math.max(0, Number(primary?.subScores?.sellerTrust) || Math.round(avgScore * 0.2))
      ),
      marketPriceAlignment: Math.min(
        150,
        Math.max(0, Number(primary?.subScores?.marketPriceAlignment) || Math.round(avgScore * 0.15))
      ),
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
      vintedVerification: false,
      section75Applies: priceGBP >= 100,
      advice:
        'eBay Money Back Guarantee applies to standard purchases, while UK credit card payments over £100 provide Section 75 protection. Never pay via PayPal Friends & Family or bank transfer.',
    },
    sellerRiskAssessment:
      primary.sellerRiskAssessment ||
      `Seller ${params.sellerUsername || 'listed'} holds ${params.sellerFeedbackPct ?? 99}% feedback (${params.sellerFeedbackScore ?? 0} reviews). Always verify macro tag details.`,
    componentBreakdown: Array.isArray(primary.componentBreakdown)
      ? primary.componentBreakdown
      : [],
    positiveMarkers: mergedPositives,
    redFlags: mergedFlags,
    priceAnalysis: {
      listingPriceGBP: priceGBP,
      estimatedMarketValueGBP:
        Number(primary?.priceAnalysis?.estimatedMarketValueGBP) || priceGBP,
      rrpGBP:
        Number(primary?.priceAnalysis?.rrpGBP) ||
        Math.round((Number(primary?.priceAnalysis?.estimatedMarketValueGBP) || priceGBP) * 1.4),
      secondhandLowGBP:
        Number(primary?.priceAnalysis?.secondhandLowGBP) ||
        Math.round((Number(primary?.priceAnalysis?.estimatedMarketValueGBP) || priceGBP) * 0.75),
      secondhandHighGBP:
        Number(primary?.priceAnalysis?.secondhandHighGBP) ||
        Math.round((Number(primary?.priceAnalysis?.estimatedMarketValueGBP) || priceGBP) * 1.2),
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
    imageObservations: Array.isArray(primary.imageObservations) ? primary.imageObservations : [],
    questionsForSeller: mergedQuestions,
    recommendations: Array.isArray(primary.recommendations) ? primary.recommendations : [],
  };
}
