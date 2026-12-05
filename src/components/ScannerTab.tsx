import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  SlidersHorizontal,
  Camera,
  Link as LinkIcon,
  ShieldCheck,
  Loader2,
  X,
  RefreshCw,
  CheckSquare,
  Square,
  ExternalLink,
  AlertTriangle,
  Sparkles,
  Clock,
  Upload,
  Gavel,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  CurrencyCode,
  EngineMode,
  ForensicResult,
  analyzeItemAuthenticity,
  analyzeBatchItems,
  convertToGBP,
  formatMoney,
  getCurrencyConfig,
} from '../lib/gemini';
import ForensicReportCard from './ForensicReportCard';

export interface ScannerTabProps {
  currency: CurrencyCode;
  ebayConnected?: boolean;
  ebayUsername?: string;
  ebayMarketplace?: string;
  onOpenLinkEbay?: () => void;
  onSaveReportToVault?: (
    report: ForensicResult,
    meta?: { title?: string; url?: string; image?: string }
  ) => void;
}

interface EbayListingItem {
  itemId: string;
  title: string;
  price?: { value: string; currency: string };
  image?: { imageUrl: string };
  itemWebUrl?: string;
  condition?: string;
  seller?: { username: string; feedbackPercentage?: string; feedbackScore?: number };
  buyingOptions?: string[];
  itemLocation?: { postalCode?: string; country?: string };
}

type SubTab = 'search' | 'spotcheck' | 'sync';

const RECENT_SEARCHES_KEY = 'spottherep_recent_searches_v1';

const OPTIONAL_CATEGORIES = [
  { id: '', label: 'All eBay Categories (Global)' },
  { id: '11450', label: 'Clothing, Shoes & Accessories' },
  { id: '293', label: 'Consumer Electronics' },
  { id: '281', label: 'Jewelry & Watches' },
  { id: '1', label: 'Collectibles & Trading Cards' },
  { id: '625', label: 'Cameras & Photo' },
  { id: '619', label: 'Musical Instruments & Gear' },
  { id: '888', label: 'Sporting Goods' },
  { id: '220', label: 'Toys & Hobbies' },
  { id: '6000', label: 'eBay Motors & Parts' },
];

