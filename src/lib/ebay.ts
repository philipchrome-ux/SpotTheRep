import type { EbayListing } from '@/components/LinkImporter';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

async function callFunction<T>(slug: string, body: unknown): Promise<T> {
  const response = await fetch(`${SUPABASE_URL}/functions/v1/${slug}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ANON_KEY}`,
    },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok) {
    throw new Error(data?.error ?? `Request failed (${response.status}).`);
  }
  return data as T;
}

export function extractEbayItemId(text: string): string | null {
  const urlMatch = text.match(/\/itm\/(?:[^/?\s]+\/)?(\d{12})/);
  if (urlMatch) return urlMatch[1];
  const bareMatch = text.match(/\b(\d{12})\b/);
  return bareMatch ? bareMatch[1] : null;
}

export function marketplaceFromText(text: string): 'EBAY_GB' | 'EBAY_US' {
  return /\.co\.uk/i.test(text) ? 'EBAY_GB' : 'EBAY_US';
}

export interface SearchResultItem {
  itemId: string;
  platform: string;
  title: string;
  price: { value: string; currency: string } | null;
  condition: string | null;
  imageUrl: string | null;
  itemWebUrl: string | null;
  itemAffiliateWebUrl: string | null;
  seller: { username: string; feedbackPercentage: string; feedbackScore: string } | null;
}

export interface SearchListingsResponse {
  results: SearchResultItem[];
  provider: 'ebay' | 'demo';
  demo?: boolean;
  quickSearchCards?: { platform: string; label: string; url: string }[];
}

export async function searchListings(
  query: string,
  platform: string,
  marketplace: 'EBAY_GB' | 'EBAY_US'
): Promise<SearchListingsResponse> {
  return callFunction<SearchListingsResponse>('search-listings', {
    query,
    platform,
    marketplace,
  });
}

export async function fetchItemById(
  itemId: string,
  platform: string,
  marketplace: 'EBAY_GB' | 'EBAY_US'
): Promise<EbayListing> {
  return callFunction<EbayListing>('search-listings', {
    action: 'item',
    itemId,
    platform,
    marketplace,
  });
}

export async function fetchListingByUrl(url: string): Promise<EbayListing> {
  return callFunction<EbayListing>('fetch-listing', { url });
}
