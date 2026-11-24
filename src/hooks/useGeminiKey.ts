import { useCallback, useState } from 'react';

const KEY_STORAGE = 'fitcheck-gemini-api-key';

/** Built-in key from project env; a key saved via the in-app button takes priority. */
const BUILT_IN_KEY = import.meta.env.VITE_GEMINI_API_KEY ?? '';

export function useGeminiKey() {
  const [apiKey, setApiKeyState] = useState<string>(
    () => localStorage.getItem(KEY_STORAGE) ?? BUILT_IN_KEY
  );

  const setApiKey = useCallback((key: string) => {
    const trimmed = key.trim();
    if (trimmed) {
      localStorage.setItem(KEY_STORAGE, trimmed);
    } else {
      localStorage.removeItem(KEY_STORAGE);
    }
    setApiKeyState(trimmed || BUILT_IN_KEY);
  }, []);

  return { apiKey, setApiKey, hasKey: apiKey.length > 0 };
}
