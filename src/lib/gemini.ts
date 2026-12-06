export type CurrencyCode = 'GBP' | 'USD' | 'EUR' | 'AUD' | 'CAD' | 'JPY';
export type EngineMode = 'flash' | 'pro';
export type ReportDetailLevel = 'quick' | 'full';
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
  detailLevel: ReportDetailLevel;
  consensusCount?: number;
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
  engineMode?: EngineMode;
  searchDepth?: SearchDepth;
  detailLevel?: ReportDetailLevel;
  modelPreset?: string;
}

function getEnginePool(depth: SearchDepth): string[] {
  if (depth === 3) {
    return ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.5-flash'];
  }
  if (depth === 2) {
    return ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];
  }
  return ['gemini-3.5-flash-lite'];
}

function getFallbackModels(): string[] {
  return ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.5-flash'];
}

async function compressDataUrl(dataUrl: string, maxDim = 960, quality = 0.78): Promise<{ mimeType: string; data: string } | null> {
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.onload = () => {
        try {
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w >= h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
            resolve(match ? { mimeType: match[1], data: match[2] } : null);
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          const compressed = canvas.toDataURL('image/jpeg', quality);
          const match = compressed.match(/^data:([^;]+);base64,(.+)$/);
          resolve(match ? { mimeType: match[1], data: match[2] } : null);
        } catch {
          const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
          resolve(match ? { mimeType: match[1], data: match[2] } : null);
        }
      };
      img.onerror = () => {
        const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
        resolve(match ? { mimeType: match[1], data: match[2] } : null);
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
      const compressed = await compressDataUrl(url, 960, 0.78);
      return compressed ? { inlineData: compressed } : null;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const blob = await res.blob();
    const reader = new FileReader();
    const dataUrl: string = await new Promise((resolve, reject) => {
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    const compressed = await compressDataUrl(dataUrl, 960, 0.78);
    return compressed ? { inlineData: compressed } : null;
  } catch {
    return null;
  }
}

async function callSingleEnginePass(
  model: string,
  apiKey: string,
  promptText: string,
  imageParts: Array<{ inlineData: { mimeType: string; data: string } }>,
  timeoutMs = 55000
): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: promptText }, ...imageParts] }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingLevel: 'LOW' },
          },
        }),
      }
    );

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(`Forensic engine unavailable (${res.status}). ${errBody.slice(0, 100)}`);
    }

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    return JSON.parse(cleaned);
  } finally {
    clearTimeout(timer);
  }
}

function uniqueStrings(lists: string[][], max = 8): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      const clean = String(item || '').trim();
      const key = clean.toLowerCase().slice(0, 60);
      if (clean && !seen.has(key)) {
        seen.add(key);
        out.push(clean);
        if (out.length >= max) return out;
      }
    }
  }
  return out;
}

export async function analyzeItemAuthenticity(params: AnalyzeParams): Promise<ForensicResult> {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Missing forensic API key in environment configuration.');
  }

  const depth: SearchDepth = params.searchDepth || (params.engineMode === 'pro' ? 2 : 1);
  const detailLevel: ReportDetailLevel = params.detailLevel || 'full';
  const caseId = `STR-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

  const allUrls = [...(params.imageDataUrls || []), ...(params.imageUrls || [])].slice(0, 6);
  const imageParts = (await Promise.all(allUrls.map(fetchImageAsInlinePart))).filter(
    Boolean
  ) as Array<{ inlineData: { mimeType: string; data: string } }>;

  const hasTitle = Boolean(params.title && params.title.trim());

  const promptText = `You are SpotTheRep, a senior luxury, sneaker, watch, trading card, electronics, and designer apparel authentication specialist.
Inspect the listing details and attached photos carefully and return a strict JSON object with NO markdown fences. Never mention AI model names or providers in your response.

