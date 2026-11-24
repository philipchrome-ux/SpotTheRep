import type { GeminiReport } from './gemini';

const SAVED_CHECKS_KEY = 'fitcheck-saved-checks';
const EPN_CLICKS_KEY = 'fitcheck-epn-clicks';
const MAX_SAVED_CHECKS = 100;

export interface SavedCheck {
  id: string;
  savedAt: string; // ISO timestamp
  listingTitle: string;
  listingUrl: string | null; // outbound (affiliate when available) eBay URL
  imageUrl: string | null;
  report: GeminiReport;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

// --- Saved checks ---

export function listSavedChecks(): SavedCheck[] {
  return readJson<SavedCheck[]>(SAVED_CHECKS_KEY, []).sort((a, b) =>
    b.savedAt.localeCompare(a.savedAt)
  );
}

export function saveCheck(check: Omit<SavedCheck, 'id' | 'savedAt'>): SavedCheck | null {
  const saved: SavedCheck = {
    ...check,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    savedAt: new Date().toISOString(),
  };
  const rest = listSavedChecks().filter((c) => c.listingUrl !== saved.listingUrl);
  if (!writeJson(SAVED_CHECKS_KEY, [saved, ...rest].slice(0, MAX_SAVED_CHECKS))) return null;
  return saved;
}

export function deleteSavedCheck(id: string): void {
  writeJson(
    SAVED_CHECKS_KEY,
    listSavedChecks().filter((c) => c.id !== id)
  );
}

// --- EPN click analytics ---

export function trackEpnClick(listingTitle: string): void {
  const clicks = readJson<{ total: number; log: { at: string; title: string }[] }>(
    EPN_CLICKS_KEY,
    { total: 0, log: [] }
  );
  clicks.total += 1;
  clicks.log.unshift({ at: new Date().toISOString(), title: listingTitle });
  writeJson(EPN_CLICKS_KEY, { total: clicks.total, log: clicks.log.slice(0, 200) });
}

export interface EpnStats {
  total: number;
  thisWeek: number;
  topListings: { title: string; count: number }[];
  recent: { at: string; title: string }[];
}

export function getEpnStats(): EpnStats {
  const { total, log } = readJson<{ total: number; log: { at: string; title: string }[] }>(
    EPN_CLICKS_KEY,
    { total: 0, log: [] }
  );
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const thisWeek = log.filter((c) => new Date(c.at).getTime() >= weekAgo).length;

  const byTitle = new Map<string, number>();
  for (const entry of log) {
    byTitle.set(entry.title, (byTitle.get(entry.title) ?? 0) + 1);
  }
  const topListings = [...byTitle.entries()]
    .map(([title, count]) => ({ title, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);

  return { total, thisWeek, topListings, recent: log.slice(0, 5) };
}
