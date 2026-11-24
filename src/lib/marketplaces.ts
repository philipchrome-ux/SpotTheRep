/** Marketplace registry: badges, quick-search cards and universal URL detection. */

export type MarketplaceId =
  | 'ebay'
  | 'vinted'
  | 'depop'
  | 'vestiaire'
  | 'stockx'
  | 'grailed'
  | 'chrono24'
  | 'auction';

export interface MarketplaceDef {
  id: MarketplaceId;
  label: string;
  /** Badge colors used on search cards and report cards. */
  badge: { bg: string; text: string; border: string };
  /** Domains matched by the universal URL importer. */
  domains: string[];
  /** True when live search is wired; otherwise demo listings are shown. */
  liveSearch: boolean;
}

export const MARKETPLACES: MarketplaceDef[] = [
  {
    id: 'ebay',
    label: 'eBay',
    badge: { bg: 'bg-[#e5f0fb]', text: 'text-[#14549c]', border: 'border-[#14549c]/30' },
    domains: ['ebay.co.uk', 'ebay.com', 'ebay.de', 'ebay.fr'],
    liveSearch: true,
  },
  {
    id: 'vinted',
    label: 'Vinted',
    badge: { bg: 'bg-[#e0f5f2]', text: 'text-[#007782]', border: 'border-[#007782]/30' },
    domains: ['vinted.co.uk', 'vinted.com', 'vinted.fr', 'vinted.de'],
    liveSearch: false,
  },
  {
    id: 'depop',
    label: 'Depop',
    badge: { bg: 'bg-[#ffecec]', text: 'text-[#c41200]', border: 'border-[#c41200]/30' },
    domains: ['depop.com'],
    liveSearch: false,
  },
  {
    id: 'vestiaire',
    label: 'Vestiaire Collective',
    badge: { bg: 'bg-[#f6eedd]', text: 'text-[#8a6d1f]', border: 'border-[#8a6d1f]/30' },
    domains: ['vestiairecollective.com'],
    liveSearch: false,
  },
  {
    id: 'stockx',
    label: 'StockX',
    badge: { bg: 'bg-[#eaeef2]', text: 'text-[#0b374f]', border: 'border-[#0b374f]/30' },
    domains: ['stockx.com'],
    liveSearch: false,
  },
  {
    id: 'grailed',
    label: 'Grailed',
    badge: { bg: 'bg-[#f0f0f0]', text: 'text-[#1a1a1a]', border: 'border-[#1a1a1a]/30' },
    domains: ['grailed.com'],
    liveSearch: false,
  },
  {
    id: 'chrono24',
    label: 'Chrono24',
    badge: { bg: 'bg-[#e3ebf5]', text: 'text-[#122a4c]', border: 'border-[#122a4c]/30' },
    domains: ['chrono24.com', 'chrono24.co.uk'],
    liveSearch: false,
  },
  {
    id: 'auction',
    label: 'Auction Houses',
    badge: { bg: 'bg-[#f2ecec]', text: 'text-[#5d2a2a]', border: 'border-[#5d2a2a]/30' },
    domains: ['thesaleroom.com', 'liveauctioneers.com', 'sothebys.com', 'christies.com', 'bonhams.com'],
    liveSearch: false,
  },
];

export function marketplaceById(id: MarketplaceId | string | null): MarketplaceDef | null {
  if (!id) return null;
  return MARKETPLACES.find((m) => m.id === id) ?? null;
}

/** Detect which marketplace a URL belongs to. */
export function marketplaceFromUrl(url: string): MarketplaceDef | null {
  const lower = url.toLowerCase();
  return (
    MARKETPLACES.find((m) => m.domains.some((d) => lower.includes(d))) ?? null
  );
}

/** "Live Marketplace Quick-Search Cards" — deep links pre-filtered with the user's query. */
export const QUICK_SEARCH_CARDS: {
  id: MarketplaceId | 'saleroom';
  label: string;
  note: string;
  buildUrl: (q: string) => string;
}[] = [
  {
    id: 'vinted',
    label: 'Vinted UK',
    note: 'Live pre-filtered search',
    buildUrl: (q) => `https://www.vinted.co.uk/catalog?search_text=${encodeURIComponent(q)}`,
  },
  {
    id: 'depop',
    label: 'Depop',
    note: 'Live pre-filtered search',
    buildUrl: (q) => `https://www.depop.com/search/?q=${encodeURIComponent(q)}`,
  },
  {
    id: 'vestiaire',
    label: 'Vestiaire Collective',
    note: 'Live pre-filtered search',
    buildUrl: (q) => `https://www.vestiairecollective.com/search/?q=${encodeURIComponent(q)}`,
  },
  {
    id: 'chrono24',
    label: 'Chrono24',
    note: 'Watches, pre-filtered',
    buildUrl: (q) => `https://www.chrono24.com/search/index.htm?dosearch=true&query=${encodeURIComponent(q)}`,
  },
  {
    id: 'saleroom',
    label: 'The Saleroom',
    note: 'Auction houses, pre-filtered',
    buildUrl: (q) => `https://www.thesaleroom.com/en-gb/auctions?search=${encodeURIComponent(q)}`,
  },
  {
    id: 'auction',
    label: 'LiveAuctioneers',
    note: 'Auction houses, pre-filtered',
    buildUrl: (q) => `https://www.liveauctioneers.com/all/?q=${encodeURIComponent(q)}`,
  },
];
