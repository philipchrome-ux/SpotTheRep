export interface WatchItem {
  id: string;
  query: string;
  category: string; // marketplace platform id, e.g. 'ebay', 'sneakers'
  maxPrice: number | null; // GBP target ceiling
  marketplace: 'EBAY_GB' | 'EBAY_US';
  createdAt: string;
}

const KEY = 'ror-watchlist';

function readAll(): WatchItem[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as WatchItem[]) : [];
  } catch {
    return [];
  }
}

function writeAll(items: WatchItem[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(items.slice(0, 50)));
  } catch {
    // ignore
  }
}

export function listWatchItems(): WatchItem[] {
  return readAll().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function addWatchItem(item: Omit<WatchItem, 'id' | 'createdAt'>): WatchItem {
  const full: WatchItem = {
    ...item,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
  };
  writeAll([full, ...readAll()]);
  return full;
}

export function deleteWatchItem(id: string): void {
  writeAll(readAll().filter((i) => i.id !== id));
}

export interface ImportedItem {
  itemId: string;
  marketplace: 'EBAY_GB' | 'EBAY_US';
  source: string;
  addedAt: string;
}

const IMPORT_KEY = 'ror-imported-items';

function readImports(): ImportedItem[] {
  try {
    const raw = localStorage.getItem(IMPORT_KEY);
    return raw ? (JSON.parse(raw) as ImportedItem[]) : [];
  } catch {
    return [];
  }
}

export function listImportedItems(): ImportedItem[] {
  return readImports().sort((a, b) => b.addedAt.localeCompare(a.addedAt));
}

export function addImportedItem(item: Omit<ImportedItem, 'addedAt'>): void {
  const rest = readImports().filter((i) => i.itemId !== item.itemId);
  const full: ImportedItem = { ...item, addedAt: new Date().toISOString() };
  try {
    localStorage.setItem(IMPORT_KEY, JSON.stringify([full, ...rest].slice(0, 50)));
  } catch {
    // ignore
  }
}
