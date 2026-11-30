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
  passedChecks: string[];
  redFlags: string[];
  componentBreakdown: ForensicComponentCheck[];
  sellerQuestions: string[];
}

export interface AnalyzeItemInput {
  imageBase64: string | null;
  mimeType: string;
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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransientOverload(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes("503") ||
    msg.includes("429") ||
    msg.toLowerCase().includes("high demand") ||
    msg.toLowerCase().includes("overloaded") ||
    msg.toLowerCase().includes("unavailable")
  );
}

export async function analyzeItemAuthenticity(
  input: AnalyzeItemInput
): Promise<ForensicResult> {
  const {
    imageBase64,
    mimeType,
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

  const prompt = `You are SpotTheRep, an expert luxury, watch, lighter, and streetwear forensic authentication AI serving the UK resale market.
Analyze the submitted item ${itemHint ? `(User hint / listing title: "${itemHint}")` : ""} ${
    typeof askingPriceGBP === "number"
      ? `(Seller asking price: £${askingPriceGBP} GBP)`
      : ""
  }.
Audit mode: ${engineMode.toUpperCase()}.

Evaluate thoroughly:
1. Logo typography, font weight, kerning, and emblem alignment.
2. Inner wash/care tags, serial stamps, date codes, and hangtag attachment methods.
3. Stitching density, seam symmetry, hardware engraving, and material weave/grain.
4. UK retail price (RRP), UK secondhand market range (low–high GBP), 6-month trend points, 3 realistic UK sold comps, and value-for-money score (1-10).
5. Photo origin check (authentic seller photos vs stock/studio photos) and seller risk notes.

Return strictly valid JSON matching the schema.`;

  const parts: any[] = [{ text: prompt }];
  if (imageBase64) {
    const cleanBase64 = imageBase64.includes(",")
      ? imageBase64.split(",")[1]
      : imageBase64;
    parts.push({
      inlineData: {
        data: cleanBase64,
        mimeType: mimeType || "image/jpeg",
      },
    });
  }

  const attempts: { model: string; delayMs: number }[] = [
    { model: "gemini-3.8-flash", delayMs: 0 },
    { model: "gemini-3.8-flash", delayMs: 1500 },
    { model: "gemini-3.8-pro", delayMs: 2000 },
  ];

  let rawText = "";
  let lastError: unknown = null;

  for (const attempt of attempts) {
    try {
      if (attempt.delayMs > 0) {
        await sleep(attempt.delayMs);
      }

      const model = genAI.getGenerativeModel({
        model: attempt.model,
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: {
            type: SchemaType.OBJECT,
            properties: {
              identifiedItemName: {
                type: SchemaType.STRING,
                description:
                  "Specific brand, model, colorway, and category of the item.",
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
                description:
                  "Concise 2-3 sentence executive forensic assessment explaining the verdict.",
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
                description:
                  "Value-for-money score from 1 to 10 (low if overpriced or high counterfeit risk).",
              },
              sixMonthTrend: {
                type: SchemaType.ARRAY,
                items: { type: SchemaType.NUMBER },
                description:
                  "6 monthly UK resale price points in GBP (£) over the past 6 months.",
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
                description:
                  "3 realistic UK secondary market sold comparable listings in GBP.",
              },
              priceAnomalyWarning: {
                type: SchemaType.STRING,
                description:
                  "Empty string if asking price aligns with UK market value, or a clear warning if suspiciously underpriced.",
              },
              stockPhotoStatus: {
                type: SchemaType.STRING,
                description:
                  "Short note on whether photos appear to be original handheld seller photos vs studio/stock imagery.",
              },
              sellerRiskNote: {
                type: SchemaType.STRING,
                description:
                  "Short risk assessment of listing presentation, photo angles, and seller transparency.",
              },
              passedChecks: {
                type: SchemaType.ARRAY,
                items: { type: SchemaType.STRING },
                description:
                  "List of visual or construction markers that look consistent with genuine items.",
              },
              redFlags: {
                type: SchemaType.ARRAY,
                items: { type: SchemaType.STRING },
                description:
                  "List of typography, stitching, tag, material, or pricing red flags.",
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
                  "4-5 component checks covering Logo & Typography, Stitching & Seams, Serial / Care Tag, Hardware & Materials, and Packaging.",
              },
              sellerQuestions: {
                type: SchemaType.ARRAY,
                items: { type: SchemaType.STRING },
                description:
                  "3-4 targeted verification questions or macro photo requests to send the seller.",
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
              "passedChecks",
              "redFlags",
              "componentBreakdown",
              "sellerQuestions",
            ],
          },
        },
      });

      const result = await model.generateContent(parts);
      rawText = result.response.text();
      break;
    } catch (err) {
      lastError = err;
      if (!isTransientOverload(err)) {
        throw err;
      }
    }
  }

  if (!rawText) {
    if (isTransientOverload(lastError)) {
      throw new Error(
        "Google Gemini servers are experiencing a brief high-demand spike. Please tap Run AI Authenticity Check again in a few seconds."
      );
    }
    throw lastError instanceof Error
      ? lastError
      : new Error("Forensic analysis failed.");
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
