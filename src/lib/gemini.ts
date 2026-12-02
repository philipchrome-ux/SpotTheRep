import { GoogleGenerativeAI } from '@google/generative-ai';

export type CurrencyCode = 'GBP' | 'USD' | 'EUR' | 'AUD' | 'CAD' | 'JPY';
export type EngineMode = 'fast' | 'deep';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  rateFromGBP: number;
  locale: string;
}

export const SUPPORTED_CURRENCIES: CurrencyConfig[] = [
  { code: 'USD', symbol: '$', rateFromGBP: 1.27, locale: 'en-US' },
  { code: 'GBP', symbol: '£', rateFromGBP: 1.0, locale: 'en-GB' },
  { code: 'EUR', symbol: '€', rateFromGBP: 1.17, locale: 'de-DE' },
  { code: 'AUD', symbol: 'A$', rateFromGBP: 1.94, locale: 'en-AU' },
  { code: 'CAD', symbol: 'C$', rateFromGBP: 1.76, locale: 'en-CA' },
  { code: 'JPY', symbol: '¥', rateFromGBP: 192.0, locale: 'ja-JP' },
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
  return new Intl.NumberFormat(cfg.locale, {
    style: 'currency',
    currency: cfg.code,
    maximumFractionDigits: currency === 'JPY' ? 0 : 2,
  }).format(converted);
}

export interface EvidenceMarker {
  category: string;
  observation: string;
  status: 'pass' | 'warning' | 'fail';
}

export interface PriceAnalysis {
  listingPriceGBP: number;
  marketAverageGBP: number;
  marketLowGBP: number;
  marketHighGBP: number;
  verdict: string;
  explanation: string;
}

export interface ForensicResult {
  identifiedItem: string;
  category: string;
  authenticityScore: number; // 0 to 1000
  verdict: 'AUTHENTIC' | 'CAUTION' | 'HIGH RISK';
  confidenceLevel: 'High' | 'Medium' | 'Low';
  summary: string;
  evidenceMarkers: EvidenceMarker[];
  redFlags: string[];
  positiveSignals: string[];
  priceAnalysis?: PriceAnalysis;
  sellerRiskNotes: string;
  recommendedNextSteps: string[];
  disputeEvidenceText: string;
}

export interface AuditInput {
  title?: string;
  description?: string;
  priceGBP?: number;
  sellerName?: string;
  sellerFeedbackScore?: number;
  sellerFeedbackPercent?: string;
  listingUrl?: string;
  condition?: string;
  category?: string;
  imageBase64List?: { data: string; mimeType: string }[];
  mode?: EngineMode;
}

const SYSTEM_PROMPT = `You are SpotTheRep, a global forensic authentication and counterfeit-detection AI covering ALL product categories (electronics, luxury goods, sneakers, watches, trading cards, collectibles, auto parts, cosmetics, tools, instruments, and apparel).
Analyze the provided listing details and/or images objectively without geographic or brand bias.
Return ONLY valid JSON matching this exact schema:
{
  "identifiedItem": "string",
  "category": "string",
  "authenticityScore": 0,
  "verdict": "AUTHENTIC | CAUTION | HIGH RISK",
  "confidenceLevel": "High | Medium | Low",
  "summary": "string",
  "evidenceMarkers": [
    { "category": "string", "observation": "string", "status": "pass | warning | fail" }
  ],
  "redFlags": ["string"],
  "positiveSignals": ["string"],
  "priceAnalysis": {
    "listingPriceGBP": 0,
    "marketAverageGBP": 0,
    "marketLowGBP": 0,
    "marketHighGBP": 0,
    "verdict": "string",
    "explanation": "string"
  },
  "sellerRiskNotes": "string",
  "recommendedNextSteps": ["string"],
  "disputeEvidenceText": "string"
}`;

export async function analyzeItemAuthenticity(input: AuditInput): Promise<ForensicResult> {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Missing VITE_GEMINI_API_KEY in environment configuration.');
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const modelName = input.mode === 'deep' ? 'gemini-2.5-pro' : 'gemini-2.5-flash';
  const model = genAI.getGenerativeModel({
    model: modelName,
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: 0.2,
    },
  });

  const parts: any[] = [
    { text: SYSTEM_PROMPT },
    {
      text: `Audit Request Payload:
- Title: ${input.title || 'Not provided'}
- Category: ${input.category || 'General'}
- Condition: ${input.condition || 'Not specified'}
- Listing Price (GBP equivalent): ${typeof input.priceGBP === 'number' ? input.priceGBP : 'Unknown'}
- Seller: ${input.sellerName || 'Unknown'} (Feedback: ${input.sellerFeedbackPercent || 'N/A'}, Score: ${input.sellerFeedbackScore ?? 'N/A'})
- Listing URL: ${input.listingUrl || 'N/A'}
- Additional Notes/Description: ${input.description || 'None provided'}`,
    },
  ];

  if (input.imageBase64List && input.imageBase64List.length > 0) {
    for (const img of input.imageBase64List) {
      parts.push({
        inlineData: {
          data: img.data,
          mimeType: img.mimeType,
        },
      });
    }
  }

  const result = await model.generateContent(parts);
  const rawText = result.response.text();
  const parsed = JSON.parse(rawText) as ForensicResult;
  return parsed;
}

export async function analyzeBatchItems(inputs: AuditInput[]): Promise<ForensicResult[]> {
  const results: ForensicResult[] = [];
  for (const item of inputs) {
    const res = await analyzeItemAuthenticity(item);
    results.push(res);
  }
  return results;
}
