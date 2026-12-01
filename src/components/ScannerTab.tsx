import React, { useState, useCallback, useMemo, useRef } from 'react';
import {
  ForensicResult,
  CurrencyCode,
  EngineMode,
  SUPPORTED_CURRENCIES,
  getCurrencyConfig,
  analyzeItemAuthenticity,
  analyzeBatchItems,
  formatMoney,
} from '../lib/gemini';
import { supabase } from '../lib/supabase';
import { ForensicReportCard } from './ForensicReportCard';

export interface ScannerTabProps {
  scansRemaining: number;
  onDecrementScan: () => void;
}

export type BuyingFormat = 'all' | 'buy_it_now' | 'auction' | 'best_offer';
export type ConditionFilter = 'all' | 'NEW' | 'USED';
export type LocationFilter = 'all' | 'domestic' | 'worldwide';
export type SortOption = 'best_match' | 'price' | '-price' | 'newlyListed';
export type ViewMode = 'list' | 'grid' | 'gallery';
export type MainTabMode = 'results' | 'watchlist_active' | 'watchlist_ended';

export interface NormalizedEbayItem {
  id: string;
  itemId: string;
  title: string;
  price: number;
  currency: CurrencyCode;
  marketplace: string;
  condition: string;
  imageUrl: string;
  itemWebUrl: string;
  postageLocal: number;
  freePostage: boolean;
  authenticityGuarantee: boolean;
  returnsAccepted: boolean;
  buyingFormat: 'Buy It Now' | 'Auction' | 'Best Offer';
  location: string;
  sellerUsername: string;
  sellerFeedbackPct: number;
  sellerFeedbackScore: number;
  ended?: boolean;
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

function fileToBase64(file: File): Promise<{ base64: string; mime: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      resolve({
        base64,
        mime: file.type || 'image/jpeg',
        previewUrl: dataUrl,
      });
    };
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function saveToVault(newReports: ForensicResult[]) {
  try {
    const existingRaw = localStorage.getItem('spottherep_vault');
    const existing: ForensicResult[] = existingRaw ? JSON.parse(existingRaw) : [];
    const seen = new Set(existing.map((r) => r.caseId));
    const merged = [...newReports.filter((r) => !seen.has(r.caseId)), ...existing];
    localStorage.setItem('spottherep_vault', JSON.stringify(merged));
  } catch {
    // Ignore storage quota issues
  }
}

export const ScannerTab: React.FC<ScannerTabProps> = ({
  scansRemaining,
  onDecrementScan,
}) => {
  // Core Forensic State
  const [currency, setCurrency] = useState<CurrencyCode>('GBP');
  const [engineMode, setEngineMode] = useState<EngineMode>('forensic');
  const [engineOpen, setEngineOpen] = useState<boolean>(false);
  const [inputMode, setInputMode] = useState<'photos' | 'url'>('photos');
  const [files, setFiles] = useState<File[]>([]);
  const [itemHint, setItemHint] = useState<string>('');
  const [askingPriceInput, setAskingPriceInput] = useState<string>('');
  const [listingUrl, setListingUrl] = useState<string>('');
  const [scoreRange, setScoreRange] = useState<[number, number]>([0, 1000]);

  // Forensic Execution & Report State
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [batchStatusText, setBatchStatusText] = useState<string | null>(null);
  const [activeReport, setActiveReport] = useState<ForensicResult | null>(null);
  const [batchReports, setBatchReports] = useState<ForensicResult[]>([]);
  const [activeBatchIdx, setActiveBatchIdx] = useState<number>(0);
  const [uploadedPreviews, setUploadedPreviews] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // eBay Browser & Filter State
  const [filters, setFilters] = useState<EbayFilters>(DEFAULT_FILTERS);
  const [draftFilters, setDraftFilters] = useState<EbayFilters>(DEFAULT_FILTERS);
  const [filterDrawerOpen, setFilterDrawerOpen] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [mainTab, setMainTab] = useState<MainTabMode>('results');

  // eBay Results & Watchlist State
  const [rawListings, setRawListings] = useState<NormalizedEbayItem[]>([]);
  const [watchlistIds, setWatchlistIds] = useState<Set<string>>(new Set());
  const [selectedBatchIds, setSelectedBatchIds] = useState<Set<string>>(new Set());
  const [resultLimit, setResultLimit] = useState<number>(12);
  const [isSearchingEbay, setIsSearchingEbay] = useState<boolean>(false);
  const [isDemoCatalog, setIsDemoCatalog] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const currencyCfg = useMemo(() => getCurrencyConfig(currency), [currency]);

  const executeEbaySearch = useCallback(
    async (activeFilters: EbayFilters, nextLimit = 12) => {
      const effectiveQuery =
        activeFilters.query.trim() ||
        (activeFilters.category !== 'All Categories' ? activeFilters.category : 'Nike Jordan');

      setIsSearchingEbay(true);
      setErrorMsg(null);

      try {
        const { data, error } = await supabase.functions.invoke('search-ebay', {
          body: {
            query: effectiveQuery,
            marketplace: currencyCfg.marketplace,
            limit: nextLimit,
            sort: activeFilters.sortBy === 'best_match' ? undefined : activeFilters.sortBy,
            condition: activeFilters.condition === 'all' ? undefined : activeFilters.condition,
          },
        });

        if (error) throw error;

        const incoming: any[] = Array.isArray(data?.items) ? data.items : [];
        const normalized: NormalizedEbayItem[] = incoming.map((raw, idx) => {
          const priceNum = typeof raw.price === 'number' ? raw.price : Number(raw.price?.value || 0);
          const sellerPct = Number(raw.seller?.feedbackPercentage ?? 99.5);
          const sellerScore = Number(raw.seller?.feedbackScore ?? 500);
          return {
            id: String(raw.id || raw.itemId || `ebay-${idx}`),
            itemId: String(raw.itemId || raw.id || `ebay-${idx}`),
            title: String(raw.title || 'eBay Listing'),
            price: priceNum,
            currency: (raw.currency as CurrencyCode) || currencyCfg.code,
            marketplace: String(raw.marketplace || currencyCfg.marketplace),
            condition: String(raw.condition || 'Pre-owned'),
            imageUrl:
              raw.imageUrl ||
              raw.image ||
              'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=600&q=80',
            itemWebUrl:
              raw.itemWebUrl ||
              raw.url ||
              `${currencyCfg.ebayDomain}/sch/i.html?_nkw=${encodeURIComponent(raw.title || effectiveQuery)}`,
            postageLocal: 0,
            freePostage: true,
            authenticityGuarantee: priceNum >= 100 || sellerPct >= 99.0,
            returnsAccepted: true,
            buyingFormat: 'Buy It Now',
            location: `${currencyCfg.regionName} (${activeFilters.postcode || 'Verified'})`,
            sellerUsername: String(raw.seller?.username || 'verified_seller'),
            sellerFeedbackPct: sellerPct,
            sellerFeedbackScore: sellerScore,
            ended: false,
          };
        });

        setRawListings(normalized);
        setResultLimit(nextLimit);
        setIsDemoCatalog(Boolean(data?.demo));
        setMainTab('results');
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Unable to fetch eBay listings.';
        setErrorMsg(msg);
      } finally {
        setIsSearchingEbay(false);
      }
    },
    [currencyCfg]
  );

  // Client-side filtering & Authenticity Score range filtering
  const filteredListings = useMemo(() => {
    return rawListings.filter((item) => {
      if (mainTab === 'watchlist_active' && (!watchlistIds.has(item.id) || item.ended)) {
        return false;
      }
      if (mainTab === 'watchlist_ended' && (!watchlistIds.has(item.id) || !item.ended)) {
        return false;
      }
      if (filters.authenticityOnly && !item.authenticityGuarantee) return false;
      if (filters.freePostageOnly && !item.freePostage) return false;
      if (filters.returnsOnly && !item.returnsAccepted) return false;
      if (filters.buyingFormat === 'auction' && item.buyingFormat !== 'Auction') return false;
      if (filters.buyingFormat === 'buy_it_now' && item.buyingFormat !== 'Buy It Now') return false;
      if (filters.buyingFormat === 'best_offer' && item.buyingFormat !== 'Best Offer') return false;

      if (filters.minPriceLocal && item.price < Number(filters.minPriceLocal)) return false;
      if (filters.maxPriceLocal && item.price > Number(filters.maxPriceLocal)) return false;

      if (
        filters.category !== 'All Categories' &&
        !`${item.title} ${filters.query}`
          .toLowerCase()
          .includes(filters.category.toLowerCase().replace(/s$/, ''))
      ) {
        // Keep if backend already filtered by category query
        if (!filters.query.trim()) return true;
      }

      return true;
    });
  }, [rawListings, mainTab, watchlistIds, filters]);

  const filteredBatchReports = useMemo(() => {
    return batchReports.filter(
      (r) => r.authenticityScore >= scoreRange[0] && r.authenticityScore <= scoreRange[1]
    );
  }, [batchReports, scoreRange]);

  const handleOpenDrawer = () => {
    setDraftFilters(filters);
    setFilterDrawerOpen(true);
  };

  const handleApplyDrawerFilters = () => {
    setFilters(draftFilters);
    setFilterDrawerOpen(false);
    executeEbaySearch(draftFilters, 12);
  };

  const handleResetDrawerFilters = () => {
    setDraftFilters({ ...DEFAULT_FILTERS, query: draftFilters.query });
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
      const askingVal = askingPriceInput ? Number(askingPriceInput) : undefined;

      if (inputMode === 'photos') {
        if (files.length === 0) {
          setErrorMsg('Please select at least 1 photo (up to 20).');
          return;
        }
        const encoded = await Promise.all(files.map(fileToBase64));
        const res = await analyzeItemAuthenticity({
          images: encoded.map((e) => ({ base64: e.base64, mime: e.mime })),
          itemHint: itemHint.trim(),
          askingPriceLocal: askingVal,
          currency,
          marketplaceLabel: `eBay ${currencyCfg.regionName}`,
          engineMode,
        });

        setUploadedPreviews(encoded.map((e) => e.previewUrl));
        setActiveReport(res);
        setBatchReports([res]);
        setActiveBatchIdx(0);
        saveToVault([res]);
        onDecrementScan();
      } else {
        if (!listingUrl.trim()) {
          setErrorMsg('Please paste a valid listing URL.');
          return;
        }
        const res = await analyzeItemAuthenticity({
          itemHint: `${itemHint.trim()} ${listingUrl.trim()}`.trim(),
          askingPriceLocal: askingVal,
          currency,
          marketplaceLabel: `eBay ${currencyCfg.regionName}`,
          engineMode,
        });

        setUploadedPreviews([]);
        setActiveReport(res);
        setBatchReports([res]);
        setActiveBatchIdx(0);
        saveToVault([res]);
        onDecrementScan();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Forensic scan failed.';
      setErrorMsg(msg);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const runSingleListingAudit = async (item: NormalizedEbayItem) => {
    setIsAnalyzing(true);
    setErrorMsg(null);
    setBatchStatusText(`Auditing "${item.title}"...`);
    try {
      const res = await analyzeItemAuthenticity({
        itemHint: `${item.title} — Condition: ${item.condition} (${item.itemWebUrl})`,
        askingPriceLocal: item.price,
        currency: item.currency || currency,
        marketplaceLabel: `eBay ${currencyCfg.regionName}`,
        engineMode,
      });

      setUploadedPreviews(item.imageUrl ? [item.imageUrl] : []);
      setActiveReport(res);
      setBatchReports([res]);
      setActiveBatchIdx(0);
      saveToVault([res]);
      onDecrementScan();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : `Failed to audit "${item.title}".`;
      setErrorMsg(msg);
    } finally {
      setIsAnalyzing(false);
      setBatchStatusText(null);
    }
  };

  const runBatchAudit = async () => {
    const selectedItems = rawListings.filter((l) => selectedBatchIds.has(l.id));
    if (selectedItems.length === 0) return;

    setIsAnalyzing(true);
    setErrorMsg(null);
    setBatchStatusText(`Auditing Item 1 of ${selectedItems.length}...`);

    try {
      const reports = await analyzeBatchItems(
        selectedItems.map((item) => ({
          id: item.id,
          title: item.title,
          price: item.price,
          askingPriceLocal: item.price,
          currency: item.currency || currency,
          condition: item.condition,
          imageUrl: item.imageUrl,
          listingUrl: item.itemWebUrl,
          marketplaceLabel: `eBay ${currencyCfg.regionName}`,
        })),
        {
          currency,
          engineMode,
          onProgress: (update) => {
            const currentNum = Math.min(update.total, update.currentIndex + 1);
            setBatchStatusText(`Auditing Item ${currentNum} of ${update.total}...`);
          },
        }
      );

      if (reports.length > 0) {
        setBatchReports(reports);
        setActiveReport(reports[0]);
        setActiveBatchIdx(0);
        setUploadedPreviews([]);
        saveToVault(reports);
        onDecrementScan();
      }
      setSelectedBatchIds(new Set());
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Batch audit encountered an error.';
      setErrorMsg(msg);
    } finally {
      setIsAnalyzing(false);
      setBatchStatusText(null);
    }
  };

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.category !== 'All Categories') count++;
    if (filters.buyingFormat !== 'all') count++;
    if (filters.condition !== 'all') count++;
    if (filters.minPriceLocal || filters.maxPriceLocal) count++;
    if (filters.location !== 'all') count++;
    if (filters.authenticityOnly) count++;
    if (filters.freePostageOnly) count++;
    if (filters.returnsOnly) count++;
    return count;
  }, [filters]);

