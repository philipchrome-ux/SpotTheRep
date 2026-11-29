export interface ForensicResult {
  identifiedItemName: string;
  verdict: "AUTHENTIC" | "REPLICA" | "INCONCLUSIVE";
  confidenceScore: number;
  summary: string;
  passedChecks: string[];
  redFlags: string[];
}

interface AnalyzeParams {
  imageBase64: string | null;
  mimeType: string;
  itemHint: string;
  askingPriceGBP?: number;
  engineMode: "flash" | "forensic" | "claude" | "consensus";
}

export async function analyzeItemAuthenticity(
  params: AnalyzeParams
): Promise<ForensicResult> {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Missing VITE_GEMINI_API_KEY in environment variables.");
  }

  const prompt = `You are SpotTheRep, a luxury and streetwear authentication forensic specialist.
Analyze the provided item details and/or image.
Item Hint: ${params.itemHint || "Not provided"}
Asking Price (GBP): ${params.askingPriceGBP ? `£${params.askingPriceGBP}` : "Not provided"}
Inspection Depth: ${params.engineMode.toUpperCase()}

Return ONLY valid JSON matching this exact schema:
{
  "identifiedItemName": "Exact brand and model name suitable for an eBay UK search query",
  "verdict": "AUTHENTIC" | "REPLICA" | "INCONCLUSIVE",
  "confidenceScore": number between 0 and 100,
  "summary": "Concise 2-sentence forensic conclusion",
  "passedChecks": ["specific authentic detail 1", "specific authentic detail 2"],
  "redFlags": ["specific anomaly or missing proof 1"]
}`;

  const parts: any[] = [{ text: prompt }];
  if (params.imageBase64) {
    parts.push({
      inline_data: {
        mime_type: params.mimeType,
        data: params.imageBase64,
      },
    });
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.2,
        },
      }),
    }
  );

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini API Error (${response.status}): ${errText.slice(0, 150)}`);
  }

  const data = await response.json();
  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
  return JSON.parse(rawText) as ForensicResult;
}
