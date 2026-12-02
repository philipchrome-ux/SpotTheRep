import React, { useState } from 'react';
import {
  Search,
  SlidersHorizontal,
  Upload,
  ShieldCheck,
  ExternalLink,
  RefreshCw,
  X,
  CheckSquare,
  Square,
  Sparkles,
  Gavel,
  Link2,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  CurrencyCode,
  EngineMode,
  ForensicResult,
  analyzeItemAuthenticity,
  analyzeBatchItems,
  formatMoney,
  convertToGBP,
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

interface EbaySearchItem {
  itemId: string;
  title: string;
  price?: { value: string; currency: string };
  image?: { imageUrl: string };
  itemWebUrl?: string;
  condition?: string;
  seller?: { username: string; feedbackPercentage?: string; feedbackScore?: number };
  buyingOptions?: string[];
}

const GENERAL_CATEGORIES = [
  { id: '', label: 'All Categories (Global)' },
  { id: '293', label: 'Consumer Electronics' },
  { id: '9355', label: 'Cell Phones & Smartphones' },
  { id: '58058', label: 'Computers & Tablets' },
  { id: '281', label: 'Jewelry & Watches' },
  { id: '11450', label: 'Clothing, Shoes & Accessories' },
  { id: '1', label: 'Collectibles & Trading Cards' },
  { id: '6000', label: 'Auto Parts & Accessories' },
  { id: '26395', label: 'Health & Beauty' },
  { id: '619', label: 'Musical Instruments' },
];

export default function ScannerTab({
  currency,
  ebayConnected = false,
  ebayUsername,
  ebayMarketplace = 'EBAY_US',
  onOpenLinkEbay,
  onSaveReportToVault,
}: ScannerTabProps) {
  const [subMode, setSubMode] = useState<'search' | 'manual' | 'account'>('search');
  const [engineMode, setEngineMode] = useState<EngineMode>('fast');

  // eBay Live Search State
  const [query, setQuery] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [buyingOption, setBuyingOption] = useState('');
  const [conditionFilter, setConditionFilter] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [sortOrder, setSortOrder] = useState('bestMatch');
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);

  const [searchResults, setSearchResults] = useState<EbaySearchItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Manual URL / Photo Audit State
  const [manualTitle, setManualTitle] = useState('');
  const [manualUrl, setManualUrl] = useState('');
  const [manualPrice, setManualPrice] = useState('');
  const [manualNotes, setManualNotes] = useState('');
  const [uploadedImages, setUploadedImages] = useState<{ data: string; mimeType: string; preview: string }[]>([]);

  // Account Sync State
  const [syncedItems, setSyncedItems] = useState<any[]>([]);
  const [syncingAccount, setSyncingAccount] = useState(false);
  const [bidAmount, setBidAmount] = useState<Record<string, string>>({});
  const [bidMessage, setBidMessage] = useState<string | null>(null);

  // Forensic Output State
  const [auditing, setAuditing] = useState(false);
  const [activeReport, setActiveReport] = useState<ForensicResult | null>(null);
  const [batchReports, setBatchReports] = useState<ForensicResult[]>([]);
  const [auditError, setAuditError] = useState<string | null>(null);

  const handleSearchEbay = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!query.trim()) return;

    setSearching(true);
    setSearchError(null);
    setSelectedIds([]);

    try {
      const { data, error } = await supabase.functions.invoke('search-ebay', {
        body: {
          q: query.trim(),
          category_ids: categoryId || undefined,
          buyingOptions: buyingOption || undefined,
          conditions: conditionFilter || undefined,
          minPrice: minPrice || undefined,
          maxPrice: maxPrice || undefined,
          deliveryPostalCode: postalCode || undefined,
          sort: sortOrder,
          marketplace: ebayMarketplace,
        },
      });

      if (error) throw error;
      setSearchResults(data?.itemSummaries || data?.items || []);
    } catch (err: any) {
      setSearchError(err?.message || 'Unable to query eBay listings. Verify search-ebay Edge Function.');
    } finally {
      setSearching(false);
    }
  };

  const toggleSelectItem = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleAuditSingleEbayItem = async (item: EbaySearchItem) => {
    setAuditing(true);
    setAuditError(null);
    setBatchReports([]);

    try {
      const rawVal = parseFloat(item.price?.value || '0');
      const report = await analyzeItemAuthenticity({
        title: item.title,
        priceGBP: rawVal > 0 ? convertToGBP(rawVal, currency) : undefined,
        sellerName: item.seller?.username,
        sellerFeedbackPercent: item.seller?.feedbackPercentage,
        sellerFeedbackScore: item.seller?.feedbackScore,
        listingUrl: item.itemWebUrl,
        condition: item.condition,
        mode: engineMode,
      });
      setActiveReport(report);
    } catch (err: any) {
      setAuditError(err?.message || 'Forensic audit failed.');
    } finally {
      setAuditing(false);
    }
  };

  const handleBatchAuditSelected = async () => {
    const chosen = searchResults.filter((i) => selectedIds.includes(i.itemId));
    if (chosen.length === 0) return;

    setAuditing(true);
    setAuditError(null);

    try {
      const reports = await analyzeBatchItems(
        chosen.map((item) => ({
          title: item.title,
          priceGBP: item.price?.value ? convertToGBP(parseFloat(item.price.value), currency) : undefined,
          sellerName: item.seller?.username,
          sellerFeedbackPercent: item.seller?.feedbackPercentage,
          listingUrl: item.itemWebUrl,
          condition: item.condition,
          mode: engineMode,
        }))
      );
      setBatchReports(reports);
      setActiveReport(reports[0] || null);
    } catch (err: any) {
      setAuditError(err?.message || 'Batch forensic audit failed.');
    } finally {
      setAuditing(false);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        const base64 = result.split(',')[1];
        setUploadedImages((prev) => [
          ...prev,
          { data: base64, mimeType: file.type, preview: result },
        ]);
      };
      reader.readAsDataURL(file);
    });
  };

  const handleRunManualAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualTitle.trim() && uploadedImages.length === 0) return;

    setAuditing(true);
    setAuditError(null);
    setBatchReports([]);

    try {
      const parsedPrice = parseFloat(manualPrice);
      const report = await analyzeItemAuthenticity({
        title: manualTitle.trim() || 'Uploaded Item Photo Inspection',
        listingUrl: manualUrl.trim() || undefined,
        priceGBP: !isNaN(parsedPrice) ? convertToGBP(parsedPrice, currency) : undefined,
        description: manualNotes.trim() || undefined,
        imageBase64List: uploadedImages.map(({ data, mimeType }) => ({ data, mimeType })),
        mode: engineMode,
      });
      setActiveReport(report);
    } catch (err: any) {
      setAuditError(err?.message || 'Forensic audit failed.');
    } finally {
      setAuditing(false);
    }
  };

  const handleSyncEbayAccount = async () => {
    setSyncingAccount(true);
    setBidMessage(null);
    try {
      const { data, error } = await supabase.functions.invoke('ebay-account-sync', {
        body: { action: 'sync_all' },
      });
      if (error) throw error;
      setSyncedItems(data?.items || []);
    } catch (err: any) {
      setSearchError(err?.message || 'Account sync failed.');
    } finally {
      setSyncingAccount(false);
    }
  };

  const handlePlaceProxyBid = async (itemId: string) => {
    const amount = parseFloat(bidAmount[itemId] || '0');
    if (!amount || amount <= 0) return;

    try {
      const { data, error } = await supabase.functions.invoke('ebay-account-sync', {
        body: {
          action: 'place_bid',
          item_id: itemId,
          max_bid: amount,
          currency,
        },
      });
      if (error) throw error;
      setBidMessage(data?.message || `Proxy bid of ${amount} ${currency} submitted.`);
    } catch (err: any) {
      setBidMessage(err?.message || 'Unable to place proxy bid.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Mode Switcher & AI Depth Selector */}
      <div className="bg-[#ffffff] border-2 border-[#cbd5e1] rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubMode('search')}
            className={`px-4 py-2 rounded-xl text-sm font-bold transition-colors ${
              subMode === 'search'
                ? 'bg-[#1d4ed8] text-[#ffffff]'
                : 'bg-[#f1f5f9] text-[#090d16] hover:bg-[#e2e8f0]'
            }`}
          >
            Search eBay Live
          </button>
          <button
            type="button"
            onClick={() => setSubMode('manual')}
            className={`px-4 py-2 rounded-xl text-sm font-bold transition-colors ${
              subMode === 'manual'
                ? 'bg-[#1d4ed8] text-[#ffffff]'
                : 'bg-[#f1f5f9] text-[#090d16] hover:bg-[#e2e8f0]'
            }`}
          >
            Photo &amp; URL Audit
          </button>
          <button
            type="button"
            onClick={() => setSubMode('account')}
            className={`px-4 py-2 rounded-xl text-sm font-bold transition-colors ${
              subMode === 'account'
                ? 'bg-[#1d4ed8] text-[#ffffff]'
                : 'bg-[#f1f5f9] text-[#090d16] hover:bg-[#e2e8f0]'
            }`}
          >
            My eBay Sync
          </button>
        </div>

        {/* Gemini 2.5 Flash vs Pro Selector */}
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#1d4ed8]" />
          <span className="text-xs font-extrabold uppercase text-[#334155]">AI Engine:</span>
          <select
            aria-label="Select Gemini AI Engine"
            value={engineMode}
            onChange={(e) => setEngineMode(e.target.value as EngineMode)}
            className="px-3 py-1.5 rounded-lg border-2 border-[#cbd5e1] text-xs font-bold text-[#090d16] bg-[#ffffff]"
          >
            <option value="fast">Gemini 2.5 Flash (Rapid)</option>
            <option value="deep">Gemini 2.5 Pro (Deep Forensics)</option>
          </select>
        </div>
      </div>

      {/* SUB-MODE 1: SEARCH EBAY LIVE */}
      {subMode === 'search' && (
        <div className="space-y-4">
          <form
            onSubmit={handleSearchEbay}
            className="bg-[#ffffff] border-2 border-[#cbd5e1] rounded-2xl p-4 flex flex-col md:flex-row gap-3"
          >
            <select
              aria-label="Category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm font-bold text-[#090d16] bg-[#f8fafc]"
            >
              {GENERAL_CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>

            <div className="flex-1 relative">
              <Search className="w-4 h-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search any item across eBay (cameras, cards, watches, electronics, parts...)"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm font-medium text-[#090d16] focus:outline-none focus:border-[#1d4ed8]"
              />
            </div>

            <button
              type="button"
              onClick={() => setFilterDrawerOpen(true)}
              className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border-2 border-[#090d16] text-sm font-bold text-[#090d16] hover:bg-[#f1f5f9]"
            >
              <SlidersHorizontal className="w-4 h-4" />
              Filters
            </button>

            <button
              type="submit"
              disabled={searching}
              className="px-6 py-2.5 rounded-xl bg-[#1d4ed8] text-[#ffffff] text-sm font-bold hover:bg-[#1e40af] disabled:opacity-60"
            >
              {searching ? 'Searching...' : 'Search'}
            </button>
          </form>

          {selectedIds.length > 0 && (
            <div className="bg-[#eff6ff] border-2 border-[#1d4ed8] rounded-xl p-3 flex items-center justify-between">
              <span className="text-sm font-extrabold text-[#1d4ed8]">
                {selectedIds.length} listing(s) selected for batch forensic comparison
              </span>
              <button
                type="button"
                onClick={handleBatchAuditSelected}
                disabled={auditing}
                className="px-4 py-2 rounded-lg bg-[#1d4ed8] text-[#ffffff] text-xs font-bold hover:bg-[#1e40af]"
              >
                {auditing ? 'Auditing Batch...' : 'Run Batch Audit'}
              </button>
            </div>
          )}

          {searchError && (
            <div className="p-4 rounded-xl bg-[#fef2f2] border border-[#dc2626] text-sm font-bold text-[#991b1b]">
              {searchError}
            </div>
          )}

          {searchResults.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {searchResults.map((item) => {
                const isSelected = selectedIds.includes(item.itemId);
                return (
                  <div
                    key={item.itemId}
                    className={`bg-[#ffffff] border-2 rounded-2xl p-4 flex flex-col justify-between gap-3 transition-colors ${
                      isSelected ? 'border-[#1d4ed8]' : 'border-[#cbd5e1]'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => toggleSelectItem(item.itemId)}
                          className="flex items-center gap-1.5 text-xs font-bold text-[#334155] hover:text-[#090d16]"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4 text-[#1d4ed8]" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                          Batch Select
                        </button>
                        {item.condition && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-[#f1f5f9] text-[#334155]">
                            {item.condition}
                          </span>
                        )}
                      </div>

                      {item.image?.imageUrl && (
                        <img
                          src={item.image.imageUrl}
                          alt={item.title}
                          className="w-full h-44 object-contain bg-[#f8fafc] rounded-xl border border-[#e2e8f0]"
                        />
                      )}

                      <h3 className="text-sm font-extrabold text-[#090d16] line-clamp-2">
                        {item.title}
                      </h3>

                      <div className="flex items-center justify-between text-xs">
                        <span className="text-base font-black text-[#090d16]">
                          {item.price
                            ? `${item.price.currency} ${item.price.value}`
                            : 'See Listing'}
                        </span>
                        {item.seller?.username && (
                          <span className="text-[#475569] font-semibold">
                            {item.seller.username} ({item.seller.feedbackPercentage || 'N/A'}%)
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-[#e2e8f0]">
                      <button
                        type="button"
                        onClick={() => handleAuditSingleEbayItem(item)}
                        disabled={auditing}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#1d4ed8] text-[#ffffff] text-xs font-bold hover:bg-[#1e40af]"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        Audit Listing
                      </button>
                      {item.itemWebUrl && (
                        <a
                          href={item.itemWebUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Open on eBay"
                          className="p-2 rounded-xl border-2 border-[#cbd5e1] text-[#090d16] hover:border-[#090d16]"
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

      {/* SUB-MODE 2: PHOTO & URL AUDIT */}
      {subMode === 'manual' && (
        <form
          onSubmit={handleRunManualAudit}
          className="bg-[#ffffff] border-2 border-[#cbd5e1] rounded-2xl p-6 space-y-4"
        >
          <h2 className="text-lg font-extrabold text-[#090d16]">
            Direct Photo &amp; Listing URL Forensic Audit
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-extrabold uppercase text-[#090d16] mb-1">
                Item Title / Model *
              </label>
              <input
                type="text"
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                placeholder="e.g., Sony WH-1000XM5 or Rolex Submariner 126610LN"
                className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm font-medium text-[#090d16]"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold uppercase text-[#090d16] mb-1">
                Asking Price ({currency})
              </label>
              <input
                type="number"
                step="0.01"
                value={manualPrice}
                onChange={(e) => setManualPrice(e.target.value)}
                placeholder="0.00"
                className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm font-medium text-[#090d16]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-extrabold uppercase text-[#090d16] mb-1">
              Listing URL (Optional)
            </label>
            <input
              type="url"
              value={manualUrl}
              onChange={(e) => setManualUrl(e.target.value)}
              placeholder="https://www.ebay.com/itm/..."
              className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm font-medium text-[#090d16]"
            />
          </div>

          <div>
            <label className="block text-xs font-extrabold uppercase text-[#090d16] mb-1">
              Upload Close-Up Photos (Labels, Serials, Packaging, Stitching, Circuitry)
            </label>
            <label className="flex flex-col items-center justify-center border-2 border-dashed border-[#94a3b8] rounded-xl p-6 cursor-pointer hover:border-[#1d4ed8] bg-[#f8fafc]">
              <Upload className="w-6 h-6 text-[#1d4ed8] mb-1" />
              <span className="text-xs font-bold text-[#090d16]">
                Click to select images (PNG, JPG, WEBP)
              </span>
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={handleImageUpload}
                className="hidden"
              />
            </label>
            {uploadedImages.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-3">
                {uploadedImages.map((img, i) => (
                  <img
                    key={i}
                    src={img.preview}
                    alt={`Upload ${i + 1}`}
                    className="w-16 h-16 object-cover rounded-lg border-2 border-[#cbd5e1]"
                  />
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-extrabold uppercase text-[#090d16] mb-1">
              Seller Claims or Description Notes
            </label>
            <textarea
              rows={3}
              value={manualNotes}
              onChange={(e) => setManualNotes(e.target.value)}
              placeholder="Paste seller description, serial numbers, or specific areas you want inspected..."
              className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm font-medium text-[#090d16]"
            />
          </div>

          <button
            type="submit"
            disabled={auditing}
            className="px-6 py-3 rounded-xl bg-[#1d4ed8] text-[#ffffff] text-sm font-bold hover:bg-[#1e40af] disabled:opacity-60"
          >
            {auditing ? 'Running Forensic Analysis...' : 'Run Forensic Authenticity Audit'}
          </button>
        </form>
      )}

      {/* SUB-MODE 3: MY EBAY 2-WAY SYNC */}
      {subMode === 'account' && (
        <div className="bg-[#ffffff] border-2 border-[#cbd5e1] rounded-2xl p-6 space-y-4">
          {!ebayConnected ? (
            <div className="text-center py-8 space-y-3">
              <Link2 className="w-10 h-10 text-[#1d4ed8] mx-auto" />
              <h2 className="text-lg font-extrabold text-[#090d16]">
                Connect Your eBay Account for 2-Way Sync
              </h2>
              <p className="text-sm text-[#334155] max-w-md mx-auto">
                Sync your Watchlist, Active Bids, Offers, and Recent Purchases to run 1-click audits and submit proxy bids directly.
              </p>
              {onOpenLinkEbay && (
                <button
                  type="button"
                  onClick={onOpenLinkEbay}
                  className="px-5 py-2.5 rounded-xl bg-[#1d4ed8] text-[#ffffff] text-sm font-bold hover:bg-[#1e40af]"
                >
                  Link eBay Account
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-extrabold text-[#090d16]">
                    Connected: {ebayUsername} ({ebayMarketplace})
                  </h2>
                  <p className="text-xs text-[#334155]">
                    Pull your live Watchlist, Bids, and Purchases for instant authenticity checks.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSyncEbayAccount}
                  disabled={syncingAccount}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1d4ed8] text-[#ffffff] text-xs font-bold hover:bg-[#1e40af]"
                >
                  <RefreshCw className={`w-4 h-4 ${syncingAccount ? 'animate-spin' : ''}`} />
                  {syncingAccount ? 'Syncing...' : 'Sync Watchlist & Bids'}
                </button>
              </div>

              {bidMessage && (
                <div className="p-3 rounded-xl bg-[#eff6ff] border border-[#1d4ed8] text-xs font-bold text-[#1d4ed8]">
                  {bidMessage}
                </div>
              )}

              {syncedItems.length > 0 && (
                <div className="divide-y divide-[#e2e8f0] border border-[#cbd5e1] rounded-xl">
                  {syncedItems.map((item: any) => (
                    <div
                      key={item.itemId}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <span className="text-[11px] font-extrabold uppercase px-2 py-0.5 rounded bg-[#f1f5f9] text-[#1d4ed8]">
                          {item.source || 'Watchlist'}
                        </span>
                        <h3 className="text-sm font-extrabold text-[#090d16] mt-1">
                          {item.title}
                        </h3>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          placeholder={`Max Bid (${currency})`}
                          value={bidAmount[item.itemId] || ''}
                          onChange={(e) =>
                            setBidAmount((prev) => ({ ...prev, [item.itemId]: e.target.value }))
                          }
                          className="w-32 px-2.5 py-1.5 rounded-lg border border-[#cbd5e1] text-xs font-bold"
                        />
                        <button
                          type="button"
                          onClick={() => handlePlaceProxyBid(item.itemId)}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg border-2 border-[#090d16] text-xs font-bold text-[#090d16] hover:bg-[#f1f5f9]"
                        >
                          <Gavel className="w-3.5 h-3.5" />
                          Proxy Bid
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAuditSingleEbayItem(item)}
                          className="px-3 py-1.5 rounded-lg bg-[#1d4ed8] text-[#ffffff] text-xs font-bold hover:bg-[#1e40af]"
                        >
                          Audit
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* AUDIT STATUS & REPORT OUTPUT */}
      {auditError && (
        <div className="p-4 rounded-xl bg-[#fef2f2] border border-[#dc2626] text-sm font-bold text-[#991b1b]">
          {auditError}
        </div>
      )}

      {activeReport && (
        <ForensicReportCard
          report={activeReport}
          batchReports={batchReports.length > 1 ? batchReports : undefined}
          currency={currency}
          onSaveToVault={
            onSaveReportToVault
              ? (rep) =>
                  onSaveReportToVault(rep, {
                    title: rep.identifiedItem,
                    url: manualUrl || undefined,
                  })
              : undefined
          }
        />
      )}

      {/* SLIDE-OVER EBAY FILTER DRAWER */}
      {filterDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-[#090d16]/60 flex justify-end">
          <div className="bg-[#ffffff] w-full max-w-sm h-full p-6 border-l-2 border-[#090d16] flex flex-col justify-between overflow-y-auto">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[#e2e8f0] pb-3">
                <h3 className="text-lg font-extrabold text-[#090d16]">Search Filters</h3>
                <button
                  type="button"
                  onClick={() => setFilterDrawerOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-[#f1f5f9]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase mb-1">Buying Format</label>
                <select
                  value={buyingOption}
                  onChange={(e) => setBuyingOption(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border-2 border-[#cbd5e1] text-sm font-bold"
                >
                  <option value="">All Formats</option>
                  <option value="FIXED_PRICE">Buy It Now</option>
                  <option value="AUCTION">Auction</option>
                  <option value="BEST_OFFER">Best Offer</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase mb-1">Condition</label>
                <select
                  value={conditionFilter}
                  onChange={(e) => setConditionFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border-2 border-[#cbd5e1] text-sm font-bold"
                >
                  <option value="">Any Condition</option>
                  <option value="NEW">New</option>
                  <option value="USED">Used / Pre-Owned</option>
                  <option value="OPEN_BOX">Open Box</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-extrabold uppercase mb-1">Min Price</label>
                  <input
                    type="number"
                    value={minPrice}
                    onChange={(e) => setMinPrice(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl border-2 border-[#cbd5e1] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase mb-1">Max Price</label>
                  <input
                    type="number"
                    value={maxPrice}
                    onChange={(e) => setMaxPrice(e.target.value)}
                    placeholder="Any"
                    className="w-full px-3 py-2 rounded-xl border-2 border-[#cbd5e1] text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase mb-1">
                  Delivery Postal Code (Optional)
                </label>
                <input
                  type="text"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  placeholder="e.g., 10001 or SW1A 1AA"
                  className="w-full px-3 py-2 rounded-xl border-2 border-[#cbd5e1] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase mb-1">Sort By</label>
                <select
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border-2 border-[#cbd5e1] text-sm font-bold"
                >
                  <option value="bestMatch">Best Match</option>
                  <option value="price">Price: Lowest First</option>
                  <option value="-price">Price: Highest First</option>
                  <option value="newlyListed">Newly Listed</option>
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setFilterDrawerOpen(false);
                handleSearchEbay();
              }}
              className="w-full py-3 rounded-xl bg-[#1d4ed8] text-[#ffffff] font-bold text-sm hover:bg-[#1e40af] mt-6"
            >
              Apply Filters &amp; Search
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
