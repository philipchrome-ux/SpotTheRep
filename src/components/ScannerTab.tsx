import React, { useState, useCallback, useMemo, useRef } from 'react';
import {
  ForensicResult,
  MarketplaceCurrency,
  ScanMode,
  analyzeImages,
  analyzeUrl,
  analyzeBatchItems,
  formatMoney,
  convertFromGBP,
  convertToGBP,
} from '../lib/gemini';
import { supabase } from '../lib/supabase';

export type BuyingFormat = 'all' | 'buy_it_now' | 'auction' | 'best_offer';
export type ConditionFilter = 'all' | 'new' | 'excellent' | 'good' | 'used';
export type LocationFilter = 'all' | 'domestic' | 'worldwide';
export type SortOption =
  | 'best_match'
  | 'price_asc'
  | 'price_desc'
  | 'newly_listed'
  | 'ending_soonest';
export type ViewMode = 'list' | 'grid' | 'gallery';
export type MainTabMode = 'results' | 'watchlist_active' | 'watchlist_ended';

export interface EbayListing {
  id: string;
  title: string;
  condition: string;
  priceGBP: number;
  postageGBP: number;
  freePostage: boolean;
  authenticityGuarantee: boolean;
  returnsAccepted: boolean;
  buyingFormat: 'Buy It Now' | 'Auction' | 'Best Offer';
  bidsCount?: number;
  timeLeft?: string;
  watchersCount?: number;
  isWinning?: boolean;
  ended?: boolean;
  imageUrl: string;
  itemUrl: string;
  location: string;
  sellerUsername: string;
  sellerFeedbackPct: number;
  category: string;
}

export interface EbayFilters {
  query: string;
  category: string;
  buyingFormat: BuyingFormat;
  condition: ConditionFilter;
  minPriceLocal: string;
  maxPriceLocal: string;
  location: LocationFilter;
  postcode: string;
  sortBy: SortOption;
  authenticityOnly: boolean;
  freePostageOnly: boolean;
  returnsOnly: boolean;
  showMoreDrawer: boolean;
}

export const CATEGORIES = [
  'All Categories',
  'Sneakers',
  'Designer Bags',
  'Watches',
  'Streetwear',
  'Outerwear',
] as const;

export const CURRENCIES: MarketplaceCurrency[] = ['GBP', 'USD', 'EUR', 'AUD', 'CAD'];

export const DEFAULT_FILTERS: EbayFilters = {
  query: '',
  category: 'All Categories',
  buyingFormat: 'all',
  condition: 'all',
  minPriceLocal: '',
  maxPriceLocal: '',
  location: 'all',
  postcode: 'W45EE',
  sortBy: 'best_match',
  authenticityOnly: false,
  freePostageOnly: false,
  returnsOnly: false,
  showMoreDrawer: false,
};

