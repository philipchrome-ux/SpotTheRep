import { GoogleGenerativeAI, SchemaType } from '@google/generative-ai';

export type CurrencyCode = 'USD' | 'GBP' | 'EUR' | 'AUD' | 'CAD' | 'JPY';
export type EngineMode = 'flash' | 'pro';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  name: string;
  rateFromGBP: number;
}

export const SUPPORTED_CURRENCIES: CurrencyConfig[] = [
  { code: 'USD', symbol: '$', name: 'US Dollar', rateFromGBP: 1.27 },
  { code: 'GBP', symbol: '£', name: 'British Pound', rateFromGBP: 1.0 },
  { code: 'EUR', symbol: '€', name: 'Euro', rateFromGBP: 1.17 },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', rateFromGBP: 1.93 },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar', rateFromGBP: 1.76 },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', rateFromGBP: 193.0 },
];

export function getCurrencyConfig(code: CurrencyCode): CurrencyConfig {
  return SUPPORTED_CURRENCIES.find((c) => c.code === code) || SUPPORTED_CURRENCIES[0];
}

export function convertFromGBP(amountGBP: number, target: CurrencyCode): number {
  const cfg = getCurrencyConfig(target);
  return amountGBP * cfg.rateFromGBP;
}

export function convertToGBP(amount: number, source: CurrencyCode): number {
  const cfg = getCurrencyConfig(source);
  return amount / cfg.rateFromGBP;
}