${hasTitle ? `Listing Title: ${params.title}` : 'Listing Title: Not provided — auto-identify exact brand, model, colorway/material from the photos and URL.'}
${params.listingUrl ? `Listing URL: ${params.listingUrl}` : ''}
Category: ${params.category || 'Auto-detect'}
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

  const pool = getEnginePool(depth);
  const settled = await Promise.allSettled(
    pool.map((model) => callSingleEnginePass(model, apiKey, promptText, imageParts, 55000))
  );

  let validPasses = settled
    .filter((r): r is PromiseFulfilledResult<any> => r.status === 'fulfilled' && r.value)
    .map((r) => r.value);

  if (validPasses.length === 0) {
    for (const fallbackModel of getFallbackModels()) {
      if (pool.includes(fallbackModel)) continue;
      try {
        const res = await callSingleEnginePass(fallbackModel, apiKey, promptText, imageParts, 55000);
        if (res) {
          validPasses = [res];
          break;
        }
      } catch {
        // try next fallback
      }
    }
  }

  if (validPasses.length === 0) {
    const firstErr = settled.find((r): r is PromiseRejectedResult => r.status === 'rejected');
    throw new Error(
      firstErr?.reason?.message || 'Forensic scan timed out. Please try again with fewer photos or single-engine mode.'
    );
  }

  const primary = validPasses[0];
  const count = validPasses.length;

  const avgScore = Math.round(
    validPasses.reduce((acc, p) => acc + (Number(p.authenticityScore) || 500), 0) / count
  );
  const avgConfidence = Math.min(
    99,
    Math.max(
      50,
      Math.round(
        validPasses.reduce((acc, p) => acc + (Number(p.confidencePct) || 85), 0) / count +
          (count > 1 ? 3 : 0)
      )
    )
  );

  const priceGBP =
    Number(params.listingPriceGBP) || Number(primary?.priceAnalysis?.listingPriceGBP) || 0;
  const isEbay = (params.marketplace || '').toUpperCase().includes('EBAY') || !params.marketplace;

  const estMarket = Math.round(
    validPasses.reduce(
      (acc, p) => acc + (Number(p?.priceAnalysis?.estimatedMarketValueGBP) || priceGBP),
      0
    ) / count
  );

  return {
    caseId,
    detailLevel,
    consensusCount: count,
    consensusBadge: count > 1 ? `${count}-Engine Consensus` : 'Single-Engine Scan',
    identifiedItem: primary.identifiedItem || params.title || 'Audited Item',
    marketplaceTag: isEbay ? 'EBAY' : 'MARKETPLACE',
    verdict:
      avgScore >= 750
        ? 'Likely Authentic'
        : avgScore >= 450
        ? 'Inconclusive'
        : 'High Risk',
    confidencePct: avgConfidence,
    authenticityScore: Math.min(1000, Math.max(0, avgScore)),
    summary: primary.summary || 'Forensic inspection completed.',
    subScores: {
      visualCraftsmanship: Math.min(
        400,
        Math.max(
          0,
          Math.round(
            validPasses.reduce(
              (a, p) => a + (Number(p?.subScores?.visualCraftsmanship) || 200),
              0
            ) / count
          )
        )
      ),
      tagAndSerialProvenance: Math.min(
        250,
        Math.max(
          0,
          Math.round(
            validPasses.reduce(
              (a, p) => a + (Number(p?.subScores?.tagAndSerialProvenance) || 125),
              0
            ) / count
          )
        )
      ),
      sellerTrust: Math.min(
        200,
        Math.max(
          0,
          Math.round(
            validPasses.reduce((a, p) => a + (Number(p?.subScores?.sellerTrust) || 100), 0) /
              count
          )
        )
      ),
      marketPriceAlignment: Math.min(
        150,
        Math.max(
          0,
          Math.round(
            validPasses.reduce(
              (a, p) => a + (Number(p?.subScores?.marketPriceAlignment) || 75),
              0
            ) / count
          )
        )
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
    positiveMarkers: uniqueStrings(validPasses.map((p) => p.positiveMarkers || []), 8),
    redFlags: uniqueStrings(validPasses.map((p) => p.redFlags || []), 8),
    priceAnalysis: {
      listingPriceGBP: priceGBP,
      estimatedMarketValueGBP: estMarket,
      rrpGBP:
        Number(primary?.priceAnalysis?.rrpGBP) || Math.round((estMarket || priceGBP) * 1.4),
      secondhandLowGBP:
        Number(primary?.priceAnalysis?.secondhandLowGBP) ||
        Math.round((estMarket || priceGBP) * 0.75),
      secondhandHighGBP:
        Number(primary?.priceAnalysis?.secondhandHighGBP) ||
        Math.round((estMarket || priceGBP) * 1.2),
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
    imageObservations: uniqueStrings(validPasses.map((p) => p.imageObservations || []), 6),
    questionsForSeller: uniqueStrings(validPasses.map((p) => p.questionsForSeller || []), 6),
    recommendations: uniqueStrings(validPasses.map((p) => p.recommendations || []), 6),
  };
}
