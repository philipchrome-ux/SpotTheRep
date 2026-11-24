import type { ScanOutput } from '@/lib/scan';
import type { ScanLevelId } from '@/lib/scanLevels';

const KEY = 'ror.scanCache.v1';
const MAX_ENTRIES = 60;
const TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

interface CacheEntry {
  cachedAt: number;
  key: string;
  output: ScanOutput;
}

function cacheKey(urlOrItemId: string, level: ScanLevelId): string {
  return `${urlOrItemId}::${level}`;
}

function readAll(): Record<string, CacheEntry> {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, CacheEntry>;
    const now = Date.now();
    let changed = false;
    for (const [k, entry] of Object.entries(parsed)) {
      if (now - entry.cachedAt > TTL_MS) {
        delete parsed[k];
        changed = true;
      }
    }
    if (changed) localStorage.setItem(KEY, JSON.stringify(parsed));
    return parsed;
  } catch {
    return {};
  }
}

function writeAll(map: Record<string, CacheEntry>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(map));
  } catch {
    // Storage full — evict oldest half and retry once.
    try {
      const entries = Object.entries(map)
        .sort((a, b) => b[1].cachedAt - a[1].cachedAt)
        .slice(0, Math.max(1, Math.floor(MAX_ENTRIES / 2)));
      localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(entries)));
    } catch {
      /* give up silently */
    }
  }
}

export function cacheKeyForListing(
  listing: { itemId?: string; itemWebUrl?: string | null; itemAffiliateWebUrl?: string | null } | null | undefined,
  level: ScanLevelId
): string | null {
  if (!listing) return null;
  const id = listing.itemId ?? listing.itemWebUrl ?? listing.itemAffiliateWebUrl;
  return id ? cacheKey(id, level) : null;
}

/** Returns a cached scan instantly, or null. */
export function getCachedScan(key: string | null): ScanOutput | null {
  if (!key) return null;
  const entry = readAll()[key];
  if (!entry) return null;
  // Rehydrate local blob previews — they cannot survive a page reload.
  return {
    ...entry.output,
    localPreviews: entry.output.localPreviews ?? [],
  };
}

export function putCachedScan(key: string, output: ScanOutput) {
  if (!key) return;
  const map = readAll();
  // Blob URLs die on reload; strip them before persisting.
  const safe: ScanOutput = {
    ...output,
    localPreviews: output.localPreviews.filter((u) => !u.startsWith('blob:')),
  };
  map[key] = { cachedAt: Date.now(), key, output: safe };
  const entries = Object.entries(map)
    .sort((a, b) => b[1].cachedAt - a[1].cachedAt)
    .slice(0, MAX_ENTRIES);
  writeAll(Object.fromEntries(entries));
}

export function clearScanCache() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* noop */
  }
}