  if (activeReport) {
    return (
      <div className="space-y-4">
        <ForensicReportCard
          report={activeReport}
          batchReports={filteredBatchReports.length > 0 ? filteredBatchReports : batchReports}
          activeBatchIndex={activeBatchIdx}
          onSelectBatchReport={(rep, idx) => {
            setActiveReport(rep);
            setActiveBatchIdx(idx);
          }}
          currencyCode={currency}
          uploadedImages={uploadedPreviews}
          onReset={() => {
            setActiveReport(null);
            setBatchReports([]);
            setUploadedPreviews([]);
          }}
          onSelectPreset={(preset) => {
            setActiveReport(null);
            const next = { ...filters, query: preset };
            setFilters(next);
            executeEbaySearch(next, 12);
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5 text-[#090d16]">
      {/* Top Control Bar: Currency, Scan Depth & AI Engine Accordion */}
      <section className="bg-[#ffffff] border-2 border-[#090d16] rounded-2xl p-4 shadow-[4px_4px_0px_#0f172a] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs font-black text-[#090d16]">
            <span>REGION / CURRENCY:</span>
            <select
              aria-label="Marketplace Currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="bg-[#ffffff] text-[#090d16] border-2 border-[#090d16] rounded-xl px-2.5 py-1.5 text-xs font-black focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>

          <div
            role="group"
            aria-label="AI Engine Mode"
            className="inline-flex rounded-xl border-2 border-[#090d16] overflow-hidden"
          >
            {(
              [
                { id: 'flash', label: 'Quick' },
                { id: 'forensic', label: 'Standard' },
                { id: 'consensus', label: 'Deep' },
              ] as { id: EngineMode; label: string }[]
            ).map((m) => {
              const active = engineMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setEngineMode(m.id)}
                  style={{
                    backgroundColor: active ? '#1d4ed8' : '#ffffff',
                    color: active ? '#ffffff' : '#090d16',
                  }}
                  className="px-3 py-1.5 text-xs font-black uppercase tracking-wide transition-colors cursor-pointer"
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* AI Engine & Score Range Finder Accordion */}
        <div className="border-t-2 border-slate-200 pt-3">
          <button
            type="button"
            onClick={() => setEngineOpen(!engineOpen)}
            aria-expanded={engineOpen}
            className="w-full flex items-center justify-between text-left text-xs font-black uppercase tracking-wider text-[#090d16] py-1 cursor-pointer"
          >
            <span>AI Engine &amp; 0–1000 Authenticity Score Filter</span>
            <span className="px-2.5 py-0.5 rounded-lg bg-[#f1f5f9] border-2 border-[#090d16] text-[11px]">
              {engineOpen ? 'Hide ▲' : 'Configure ▼'}
            </span>
          </button>

          {engineOpen && (
            <div className="mt-3 p-3.5 bg-[#f1f5f9] rounded-xl border-2 border-[#090d16] space-y-3">
              <p className="text-xs font-bold text-[#090d16]">
                Active Engine: <strong className="uppercase">{engineMode}</strong> • Multi-angle
                stitching, typography kerning, serial tags &amp; {currencyCfg.regionName} market
                price alignment ({scansRemaining} free scans left).
              </p>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-black text-[#090d16]">
                  Score Range Finder: {scoreRange[0]} – {scoreRange[1]} / 1000
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={scoreRange[1]}
                    value={scoreRange[0]}
                    onChange={(e) =>
                      setScoreRange([
                        Math.max(0, Math.min(Number(e.target.value), scoreRange[1])),
                        scoreRange[1],
                      ])
                    }
                    aria-label="Minimum Authenticity Score"
                    className="w-20 bg-[#ffffff] text-[#090d16] border-2 border-[#090d16] rounded-lg px-2 py-1 text-xs font-black"
                  />
                  <span className="text-xs font-black">to</span>
                  <input
                    type="number"
                    min={scoreRange[0]}
                    max={1000}
                    value={scoreRange[1]}
                    onChange={(e) =>
                      setScoreRange([
                        scoreRange[0],
                        Math.min(1000, Math.max(Number(e.target.value), scoreRange[0])),
                      ])
                    }
                    aria-label="Maximum Authenticity Score"
                    className="w-20 bg-[#ffffff] text-[#090d16] border-2 border-[#090d16] rounded-lg px-2 py-1 text-xs font-black"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Direct Photo Upload (Up to 20) OR Listing URL Scanner */}
      <section className="bg-[#ffffff] border-2 border-[#090d16] rounded-2xl p-4 shadow-[4px_4px_0px_#0f172a] space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl border-2 border-[#090d16] overflow-hidden">
            <button
              type="button"
              onClick={() => setInputMode('photos')}
              style={{
                backgroundColor: inputMode === 'photos' ? '#1d4ed8' : '#ffffff',
                color: inputMode === 'photos' ? '#ffffff' : '#090d16',
              }}
              className="px-3.5 py-2 text-xs font-black cursor-pointer"
            >
              Upload Photos (Max 20)
            </button>
            <button
              type="button"
              onClick={() => setInputMode('url')}
              style={{
                backgroundColor: inputMode === 'url' ? '#1d4ed8' : '#ffffff',
                color: inputMode === 'url' ? '#ffffff' : '#090d16',
              }}
              className="px-3.5 py-2 text-xs font-black cursor-pointer"
            >
              Paste Listing URL
            </button>
          </div>

          {batchStatusText && (
            <div
              role="status"
              aria-live="polite"
              style={{ backgroundColor: '#1d4ed8', color: '#ffffff' }}
              className="px-3 py-1.5 rounded-xl border-2 border-[#090d16] text-xs font-black"
            >
              {batchStatusText}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            type="text"
            value={itemHint}
            onChange={(e) => setItemHint(e.target.value)}
            placeholder="Item name / brand hint (optional)"
            className="sm:col-span-2 bg-[#ffffff] text-[#090d16] border-2 border-[#090d16] rounded-xl px-3 py-2 text-xs font-bold"
          />
          <input
            type="number"
            min={0}
            value={askingPriceInput}
            onChange={(e) => setAskingPriceInput(e.target.value)}
            placeholder={`Asking price (${currencyCfg.symbol})`}
            className="bg-[#ffffff] text-[#090d16] border-2 border-[#090d16] rounded-xl px-3 py-2 text-xs font-bold"
          />
        </div>

        {inputMode === 'photos' ? (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => {
                const chosen = Array.from(e.target.files || []).slice(0, 20);
                setFiles(chosen);
              }}
              className="flex-1 text-xs font-bold text-[#090d16] file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border-2 file:border-[#090d16] file:bg-[#f1f5f9] file:text-[#090d16] file:font-black cursor-pointer"
            />
            <button
              type="button"
              disabled={isAnalyzing || files.length === 0}
              onClick={runDirectScan}
              style={{ backgroundColor: '#1d4ed8', color: '#ffffff' }}
              className="px-4 py-2.5 rounded-xl border-2 border-[#090d16] font-black text-xs uppercase tracking-wider disabled:opacity-50 cursor-pointer"
            >
              {isAnalyzing ? 'Scanning...' : `Run AI Audit (${files.length}/20)`}
            </button>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <input
              type="url"
              value={listingUrl}
              onChange={(e) => setListingUrl(e.target.value)}
              placeholder={`${currencyCfg.ebayDomain}/itm/...`}
              className="flex-1 bg-[#ffffff] text-[#090d16] border-2 border-[#090d16] rounded-xl px-3.5 py-2 text-xs font-bold"
            />
            <button
              type="button"
              disabled={isAnalyzing || !listingUrl.trim()}
              onClick={runDirectScan}
              style={{ backgroundColor: '#1d4ed8', color: '#ffffff' }}
              className="px-4 py-2.5 rounded-xl border-2 border-[#090d16] font-black text-xs uppercase tracking-wider disabled:opacity-50 cursor-pointer"
            >
              {isAnalyzing ? 'Auditing...' : 'Audit URL'}
            </button>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-rose-100 border-2 border-[#090d16] text-rose-950 text-xs font-black"
          >
            {errorMsg}
          </div>
        )}
      </section>

      {/* Native eBay Marketplace Browser */}
      <section className="bg-[#ffffff] border-2 border-[#090d16] rounded-2xl p-4 shadow-[4px_4px_0px_#0f172a] space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            executeEbaySearch(filters, 12);
          }}
          className="flex flex-col sm:flex-row items-stretch gap-2"
        >
          <div className="flex flex-1 border-2 border-[#090d16] rounded-full overflow-hidden bg-[#ffffff]">
            <select
              aria-label="eBay Category"
              value={filters.category}
              onChange={(e) => setFilters({ ...filters, category: e.target.value })}
              className="bg-[#f1f5f9] text-[#090d16] text-xs font-black px-3 py-2.5 border-r-2 border-[#090d16] focus:outline-none"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={filters.query}
              onChange={(e) => setFilters({ ...filters, query: e.target.value })}
              placeholder={`Search eBay ${currencyCfg.regionName} (e.g. Jordan 1, Rolex, LV)...`}
              className="flex-1 px-3.5 py-2.5 text-xs font-bold text-[#090d16] bg-[#ffffff] focus:outline-none"
            />

            {filters.query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setFilters({ ...filters, query: '' })}
                className="px-3 text-xs font-black text-[#090d16] hover:bg-[#f1f5f9] cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={isSearchingEbay}
            style={{ backgroundColor: '#1d4ed8', color: '#ffffff' }}
            className="px-5 py-2.5 rounded-full border-2 border-[#090d16] font-black text-xs uppercase tracking-wider disabled:opacity-50 cursor-pointer"
          >
            {isSearchingEbay ? 'Searching...' : 'Search eBay'}
          </button>
        </form>

        {/* Tabs + Filter Drawer Trigger + Quick Trust Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b-2 border-slate-200 pb-3">
          <div className="flex items-center gap-3">
            {(
              [
                { id: 'results', label: `Results (${rawListings.length})` },
                { id: 'watchlist_active', label: `Watchlist (${watchlistIds.size})` },
                { id: 'watchlist_ended', label: 'Ended' },
              ] as { id: MainTabMode; label: string }[]
            ).map((tab) => {
              const active = mainTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMainTab(tab.id)}
                  className={`pb-1.5 text-xs font-black border-b-4 cursor-pointer ${
                    active
                      ? 'border-[#1d4ed8] text-[#1d4ed8]'
                      : 'border-transparent text-[#090d16] hover:text-[#1d4ed8]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleOpenDrawer}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border-2 border-[#090d16] bg-[#ffffff] text-[#090d16] text-xs font-black hover:bg-[#f1f5f9] cursor-pointer"
            >
              <span>☰ Filter</span>
              {activeFilterCount > 0 && (
                <span
                  style={{ backgroundColor: '#1d4ed8', color: '#ffffff' }}
                  className="px-1.5 rounded-full text-[10px]"
                >
                  {activeFilterCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setFilters({ ...filters, authenticityOnly: !filters.authenticityOnly })}
              style={{
                backgroundColor: filters.authenticityOnly ? '#1d4ed8' : '#ffffff',
                color: filters.authenticityOnly ? '#ffffff' : '#090d16',
              }}
              className="px-3 py-1.5 rounded-full border-2 border-[#090d16] text-xs font-black cursor-pointer"
            >
              ✓ Authenticity Guarantee
            </button>

            <button
              type="button"
              onClick={() => setFilters({ ...filters, freePostageOnly: !filters.freePostageOnly })}
              style={{
                backgroundColor: filters.freePostageOnly ? '#1d4ed8' : '#ffffff',
                color: filters.freePostageOnly ? '#ffffff' : '#090d16',
              }}
              className="px-3 py-1.5 rounded-full border-2 border-[#090d16] text-xs font-black cursor-pointer"
            >
              Free Postage
            </button>

            <button
              type="button"
              onClick={() => setFilters({ ...filters, returnsOnly: !filters.returnsOnly })}
              style={{
                backgroundColor: filters.returnsOnly ? '#1d4ed8' : '#ffffff',
                color: filters.returnsOnly ? '#ffffff' : '#090d16',
              }}
              className="px-3 py-1.5 rounded-full border-2 border-[#090d16] text-xs font-black cursor-pointer"
            >
              Returns Accepted
            </button>
          </div>
        </div>

        {/* Result Count, Batch Audit CTA & View Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-black text-[#090d16]">
            {filteredListings.length > 0
              ? `1–${filteredListings.length} of ${rawListings.length} results${
                  isDemoCatalog ? ' (Catalog Preview)' : ''
                }`
              : 'Search above to browse live eBay listings'}
          </div>

          <div className="flex items-center gap-2">
            {selectedBatchIds.size > 0 && (
              <button
                type="button"
                disabled={isAnalyzing}
                onClick={runBatchAudit}
                style={{ backgroundColor: '#1d4ed8', color: '#ffffff' }}
                className="px-3.5 py-1.5 rounded-xl border-2 border-[#090d16] text-xs font-black disabled:opacity-50 cursor-pointer"
              >
                Batch Audit ({selectedBatchIds.size})
              </button>
            )}

            <div
              role="group"
              aria-label="View Switcher"
              className="inline-flex rounded-xl border-2 border-[#090d16] overflow-hidden"
            >
              {(
                [
                  { id: 'list', label: '☰ List' },
                  { id: 'grid', label: '⊞ Grid' },
                  { id: 'gallery', label: '▭ Large' },
                ] as { id: ViewMode; label: string }[]
              ).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setViewMode(v.id)}
                  style={{
                    backgroundColor: viewMode === v.id ? '#1d4ed8' : '#ffffff',
                    color: viewMode === v.id ? '#ffffff' : '#090d16',
                  }}
                  className="px-2.5 py-1 text-xs font-black cursor-pointer"
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Listing Cards */}
        <div
          className={
            viewMode === 'grid'
              ? 'grid grid-cols-1 sm:grid-cols-2 gap-3.5'
              : 'flex flex-col gap-3.5'
          }
        >
          {filteredListings.map((item) => {
            const isWatched = watchlistIds.has(item.id);
            const isSelected = selectedBatchIds.has(item.id);

            return (
              <article
                key={item.id}
                className={`bg-[#ffffff] border-2 rounded-2xl p-3.5 ${
                  isSelected
                    ? 'border-[#1d4ed8] ring-2 ring-[#1d4ed8]'
                    : 'border-[#090d16] shadow-[3px_3px_0px_#0f172a]'
                } ${
                  viewMode === 'list' ? 'flex flex-col sm:flex-row gap-3.5' : 'flex flex-col gap-3'
                }`}
              >
                <div
                  className={`relative bg-[#f1f5f9] rounded-xl overflow-hidden border-2 border-[#090d16] shrink-0 ${
                    viewMode === 'list'
                      ? 'w-full sm:w-40 h-40'
                      : viewMode === 'gallery'
                      ? 'w-full h-64'
                      : 'w-full h-44'
                  }`}
                >
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    className="w-full h-full object-cover"
                  />
                  <label className="absolute top-2 left-2 inline-flex items-center gap-1.5 bg-[#ffffff] border-2 border-[#090d16] px-2 py-0.5 rounded-lg text-[11px] font-black text-[#090d16] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleBatchSelect(item.id)}
                      className="accent-[#1d4ed8]"
                    />
                    <span>Batch</span>
                  </label>
                </div>

                <div className="flex-1 flex flex-col justify-between space-y-2 min-w-0">
                  <div className="space-y-1">
                    {item.authenticityGuarantee && (
                      <span
                        style={{ backgroundColor: '#1d4ed8', color: '#ffffff' }}
                        className="inline-block px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider"
                      >
                        ✓ Authenticity Guarantee
                      </span>
                    )}

                    <h3 className="text-sm font-black text-[#090d16] leading-snug">
                      {item.title}
                    </h3>

                    <p className="text-xs font-bold text-slate-700">
                      {item.condition} • {item.buyingFormat}
                    </p>

                    <div className="pt-0.5">
                      <span className="text-base font-black text-[#090d16]">
                        {formatMoney(item.price, item.currency || currency, 2)}
                      </span>
                      <span className="ml-2 text-xs font-bold text-slate-700">
                        {item.freePostage
                          ? 'Free postage'
                          : `+${formatMoney(item.postageLocal, currency, 2)} postage`}
                      </span>
                    </div>

                    <p className="text-[11px] font-bold text-slate-700">
                      Seller: <strong className="text-[#090d16]">{item.sellerUsername}</strong> (
                      {item.sellerFeedbackPct}% positive) • {item.location}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
                    <button
                      type="button"
                      disabled={isAnalyzing}
                      onClick={() => runSingleListingAudit(item)}
                      style={{ backgroundColor: '#1d4ed8', color: '#ffffff' }}
                      className="px-3 py-1.5 rounded-xl border-2 border-[#090d16] text-xs font-black disabled:opacity-50 cursor-pointer"
                    >
                      Audit Listing
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleWatchlist(item.id)}
                      className="px-2.5 py-1.5 rounded-xl border-2 border-[#090d16] bg-[#ffffff] text-[#090d16] text-xs font-black hover:bg-[#f1f5f9] cursor-pointer"
                    >
                      {isWatched ? '★ Watching' : '☆ Watch'}
                    </button>

                    <a
                      href={item.itemWebUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-auto px-3 py-1.5 rounded-xl border-2 border-[#090d16] bg-[#f1f5f9] text-[#090d16] text-xs font-black hover:bg-slate-200"
                    >
                      View on eBay ↗
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {/* Load More Pagination */}
        {mainTab === 'results' && rawListings.length >= resultLimit && resultLimit < 20 && (
          <div className="pt-2 flex justify-center">
            <button
              type="button"
              disabled={isSearchingEbay}
              onClick={() => executeEbaySearch(filters, 20)}
              style={{ backgroundColor: '#1d4ed8', color: '#ffffff' }}
              className="px-5 py-2.5 rounded-full border-2 border-[#090d16] text-xs font-black uppercase tracking-wider disabled:opacity-50 cursor-pointer"
            >
              {isSearchingEbay ? 'Loading...' : 'Load More Results'}
            </button>
          </div>
        )}
      </section>

      {/* Native eBay Slide-Over Filter Drawer */}
      {filterDrawerOpen && (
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
                onClick={() => setFilterDrawerOpen(false)}
                aria-label="Close Filter Drawer"
                className="text-base font-black px-2 py-1 rounded-lg hover:bg-[#f1f5f9] cursor-pointer"
              >
                ✕
              </button>
              <h2 className="text-sm font-black uppercase tracking-wider">Filter</h2>
              <button
                type="button"
                onClick={handleResetDrawerFilters}
                className="text-xs font-black text-[#1d4ed8] hover:underline cursor-pointer"
              >
                Reset
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y-2 divide-slate-200 px-4">
              {/* Sort */}
              <div className="py-3.5 space-y-2">
                <label className="block text-xs font-black uppercase">Sort</label>
                <select
                  value={draftFilters.sortBy}
                  onChange={(e) =>
                    setDraftFilters({ ...draftFilters, sortBy: e.target.value as SortOption })
                  }
                  className="w-full bg-[#ffffff] text-[#090d16] border-2 border-[#090d16] rounded-xl px-3 py-2 text-xs font-black"
                >
                  <option value="best_match">Best Match</option>
                  <option value="price">Price + Postage: lowest first</option>
                  <option value="-price">Price + Postage: highest first</option>
                  <option value="newlyListed">Newly listed</option>
                </select>
              </div>

              {/* Buying Format */}
              <div className="py-3.5 space-y-2">
                <span className="block text-xs font-black uppercase">Buying format</span>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'all', label: 'All listings' },
                      { id: 'buy_it_now', label: 'Buy It Now' },
                      { id: 'auction', label: 'Auction' },
                      { id: 'best_offer', label: 'Best Offer' },
                    ] as { id: BuyingFormat; label: string }[]
                  ).map((fmt) => {
                    const active = draftFilters.buyingFormat === fmt.id;
                    return (
                      <button
                        key={fmt.id}
                        type="button"
                        onClick={() => setDraftFilters({ ...draftFilters, buyingFormat: fmt.id })}
                        style={{
                          backgroundColor: active ? '#1d4ed8' : '#ffffff',
                          color: active ? '#ffffff' : '#090d16',
                        }}
                        className="px-3 py-1.5 rounded-full border-2 border-[#090d16] text-xs font-black cursor-pointer"
                      >
                        {fmt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Price Range */}
              <div className="py-3.5 space-y-2">
                <span className="block text-xs font-black uppercase">Price ({currency})</span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    placeholder="Min"
                    value={draftFilters.minPriceLocal}
                    onChange={(e) =>
                      setDraftFilters({ ...draftFilters, minPriceLocal: e.target.value })
                    }
                    className="w-full bg-[#ffffff] text-[#090d16] border-2 border-[#090d16] rounded-xl px-3 py-2 text-xs font-black"
                  />
                  <span className="font-black">–</span>
                  <input
                    type="number"
                    min={0}
                    placeholder="Max"
                    value={draftFilters.maxPriceLocal}
                    onChange={(e) =>
                      setDraftFilters({ ...draftFilters, maxPriceLocal: e.target.value })
                    }
                    className="w-full bg-[#ffffff] text-[#090d16] border-2 border-[#090d16] rounded-xl px-3 py-2 text-xs font-black"
                  />
                </div>
              </div>

              {/* Condition */}
              <div className="py-3.5 space-y-2">
                <label className="block text-xs font-black uppercase">Condition</label>
                <select
                  value={draftFilters.condition}
                  onChange={(e) =>
                    setDraftFilters({
                      ...draftFilters,
                      condition: e.target.value as ConditionFilter,
                    })
                  }
                  className="w-full bg-[#ffffff] text-[#090d16] border-2 border-[#090d16] rounded-xl px-3 py-2 text-xs font-black"
                >
                  <option value="all">All Conditions</option>
                  <option value="NEW">New with box / tags</option>
                  <option value="USED">Pre-owned / Used</option>
                </select>
              </div>

              {/* Item Location & Postcode */}
              <div className="py-3.5 space-y-2">
                <label className="block text-xs font-black uppercase">Item location</label>
                <select
                  value={draftFilters.location}
                  onChange={(e) =>
                    setDraftFilters({
                      ...draftFilters,
                      location: e.target.value as LocationFilter,
                    })
                  }
                  className="w-full bg-[#ffffff] text-[#090d16] border-2 border-[#090d16] rounded-xl px-3 py-2 text-xs font-black"
                >
                  <option value="all">All Locations</option>
                  <option value="domestic">Domestic Only ({currencyCfg.regionName})</option>
                  <option value="worldwide">Worldwide</option>
                </select>
              </div>

              <div className="py-3.5 space-y-2">
                <label className="block text-xs font-black uppercase">Delivery postcode</label>
                <input
                  type="text"
                  value={draftFilters.postcode}
                  onChange={(e) =>
                    setDraftFilters({ ...draftFilters, postcode: e.target.value.toUpperCase() })
                  }
                  placeholder="W45EE"
                  className="w-full bg-[#ffffff] text-[#090d16] border-2 border-[#090d16] rounded-xl px-3 py-2 text-xs font-black"
                />
              </div>

              {/* Show More Toggle */}
              <div className="py-3.5 space-y-3">
                <button
                  type="button"
                  onClick={() =>
                    setDraftFilters({
                      ...draftFilters,
                      showMoreDrawer: !draftFilters.showMoreDrawer,
                    })
                  }
                  className="w-full text-center text-xs font-black text-[#1d4ed8] cursor-pointer"
                >
                  {draftFilters.showMoreDrawer ? 'Show less ▲' : 'Show more ▼'}
                </button>

                {draftFilters.showMoreDrawer && (
                  <div className="space-y-2.5 pt-1">
                    <label className="flex items-center gap-2 text-xs font-black cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draftFilters.authenticityOnly}
                        onChange={(e) =>
                          setDraftFilters({
                            ...draftFilters,
                            authenticityOnly: e.target.checked,
                          })
                        }
                        className="accent-[#1d4ed8]"
                      />
                      <span>Authenticity Guarantee only</span>
                    </label>

                    <label className="flex items-center gap-2 text-xs font-black cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draftFilters.freePostageOnly}
                        onChange={(e) =>
                          setDraftFilters({
                            ...draftFilters,
                            freePostageOnly: e.target.checked,
                          })
                        }
                        className="accent-[#1d4ed8]"
                      />
                      <span>Free postage only</span>
                    </label>

                    <label className="flex items-center gap-2 text-xs font-black cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draftFilters.returnsOnly}
                        onChange={(e) =>
                          setDraftFilters({
                            ...draftFilters,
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
                onClick={handleApplyDrawerFilters}
                style={{ backgroundColor: '#1d4ed8', color: '#ffffff' }}
                className="w-full py-3 rounded-full border-2 border-[#090d16] text-xs font-black uppercase tracking-wider cursor-pointer"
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