export function useScannerState() {
  const [currency, setCurrency] = useState<MarketplaceCurrency>('GBP');
  const [scanMode, setScanMode] = useState<ScanMode>('standard');
  const [engineOpen, setEngineOpen] = useState<boolean>(false);
  const [inputMode, setInputMode] = useState<'photos' | 'url'>('photos');
  const [files, setFiles] = useState<File[]>([]);
  const [listingUrl, setListingUrl] = useState<string>('');
  const [scoreRange, setScoreRange] = useState<[number, number]>([0, 1000]);

  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);
  const [results, setResults] = useState<ForensicResult[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [filters, setFilters] = useState<EbayFilters>(DEFAULT_FILTERS);
  const [draftFilters, setDraftFilters] = useState<EbayFilters>(DEFAULT_FILTERS);
  const [filterDrawerOpen, setFilterDrawerOpen] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [mainTab, setMainTab] = useState<MainTabMode>('results');

  const [listings, setListings] = useState<EbayListing[]>([]);
  const [watchlistIds, setWatchlistIds] = useState<Set<string>>(new Set());
  const [selectedBatchIds, setSelectedBatchIds] = useState<Set<string>>(new Set());
  const [totalResults, setTotalResults] = useState<number>(0);
  const [offset, setOffset] = useState<number>(0);
  const [isSearchingEbay, setIsSearchingEbay] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const formatLocal = useCallback(
    (amountGBP: number) => formatMoney(convertFromGBP(amountGBP, currency), currency),
    [currency]
  );

  const executeEbaySearch = useCallback(
    async (activeFilters: EbayFilters, nextOffset = 0, append = false) => {
      setIsSearchingEbay(true);
      setErrorMsg(null);
      try {
        const minGBP = activeFilters.minPriceLocal
          ? convertToGBP(Number(activeFilters.minPriceLocal), currency)
          : undefined;
        const maxGBP = activeFilters.maxPriceLocal
          ? convertToGBP(Number(activeFilters.maxPriceLocal), currency)
          : undefined;

        const { data, error } = await supabase.functions.invoke('search-ebay', {
          body: {
            q: activeFilters.query.trim(),
            category: activeFilters.category,
            buyingFormat: activeFilters.buyingFormat,
            condition: activeFilters.condition,
            minPriceGBP: minGBP,
            maxPriceGBP: maxGBP,
            location: activeFilters.location,
            postcode: activeFilters.postcode,
            sortBy: activeFilters.sortBy,
            authenticityGuarantee: activeFilters.authenticityOnly,
            freePostage: activeFilters.freePostageOnly,
            returnsAccepted: activeFilters.returnsOnly,
            offset: nextOffset,
            limit: 20,
          },
        });

        if (error) throw error;

        const fetchedItems: EbayListing[] = Array.isArray(data?.items) ? data.items : [];
        const total: number = typeof data?.total === 'number' ? data.total : fetchedItems.length;

        setListings((prev) => (append ? [...prev, ...fetchedItems] : fetchedItems));
        setTotalResults(total);
        setOffset(nextOffset);
        setMainTab('results');
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Unable to fetch eBay listings right now.';
        setErrorMsg(message);
      } finally {
        setIsSearchingEbay(false);
      }
    },
    [currency]
  );

  const handleOpenDrawer = () => {
    setDraftFilters(filters);
    setFilterDrawerOpen(true);
  };

  const handleApplyDrawerFilters = () => {
    setFilters(draftFilters);
    setFilterDrawerOpen(false);
    executeEbaySearch(draftFilters, 0, false);
  };

  const handleResetDrawerFilters = () => {
    const reset = { ...DEFAULT_FILTERS, query: draftFilters.query };
    setDraftFilters(reset);
  };

  const toggleWatchlist = (id: string) => {
    setWatchlistIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleBatchSelect = (id: string) => {
    setSelectedBatchIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const runDirectScan = async () => {
    setIsAnalyzing(true);
    setErrorMsg(null);
    try {
      if (inputMode === 'photos') {
        if (files.length === 0) {
          setErrorMsg('Please select at least 1 photo (up to 20).');
          return;
        }
        const res = await analyzeImages(files, { mode: scanMode, currency });
        setResults((prev) => [res, ...prev]);
      } else {
        if (!listingUrl.trim()) {
          setErrorMsg('Please paste a valid listing URL.');
          return;
        }
        const res = await analyzeUrl(listingUrl.trim(), { mode: scanMode, currency });
        setResults((prev) => [res, ...prev]);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Forensic scan failed.';
      setErrorMsg(message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const runSingleListingAudit = async (item: EbayListing) => {
    setIsAnalyzing(true);
    setErrorMsg(null);
    try {
      const res = await analyzeUrl(item.itemUrl, { mode: scanMode, currency });
      setResults((prev) => [res, ...prev]);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : `Failed to audit "${item.title}".`;
      setErrorMsg(message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const runBatchAudit = async () => {
    const selectedItems = listings.filter((l) => selectedBatchIds.has(l.id));
    if (selectedItems.length === 0) return;

    setIsAnalyzing(true);
    setErrorMsg(null);
    setBatchProgress({ current: 1, total: selectedItems.length });

    try {
      const batchResults = await analyzeBatchItems(
        selectedItems.map((item) => ({
          id: item.id,
          url: item.itemUrl,
          title: item.title,
          priceGBP: item.priceGBP,
        })),
        {
          mode: scanMode,
          currency,
          onProgress: (current: number, total: number) => {
            setBatchProgress({ current, total });
          },
        }
      );
      setResults((prev) => [...batchResults, ...prev]);
      setSelectedBatchIds(new Set());
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Batch audit encountered an error.';
      setErrorMsg(message);
    } finally {
      setIsAnalyzing(false);
      setBatchProgress(null);
    }
  };

  const visibleListings = useMemo(() => {
    if (mainTab === 'watchlist_active') {
      return listings.filter((l) => watchlistIds.has(l.id) && !l.ended);
    }
    if (mainTab === 'watchlist_ended') {
      return listings.filter((l) => watchlistIds.has(l.id) && Boolean(l.ended));
    }
    return listings;
  }, [listings, mainTab, watchlistIds]);

  const filteredForensicResults = useMemo(() => {
    return results.filter((r) => {
      const record = r as unknown as { score?: number };
      const score = typeof record?.score === 'number' ? record.score : 500;
      return score >= scoreRange[0] && score <= scoreRange[1];
    });
  }, [results, scoreRange]);

  return {
    currency,
    setCurrency,
    scanMode,
    setScanMode,
    engineOpen,
    setEngineOpen,
    inputMode,
    setInputMode,
    files,
    setFiles,
    listingUrl,
    setListingUrl,
    scoreRange,
    setScoreRange,
    isAnalyzing,
    batchProgress,
    filteredForensicResults,
    errorMsg,
    filters,
    setFilters,
    draftFilters,
    setDraftFilters,
    filterDrawerOpen,
    setFilterDrawerOpen,
    viewMode,
    setViewMode,
    mainTab,
    setMainTab,
    listings,
    visibleListings,
    watchlistIds,
    selectedBatchIds,
    totalResults,
    offset,
    isSearchingEbay,
    fileInputRef,
    formatLocal,
    executeEbaySearch,
    handleOpenDrawer,
    handleApplyDrawerFilters,
    handleResetDrawerFilters,
    toggleWatchlist,
    toggleBatchSelect,
    runDirectScan,
    runSingleListingAudit,
    runBatchAudit,
  };
}

export const ScannerTab: React.FC = () => {
  const s = useScannerState();

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (s.filters.category !== 'All Categories') count++;
    if (s.filters.buyingFormat !== 'all') count++;
    if (s.filters.condition !== 'all') count++;
    if (s.filters.minPriceLocal || s.filters.maxPriceLocal) count++;
    if (s.filters.location !== 'all') count++;
    if (s.filters.authenticityOnly) count++;
    if (s.filters.freePostageOnly) count++;
    if (s.filters.returnsOnly) count++;
    return count;
  }, [s.filters]);

  return (
    <div className="min-h-screen bg-[#f1f5f9] text-[#090d16] pb-20">
      <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
        <section className="bg-[#ffffff] border-2 border-[#090d16] rounded-xl p-4 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-[#090d16]">
                SpotTheRep Forensic &amp; Marketplace Scanner
              </h1>
              <p className="text-sm font-medium text-[#090d16]/80">
                Inspect photos, URLs, or browse live eBay listings with instant authenticity audits.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-sm font-bold text-[#090d16]">
                <span>Currency:</span>
                <select
                  aria-label="Marketplace Currency"
                  value={s.currency}
                  onChange={(e) => s.setCurrency(e.target.value as MarketplaceCurrency)}
                  className="bg-[#ffffff] text-[#090d16] border-2 border-[#090d16] rounded-lg px-2.5 py-1.5 font-bold focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <div
                role="group"
                aria-label="Scan Depth Mode"
                className="inline-flex rounded-lg border-2 border-[#090d16] overflow-hidden"
              >
                {(['quick', 'standard', 'deep'] as ScanMode[]).map((mode) => {
                  const active = s.scanMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => s.setScanMode(mode)}
                      className={`px-3 py-1.5 text-xs font-extrabold uppercase tracking-wide transition-colors ${
                        active
                          ? 'bg-[#1d4ed8] text-[#ffffff]'
                          : 'bg-[#ffffff] text-[#090d16] hover:bg-[#f1f5f9]'
                      }`}
                    >
                      {mode}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="border-t border-[#090d16]/20 pt-3">
            <button
              type="button"
              onClick={() => s.setEngineOpen(!s.engineOpen)}
              aria-expanded={s.engineOpen}
              className="w-full flex items-center justify-between text-left text-sm font-bold text-[#090d16] py-1"
            >
              <span>AI Forensic Engine &amp; Score Range Finder (0–1000)</span>
              <span className="text-xs font-extrabold px-2 py-0.5 rounded bg-[#f1f5f9] border border-[#090d16]">
                {s.engineOpen ? 'Hide ▲' : 'Configure ▼'}
              </span>
            </button>

            {s.engineOpen && (
              <div className="mt-3 p-3 bg-[#f1f5f9] rounded-lg border border-[#090d16]/30 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <p className="text-xs font-extrabold uppercase text-[#090d16]">
                    Active Forensic Pipeline
                  </p>
                  <p className="text-sm font-medium text-[#090d16] mt-1">
                    Mode: <strong className="uppercase">{s.scanMode}</strong> • Multi-angle stitch,
                    typography kerning, box label &amp; seller risk triangulation.
                  </p>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-extrabold text-[#090d16]">
                    <span>Authenticity Score Filter</span>
                    <span>
                      {s.scoreRange[0]} – {s.scoreRange[1]} / 1000
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      type="number"
                      min={0}
                      max={s.scoreRange[1]}
                      value={s.scoreRange[0]}
                      onChange={(e) =>
                        s.setScoreRange([
                          Math.max(0, Math.min(Number(e.target.value), s.scoreRange[1])),
                          s.scoreRange[1],
                        ])
                      }
                      aria-label="Minimum Authenticity Score"
                      className="w-24 bg-[#ffffff] text-[#090d16] border-2 border-[#090d16] rounded px-2 py-1 text-sm font-bold"
                    />
                    <span className="font-bold">to</span>
                    <input
                      type="number"
                      min={s.scoreRange[0]}
                      max={1000}
                      value={s.scoreRange[1]}
                      onChange={(e) =>
                        s.setScoreRange([
                          s.scoreRange[0],
                          Math.min(1000, Math.max(Number(e.target.value), s.scoreRange[0])),
                        ])
                      }
                      aria-label="Maximum Authenticity Score"
                      className="w-24 bg-[#ffffff] text-[#090d16] border-2 border-[#090d16] rounded px-2 py-1 text-sm font-bold"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="bg-[#ffffff] border-2 border-[#090d16] rounded-xl p-4 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border-2 border-[#090d16] overflow-hidden">
              <button
                type="button"
                onClick={() => s.setInputMode('photos')}
                className={`px-4 py-2 text-sm font-extrabold ${
                  s.inputMode === 'photos'
                    ? 'bg-[#1d4ed8] text-[#ffffff]'
                    : 'bg-[#ffffff] text-[#090d16] hover:bg-[#f1f5f9]'
                }`}
              >
                Upload Photos (Max 20)
              </button>
              <button
                type="button"
                onClick={() => s.setInputMode('url')}
                className={`px-4 py-2 text-sm font-extrabold ${
                  s.inputMode === 'url'
                    ? 'bg-[#1d4ed8] text-[#ffffff]'
                    : 'bg-[#ffffff] text-[#090d16] hover:bg-[#f1f5f9]'
                }`}
              >
                Paste Listing URL
              </button>
            </div>

            {s.batchProgress && (
              <div
                role="status"
                aria-live="polite"
                className="px-3 py-1.5 rounded-lg bg-[#1d4ed8] text-[#ffffff] text-sm font-extrabold"
              >
                Auditing Item {s.batchProgress.current} of {s.batchProgress.total}...
              </div>
            )}
          </div>

          {s.inputMode === 'photos' ? (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <input
                ref={s.fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => {
                  const chosen = Array.from(e.target.files || []).slice(0, 20);
                  s.setFiles(chosen);
                }}
                className="flex-1 text-sm font-semibold text-[#090d16] file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-2 file:border-[#090d16] file:bg-[#f1f5f9] file:text-[#090d16] file:font-extrabold hover:file:bg-[#e2e8f0]"
              />
              <button
                type="button"
                disabled={s.isAnalyzing || s.files.length === 0}
                onClick={s.runDirectScan}
                className="px-5 py-2.5 rounded-lg bg-[#1d4ed8] text-[#ffffff] font-extrabold text-sm disabled:opacity-50"
              >
                {s.isAnalyzing ? 'Scanning...' : `Run Photo Audit (${s.files.length}/20)`}
              </button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <input
                type="url"
                value={s.listingUrl}
                onChange={(e) => s.setListingUrl(e.target.value)}
                placeholder="https://www.ebay.co.uk/itm/..."
                className="flex-1 bg-[#ffffff] text-[#090d16] border-2 border-[#090d16] rounded-lg px-3.5 py-2 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
              />
              <button
                type="button"
                disabled={s.isAnalyzing || !s.listingUrl.trim()}
                onClick={s.runDirectScan}
                className="px-5 py-2.5 rounded-lg bg-[#1d4ed8] text-[#ffffff] font-extrabold text-sm disabled:opacity-50"
              >
                {s.isAnalyzing ? 'Scanning URL...' : 'Audit Listing URL'}
              </button>
            </div>
          )}

          {s.errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-[#fef2f2] border-2 border-[#991b1b] text-[#991b1b] text-sm font-bold"
            >
              {s.errorMsg}
            </div>
          )}
        </section>

        <section className="bg-[#ffffff] border-2 border-[#090d16] rounded-xl p-4 shadow-sm space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              s.executeEbaySearch(s.filters, 0, false);
            }}
            className="flex flex-col md:flex-row items-stretch gap-2"
          >
            <div className="flex flex-1 border-2 border-[#090d16] rounded-full overflow-hidden bg-[#ffffff] focus-within:ring-2 focus-within:ring-[#1d4ed8]">
              <select
                aria-label="eBay Category"
                value={s.filters.category}
                onChange={(e) => {
                  const updated = { ...s.filters, category: e.target.value };
                  s.setFilters(updated);
                }}
                className="bg-[#f1f5f9] text-[#090d16] text-sm font-extrabold px-3.5 py-2.5 border-r-2 border-[#090d16] focus:outline-none"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={s.filters.query}
                onChange={(e) => s.setFilters({ ...s.filters, query: e.target.value })}
                placeholder="Search for anything on eBay (e.g. Jordan 4, Rolex, Louis Vuitton)..."
                className="flex-1 px-4 py-2.5 text-sm font-semibold text-[#090d16] bg-[#ffffff] focus:outline-none"
              />

              {s.filters.query && (
                <button
                  type="button"
                  aria-label="Clear search query"
                  onClick={() => {
                    const cleared = { ...s.filters, query: '' };
                    s.setFilters(cleared);
                  }}
                  className="px-3 text-sm font-extrabold text-[#090d16] hover:bg-[#f1f5f9]"
                >
                  ✕
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={s.isSearchingEbay}
              className="px-6 py-2.5 rounded-full bg-[#1d4ed8] text-[#ffffff] font-extrabold text-sm hover:bg-[#1e40af] disabled:opacity-50"
            >
              {s.isSearchingEbay ? 'Searching...' : 'Search eBay'}
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#090d16]/20 pb-3">
            <div className="flex items-center gap-4">
              {(
                [
                  { id: 'results', label: `Search Results (${s.totalResults})` },
                  { id: 'watchlist_active', label: `Watchlist Active (${s.watchlistIds.size})` },
                  { id: 'watchlist_ended', label: 'Ended' },
                ] as { id: MainTabMode; label: string }[]
              ).map((tab) => {
                const isSelected = s.mainTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => s.setMainTab(tab.id)}
                    className={`pb-2 text-sm font-extrabold border-b-4 transition-colors ${
                      isSelected
                        ? 'border-[#1d4ed8] text-[#1d4ed8]'
                        : 'border-transparent text-[#090d16] hover:text-[#1d4ed8]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={s.handleOpenDrawer}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border-2 border-[#090d16] bg-[#ffffff] text-[#090d16] text-xs font-extrabold hover:bg-[#f1f5f9]"
              >
                <span>☰ Filter</span>
                {activeFilterCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-[#1d4ed8] text-[#ffffff] text-xs">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = { ...s.filters, authenticityOnly: !s.filters.authenticityOnly };
                  s.setFilters(next);
                  s.executeEbaySearch(next, 0, false);
                }}
                className={`px-3 py-1.5 rounded-full border-2 text-xs font-extrabold ${
                  s.filters.authenticityOnly
                    ? 'bg-[#1d4ed8] text-[#ffffff] border-[#1d4ed8]'
                    : 'bg-[#ffffff] text-[#090d16] border-[#090d16]'
                }`}
              >
                ✓ Authenticity Guarantee
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = { ...s.filters, freePostageOnly: !s.filters.freePostageOnly };
                  s.setFilters(next);
                  s.executeEbaySearch(next, 0, false);
                }}
                className={`px-3 py-1.5 rounded-full border-2 text-xs font-extrabold ${
                  s.filters.freePostageOnly
                    ? 'bg-[#1d4ed8] text-[#ffffff] border-[#1d4ed8]'
                    : 'bg-[#ffffff] text-[#090d16] border-[#090d16]'
                }`}
              >
                Free Postage
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = { ...s.filters, returnsOnly: !s.filters.returnsOnly };
                  s.setFilters(next);
                  s.executeEbaySearch(next, 0, false);
                }}
                className={`px-3 py-1.5 rounded-full border-2 text-xs font-extrabold ${
                  s.filters.returnsOnly
                    ? 'bg-[#1d4ed8] text-[#ffffff] border-[#1d4ed8]'
                    : 'bg-[#ffffff] text-[#090d16] border-[#090d16]'
                }`}
              >
                Returns Accepted
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm font-extrabold text-[#090d16]">
              {s.visibleListings.length > 0
                ? `1–${s.visibleListings.length} of ${
                    s.mainTab === 'results' ? s.totalResults : s.visibleListings.length
                  } results`
                : 'No listings loaded yet — search above or adjust filters'}
            </div>

            <div className="flex items-center gap-3">
              {s.selectedBatchIds.size > 0 && (
                <button
                  type="button"
                  disabled={s.isAnalyzing}
                  onClick={s.runBatchAudit}
                  className="px-4 py-1.5 rounded-lg bg-[#1d4ed8] text-[#ffffff] text-xs font-extrabold hover:bg-[#1e40af] disabled:opacity-50"
                >
                  Batch Audit Selected ({s.selectedBatchIds.size})
                </button>
              )}

              <div
                role="group"
                aria-label="View Mode"
                className="inline-flex rounded-lg border-2 border-[#090d16] overflow-hidden"
              >
                {(
                  [
                    { id: 'grid', label: '⊞ Grid' },
                    { id: 'list', label: '☰ List' },
                    { id: 'gallery', label: '▭ Large' },
                  ] as { id: ViewMode; label: string }[]
                ).map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => s.setViewMode(v.id)}
                    className={`px-2.5 py-1 text-xs font-extrabold ${
                      s.viewMode === v.id
                        ? 'bg-[#1d4ed8] text-[#ffffff]'
                        : 'bg-[#ffffff] text-[#090d16] hover:bg-[#f1f5f9]'
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div
            className={
              s.viewMode === 'grid'
                ? 'grid grid-cols-1 sm:grid-cols-2 gap-4'
                : 'flex flex-col gap-4'
            }
          >
            {s.visibleListings.map((item) => {
              const isWatched = s.watchlistIds.has(item.id);
              const isSelected = s.selectedBatchIds.has(item.id);

              return (
                <article
                  key={item.id}
                  className={`bg-[#ffffff] border-2 rounded-xl p-3.5 transition-shadow ${
                    isSelected ? 'border-[#1d4ed8] ring-2 ring-[#1d4ed8]' : 'border-[#090d16]'
                  } ${
                    s.viewMode === 'list'
                      ? 'flex flex-col sm:flex-row gap-4'
                      : 'flex flex-col gap-3'
                  }`}
                >
                  <div
                    className={`relative bg-[#f1f5f9] rounded-lg overflow-hidden border border-[#090d16]/20 shrink-0 ${
                      s.viewMode === 'list'
                        ? 'w-full sm:w-44 h-44'
                        : s.viewMode === 'gallery'
                        ? 'w-full h-72'
                        : 'w-full h-52'
                    }`}
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      className="w-full h-full object-cover"
                    />
                    <label className="absolute top-2 left-2 inline-flex items-center gap-1.5 bg-[#ffffff] border-2 border-[#090d16] px-2 py-0.5 rounded text-xs font-extrabold text-[#090d16] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => s.toggleBatchSelect(item.id)}
                        className="accent-[#1d4ed8]"
                      />
                      <span>Batch</span>
                    </label>
                  </div>

                  <div className="flex-1 flex flex-col justify-between space-y-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.isWinning && (
                          <span className="px-2 py-0.5 rounded-full bg-[#15803d] text-[#ffffff] text-[11px] font-extrabold uppercase">
                            Winning
                          </span>
                        )}
                        {typeof item.watchersCount === 'number' && item.watchersCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-[#1d4ed8] text-[#ffffff] text-[11px] font-extrabold uppercase">
                            {item.watchersCount} Watching
                          </span>
                        )}
                        {item.authenticityGuarantee && (
                          <span className="px-2 py-0.5 rounded-full bg-[#1d4ed8] text-[#ffffff] text-[11px] font-extrabold">
                            ✓ Authenticity Guarantee
                          </span>
                        )}
                      </div>

                      <h2 className="text-base font-extrabold text-[#090d16] leading-snug">
                        {item.title}
                      </h2>

                      <p className="text-xs font-bold text-[#090d16]/80">
                        {item.condition} • {item.buyingFormat}
                      </p>

                      <div className="pt-1">
                        <div className="text-lg font-extrabold text-[#090d16]">
                          {s.formatLocal(item.priceGBP)}
                        </div>
                        <div className="text-xs font-bold text-[#090d16]/80">
                          {item.freePostage
                            ? 'Free postage'
                            : `+${s.formatLocal(item.postageGBP)} postage`}
                        </div>
                        {item.buyingFormat === 'Auction' && (
                          <div className="text-xs font-extrabold text-[#991b1b] mt-0.5">
                            {item.bidsCount ?? 0} bids • {item.timeLeft || 'Ending soon'}
                          </div>
                        )}
                      </div>

                      <p className="text-xs font-semibold text-[#090d16]/80 pt-1">
                        Seller: <strong>{item.sellerUsername}</strong> ({item.sellerFeedbackPct}%
                        positive) • {item.location}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#090d16]/15">
                      <button
                        type="button"
                        disabled={s.isAnalyzing}
                        onClick={() => s.runSingleListingAudit(item)}
                        className="px-3.5 py-1.5 rounded-lg bg-[#1d4ed8] text-[#ffffff] text-xs font-extrabold hover:bg-[#1e40af] disabled:opacity-50"
                      >
                        Audit Listing
                      </button>

                      <button
                        type="button"
                        onClick={() => s.toggleWatchlist(item.id)}
                        className={`px-3 py-1.5 rounded-lg border-2 text-xs font-extrabold ${
                          isWatched
                            ? 'bg-[#090d16] text-[#ffffff] border-[#090d16]'
                            : 'bg-[#ffffff] text-[#090d16] border-[#090d16] hover:bg-[#f1f5f9]'
                        }`}
                      >
                        {isWatched ? '★ Watching' : '☆ Watch'}
                      </button>

                      <a
                        href={item.itemUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ml-auto px-3 py-1.5 rounded-lg border-2 border-[#090d16] bg-[#f1f5f9] text-[#090d16] text-xs font-extrabold hover:bg-[#e2e8f0]"
                      >
                        View on eBay ↗
                      </a>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {s.mainTab === 'results' && s.listings.length < s.totalResults && (
            <div className="pt-2 flex justify-center">
              <button
                type="button"
                disabled={s.isSearchingEbay}
                onClick={() => s.executeEbaySearch(s.filters, s.offset + 20, true)}
                className="px-6 py-2.5 rounded-full bg-[#1d4ed8] text-[#ffffff] text-sm font-extrabold hover:bg-[#1e40af] disabled:opacity-50"
              >
                {s.isSearchingEbay ? 'Loading...' : 'Load More Results'}
              </button>
            </div>
          )}
        </section>

        {s.filteredForensicResults.length > 0 && (
          <section className="bg-[#ffffff] border-2 border-[#090d16] rounded-xl p-4 shadow-sm space-y-3">
            <h2 className="text-lg font-extrabold text-[#090d16]">
              Forensic Audit Reports ({s.filteredForensicResults.length})
            </h2>
            <div className="space-y-3">
              {s.filteredForensicResults.map((report, idx) => {
                const record = report as unknown as {
                  id?: string;
                  title?: string;
                  score?: number;
                  summary?: string;
                };
                return (
                  <div
                    key={record.id || idx}
                    className="p-3.5 rounded-lg bg-[#f1f5f9] border-2 border-[#090d16] space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-sm text-[#090d16]">
                        {record.title || `Forensic Scan #${idx + 1}`}
                      </span>
                      <span className="px-2.5 py-0.5 rounded bg-[#1d4ed8] text-[#ffffff] text-xs font-extrabold">
                        Score: {record.score ?? 'N/A'} / 1000
                      </span>
                    </div>
                    {record.summary && (
                      <p className="text-sm font-medium text-[#090d16]">{record.summary}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {s.filterDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Filter eBay Listings"
          className="fixed inset-0 z-50 bg-[#090d16]/70 flex justify-end"
        >
          <div className="w-full max-w-md bg-[#ffffff] text-[#090d16] h-full flex flex-col border-l-2 border-[#090d16]">
            <div className="flex items-center justify-between px-4 py-3.5 border-b-2 border-[#090d16]">
              <button
                type="button"
                onClick={() => s.setFilterDrawerOpen(false)}
                aria-label="Close Filter Drawer"
                className="text-lg font-extrabold px-2 py-1 rounded hover:bg-[#f1f5f9]"
              >
                ✕
              </button>
              <h2 className="text-base font-extrabold">Filter</h2>
              <button
                type="button"
                onClick={s.handleResetDrawerFilters}
                className="text-sm font-extrabold text-[#1d4ed8] hover:underline"
              >
                Reset
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#090d16]/20 px-4">
              <div className="py-3.5 space-y-2">
                <label className="block text-sm font-extrabold">Sort</label>
                <select
                  value={s.draftFilters.sortBy}
                  onChange={(e) =>
                    s.setDraftFilters({
                      ...s.draftFilters,
                      sortBy: e.target.value as SortOption,
                    })
                  }
                  className="w-full bg-[#ffffff] text-[#090d16] border-2 border-[#090d16] rounded-lg px-3 py-2 text-sm font-bold"
                >
                  <option value="best_match">Best Match</option>
                  <option value="price_asc">Price + Postage: lowest first</option>
                  <option value="price_desc">Price + Postage: highest first</option>
                  <option value="newly_listed">Newly listed</option>
                  <option value="ending_soonest">Ending soonest</option>
                </select>
              </div>

              <div className="py-3.5 space-y-2">
                <span className="block text-sm font-extrabold">Buying format</span>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'all', label: 'All listings' },
                      { id: 'auction', label: 'Auction' },
                      { id: 'buy_it_now', label: 'Buy it now' },
                      { id: 'best_offer', label: 'Best offer' },
                    ] as { id: BuyingFormat; label: string }[]
                  ).map((fmt) => {
                    const active = s.draftFilters.buyingFormat === fmt.id;
                    return (
                      <button
                        key={fmt.id}
                        type="button"
                        onClick={() =>
                          s.setDraftFilters({ ...s.draftFilters, buyingFormat: fmt.id })
                        }
                        className={`px-3.5 py-1.5 rounded-full border-2 text-xs font-extrabold ${
                          active
                            ? 'bg-[#1d4ed8] text-[#ffffff] border-[#1d4ed8]'
                            : 'bg-[#ffffff] text-[#090d16] border-[#090d16]'
                        }`}
                      >
                        {fmt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="py-3.5 space-y-2">
                <span className="block text-sm font-extrabold">Price ({s.currency})</span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    placeholder="Min"
                    value={s.draftFilters.minPriceLocal}
                    onChange={(e) =>
                      s.setDraftFilters({ ...s.draftFilters, minPriceLocal: e.target.value })
                    }
                    className="w-full bg-[#ffffff] text-[#090d16] border-2 border-[#090d16] rounded-lg px-3 py-2 text-sm font-bold"
                  />
                  <span className="font-extrabold">–</span>
                  <input
                    type="number"
                    min={0}
                    placeholder="Max"
                    value={s.draftFilters.maxPriceLocal}
                    onChange={(e) =>
                      s.setDraftFilters({ ...s.draftFilters, maxPriceLocal: e.target.value })
                    }
                    className="w-full bg-[#ffffff] text-[#090d16] border-2 border-[#090d16] rounded-lg px-3 py-2 text-sm font-bold"
                  />
                </div>
              </div>

              <div className="py-3.5 space-y-2">
                <label className="block text-sm font-extrabold">Category</label>
                <select
                  value={s.draftFilters.category}
                  onChange={(e) =>
                    s.setDraftFilters({ ...s.draftFilters, category: e.target.value })
                  }
                  className="w-full bg-[#ffffff] text-[#090d16] border-2 border-[#090d16] rounded-lg px-3 py-2 text-sm font-bold"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="py-3.5 space-y-2">
                <label className="block text-sm font-extrabold">Item location</label>
                <select
                  value={s.draftFilters.location}
                  onChange={(e) =>
                    s.setDraftFilters({
                      ...s.draftFilters,
                      location: e.target.value as LocationFilter,
                    })
                  }
                  className="w-full bg-[#ffffff] text-[#090d16] border-2 border-[#090d16] rounded-lg px-3 py-2 text-sm font-bold"
                >
                  <option value="all">Default (All Locations)</option>
                  <option value="domestic">Domestic Only</option>
                  <option value="worldwide">Worldwide</option>
                </select>
              </div>

              <div className="py-3.5 space-y-2">
                <label className="block text-sm font-extrabold">Delivery and collection</label>
                <input
                  type="text"
                  value={s.draftFilters.postcode}
                  onChange={(e) =>
                    s.setDraftFilters({ ...s.draftFilters, postcode: e.target.value.toUpperCase() })
                  }
                  placeholder="Postcode (e.g. W45EE)"
                  className="w-full bg-[#ffffff] text-[#090d16] border-2 border-[#090d16] rounded-lg px-3 py-2 text-sm font-bold"
                />
              </div>

              <div className="py-3.5 space-y-3">
                <button
                  type="button"
                  onClick={() =>
                    s.setDraftFilters({
                      ...s.draftFilters,
                      showMoreDrawer: !s.draftFilters.showMoreDrawer,
                    })
                  }
                  className="w-full text-center text-sm font-extrabold text-[#1d4ed8]"
                >
                  {s.draftFilters.showMoreDrawer ? 'Show less ▲' : 'Show more ▼'}
                </button>

                {s.draftFilters.showMoreDrawer && (
                  <div className="space-y-3 pt-2">
                    <div className="space-y-1.5">
                      <label className="block text-sm font-extrabold">Condition</label>
                      <select
                        value={s.draftFilters.condition}
                        onChange={(e) =>
                          s.setDraftFilters({
                            ...s.draftFilters,
                            condition: e.target.value as ConditionFilter,
                          })
                        }
                        className="w-full bg-[#ffffff] text-[#090d16] border-2 border-[#090d16] rounded-lg px-3 py-2 text-sm font-bold"
                      >
                        <option value="all">All Conditions</option>
                        <option value="new">New with tags / box</option>
                        <option value="excellent">Pre-owned - Excellent</option>
                        <option value="good">Pre-owned - Good</option>
                        <option value="used">Used</option>
                      </select>
                    </div>

                    <label className="flex items-center gap-2 text-sm font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={s.draftFilters.authenticityOnly}
                        onChange={(e) =>
                          s.setDraftFilters({
                            ...s.draftFilters,
                            authenticityOnly: e.target.checked,
                          })
                        }
                        className="accent-[#1d4ed8]"
                      />
                      <span>Authenticity Guarantee only</span>
                    </label>

                    <label className="flex items-center gap-2 text-sm font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={s.draftFilters.freePostageOnly}
                        onChange={(e) =>
                          s.setDraftFilters({
                            ...s.draftFilters,
                            freePostageOnly: e.target.checked,
                          })
                        }
                        className="accent-[#1d4ed8]"
                      />
                      <span>Free postage only</span>
                    </label>

                    <label className="flex items-center gap-2 text-sm font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={s.draftFilters.returnsOnly}
                        onChange={(e) =>
                          s.setDraftFilters({
                            ...s.draftFilters,
                            returnsOnly: e.target.checked,
                          })
                        }
                        className="accent-[#1d4ed8]"
                      />
                      <span>Returns accepted</span>
                    </label>
                  </div>
                )}
              </div>
            </div>

            <div className="p-4 border-t-2 border-[#090d16] bg-[#f1f5f9]">
              <button
                type="button"
                onClick={s.handleApplyDrawerFilters}
                className="w-full py-3 rounded-full bg-[#1d4ed8] text-[#ffffff] text-sm font-extrabold hover:bg-[#1e40af]"
              >
                Show Results
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ScannerTab;
