const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY as string;

export interface AIAuthResponse {
  verdict: 'AUTHENTIC' | 'REP' | 'INCONCLUSIVE';
  confidence: number;
  flags: string[];
}

async function fileToBase64(file: File): Promise<{ mimeType: string; data: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64Data = result.substring(result.indexOf(',') + 1);
      resolve({ mimeType: file.type || 'image/jpeg', data: base64Data });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export async function analyzeItemWithGemini(params: {
  category: 'sneakers' | 'bags' | 'watches';
  itemTitle: string;
  serialOrSku?: string;
  listingUrl?: string;
  files: File[];
}): Promise<AIAuthResponse> {
  if (!GEMINI_API_KEY) {
    throw new Error('Missing VITE_GEMINI_API_KEY in Vercel Environment Variables.');
  }

  const imageParts = await Promise.all(
    params.files.slice(0, 6).map(async (file) => {
      const { mimeType, data } = await fileToBase64(file);
      return { inline_data: { mime_type: mimeType, data } };
    })
  );

  const systemPrompt = `You are an expert luxury, sneaker, and watch authentication analyst for SpotTheRep.
Analyze the uploaded photos and item details for counterfeit indicators.
Category: ${params.category}
Item Title: ${params.itemTitle}
Serial / Date Code / SKU: ${params.serialOrSku || 'Not provided'}
Listing URL: ${params.listingUrl || 'Not provided'}

Evaluate stitching density, typography/kerning on tags & heat stamps, material grain, logo proportions, hardware engraving, and serial/SKU consistency.
If photos are too blurry, dark, or missing key authentication angles (such as size tag, heat stamp, or movement/dial), return "INCONCLUSIVE".

Respond ONLY with valid JSON in this exact structure (no markdown, no backticks):
{
  "verdict": "AUTHENTIC" | "REP" | "INCONCLUSIVE",
  "confidence": 85,
  "flags": [
    "Clear plain-English observation 1",
    "Clear plain-English observation 2",
    "Clear plain-English observation 3"
  ]
}`;

  const host = ['generativelanguage', 'googleapis', 'com'].join('.');
  const modelsToTry = ['gemini-3.8-flash', 'gemini-2.5-flash', 'gemini-2.0-flash'];
  let lastError = 'Gemini API error';

  for (const model of modelsToTry) {
    const path = [`/v1beta/models/${model}`, 'generateContent'].join(':');
    const endpoint = `https://${host}${path}?key=${encodeURIComponent(GEMINI_API_KEY)}`;

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: systemPrompt }, ...imageParts] }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
          },
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        lastError = errText;
        // Retry next model on 503 (overload), 429 (rate limit), or 404 (model unavailable)
        if ([503, 429, 404, 500].includes(response.status)) {
          continue;
        }
        throw new Error(`Gemini API error: ${errText}`);
      }

      const json = await response.json();
      const candidate = Array.isArray(json?.candidates) ? json.candidates.at(0) : null;
      const part = Array.isArray(candidate?.content?.parts) ? candidate.content.parts.at(0) : null;
      const rawText = part?.text as string | undefined;

      if (!rawText) {
        lastError = 'No analysis returned from Gemini.';
        continue;
      }

      const cleanJson = rawText.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
      const parsed = JSON.parse(cleanJson) as AIAuthResponse;

      return {
        verdict: parsed.verdict || 'INCONCLUSIVE',
        confidence: Math.min(100, Math.max(0, Number(parsed.confidence) || 50)),
        flags: Array.isArray(parsed.flags)
          ? parsed.flags.slice(0, 5)
          : ['Unable to extract visual flags.'],
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  throw new Error(
    `AI servers are temporarily busy (${lastError.slice(0, 120)}). Please try again in a few seconds.`
  );
}
