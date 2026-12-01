import { GoogleGenerativeAI, SchemaType } from "@google/generative-ai";

export type EngineMode = "flash" | "forensic" | "claude" | "consensus";

export interface ForensicComponentCheck {
  component: string;
  status: "Pass" | "Warning" | "Fail";
  notes: string;
}

export interface SoldCompItem {
  title: string;
  condition: string;
  soldPriceGBP: number;
  dateLabel: string;
}

export interface ForensicResult {
  caseId: string;
  identifiedItemName: string;
  verdict: "AUTHENTIC" | "REPLICA" | "INCONCLUSIVE";
  confidenceScore: number;
  authenticityScore: number;
  summary: string;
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
  engineMode?: EngineMode;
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
          fairMarketValueGBP: {
            type: SchemaType.NUMBER,
            description: "Estimated UK secondary market fair value in GBP (£).",
          },
          rrpGBP: {
            type: SchemaType.NUMBER,
            description: "Original retail price (RRP) in GBP (£).",
          },
          secondhandLowGBP: {
            type: SchemaType.NUMBER,
            description: "Typical UK secondhand market low price in GBP (£).",
          },
          secondhandHighGBP: {
            type: SchemaType.NUMBER,
            description: "Typical UK secondhand market high price in GBP (£).",
          },
          valueForMoneyScore: {
            type: SchemaType.NUMBER,
            description: "Value-for-money score from 1 to 10.",
          },
          sixMonthTrend: {
            type: SchemaType.ARRAY,
            items: { type: SchemaType.NUMBER },
            description: "6 monthly UK resale price points in GBP (£) over the past 6 months.",
          },
          recentSoldComps: {
            type: SchemaType.ARRAY,
            items: {
              type: SchemaType.OBJECT,
              properties: {
                title: { type: SchemaType.STRING },
                condition: { type: SchemaType.STRING },
                soldPriceGBP: { type: SchemaType.NUMBER },
                dateLabel: { type: SchemaType.STRING },
              },
              required: ["title", "condition", "soldPriceGBP", "dateLabel"],
            },
            description: "3 realistic UK secondary market sold comparable listings in GBP.",
          },
          priceAnomalyWarning: {
            type: SchemaType.STRING,
            description: "Empty string if asking price aligns with UK market value, or warning if suspiciously underpriced.",
          },
          stockPhotoStatus: {
            type: SchemaType.STRING,
            description: "Short note on whether photos appear to be original handheld seller photos vs studio/stock imagery.",
          },
          sellerRiskNote: {
            type: SchemaType.STRING,
            description: "Short risk assessment of listing presentation, photo angles, and seller transparency.",
          },
          negotiationOfferGBP: {
            type: SchemaType.NUMBER,
            description: "Recommended smart buyer counter-offer in GBP based on UK sold comps.",
          },
          negotiationMessage: {
            type: SchemaType.STRING,
            description: "Polite, ready-to-send eBay/Vinted buyer counter-offer message citing market value.",
          },
          resaleProfitEstimateGBP: {
            type: SchemaType.NUMBER,
            description: "Estimated net resale flip profit in GBP if bought at recommended offer price.",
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
          "fairMarketValueGBP",
          "rrpGBP",
          "secondhandLowGBP",
          "secondhandHighGBP",
          "valueForMoneyScore",
          "sixMonthTrend",
          "recentSoldComps",
          "priceAnomalyWarning",
          "stockPhotoStatus",
          "sellerRiskNote",
          "negotiationOfferGBP",
          "negotiationMessage",
          "resaleProfitEstimateGBP",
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
    engineMode = "forensic",
  } = input;

  if (!API_KEY) {
    throw new Error(
      "Missing VITE_GEMINI_API_KEY in environment variables. Add it in Vercel Project Settings."
    );
  }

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

  const prompt = `You are SpotTheRep, an expert luxury, watch, lighter, sneaker, and streetwear forensic authentication AI serving the UK resale market.
Analyze the submitted item across all ${compressedImages.length} attached photo(s) ${
    itemHint ? `(User hint / listing title: "${itemHint}")` : ""
  } ${
    typeof askingPriceGBP === "number"
      ? `(Seller asking price: £${askingPriceGBP} GBP)`
      : ""
  }.
Audit mode: ${engineMode.toUpperCase()}.

Evaluate thoroughly:
1. Logo typography, font weight, kerning, and emblem alignment across every angle.
2. Inner wash/care tags, CLG/Certilogo codes, serial stamps, date codes, and hangtag attachment methods.
3. Stitching density, seam symmetry, hardware engraving, and material weave/grain.
4. UK retail price (RRP), UK secondhand market range (low–high GBP), 6-month trend points, 3 realistic UK sold comps, value-for-money score (1-10), smart buyer counter-offer (£ GBP), ready-to-send polite negotiation message, and estimated flip profit (£ GBP).
5. Photo origin check (authentic handheld seller photos vs stock/studio photos) and seller risk notes.

Return strictly valid JSON matching the schema.`;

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

  // Use active, fast Gemini production models with automatic fallback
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

  return {
    caseId: generateCaseId(),
    identifiedItemName: parsed.identifiedItemName || itemHint || "Inspected Item",
    verdict: parsed.verdict || "INCONCLUSIVE",
    confidenceScore: Number(parsed.confidenceScore ?? 75),
    authenticityScore: Number(parsed.authenticityScore ?? 500),
    summary: parsed.summary || "Forensic inspection completed.",
    fairMarketValueGBP: parsed.fairMarketValueGBP
      ? Number(parsed.fairMarketValueGBP)
      : undefined,
    rrpGBP: parsed.rrpGBP ? Number(parsed.rrpGBP) : undefined,
    secondhandLowGBP: parsed.secondhandLowGBP
      ? Number(parsed.secondhandLowGBP)
      : undefined,
    secondhandHighGBP: parsed.secondhandHighGBP
      ? Number(parsed.secondhandHighGBP)
      : undefined,
    valueForMoneyScore: parsed.valueForMoneyScore
      ? Number(parsed.valueForMoneyScore)
      : undefined,
    sixMonthTrend: Array.isArray(parsed.sixMonthTrend)
      ? parsed.sixMonthTrend.map(Number)
      : undefined,
    recentSoldComps: Array.isArray(parsed.recentSoldComps)
      ? parsed.recentSoldComps
      : [],
    priceAnomalyWarning: parsed.priceAnomalyWarning?.trim() || undefined,
    stockPhotoStatus: parsed.stockPhotoStatus?.trim() || undefined,
    sellerRiskNote: parsed.sellerRiskNote?.trim() || undefined,
    negotiationOfferGBP: parsed.negotiationOfferGBP
      ? Number(parsed.negotiationOfferGBP)
      : undefined,
    negotiationMessage: parsed.negotiationMessage?.trim() || undefined,
    resaleProfitEstimateGBP: parsed.resaleProfitEstimateGBP
      ? Number(parsed.resaleProfitEstimateGBP)
      : undefined,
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
