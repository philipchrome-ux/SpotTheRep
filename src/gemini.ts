import { GoogleGenerativeAI, SchemaType } from "@google/generative-ai";

export type EngineMode = "flash" | "forensic" | "claude" | "consensus";

export type CurrencyCode = "GBP" | "USD" | "EUR" | "AUD" | "CAD";

export type MarketplaceId =
  | "EBAY_GB"
  | "EBAY_US"
  | "EBAY_DE"
  | "EBAY_AU"
  | "EBAY_CA";

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  label: string;
  regionName: string;
  marketplace: MarketplaceId;
  ebayDomain: string;
  rateFromGBP: number;
}

export const SUPPORTED_CURRENCIES: Record<CurrencyCode, CurrencyConfig> = {
  GBP: {
    code: "GBP",
    symbol: "£",
    label: "UK (£ GBP)",
    regionName: "UK",
    marketplace: "EBAY_GB",
    ebayDomain: "https://www.ebay.co.uk",
    rateFromGBP: 1,
  },
  USD: {
    code: "USD",
    symbol: "$",
    label: "US ($ USD)",
    regionName: "US",
    marketplace: "EBAY_US",
    ebayDomain: "https://www.ebay.com",
    rateFromGBP: 1.28,
  },
  EUR: {
    code: "EUR",
    symbol: "€",
    label: "EU (€ EUR)",
    regionName: "EU",
    marketplace: "EBAY_DE",
    ebayDomain: "https://www.ebay.de",
    rateFromGBP: 1.17,
  },
  AUD: {
    code: "AUD",
    symbol: "A$",
    label: "AU (A$ AUD)",
    regionName: "Australia",
    marketplace: "EBAY_AU",
    ebayDomain: "https://www.ebay.com.au",
    rateFromGBP: 1.95,
  },
  CAD: {
    code: "CAD",
    symbol: "C$",
    label: "CA (C$ CAD)",
    regionName: "Canada",
    marketplace: "EBAY_CA",
    ebayDomain: "https://www.ebay.ca",
    rateFromGBP: 1.78,
  },
};

export function getCurrencyConfig(code?: string): CurrencyConfig {
  if (code && code in SUPPORTED_CURRENCIES) {
    return SUPPORTED_CURRENCIES[code as CurrencyCode];
  }
  return SUPPORTED_CURRENCIES.GBP;
}

export function convertFromGBP(
  amountGBP: number,
  targetCurrency: CurrencyCode = "GBP"
): number {
  const cfg = getCurrencyConfig(targetCurrency);
  return Math.round(amountGBP * cfg.rateFromGBP * 100) / 100;
}

export function convertToGBP(
  amountLocal: number,
  sourceCurrency: CurrencyCode = "GBP"
): number {
  const cfg = getCurrencyConfig(sourceCurrency);
  if (!cfg.rateFromGBP) return amountLocal;
  return Math.round((amountLocal / cfg.rateFromGBP) * 100) / 100;
}

