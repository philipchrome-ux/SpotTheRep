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
  // Core Forensic State
  const [currency, setCurrency] = useState<MarketplaceCurrency>('GBP');
  const [scanMode, setScanMode] = useState<ScanMode>('standard');
  const [engineOpen, setEngineOpen] = useState<boolean>(false);
  const [inputMode, setInputMode] = useState<'photos' | 'url'>('photos');
  const [files, setFiles] = useState<File[]>([]);
  const [listingUrl, setListingUrl] = useState<string>('');
  const [scoreRange, setScoreRange] = useState<[number, number]>([0, 1000]);

  // Forensic Execution State
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);
  const [results, setResults] = useState<ForensicResult[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // eBay Browser & Filter State
  const [filters, setFilters] = useState<EbayFilters>(DEFAULT_FILTERS);
  const [draftFilters, setDraftFilters] = useState<EbayFilters>(DEFAULT_FILTERS);
  const [filterDrawerOpen, setFilterDrawerOpen] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [mainTab, setMainTab] = useState<MainTabMode>('results');

  // eBay Results & Watchlist State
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
      } catch (err: any) {
        setErrorMsg(err?.message || 'Unable to fetch eBay listings right now.');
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
    } catch (err: any) {
      setErrorMsg(err?.message || 'Forensic scan failed.');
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
    } catch (err: any) {
      setErrorMsg(err?.message || `Failed to audit "${item.title}".`);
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
    } catch (err: any) {
      setErrorMsg(err?.message || 'Batch audit encountered an error.');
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
    return results.filter((r: any) => {
      const score = typeof r?.score === 'number' ? r.score : 500;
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
        {/* Top Control Bar: Currency, Scan Mode & AI Engine Accordion */}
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
              {/* Currency Selector */}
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

              {/* Scan Mode Selector */}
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

          {/* AI Engine Accordion */}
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

        {/* Direct Evidence Scanner: Upload up to 20 Photos OR Paste Listing URL */}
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
                placeholder="https://ebay.co.uk..."
                className="flex-1 bg-[#ffffff] text-[#090d16] border-2 border-[#090d16] rounded-lg px-3.5 py-2 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
              />
              <button
                type="button"
                disabled={s.isAnalyzing || !s.listingUrl.trim()}
                onClick={s.runDirectScan}
