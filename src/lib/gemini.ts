const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY as string;

export interface AIAuthResponse {
  verdict: 'AUTHENTIC' | 'REP' | 'INCONCLUSIVE';
  confidence: number;
  flags: string[];
}

async function compressImage(file: File): Promise<{ mimeType: string; data: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 1024;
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
      canvas.getContext('2d')?.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
      resolve({ mimeType: 'image/jpeg', data: dataUrl.split(',')[1] });
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

async function fetchWithTimeout(url: string, options: RequestInit, timeoutMs = 20000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function analyzeItemWithGemini(params: {
  category: string;
  itemTitle?: string;
  serialOrSku?: string;
  listingUrl?: string;
  files: File[];
}): Promise<AIAuthResponse> {
  if (!GEMINI_API_KEY) {
    throw new Error('Missing VITE_GEMINI_API_KEY in Vercel Environment Variables.');
  }

  const imageParts = await Promise.all(
    params.files.slice(0, 6).map(async (file) => {
      const { mimeType, data } = await compressImage(file);
      return { inline_data: { mime_type: mimeType, data } };
    })
  );

  const itemContext = params.itemTitle?.trim()
    ? params.itemTitle.trim()
    : 'Auto-detect brand and model directly from the uploaded photos';

  const systemPrompt = `You are an expert luxury fashion, streetwear, sneaker, bag, and watch authentication analyst for SpotTheRep.
Analyze the uploaded photos for counterfeit indicators.
Category: ${params.category} | Item: ${itemContext} | SKU/Serial: ${params.serialOrSku || 'None'}
Evaluate stitching density, neck/care tag typography, crystal/print alignment, material grain, logo proportions, and hardware engraving.
If photos are blurry or missing key angles, return "INCONCLUSIVE".
Respond ONLY with valid JSON:
{"verdict":"AUTHENTIC"|"REP"|"INCONCLUSIVE","confidence":85,"flags":["Observation 1","Observation 2","Observation 3"]}`;

  const modelsToTry = [
    'gemini-3.5-flash-lite',
    'gemini-3-flash-preview',
    'gemini-2.5-flash',
    'gemini-3.1-flash-lite',
  ];
  let lastError = 'Gemini API error';

  for (const model of modelsToTry) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;

    try {
      const response = await fetchWithTimeout(
        endpoint,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: systemPrompt }, ...imageParts] }],
            generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
          }),
        },
        20000
      );

      if (!response.ok) {
        lastError = await response.text();
        if ([404, 429, 500, 502, 503, 504].includes(response.status)) {
          await new Promise((r) => setTimeout(r, 500));
          continue;
        }
        throw new Error(`Gemini API error (${response.status}): ${lastError}`);
      }

      const json = await response.json();
      const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text as string | undefined;
      if (!rawText) continue;

      const clean = rawText.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
      const parsed = JSON.parse(clean) as AIAuthResponse;

      return {
        verdict: parsed.verdict || 'INCONCLUSIVE',
        confidence: Math.min(100, Math.max(0, Number(parsed.confidence) || 50)),
        flags: Array.isArray(parsed.flags) ? parsed.flags.slice(0, 5) : ['Unable to extract visual flags.'],
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  throw new Error(`AI servers are temporarily busy (${lastError.slice(0, 120)}). Please try again.`);
}