export function formatMoney(
  amount: number | undefined | null,
  currency: CurrencyCode = "GBP",
  decimals = 0
): string {
  if (typeof amount !== "number" || Number.isNaN(amount)) return "";
  const cfg = getCurrencyConfig(currency);
  const formatted = amount.toLocaleString("en-GB", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${cfg.symbol}${formatted}`;
}

export interface ForensicComponentCheck {
  component: string;
  status: "Pass" | "Warning" | "Fail";
  notes: string;
}

export interface SoldCompItem {
  title: string;
  condition: string;
  soldPriceGBP: number;
  soldPriceLocal?: number;
  dateLabel: string;
}

export interface ForensicResult {
  caseId: string;
  identifiedItemName: string;
  verdict: "AUTHENTIC" | "REPLICA" | "INCONCLUSIVE";
  confidenceScore: number;
  authenticityScore: number;
  summary: string;
  currency?: CurrencyCode;
  marketplaceLabel?: string;
  askingPriceLocal?: number;
  fairMarketValueLocal?: number;
  rrpLocal?: number;
  secondhandLowLocal?: number;
  secondhandHighLocal?: number;
  negotiationOfferLocal?: number;
  resaleProfitEstimateLocal?: number;
  fairMarketValueGBP?: number;
  rrpGBP?: number;
  secondhandLowGBP?: number;
  secondhandHighGBP?: number;
  valueForMoneyScore?: number;
  sixMonthTrend?: number[];
  recentSoldComps?: SoldCompItem[];
  priceAnomalyWarning?: string;
  stockPhotoStatus?: string;
  sellerRiskNote?: string;
  negotiationOfferGBP?: number;
  negotiationMessage?: string;
  resaleProfitEstimateGBP?: number;
  passedChecks: string[];
  redFlags: string[];
  componentBreakdown: ForensicComponentCheck[];
  sellerQuestions: string[];
}

export interface AnalyzeItemInput {
  imageBase64?: string | null;
  mimeType?: string;
  images?: { base64: string; mime: string }[];
  itemHint?: string;
  askingPriceGBP?: number;
  askingPriceLocal?: number;
  currency?: CurrencyCode;
  marketplaceLabel?: string;
  engineMode?: EngineMode;
}

export interface BatchAuditCandidate {
  id?: string;
  title: string;
  price?: number;
  currency?: CurrencyCode;
  condition?: string;
  image?: string | null;
  imageBase64?: string | null;
  mimeType?: string;
  marketplaceLabel?: string;
}

export interface BatchProgressUpdate {
  completed: number;
  total: number;
  currentTitle: string;
  latestResult?: ForensicResult;
}

const API_KEY =
  import.meta.env.VITE_GEMINI_API_KEY ||
  import.meta.env.VITE_GOOGLE_API_KEY ||
  "";

function generateCaseId(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `STR-2026-${num}`;
}

/**
 * Compresses mobile camera/gallery images in the browser (max 1024px, JPEG 0.80)
 * so multi-photo uploads stay lightweight (~120KB each) and avoid mobile timeouts.
 */
async function compressImageBase64(
  base64Input: string,
  mimeType = "image/jpeg",
  maxDimension = 1024,
  quality = 0.8
): Promise<{ data: string; mimeType: string }> {
  const rawBase64 = base64Input.includes(",")
    ? base64Input.split(",")[1]
    : base64Input;

  if (typeof document === "undefined" || typeof Image === "undefined") {
    return { data: rawBase64, mimeType };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width <= maxDimension && height <= maxDimension && rawBase64.length < 350000) {
          resolve({ data: rawBase64, mimeType });
          return;
        }
        if (width > height && width > maxDimension) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else if (height > maxDimension) {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve({ data: rawBase64, mimeType });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressedDataUrl = canvas.toDataURL("image/jpeg", quality);
        resolve({
          data: compressedDataUrl.split(",")[1],
          mimeType: "image/jpeg",
        });
      } catch {
        resolve({ data: rawBase64, mimeType });
      }
    };
    img.onerror = () => resolve({ data: rawBase64, mimeType });
    img.src = base64Input.startsWith("data:")
      ? base64Input
      : `data:${mimeType};base64,${rawBase64}`;
  });
}

async function runGeminiAttempt(
  genAI: GoogleGenerativeAI,
  modelName: string,
  parts: any[],
  timeoutMs = 28000
): Promise<string> {
  const model = genAI.getGenerativeModel({
    model: modelName,
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: {
        type: SchemaType.OBJECT,
        properties: {
          identifiedItemName: {
            type: SchemaType.STRING,
            description: "Specific brand, model, colorway, and category of the item.",
          },
          verdict: {
            type: SchemaType.STRING,
            enum: ["AUTHENTIC", "REPLICA", "INCONCLUSIVE"],
          },
          confidenceScore: {
            type: SchemaType.NUMBER,
            description: "Confidence percentage between 0 and 100.",
          },
          authenticityScore: {
            type: SchemaType.NUMBER,
            description:
              "SpotTheRep Authenticity Index score between 0 and 1000 (below 450 = high replica risk, above 750 = verified low risk).",
          },
          summary: {
            type: SchemaType.STRING,
            description: "Concise 2-3 sentence executive forensic assessment explaining the verdict.",
          },
          fairMarketValueLocal: {
            type: SchemaType.NUMBER,
            description: "Estimated secondary market fair value in the requested local currency.",
          },
          rrpLocal: {
            type: SchemaType.NUMBER,
            description: "Original retail price (RRP) in the requested local currency.",
          },
          secondhandLowLocal: {
            type: SchemaType.NUMBER,
            description: "Typical secondhand market low price in the requested local currency.",
          },
          secondhandHighLocal: {
            type: SchemaType.NUMBER,
            description: "Typical secondhand market high price in the requested local currency.",
          },
          valueForMoneyScore: {
            type: SchemaType.NUMBER,
            description: "Value-for-money score from 1 to 10.",
          },
          sixMonthTrend: {
            type: SchemaType.ARRAY,
            items: { type: SchemaType.NUMBER },
            description: "6 monthly resale price points in the requested local currency over the past 6 months.",
          },
          recentSoldComps: {
            type: SchemaType.ARRAY,
            items: {
              type: SchemaType.OBJECT,
              properties: {
                title: { type: SchemaType.STRING },
                condition: { type: SchemaType.STRING },
                soldPriceLocal: { type: SchemaType.NUMBER },
                dateLabel: { type: SchemaType.STRING },
              },
              required: ["title", "condition", "soldPriceLocal", "dateLabel"],
            },
            description: "3 realistic secondary market sold comparable listings in the requested local currency.",
          },
          priceAnomalyWarning: {
            type: SchemaType.STRING,
            description: "Empty string if asking price aligns with market value, or warning if suspiciously underpriced.",
          },
          stockPhotoStatus: {
            type: SchemaType.STRING,
            description: "Short note on whether photos appear to be original handheld seller photos vs studio/stock imagery.",
          },
          sellerRiskNote: {
            type: SchemaType.STRING,
            description: "Short risk assessment of listing presentation, photo angles, and seller transparency.",
          },
          negotiationOfferLocal: {
            type: SchemaType.NUMBER,
            description: "Recommended smart buyer counter-offer in the requested local currency based on sold comps.",
          },
          negotiationMessage: {
            type: SchemaType.STRING,
            description: "Polite, ready-to-send eBay/Vinted buyer counter-offer message citing market value.",
          },
          resaleProfitEstimateLocal: {
            type: SchemaType.NUMBER,
            description: "Estimated net resale flip profit in the requested local currency if bought at recommended offer price.",
          },
          passedChecks: {
            type: SchemaType.ARRAY,
            items: { type: SchemaType.STRING },
            description: "List of visual or construction markers consistent with genuine items.",
          },
          redFlags: {
            type: SchemaType.ARRAY,
            items: { type: SchemaType.STRING },
            description: "List of typography, stitching, tag, material, or pricing red flags.",
          },
          componentBreakdown: {
            type: SchemaType.ARRAY,
            items: {
              type: SchemaType.OBJECT,
              properties: {
                component: { type: SchemaType.STRING },
                status: {
                  type: SchemaType.STRING,
                  enum: ["Pass", "Warning", "Fail"],
                },
                notes: { type: SchemaType.STRING },
              },
              required: ["component", "status", "notes"],
            },
            description:
              "5 component checks covering Logo & Typography, Stitching & Seams, Serial / Care Tag, Hardware & Materials, and Packaging.",
          },
          sellerQuestions: {
            type: SchemaType.ARRAY,
            items: { type: SchemaType.STRING },
            description: "3-4 targeted verification questions or macro photo requests to send the seller.",
          },
        },
        required: [
          "identifiedItemName",
          "verdict",
          "confidenceScore",
          "authenticityScore",
          "summary",
          "fairMarketValueLocal",
          "rrpLocal",
          "secondhandLowLocal",
          "secondhandHighLocal",
          "valueForMoneyScore",
          "sixMonthTrend",
          "recentSoldComps",
          "priceAnomalyWarning",
          "stockPhotoStatus",
          "sellerRiskNote",
          "negotiationOfferLocal",
          "negotiationMessage",
          "resaleProfitEstimateLocal",
          "passedChecks",
          "redFlags",
          "componentBreakdown",
          "sellerQuestions",
        ],
      },
    },
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const result = await model.generateContent(parts, { signal: controller.signal } as any);
    return result.response.text();
  } finally {
    clearTimeout(timer);
  }
}

export async function analyzeItemAuthenticity(
  input: AnalyzeItemInput
): Promise<ForensicResult> {
  const {
    imageBase64,
    mimeType,
    images = [],
    itemHint = "",
    askingPriceGBP,
    askingPriceLocal,
    currency = "GBP",
    marketplaceLabel,
    engineMode = "forensic",
  } = input;

  if (!API_KEY) {
    throw new Error(
      "Missing VITE_GEMINI_API_KEY in environment variables. Add it in Vercel Project Settings."
    );
  }

  const currencyCfg = getCurrencyConfig(currency);
  const effectiveLocalPrice =
    typeof askingPriceLocal === "number"
      ? askingPriceLocal
      : typeof askingPriceGBP === "number"
      ? convertFromGBP(askingPriceGBP, currencyCfg.code)
      : undefined;

  const genAI = new GoogleGenerativeAI(API_KEY);

  const rawImageList: { base64: string; mime: string }[] =
    images.length > 0
      ? images.slice(0, 8)
      : imageBase64
      ? [{ base64: imageBase64, mime: mimeType || "image/jpeg" }]
      : [];

  const compressedImages = await Promise.all(
    rawImageList.map((img) => compressImageBase64(img.base64, img.mime || "image/jpeg"))
  );

  const prompt = `You are SpotTheRep, an expert luxury, watch, lighter, sneaker, and streetwear forensic authentication AI serving global resale marketplaces.
Target marketplace & currency: ${currencyCfg.regionName} (${currencyCfg.code} ${currencyCfg.symbol}).
Analyze the submitted item across all ${compressedImages.length} attached photo(s) ${
    itemHint ? `(User hint / listing title: "${itemHint}")` : ""
  } ${
    typeof effectiveLocalPrice === "number"
      ? `(Seller asking price: ${currencyCfg.symbol}${effectiveLocalPrice} ${currencyCfg.code})`
      : ""
  }.
Audit mode: ${engineMode.toUpperCase()}.

Evaluate thoroughly:
1. Logo typography, font weight, kerning, and emblem alignment across every angle.
2. Inner wash/care tags, CLG/Certilogo codes, serial stamps, date codes, and hangtag attachment methods.
3. Stitching density, seam symmetry, hardware engraving, and material weave/grain.
4. ${currencyCfg.regionName} retail price (RRP in ${currencyCfg.code}), ${currencyCfg.regionName} secondhand market range (low–high in ${currencyCfg.code}), 6-month trend points in ${currencyCfg.code}, 3 realistic ${currencyCfg.regionName} sold comps in ${currencyCfg.code}, value-for-money score (1-10), smart buyer counter-offer (${currencyCfg.symbol}${currencyCfg.code}), ready-to-send polite negotiation message, and estimated flip profit (${currencyCfg.symbol}${currencyCfg.code}).
5. Photo origin check (authentic handheld seller photos vs stock/studio photos) and seller risk notes.

Return strictly valid JSON matching the schema. All monetary numbers must be denominated in ${currencyCfg.code} (${currencyCfg.symbol}).`;

  const parts: any[] = [{ text: prompt }];
  for (const img of compressedImages) {
    if (img.data) {
      parts.push({
        inlineData: {
          data: img.data,
          mimeType: img.mimeType,
        },
      });
    }
  }

  const modelsToTry =
    engineMode === "forensic" || engineMode === "consensus"
      ? ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash"]
      : ["gemini-2.5-flash", "gemini-2.0-flash"];

  let rawText = "";
  let lastError: any = null;

  for (const modelName of modelsToTry) {
    try {
      rawText = await runGeminiAttempt(genAI, modelName, parts, 28000);
      if (rawText) break;
    } catch (err: any) {
      lastError = err;
    }
  }

  if (!rawText) {
    throw new Error(
      lastError?.message ||
        "Google Gemini servers are temporarily busy. Please tap Run AI Authenticity Check again."
    );
  }

  const parsed = JSON.parse(rawText);

  const fmvLocal = parsed.fairMarketValueLocal
    ? Number(parsed.fairMarketValueLocal)
    : undefined;
  const rrpLocal = parsed.rrpLocal ? Number(parsed.rrpLocal) : undefined;
  const lowLocal = parsed.secondhandLowLocal
    ? Number(parsed.secondhandLowLocal)
    : undefined;
  const highLocal = parsed.secondhandHighLocal
    ? Number(parsed.secondhandHighLocal)
    : undefined;
  const offerLocal = parsed.negotiationOfferLocal
    ? Number(parsed.negotiationOfferLocal)
    : undefined;
  const profitLocal = parsed.resaleProfitEstimateLocal
    ? Number(parsed.resaleProfitEstimateLocal)
    : undefined;

  const soldComps: SoldCompItem[] = Array.isArray(parsed.recentSoldComps)
    ? parsed.recentSoldComps.map((c: any) => {
        const localVal = Number(c.soldPriceLocal ?? c.soldPriceGBP ?? 0);
        return {
          title: String(c.title || ""),
          condition: String(c.condition || "Pre-owned"),
          soldPriceLocal: localVal,
          soldPriceGBP: convertToGBP(localVal, currencyCfg.code),
          dateLabel: String(c.dateLabel || "Recently sold"),
        };
      })
    : [];

  return {
    caseId: generateCaseId(),
    identifiedItemName: parsed.identifiedItemName || itemHint || "Inspected Item",
    verdict: parsed.verdict || "INCONCLUSIVE",
    confidenceScore: Number(parsed.confidenceScore ?? 75),
    authenticityScore: Number(parsed.authenticityScore ?? 500),
    summary: parsed.summary || "Forensic inspection completed.",
    currency: currencyCfg.code,
    marketplaceLabel: marketplaceLabel || `eBay ${currencyCfg.regionName}`,
    askingPriceLocal: effectiveLocalPrice,
    fairMarketValueLocal: fmvLocal,
    rrpLocal,
    secondhandLowLocal: lowLocal,
    secondhandHighLocal: highLocal,
    negotiationOfferLocal: offerLocal,
    resaleProfitEstimateLocal: profitLocal,
    fairMarketValueGBP:
      typeof fmvLocal === "number" ? convertToGBP(fmvLocal, currencyCfg.code) : undefined,
    rrpGBP:
      typeof rrpLocal === "number" ? convertToGBP(rrpLocal, currencyCfg.code) : undefined,
    secondhandLowGBP:
      typeof lowLocal === "number" ? convertToGBP(lowLocal, currencyCfg.code) : undefined,
    secondhandHighGBP:
      typeof highLocal === "number" ? convertToGBP(highLocal, currencyCfg.code) : undefined,
    negotiationOfferGBP:
      typeof offerLocal === "number" ? convertToGBP(offerLocal, currencyCfg.code) : undefined,
    resaleProfitEstimateGBP:
      typeof profitLocal === "number" ? convertToGBP(profitLocal, currencyCfg.code) : undefined,
    valueForMoneyScore: parsed.valueForMoneyScore
      ? Number(parsed.valueForMoneyScore)
      : undefined,
    sixMonthTrend: Array.isArray(parsed.sixMonthTrend)
      ? parsed.sixMonthTrend.map(Number)
      : undefined,
    recentSoldComps: soldComps,
    priceAnomalyWarning: parsed.priceAnomalyWarning?.trim() || undefined,
    stockPhotoStatus: parsed.stockPhotoStatus?.trim() || undefined,
    sellerRiskNote: parsed.sellerRiskNote?.trim() || undefined,
    negotiationMessage: parsed.negotiationMessage?.trim() || undefined,
    passedChecks: Array.isArray(parsed.passedChecks) ? parsed.passedChecks : [],
    redFlags: Array.isArray(parsed.redFlags) ? parsed.redFlags : [],
    componentBreakdown: Array.isArray(parsed.componentBreakdown)
      ? parsed.componentBreakdown
      : [],
    sellerQuestions: Array.isArray(parsed.sellerQuestions)
      ? parsed.sellerQuestions
      : [],
  };
}

/**
 * Runs sequential forensic audits across multiple selected items, reporting live progress
 * so every audited item can be saved to My Vault and switched between in ForensicReportCard.
 */
export async function analyzeBatchItems(
  items: BatchAuditCandidate[],
  options?: {
    currency?: CurrencyCode;
    engineMode?: EngineMode;
    onProgress?: (update: BatchProgressUpdate) => void;
  }
): Promise<ForensicResult[]> {
  const results: ForensicResult[] = [];
  const total = items.length;
  const currency = options?.currency || "GBP";
  const engineMode = options?.engineMode || "flash";

  for (let idx = 0; idx < total; idx++) {
    const item = items[idx];
    options?.onProgress?.({
      completed: idx,
      total,
      currentTitle: item.title,
    });

    const hintParts = [
      item.title,
      item.condition ? `Condition: ${item.condition}` : "",
    ].filter(Boolean);

    const res = await analyzeItemAuthenticity({
      imageBase64: item.imageBase64 || null,
      mimeType: item.mimeType || "image/jpeg",
      itemHint: hintParts.join(" — "),
      askingPriceLocal: typeof item.price === "number" ? item.price : undefined,
      currency: item.currency || currency,
      marketplaceLabel: item.marketplaceLabel,
      engineMode,
    });

    results.push(res);
    options?.onProgress?.({
      completed: idx + 1,
      total,
      currentTitle: item.title,
      latestResult: res,
    });
  }

  return results;
}
