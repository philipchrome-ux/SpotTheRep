import React, { useState, useEffect } from "react";
import {
  Search,
  ExternalLink,
  AlertTriangle,
  TrendingUp,
  ShieldCheck,
  Loader2,
  SlidersHorizontal,
} from "lucide-react";
import { supabase } from "../lib/supabase";

export interface EbayItem {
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

export interface MarketStats {
  count: number;
  low: number;
  median: number;
  average: number;
  high: number;
  currency: string;
}

interface EbaySearchPanelProps {
  initialQuery?: string;
  askingPrice?: number;
}

const PRESETS = [
  "Dunhill Rollagas Lighter",
  "Jordan 4 Bred",
  "Prada Polo",
  "Louis Vuitton Neverfull",
];

export const EbaySearchPanel: React.FC<EbaySearchPanelProps> = ({
  initialQuery = "",
  askingPrice,
}) => {
  const [query, setQuery] = useState(initialQuery);
  const [condition, setCondition] = useState<"ALL" | "NEW" | "USED">("ALL");
  const [sort, setSort] = useState<"BEST_MATCH" | "PRICE_ASC" | "PRICE_DESC">("BEST_MATCH");
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<EbayItem[]>([]);
  const [stats, setStats] = useState<MarketStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searchedQuery, setSearchedQuery] = useState("");

  const handleSearch = async (
    searchTerm: string,
    overrideCondition = condition,
    overrideSort = sort
  ) => {
    const cleanQuery = searchTerm.trim();
    if (!cleanQuery) return;

    setQuery(cleanQuery);
    setSearchedQuery(cleanQuery);
    setLoading(true);
    setError(null);

    try {
      const { data, error: fnError } = await supabase.functions.invoke("ebay-search", {
        body: {
          query: cleanQuery,
          limit: 16,
          condition: overrideCondition,
          sort: overrideSort,
        },
      });

      if (fnError) throw new Error(fnError.message || "Edge function request failed.");
      if (data?.error) throw new Error(data.error);

      setItems(data.items || []);
      setStats(data.stats || null);
    } catch (err: any) {
      setError(err.message || "Unable to fetch live eBay UK listings.");
      setItems([]);
      setStats(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuery && initialQuery.trim() !== searchedQuery) {
      handleSearch(initialQuery);
    }
  }, [initialQuery]);

  const isSuspiciouslyCheap =
    stats && askingPrice !== undefined && askingPrice > 0 && askingPrice < stats.median * 0.45;