function dataUrlToInlinePart(dataUrl: string): { mimeType: string; data: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

function toValidCurrency(code?: string, fallback: CurrencyCode = 'USD'): CurrencyCode {
  const upper = (code || '').toUpperCase();
  if (['USD', 'GBP', 'EUR', 'AUD', 'CAD', 'JPY'].includes(upper)) {
    return upper as CurrencyCode;
  }
  return fallback;
}

export default function ScannerTab({
  currency,
  ebayConnected = false,
  ebayUsername,
  ebayMarketplace = 'EBAY_US',
  onOpenLinkEbay,
  onSaveReportToVault,
}: ScannerTabProps) {
  const [subTab, setSubTab] = useState<SubTab>('search');
  const [engineMode, setEngineMode] = useState<EngineMode>('flash');

  // General eBay Search State
  const [query, setQuery] = useState('');
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [listings, setListings] = useState<EbayListingItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Slide-over Filter Drawer State
  const [filterOpen, setFilterOpen] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [buyingFormat, setBuyingFormat] = useState<'ALL' | 'FIXED_PRICE' | 'AUCTION'>('ALL');
  const [conditionFilter, setConditionFilter] = useState<'ALL' | 'NEW' | 'USED'>('ALL');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [sortBy, setSortBy] = useState<'bestMatch' | 'price' | '-price' | 'newlyListed'>('bestMatch');

  // Multi-select Batch Audit State
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [auditingItemId, setAuditingItemId] = useState<string | null>(null);
  const [batchAuditing, setBatchAuditing] = useState(false);

  // SpotCheck (Photo & URL Audit) State — Zero manual item name needed
  const [spotUrl, setSpotUrl] = useState('');
  const [spotPrice, setSpotPrice] = useState('');
  const [spotNotes, setSpotNotes] = useState('');
  const [spotFiles, setSpotFiles] = useState<File[]>([]);
  const [spotPreviews, setSpotPreviews] = useState<string[]>([]);
  const [spotRunning, setSpotRunning] = useState(false);
  const [spotError, setSpotError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // 2-Way eBay Account Sync State
  const [syncLoading, setSyncLoading] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncedItems, setSyncedItems] = useState<any[]>([]);
  const [bidAmounts, setBidAmounts] = useState<Record<string, string>>({});
  const [biddingItemId, setBiddingItemId] = useState<string | null>(null);

  // Active Forensic Report(s)
  const [activeReports, setActiveReports] = useState<ForensicResult[]>([]);
  const [activeReportMeta, setActiveReportMeta] = useState<{
    title?: string;
    url?: string;
    image?: string;
  } | null>(null);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(RECENT_SEARCHES_KEY);
      if (stored) setRecentSearches(JSON.parse(stored));
    } catch {
      setRecentSearches([]);
    }
  }, []);

  const saveRecentSearch = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    const updated = [clean, ...recentSearches.filter((q) => q.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
    setRecentSearches(updated);
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(updated));
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    localStorage.removeItem(RECENT_SEARCHES_KEY);
  };

  // Execute Live eBay Search
  const handleSearch = async (overrideQuery?: string) => {
    const activeQuery = (overrideQuery ?? query).trim();
    if (!activeQuery) return;

    setQuery(activeQuery);
    saveRecentSearch(activeQuery);
    setSearching(true);
    setSearchError(null);
    setSelectedIds({});

    try {
      const { data, error } = await supabase.functions.invoke('search-ebay', {
        body: {
          query: activeQuery,
          q: activeQuery,
          marketplace: ebayMarketplace || 'EBAY_US',
          categoryId: categoryId || undefined,
          buyingFormat: buyingFormat !== 'ALL' ? buyingFormat : undefined,
          condition: conditionFilter !== 'ALL' ? conditionFilter : undefined,
          minPrice: minPrice ? Number(minPrice) : undefined,
          maxPrice: maxPrice ? Number(maxPrice) : undefined,
          deliveryPostalCode: postalCode.trim() || undefined,
          sort: sortBy !== 'bestMatch' ? sortBy : undefined,
          limit: 24,
        },
      });

      if (error) {
        throw new Error(
          error.message ||
            'Could not reach the search-ebay Edge Function. Confirm search-ebay is deployed in Supabase Edge Functions.'
        );
      }
      if (data?.error) throw new Error(data.error);

      const resultsList: EbayListingItem[] =
        Array.isArray(data?.itemSummaries) && data.itemSummaries.length > 0
          ? data.itemSummaries
          : Array.isArray(data?.items)
          ? data.items.map((it: any) => ({
              itemId: it.itemId || it.id,
              title: it.title,
              price: it.price || { value: String(it.priceLocal ?? 0), currency: it.currency || currency },
              image: it.image || (it.imageUrl ? { imageUrl: it.imageUrl } : undefined),
              itemWebUrl: it.itemWebUrl || it.itemUrl,
              condition: it.condition,
              seller: it.seller || {
                username: it.sellerUsername,
                feedbackPercentage: String(it.sellerFeedbackPct ?? 99),
                feedbackScore: it.sellerFeedbackScore ?? 0,
              },
              buyingOptions: it.buyingOptions,
              itemLocation: it.itemLocation,
            }))
          : [];

      setListings(resultsList);
    } catch (err: any) {
      setSearchError(
        err?.message ||
          'Failed to reach the search-ebay Edge Function. Verify it is deployed in Supabase Dashboard -> Edge Functions.'
      );
      setListings([]);
    } finally {
      setSearching(false);
    }
  };

  // Single eBay Listing Forensic Audit
  const handleAuditListing = async (item: EbayListingItem) => {
    setAuditingItemId(item.itemId);
    setSearchError(null);

    try {
      const itemCurrency = toValidCurrency(item.price?.currency, currency);
      const rawPrice = item.price ? Number(item.price.value) : 0;
      const priceGBP = rawPrice > 0 ? convertToGBP(rawPrice, itemCurrency) : undefined;

      const sellerNotes = [
        item.condition ? `Condition: ${item.condition}` : '',
        item.seller
          ? `Seller: ${item.seller.username} (${item.seller.feedbackPercentage || 'N/A'}% positive, ${
              item.seller.feedbackScore ?? 0
            } feedback)`
          : '',
      ]
        .filter(Boolean)
        .join(' | ');

      const result = await analyzeItemAuthenticity({
        title: item.title,
        listingUrl: item.itemWebUrl,
        imageUrls: item.image?.imageUrl ? [item.image.imageUrl] : [],
        priceGBP,
        sellerNotes: sellerNotes || undefined,
        mode: engineMode,
      });

      setActiveReports([result]);
      setActiveReportMeta({
        title: item.title,
        url: item.itemWebUrl,
        image: item.image?.imageUrl,
      });
    } catch (err: any) {
      setSearchError(err?.message || 'AI audit failed. Please try again.');
    } finally {
      setAuditingItemId(null);
    }
  };

  // Batch Multi-Select Audit
  const handleBatchAudit = async () => {
    const chosen = listings.filter((item) => selectedIds[item.itemId]);
    if (chosen.length === 0) return;

    setBatchAuditing(true);
    setSearchError(null);

    try {
      const results = await analyzeBatchItems(
        chosen.map((item) => {
          const itemCurrency = toValidCurrency(item.price?.currency, currency);
          const rawPrice = item.price ? Number(item.price.value) : 0;
          return {
            title: item.title,
            listingUrl: item.itemWebUrl,
            imageUrls: item.image?.imageUrl ? [item.image.imageUrl] : [],
            priceGBP: rawPrice > 0 ? convertToGBP(rawPrice, itemCurrency) : undefined,
            sellerNotes: item.condition ? `Condition: ${item.condition}` : undefined,
          };
        }),
        engineMode
      );

      setActiveReports(results);
      setActiveReportMeta({
        title: `Batch Audit (${results.length} items)`,
      });
    } catch (err: any) {
      setSearchError(err?.message || 'Batch audit failed.');
    } finally {
      setBatchAuditing(false);
    }
  };

  // SpotCheck File Upload Handlers
  const handleFilesSelected = (filesList: FileList | null) => {
    if (!filesList) return;
    const incoming = Array.from(filesList).slice(0, 12);
    setSpotFiles((prev) => [...prev, ...incoming].slice(0, 12));

    incoming.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setSpotPreviews((prev) => [...prev, reader.result as string].slice(0, 12));
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const removeSpotPhoto = (idx: number) => {
    setSpotFiles((prev) => prev.filter((_, i) => i !== idx));
    setSpotPreviews((prev) => prev.filter((_, i) => i !== idx));
  };

  // Run SpotCheck (Zero Manual Item Name Required)
  const handleRunSpotCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!spotUrl.trim() && spotPreviews.length === 0) {
      setSpotError('Upload at least one photo or paste a listing URL to start a SpotCheck.');
      return;
    }

    setSpotRunning(true);
    setSpotError(null);

    try {
      const imageBase64List = spotPreviews
        .map(dataUrlToInlinePart)
        .filter((p): p is { mimeType: string; data: string } => p !== null);

      const rawPrice = spotPrice ? Number(spotPrice) : 0;
      const priceGBP = rawPrice > 0 ? convertToGBP(rawPrice, currency) : undefined;

      const result = await analyzeItemAuthenticity({
        listingUrl: spotUrl.trim() || undefined,
        imageBase64List,
        priceGBP,
        sellerNotes: spotNotes.trim() || undefined,
        mode: engineMode,
      });

      setActiveReports([result]);
      setActiveReportMeta({
        title: result.identifiedItem || 'SpotCheck Audit',
        url: spotUrl.trim() || undefined,
        image: spotPreviews[0],
      });
    } catch (err: any) {
      setSpotError(err?.message || 'SpotCheck failed. Verify your Gemini API key and try again.');
    } finally {
      setSpotRunning(false);
    }
  };

  // 2-Way eBay Account Sync
  const handleSyncAccount = async () => {
    if (!ebayConnected) {
      onOpenLinkEbay?.();
      return;
    }

    setSyncLoading(true);
    setSyncError(null);

    try {
      const { data, error } = await supabase.functions.invoke('ebay-account-sync', {
        body: { action: 'sync_all' },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      setSyncedItems(data?.items || []);
    } catch (err: any) {
      setSyncError(err?.message || 'Could not sync eBay account items.');
    } finally {
      setSyncLoading(false);
    }
  };

  const handlePlaceProxyBid = async (itemId: string) => {
    const amount = Number(bidAmounts[itemId]);
    if (!amount || amount <= 0) return;

    setBiddingItemId(itemId);
    setSyncError(null);

    try {
      const { data, error } = await supabase.functions.invoke('ebay-account-sync', {
        body: {
          action: 'place_bid',
          itemId,
          amount,
          currency,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      alert(`Proxy bid of ${getCurrencyConfig(currency).symbol}${amount} submitted.`);
    } catch (err: any) {
      setSyncError(err?.message || 'Failed to submit proxy bid.');
    } finally {
      setBiddingItemId(null);
    }
  };

  const selectedCount = Object.values(selectedIds).filter(Boolean).length;
  const activeFilterCount = [
    categoryId !== '',
    buyingFormat !== 'ALL',
    conditionFilter !== 'ALL',
    minPrice !== '',
    maxPrice !== '',
    postalCode !== '',
    sortBy !== 'bestMatch',
  ].filter(Boolean).length;

  return (
    <div className="space-y-6">
      {/* Top Mode Switcher & AI Engine Bar */}
      <div className="bg-[#ffffff] border-2 border-[#cbd5e1] rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('search')}
            className={`px-4 py-2.5 rounded-xl text-sm font-extrabold transition-colors ${
              subTab === 'search'
                ? 'bg-[#1d4ed8] text-[#ffffff]'
                : 'bg-[#f1f5f9] text-[#090d16] hover:bg-[#e2e8f0]'
            }`}
          >
            Search eBay Live
          </button>
          <button
            type="button"
            onClick={() => setSubTab('spotcheck')}
            className={`flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-extrabold transition-colors ${
              subTab === 'spotcheck'
                ? 'bg-[#1d4ed8] text-[#ffffff]'
                : 'bg-[#f1f5f9] text-[#090d16] hover:bg-[#e2e8f0]'
            }`}
          >
            <Camera className="w-4 h-4" />
            SpotCheck
          </button>
          <button
            type="button"
            onClick={() => setSubTab('sync')}
            className={`px-4 py-2.5 rounded-xl text-sm font-extrabold transition-colors ${
              subTab === 'sync'
                ? 'bg-[#1d4ed8] text-[#ffffff]'
                : 'bg-[#f1f5f9] text-[#090d16] hover:bg-[#e2e8f0]'
            }`}
          >
            My eBay Sync
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#1d4ed8] shrink-0" />
          <label htmlFor="ai-engine-select" className="text-xs font-extrabold uppercase text-[#334155]">
            AI Engine:
          </label>
          <select
            id="ai-engine-select"
            value={engineMode}
            onChange={(e) => setEngineMode(e.target.value as EngineMode)}
            className="px-3 py-2 rounded-xl border-2 border-[#cbd5e1] bg-[#ffffff] text-xs sm:text-sm font-bold text-[#090d16] focus:outline-none focus:border-[#1d4ed8]"
          >
            <option value="flash">Gemini 3.5 Flash-Lite (Rapid)</option>
            <option value="pro">Gemini 3.5 Pro (Deep Forensics)</option>
          </select>
        </div>
      </div>

      {/* Active Forensic Report Output */}
      {activeReports.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#ffffff] border-2 border-[#090d16] rounded-xl px-4 py-3">
            <span className="text-sm font-extrabold text-[#090d16]">
              Forensic Dossier Ready ({activeReports.length}{' '}
              {activeReports.length === 1 ? 'Item' : 'Items'})
            </span>
            <div className="flex items-center gap-2">
              {onSaveReportToVault && (
                <button
                  type="button"
                  onClick={() => {
                    onSaveReportToVault(activeReports[0], activeReportMeta || undefined);
                    alert('Saved to My Vault.');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#1d4ed8] text-[#ffffff] text-xs font-bold hover:bg-[#1e40af]"
                >
                  Save to Vault
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveReports([])}
                className="px-3 py-1.5 rounded-lg border-2 border-[#cbd5e1] text-xs font-bold text-[#090d16] hover:border-[#090d16]"
              >
                Close Report
              </button>
            </div>
          </div>

          <ForensicReportCard
            report={activeReports[0]}
            batchReports={activeReports.length > 1 ? activeReports : undefined}
            currency={currency}
          />
        </div>
      )}

      {/* SUB-TAB 1: 100% GENERAL EBAY LIVE SEARCH */}
      {subTab === 'search' && (
        <div className="space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSearch();
            }}
            className="bg-[#ffffff] border-2 border-[#cbd5e1] rounded-2xl p-4 sm:p-5 space-y-3"
          >
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-5 h-5 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search anything on eBay (watches, cameras, cards, sneakers, handbags, tech...)"
                  className="w-full pl-11 pr-4 py-3 rounded-xl border-2 border-[#cbd5e1] text-sm sm:text-base font-medium text-[#090d16] focus:outline-none focus:border-[#1d4ed8]"
                />
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setFilterOpen(true)}
                  className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border-2 border-[#090d16] bg-[#ffffff] text-[#090d16] text-sm font-extrabold hover:bg-[#f1f5f9]"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  Filters
                  {activeFilterCount > 0 && (
                    <span className="px-1.5 py-0.5 text-xs rounded-full bg-[#1d4ed8] text-[#ffffff]">
                      {activeFilterCount}
                    </span>
                  )}
                </button>

                <button
                  type="submit"
                  disabled={searching || !query.trim()}
                  className="flex-1 sm:flex-initial px-6 py-3 rounded-xl bg-[#1d4ed8] text-[#ffffff] text-sm font-extrabold hover:bg-[#1e40af] disabled:opacity-60"
                >
                  {searching ? 'Searching...' : 'Search'}
                </button>
              </div>
            </div>

            {recentSearches.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#475569] mr-1">
                  <Clock className="w-3.5 h-3.5" />
                  Recent:
                </span>
                {recentSearches.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => handleSearch(term)}
                    className="px-2.5 py-1 rounded-full bg-[#f1f5f9] border border-[#cbd5e1] text-xs font-bold text-[#090d16] hover:border-[#1d4ed8] hover:text-[#1d4ed8]"
                  >
                    {term}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={clearRecentSearches}
                  className="text-xs font-bold text-[#64748b] hover:text-[#991b1b] ml-1"
                >
                  Clear
                </button>
              </div>
            )}
          </form>

          {searchError && (
            <div className="p-4 rounded-2xl bg-[#fef2f2] border-2 border-[#dc2626] text-[#991b1b] text-sm font-bold flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <p>{searchError}</p>
                <p className="text-xs font-semibold mt-1 text-[#7f1d1d]">
                  Tip: Make sure your Edge Function named <code className="underline">search-ebay</code> is deployed in Supabase Dashboard -&gt; Edge Functions with <code className="underline">EBAY_CLIENT_ID</code> and <code className="underline">EBAY_CLIENT_SECRET</code> set.
                </p>
              </div>
            </div>
          )}

          {selectedCount > 0 && (
            <div className="bg-[#090d16] text-[#ffffff] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm font-extrabold">
                {selectedCount} listing{selectedCount > 1 ? 's' : ''} selected for batch comparison
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedIds({})}
                  className="px-3 py-1.5 rounded-lg bg-[#1e293b] text-xs font-bold hover:bg-[#334155]"
                >
                  Clear Selection
                </button>
                <button
                  type="button"
                  onClick={handleBatchAudit}
                  disabled={batchAuditing}
                  className="px-4 py-2 rounded-lg bg-[#1d4ed8] text-[#ffffff] text-xs font-extrabold hover:bg-[#2563eb] disabled:opacity-60"
                >
                  {batchAuditing ? 'Auditing Batch...' : `SpotCheck ${selectedCount} Selected`}
                </button>
              </div>
            </div>
          )}

          {listings.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {listings.map((item) => {
                const isSelected = Boolean(selectedIds[item.itemId]);
                const isAuditing = auditingItemId === item.itemId;

                return (
                  <div
                    key={item.itemId}
                    className={`bg-[#ffffff] border-2 rounded-2xl overflow-hidden flex flex-col justify-between transition-colors ${
                      isSelected ? 'border-[#1d4ed8]' : 'border-[#cbd5e1]'
                    }`}
                  >
                    <div>
                      <div className="relative h-52 bg-[#f8fafc] border-b border-[#e2e8f0]">
                        {item.image?.imageUrl ? (
                          <img
                            src={item.image.imageUrl}
                            alt={item.title}
                            className="w-full h-full object-contain p-2"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xs font-bold text-[#64748b]">
                            No Image
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            setSelectedIds((prev) => ({
                              ...prev,
                              [item.itemId]: !prev[item.itemId],
                            }))
                          }
                          aria-label="Select listing for batch audit"
                          className="absolute top-2.5 left-2.5 p-1.5 rounded-lg bg-[#ffffff]/95 border border-[#090d16] text-[#090d16] shadow-xs"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4 text-[#1d4ed8]" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>

                        {item.condition && (
                          <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded bg-[#090d16]/85 text-[#ffffff] text-[11px] font-bold">
                            {item.condition}
                          </span>
                        )}
                      </div>

                      <div className="p-4 space-y-2">
                        <h3 className="text-sm font-extrabold text-[#090d16] line-clamp-2">
                          {item.title}
                        </h3>

                        {item.price && (
                          <p className="text-lg font-extrabold text-[#1d4ed8]">
                            {item.price.currency} {item.price.value}
                          </p>
                        )}

                        {item.seller && (
                          <p className="text-xs font-semibold text-[#475569]">
                            Seller: {item.seller.username} ({item.seller.feedbackPercentage || '100'}%)
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="p-4 pt-0 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleAuditListing(item)}
                        disabled={isAuditing}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#1d4ed8] text-[#ffffff] text-xs font-extrabold hover:bg-[#1e40af] disabled:opacity-60"
                      >
                        {isAuditing ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Scanning...
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="w-4 h-4" />
                            SpotCheck Item
                          </>
                        )}
                      </button>

                      {item.itemWebUrl && (
                        <a
                          href={item.itemWebUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="View on eBay"
                          className="p-2.5 rounded-xl border-2 border-[#cbd5e1] text-[#090d16] hover:border-[#090d16]"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: SPOTCHECK (ZERO MANUAL ITEM NAME INPUT) */}
      {subTab === 'spotcheck' && (
        <form
          onSubmit={handleRunSpotCheck}
          className="bg-[#ffffff] border-2 border-[#cbd5e1] rounded-2xl p-6 space-y-5"
        >
          <div>
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#1d4ed8]">
              Instant Visual &amp; Listing Forensics
            </span>
            <h2 className="text-xl font-extrabold text-[#090d16] mt-0.5">
              SpotCheck Any Item
            </h2>
            <p className="text-sm text-[#334155] mt-1">
              Drop photos or paste a listing link. SpotTheRep automatically identifies the exact brand, model, era, and authenticity signals—no item name required.
            </p>
          </div>

          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => handleFilesSelected(e.target.files)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full border-2 border-dashed border-[#94a3b8] hover:border-[#1d4ed8] rounded-2xl p-8 text-center bg-[#f8fafc] transition-colors"
            >
              <Upload className="w-8 h-8 text-[#1d4ed8] mx-auto mb-2" />
              <p className="text-sm font-extrabold text-[#090d16]">
                Tap to Upload Item Photos (Up to 12)
              </p>
              <p className="text-xs text-[#475569] mt-1">
                Include tags, serial numbers, stitching, engravings, packaging, or holograms
              </p>
            </button>

            {spotPreviews.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 mt-3">
                {spotPreviews.map((src, idx) => (
                  <div
                    key={idx}
                    className="relative aspect-square rounded-xl border-2 border-[#cbd5e1] overflow-hidden bg-[#f1f5f9]"
                  >
                    <img src={src} alt={`Upload ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removeSpotPhoto(idx)}
                      aria-label="Remove photo"
                      className="absolute top-1 right-1 p-1 rounded-full bg-[#090d16] text-[#ffffff]"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-extrabold uppercase text-[#090d16] mb-1">
                Listing URL (Optional)
              </label>
              <div className="relative">
                <LinkIcon className="w-4 h-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="url"
                  value={spotUrl}
                  onChange={(e) => setSpotUrl(e.target.value)}
                  placeholder="https://www.ebay.com/itm/..."
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm font-medium text-[#090d16] focus:outline-none focus:border-[#1d4ed8]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-extrabold uppercase text-[#090d16] mb-1">
                Asking Price ({getCurrencyConfig(currency).symbol}) (Optional)
              </label>
              <input
                type="number"
                step="0.01"
                value={spotPrice}
                onChange={(e) => setSpotPrice(e.target.value)}
                placeholder="0.00"
                className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm font-medium text-[#090d16] focus:outline-none focus:border-[#1d4ed8]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-extrabold uppercase text-[#090d16] mb-1">
              Seller Claims or Specific Concerns (Optional)
            </label>
            <input
              type="text"
              value={spotNotes}
              onChange={(e) => setSpotNotes(e.target.value)}
              placeholder="e.g., Seller says bought in Tokyo 2022, no receipt"
              className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm font-medium text-[#090d16] focus:outline-none focus:border-[#1d4ed8]"
            />
          </div>

          {spotError && (
            <div className="p-3.5 rounded-xl bg-[#fef2f2] border border-[#dc2626] text-xs font-bold text-[#991b1b]">
              {spotError}
            </div>
          )}

          <button
            type="submit"
            disabled={spotRunning}
            className="w-full py-3.5 rounded-xl bg-[#1d4ed8] text-[#ffffff] font-extrabold text-sm hover:bg-[#1e40af] disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {spotRunning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Running Forensic SpotCheck...
              </>
            ) : (
              <>
                <ShieldCheck className="w-5 h-5" />
                Run SpotCheck
              </>
            )}
          </button>
        </form>
      )}

      {/* SUB-TAB 3: 2-WAY EBAY ACCOUNT SYNC */}
      {subTab === 'sync' && (
        <div className="bg-[#ffffff] border-2 border-[#cbd5e1] rounded-2xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-extrabold text-[#090d16]">
                2-Way eBay Account Sync
              </h2>
              <p className="text-sm text-[#334155] mt-1">
                {ebayConnected
                  ? `Connected as ${ebayUsername} (${ebayMarketplace}). Pull your Watchlist, Bids, and Offers to audit or place proxy bids.`
                  : 'Link your eBay account to pull your active Watchlist, Bids, Offers, and Purchases.'}
              </p>
            </div>

            {ebayConnected ? (
              <button
                type="button"
                onClick={handleSyncAccount}
                disabled={syncLoading}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1d4ed8] text-[#ffffff] text-sm font-extrabold hover:bg-[#1e40af] disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${syncLoading ? 'animate-spin' : ''}`} />
                {syncLoading ? 'Syncing...' : 'Sync eBay Activity'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenLinkEbay}
                className="px-4 py-2.5 rounded-xl bg-[#1d4ed8] text-[#ffffff] text-sm font-extrabold hover:bg-[#1e40af]"
              >
                Link eBay Account
              </button>
            )}
          </div>

          {syncError && (
            <div className="p-3.5 rounded-xl bg-[#fef2f2] border border-[#dc2626] text-xs font-bold text-[#991b1b]">
              {syncError}
            </div>
          )}

          {syncedItems.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {syncedItems.map((item: any, idx: number) => {
                const id = item.itemId || item.id || String(idx);
                const priceNum = Number(item.price?.value ?? item.priceLocal ?? 0);
                return (
                  <div
                    key={id}
                    className="border-2 border-[#cbd5e1] rounded-xl p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <span className="text-[11px] font-extrabold uppercase px-2 py-0.5 rounded bg-[#eff6ff] text-[#1d4ed8]">
                        {item.source || item.accountBucket || 'Watchlist'}
                      </span>
                      <h3 className="text-sm font-extrabold text-[#090d16] mt-2 line-clamp-2">
                        {item.title}
                      </h3>
                      {priceNum > 0 && (
                        <p className="text-sm font-bold text-[#334155] mt-1">
                          Current: {formatMoney(priceNum, currency)}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-[#e2e8f0]">
                      <input
                        type="number"
                        step="0.01"
                        placeholder={`Max bid (${getCurrencyConfig(currency).symbol})`}
                        value={bidAmounts[id] || ''}
                        onChange={(e) =>
                          setBidAmounts((prev) => ({ ...prev, [id]: e.target.value }))
                        }
                        className="w-32 px-2.5 py-1.5 rounded-lg border-2 border-[#cbd5e1] text-xs font-bold text-[#090d16]"
                      />
                      <button
                        type="button"
                        onClick={() => handlePlaceProxyBid(id)}
                        disabled={biddingItemId === id}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#090d16] text-[#ffffff] text-xs font-bold hover:bg-[#1e293b]"
                      >
                        <Gavel className="w-3.5 h-3.5" />
                        {biddingItemId === id ? 'Bidding...' : 'Proxy Bid'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SLIDE-OVER FILTER DRAWER */}
      {filterOpen && (
        <div className="fixed inset-0 z-50 bg-[#090d16]/60 flex justify-end">
          <div className="bg-[#ffffff] w-full max-w-md h-full p-6 overflow-y-auto border-l-2 border-[#090d16] flex flex-col justify-between">
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-[#e2e8f0] pb-3">
                <h2 className="text-lg font-extrabold text-[#090d16]">Search Filters</h2>
                <button
                  type="button"
                  onClick={() => setFilterOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-[#f1f5f9]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase text-[#090d16] mb-1">
                  Category (Optional)
                </label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm font-bold text-[#090d16] bg-[#ffffff]"
                >
                  {OPTIONAL_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase text-[#090d16] mb-1">
                  Buying Format
                </label>
                <select
                  value={buyingFormat}
                  onChange={(e) => setBuyingFormat(e.target.value as any)}
                  className="w-full px-3 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm font-bold text-[#090d16] bg-[#ffffff]"
                >
                  <option value="ALL">All Formats</option>
                  <option value="FIXED_PRICE">Buy It Now</option>
                  <option value="AUCTION">Auction</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase text-[#090d16] mb-1">
                  Condition
                </label>
                <select
                  value={conditionFilter}
                  onChange={(e) => setConditionFilter(e.target.value as any)}
                  className="w-full px-3 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm font-bold text-[#090d16] bg-[#ffffff]"
                >
                  <option value="ALL">Any Condition</option>
                  <option value="NEW">New</option>
                  <option value="USED">Pre-Owned / Used</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-extrabold uppercase text-[#090d16] mb-1">
                    Min Price
                  </label>
                  <input
                    type="number"
                    value={minPrice}
                    onChange={(e) => setMinPrice(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl border-2 border-[#cbd5e1] text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase text-[#090d16] mb-1">
                    Max Price
                  </label>
                  <input
                    type="number"
                    value={maxPrice}
                    onChange={(e) => setMaxPrice(e.target.value)}
                    placeholder="Any"
                    className="w-full px-3 py-2 rounded-xl border-2 border-[#cbd5e1] text-sm font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase text-[#090d16] mb-1">
                  Delivery Postal / ZIP Code
                </label>
                <input
                  type="text"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  placeholder="e.g., 10001 or W4 1AA"
                  className="w-full px-3 py-2 rounded-xl border-2 border-[#cbd5e1] text-sm font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase text-[#090d16] mb-1">
                  Sort Order
                </label>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="w-full px-3 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm font-bold text-[#090d16] bg-[#ffffff]"
                >
                  <option value="bestMatch">Best Match</option>
                  <option value="price">Price: Lowest First</option>
                  <option value="-price">Price: Highest First</option>
                  <option value="newlyListed">Newly Listed</option>
                </select>
              </div>
            </div>

            <div className="pt-4 border-t border-[#e2e8f0] flex items-center gap-2 mt-6">
              <button
                type="button"
                onClick={() => {
                  setCategoryId('');
                  setBuyingFormat('ALL');
                  setConditionFilter('ALL');
                  setMinPrice('');
                  setMaxPrice('');
                  setPostalCode('');
                  setSortBy('bestMatch');
                }}
                className="flex-1 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm font-bold text-[#090d16]"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => {
                  setFilterOpen(false);
                  if (query.trim()) handleSearch();
                }}
                className="flex-1 py-2.5 rounded-xl bg-[#1d4ed8] text-[#ffffff] text-sm font-extrabold"
              >
                Apply Filters
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