export function formatMoney(amountGBP: number, currency: CurrencyCode): string {
  const cfg = getCurrencyConfig(currency);
  const converted = convertFromGBP(amountGBP, currency);
  if (currency === 'JPY') {
    return `${cfg.symbol}${Math.round(converted).toLocaleString()}`;
  }
  return `${cfg.symbol}${converted.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export interface ForensicEvidencePoint {
  area: string;
  status: 'pass' | 'warning' | 'fail';
  observation: string;
  benchmark: string;
}

export interface ForensicResult {
  identifiedItem: string;
  brand: string;
  category: string;
  authenticityScore: number; // 0 to 1000
  verdict: 'HIGH CONFIDENCE AUTHENTIC' | 'INCONCLUSIVE / NEEDS MORE PHOTOS' | 'HIGH COUNTERFEIT RISK';
  confidenceLevel: 'High' | 'Medium' | 'Low';
  executiveSummary: string;
  redFlags: string[];
  positiveMarkers: string[];
  evidenceBreakdown: ForensicEvidencePoint[];
  missingPhotoRequests: string[];
  priceAnalysis: {
    listingPriceGBP: number;
    estimatedMarketLowGBP: number;
    estimatedMarketHighGBP: number;
    priceVerdict: string;
  };
  disputeSummary: string;
  modelUsed?: string;
}

const API_KEY = import.meta.env.VITE_GEMINI_API_KEY || '';

function getClient(): GoogleGenerativeAI {
  if (!API_KEY) {
    throw new Error('Missing VITE_GEMINI_API_KEY in Vercel environment variables.');
  }
  return new GoogleGenerativeAI(API_KEY);
}

const FORENSIC_SCHEMA = {
  type: SchemaType.OBJECT,
  properties: {
    identifiedItem: { type: SchemaType.STRING },
    brand: { type: SchemaType.STRING },
    category: { type: SchemaType.STRING },
    authenticityScore: { type: SchemaType.NUMBER },
    verdict: {
      type: SchemaType.STRING,
      enum: ['HIGH CONFIDENCE AUTHENTIC', 'INCONCLUSIVE / NEEDS MORE PHOTOS', 'HIGH COUNTERFEIT RISK'],
    },
    confidenceLevel: {
      type: SchemaType.STRING,
      enum: ['High', 'Medium', 'Low'],
    },
    executiveSummary: { type: SchemaType.STRING },
    redFlags: {
      type: SchemaType.ARRAY,
      items: { type: SchemaType.STRING },
    },
    positiveMarkers: {
      type: SchemaType.ARRAY,
      items: { type: SchemaType.STRING },
    },
    evidenceBreakdown: {
      type: SchemaType.ARRAY,
      items: {
        type: SchemaType.OBJECT,
        properties: {
          area: { type: SchemaType.STRING },
          status: { type: SchemaType.STRING, enum: ['pass', 'warning', 'fail'] },
          observation: { type: SchemaType.STRING },
          benchmark: { type: SchemaType.STRING },
        },
        required: ['area', 'status', 'observation', 'benchmark'],
      },
    },
    missingPhotoRequests: {
      type: SchemaType.ARRAY,
      items: { type: SchemaType.STRING },
    },
    priceAnalysis: {
      type: SchemaType.OBJECT,
      properties: {
        listingPriceGBP: { type: SchemaType.NUMBER },
        estimatedMarketLowGBP: { type: SchemaType.NUMBER },
        estimatedMarketHighGBP: { type: SchemaType.NUMBER },
        priceVerdict: { type: SchemaType.STRING },
      },
      required: ['listingPriceGBP', 'estimatedMarketLowGBP', 'estimatedMarketHighGBP', 'priceVerdict'],
    },
    disputeSummary: { type: SchemaType.STRING },
  },
  required: [
    'identifiedItem',
    'brand',
    'category',
    'authenticityScore',
    'verdict',
    'confidenceLevel',
    'executiveSummary',
    'redFlags',
    'positiveMarkers',
    'evidenceBreakdown',
    'missingPhotoRequests',
    'priceAnalysis',
    'disputeSummary',
  ],
};

function getModelFallbackChain(mode: EngineMode): string[] {
  if (mode === 'pro') {
    return ['gemini-3.5-pro', 'gemini-3.5-flash', 'gemini-3.5-flash-lite'];
  }
  return ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.0-flash'];
}

async function generateWithFallback(
  mode: EngineMode,
  parts: any[]
): Promise<{ text: string; modelUsed: string }> {
  const genAI = getClient();
  const candidates = getModelFallbackChain(mode);
  let lastError: any = null;

  for (const modelName of candidates) {
    try {
      const model = genAI.getGenerativeModel({
        model: modelName,
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: FORENSIC_SCHEMA as any,
          temperature: 0.15,
        },
      });

      const response = await model.generateContent(parts);
      const text = response.response.text();
      if (text) {
        return { text, modelUsed: modelName };
      }
    } catch (err: any) {
      lastError = err;
      const msg = String(err?.message || '');
      const isModelNotFound =
        msg.includes('404') ||
        msg.includes('not found') ||
        msg.includes('no longer available') ||
        msg.includes('not supported');

      if (!isModelNotFound) {
        throw err;
      }
      // Otherwise continue to the next model in the fallback chain
    }
  }

  throw lastError || new Error('All Gemini models failed to respond.');
}

export interface AnalyzeItemInput {
  title?: string;
  listingUrl?: string;
  priceGBP?: number;
  sellerNotes?: string;
  imageBase64List?: { mimeType: string; data: string }[];
  imageUrls?: string[];
  mode?: EngineMode;
}

async function fetchImageUrlAsInlineData(
  url: string
): Promise<{ inlineData: { mimeType: string; data: string } } | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const arrayBuffer = await blob.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return {
      inlineData: {
        mimeType: blob.type || 'image/jpeg',
        data: btoa(binary),
      },
    };
  } catch {
    return null;
  }
}

export async function analyzeItemAuthenticity(input: AnalyzeItemInput): Promise<ForensicResult> {
  const mode = input.mode || 'flash';
  const parts: any[] = [];

  const prompt = `You are SpotTheRep, a world-class forensic authentication specialist across ALL retail categories (luxury fashion, sneakers, watches, electronics, trading cards, collectibles, cameras, musical instruments, tools, cosmetics, automotive parts, etc.).

Analyze the provided photos and listing metadata to determine authenticity on a 0–1000 scale:
- 750–1000: HIGH CONFIDENCE AUTHENTIC
- 450–749: INCONCLUSIVE / NEEDS MORE PHOTOS
- 0–449: HIGH COUNTERFEIT RISK

Automatically identify the exact item name, brand, model, and category from the visual evidence even if no title is supplied.
Inspect typography, stitching/build tolerances, serial formatting, materials, hardware/packaging, holograms, and price realism.

Metadata provided:
- Title hint (if any): ${input.title || 'Not provided — identify automatically from images'}
- Listing URL: ${input.listingUrl || 'Not provided'}
- Asking Price (GBP): ${typeof input.priceGBP === 'number' && input.priceGBP > 0 ? input.priceGBP.toFixed(2) : 'Not provided'}
- Seller Claims / Notes: ${input.sellerNotes || 'None'}

Return strictly valid JSON matching the schema.`;

  parts.push({ text: prompt });

  if (input.imageBase64List && input.imageBase64List.length > 0) {
    for (const img of input.imageBase64List.slice(0, 12)) {
      parts.push({
        inlineData: {
          mimeType: img.mimeType || 'image/jpeg',
          data: img.data,
        },
      });
    }
  }

  if (input.imageUrls && input.imageUrls.length > 0) {
    const fetched = await Promise.all(
      input.imageUrls.slice(0, 6).map((url) => fetchImageUrlAsInlineData(url))
    );
    for (const item of fetched) {
      if (item) parts.push(item);
    }
  }

  const { text, modelUsed } = await generateWithFallback(mode, parts);
  const parsed = JSON.parse(text) as ForensicResult;
  parsed.modelUsed = modelUsed;
  return parsed;
}

export async function analyzeBatchItems(
  items: AnalyzeItemInput[],
  mode: EngineMode = 'flash'
): Promise<ForensicResult[]> {
  const results: ForensicResult[] = [];
  for (const item of items) {
    const res = await analyzeItemAuthenticity({ ...item, mode });
    results.push(res);
  }
  return results;
}
