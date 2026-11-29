import { GoogleGenerativeAI, SchemaType } from "@google/generative-ai";

export type EngineMode = "flash" | "forensic" | "claude" | "consensus";

export interface ForensicComponentCheck {
  component: string;
  status: "Pass" | "Warning" | "Fail";
  notes: string;
}

export interface ForensicResult {
  caseId: string;
  identifiedItemName: string;
  verdict: "AUTHENTIC" | "REPLICA" | "INCONCLUSIVE";
  confidenceScore: number;
  authenticityScore: number;
  summary: string;
  fairMarketValueGBP?: number;
  priceAnomalyWarning?: string;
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
  const modelName =
    engineMode === "flash" ? "gemini-2.5-flash" : "gemini-2.5-pro";

  const model = genAI.getGenerativeModel({
    model: modelName,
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
            description:
              "Estimated UK secondary market fair value in GBP (£).",
          },
          priceAnomalyWarning: {
            type: SchemaType.STRING,
            description:
              "Empty string if asking price aligns with UK market value, or a clear warning if suspiciously underpriced.",
          },
          passedChecks: {
            type: SchemaType.ARRAY,
            items: { type: SchemaType.STRING },
            description: "List of visual or construction markers that look consistent with genuine items.",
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
          },
          sellerQuestions: {
            type: SchemaType.ARRAY,
            items: { type: SchemaType.STRING },
            description:
              "3 targeted verification questions or macro photo requests to send the seller.",
          },
        },
        required: [
          "identifiedItemName",
          "verdict",
          "confidenceScore",
          "authenticityScore",
          "summary",
          "fairMarketValueGBP",
          "priceAnomalyWarning",
          "passedChecks",
          "redFlags",
          "componentBreakdown",
          "sellerQuestions",
        ],
      },
    },
  });

  const prompt = `You are SpotTheRep, an expert luxury and streetwear forensic authentication AI serving the UK resale market.
Analyze the submitted item ${itemHint ? `(User hint / listing title: "${itemHint}")` : ""} ${
    typeof askingPriceGBP === "number"
      ? `(Seller asking price: £${askingPriceGBP} GBP)`
      : ""
  }.
Audit mode: ${engineMode.toUpperCase()}.

Evaluate:
1. Logo typography, font weight, kerning, and emblem alignment.
2. Inner wash/care tags, serial stamps, date codes, and hangtag attachment methods.
3. Stitching density, seam symmetry, hardware engraving, and material weave/grain.
4. UK secondary market fair value in GBP (£) and whether the asking price triggers a counterfeit price anomaly alert.

Return strictly valid JSON matching the schema.`;

  const parts: any[] = [{ text: prompt }];
  if (imageBase64) {
    parts.push({
      inlineData: {
        data: imageBase64,
        mimeType: mimeType || "image/jpeg",
      },
    });
  }

  const result = await model.generateContent(parts);
  const rawText = result.response.text();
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
    priceAnomalyWarning: parsed.priceAnomalyWarning?.trim() || undefined,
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