  return (
    <section className="bg-white border-2 border-slate-950 rounded-2xl p-5 shadow-[4px_4px_0px_#0f172a]">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2">
          <Search className="w-5 h-5 text-slate-950 stroke-[2.5]" />
          <h2 className="text-base font-black uppercase tracking-wider text-slate-950">
            Live eBay UK Search
          </h2>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-950 text-emerald-100 text-xs font-extrabold tracking-wide border border-emerald-800">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          API CONNECTED
        </span>
      </div>

      {/* Search Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSearch(query);
        }}
        className="flex gap-2 mb-3"
      >
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search item, brand, or model (e.g. Dunhill)..."
          className="flex-1 px-4 py-3 rounded-xl bg-slate-950 text-white placeholder-slate-300 font-bold text-sm border-2 border-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
        <button
          type="submit"
          disabled={loading}
          className="px-6 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:bg-slate-500 text-white font-extrabold text-sm tracking-wide transition-colors flex items-center gap-2 cursor-pointer border-2 border-slate-950"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Search"}
        </button>
      </form>

      {/* Filters Row */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div className="flex items-center gap-1.5 text-xs font-black text-slate-950 mr-1">
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>FILTERS:</span>
        </div>
        <select
          aria-label="Condition Filter"
          value={condition}
          onChange={(e) => {
            const val = e.target.value as "ALL" | "NEW" | "USED";
            setCondition(val);
            if (searchedQuery) handleSearch(searchedQuery, val, sort);
          }}
          className="px-3 py-1.5 rounded-lg bg-white text-slate-950 border-2 border-slate-950 text-xs font-extrabold cursor-pointer"
        >
          <option value="ALL">All Conditions</option>
          <option value="NEW">Brand New</option>
          <option value="USED">Pre-Owned / Used</option>
        </select>

        <select
          aria-label="Sort Order"
          value={sort}
          onChange={(e) => {
            const val = e.target.value as "BEST_MATCH" | "PRICE_ASC" | "PRICE_DESC";
            setSort(val);
            if (searchedQuery) handleSearch(searchedQuery, condition, val);
          }}
          className="px-3 py-1.5 rounded-lg bg-white text-slate-950 border-2 border-slate-950 text-xs font-extrabold cursor-pointer"
        >
          <option value="BEST_MATCH">Sort: Best Match</option>
          <option value="PRICE_ASC">Price: Low to High</option>
          <option value="PRICE_DESC">Price: High to Low</option>
        </select>
      </div>

      {/* High-Contrast Preset Chips */}
      <div className="flex flex-wrap gap-2 mb-5">
        {PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => handleSearch(preset)}
            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-950 text-slate-950 hover:text-white border-2 border-slate-900 text-xs font-extrabold transition-colors cursor-pointer"
          >
            {preset}
          </button>
        ))}
      </div>

      {/* High-Contrast Error Banner */}
      {error && (
        <div className="p-4 rounded-xl bg-amber-100 border-2 border-slate-950 text-slate-950 mb-4 flex items-start justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5 stroke-[2.5]" />
            <div>
              <p className="font-black text-sm text-slate-950">eBay UK API Error</p>
              <p className="text-xs font-bold text-slate-900 mt-0.5 break-words">{error}</p>
            </div>
          </div>
          <a
            href={`https://www.ebay.co.uk/sch/i.html?_nkw=${encodeURIComponent(
              searchedQuery || query
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 px-3 py-2 rounded-lg bg-slate-950 text-white text-xs font-extrabold hover:bg-blue-800"
          >
            Open eBay UK
          </a>
        </div>
      )}

      {/* Counterfeit Price Anomaly Alert */}
      {isSuspiciouslyCheap && stats && (
        <div className="p-3.5 rounded-xl bg-red-950 text-white border-2 border-slate-950 mb-4 flex items-center gap-3">
          <AlertTriangle className="w-6 h-6 text-amber-400 shrink-0" />
          <div className="text-xs">
            <p className="font-black uppercase tracking-wide text-amber-300">
              High Counterfeit Price Risk
            </p>
            <p className="font-semibold text-white mt-0.5">
              Asking price (£{askingPrice?.toFixed(2)}) is more than 55% below the UK median (£
              {stats.median.toFixed(2)}).
            </p>
          </div>
        </div>
      )}

      {/* UK Price Benchmark Bar */}
      {stats && (
        <div className="grid grid-cols-3 gap-2 p-4 rounded-xl bg-slate-950 text-white mb-5 border-2 border-slate-950">
          <div className="border-r border-slate-700 pr-2">
            <p className="text-[11px] font-extrabold uppercase text-slate-300">UK Low</p>
            <p className="text-lg font-black text-white">£{stats.low.toFixed(2)}</p>
          </div>
          <div className="border-r border-slate-700 px-2">
            <p className="text-[11px] font-extrabold uppercase text-emerald-300 flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5" /> UK Median
            </p>
            <p className="text-lg font-black text-emerald-400">£{stats.median.toFixed(2)}</p>
          </div>
          <div className="pl-2">
            <p className="text-[11px] font-extrabold uppercase text-slate-300">UK High</p>
            <p className="text-lg font-black text-white">£{stats.high.toFixed(2)}</p>
          </div>
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && searchedQuery && items.length === 0 && (
        <div className="p-5 rounded-xl bg-slate-100 border-2 border-slate-900 text-center">
          <p className="text-sm font-black text-slate-950">
            No authentic UK listings found for "{searchedQuery}"
          </p>
          <p className="text-xs font-bold text-slate-800 mt-1">
            Try broadening your keywords or switching condition to "All Conditions".
          </p>
        </div>
      )}

      {/* Live Listings Grid */}
      {items.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs font-black text-slate-950">
            <span>SHOWING {items.length} VERIFIED UK COMPS</span>
            <a
              href={`https://www.ebay.co.uk/sch/i.html?_nkw=${encodeURIComponent(searchedQuery)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-800 underline flex items-center gap-1"
            >
              View all on eBay.co.uk <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {items.map((item) => (
              <a
                key={item.id}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex gap-3 p-3 rounded-xl bg-white border-2 border-slate-900 hover:bg-slate-50 transition-all shadow-[2px_2px_0px_#0f172a]"
              >
                <img
                  src={item.image || "https://placehold.co/96x96/0f172a/ffffff?text=eBay+UK"}
                  alt={item.title}
                  className="w-20 h-20 rounded-lg object-cover bg-slate-200 border-2 border-slate-900 shrink-0"
                />
                <div className="flex flex-col justify-between min-w-0 flex-1">
                  <p className="text-xs font-black text-slate-950 line-clamp-2 group-hover:text-blue-800">
                    {item.title}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between gap-1">
                    <span className="text-base font-black text-slate-950">
                      £{item.price.toFixed(2)}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-950 text-white text-[10px] font-extrabold uppercase">
                      {item.condition}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-1 text-[11px] font-extrabold text-slate-800">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                    <span className="truncate">
                      {item.seller} ({item.feedback}%)
                    </span>
                  </div>
                </div>
              </a>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
