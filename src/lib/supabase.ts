// src/lib/supabase.ts
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    "SpotTheRep: Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY environment variables."
  );
}

export const supabase = createClient(
  supabaseUrl || "https://placeholder.supabase.co",
  supabaseAnonKey || "placeholder-anon-key"
);

export interface EbaySearchParams {
  query: string;
  limit?: number;
  condition?: "ALL" | "NEW" | "USED";
  sort?: "best" | "price_asc" | "price_desc" | "newly_listed";
}

export interface EbayCompItem {
  id: string;
  title: string;
  price: number;
  currency: string;
  condition: string;
  image: string;
  url: string;
  seller: string;
  feedback: string;
  buyingOptions: string[];
}

export interface EbayMarketStats {
  count: number;
  low: number;
  median: number;
  average: number;
  high: number;
  currency: string;
}

export interface EbaySearchResponse {
  items: EbayCompItem[];
  stats: EbayMarketStats | null;
  marketplace: string;
  environment: string;
  error?: string;
}

export async function searchEbayUK(
  params: EbaySearchParams
): Promise<EbaySearchResponse> {
  const { data, error } = await supabase.functions.invoke("ebay-search", {
    body: params,
  });

  if (error) {
    throw new Error(error.message || "Failed to reach eBay UK Edge Function.");
  }

  if (data?.error) {
    throw new Error(data.error);
  }

  return data as EbaySearchResponse;
}
