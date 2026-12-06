import React, { useState, useRef } from 'react';
import {
  Search,
  Upload,
  Camera,
  Sparkles,
  ExternalLink,
  ShieldCheck,
  AlertTriangle,
  SlidersHorizontal,
  RefreshCw,
  Gavel,
  Image as ImageIcon,
  X,
  Layers,
  CheckSquare,
  Square,
  PlusCircle,
  ShoppingBag,
  Eye,
  Tag,
  CheckCircle2,
  Package,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  CurrencyCode,
  SearchDepth,
  ForensicResult,
  analyzeItemAuthenticity,
  formatMoney,
  convertToGBP,
} from '../lib/gemini';
import ForensicReportCard from './ForensicReportCard';

interface ScannerTabProps {
  currency: CurrencyCode;
  ebayConnected: boolean;
  ebayUsername?: string;
  ebayMarketplace?: string;
  onOpenLinkEbay: () => void;
  onOpenVault: () => void;
  onGenerateQr: (itemTitle: string, caseId: string, listingUrl?: string) => void;
  onSaveReportToVault: (
    report: ForensicResult,
    meta?: { title?: string; url?: string; image?: string }
  ) => void;
}

type ActivityBucket = 'All' | 'Purchase' | 'Active Bid' | 'Offer' | 'Watchlist';

interface EbayListing {
  id: string;
  title: string;
  categoryName?: string;
  condition: string;
  priceLocal: number;
  currency: string;
  postageLocal: number;
  freePostage: boolean;
  authenticityGuarantee: boolean;
  returnsAccepted: boolean;
  buyingFormat: string;
  imageUrl: string;
  itemUrl: string;
  location?: string;
  sellerUsername: string;
  sellerFeedbackPct: number;
  sellerFeedbackScore: number;
  accountBucket?: 'Purchase' | 'Active Bid' | 'Offer' | 'Watchlist';
  userBidOrOfferLocal?: number;
  bidStatusLabel?: string;
}

const CATEGORIES = [
  { id: 'all', label: 'All Categories' },
  { id: '15709', label: 'Sneakers & Streetwear' },
  { id: '169291', label: 'Luxury Bags' },
  { id: '31387', label: 'Watches' },
  { id: '11450', label: 'Designer Apparel' },
  { id: '293', label: 'Electronics' },
  { id: '183454', label: 'Trading Cards' },
];

export default function ScannerTab({
  currency,
  ebayConnected,
  ebayUsername,
  ebayMarketplace,
  onOpenLinkEbay,
  onOpenVault,
  onGenerateQr,
  onSaveReportToVault,
}: ScannerTabProps) {
  const [searchDepth, setSearchDepth] = useState<SearchDepth>(1);

  const [inputMode, setInputMode] = useState<'search' | 'upload' | 'ebay_hub'>('search');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryId, setCategoryId] = useState('all');
  const [condition, setCondition] = useState('');
  const [buyingFormat, setBuyingFormat] = useState('');
  const [sort, setSort] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  const [listings, setListings] = useState<EbayListing[]>([]);
  const [accountItems, setAccountItems] = useState<EbayListing[]>([]);
  const [activityBucket, setActivityBucket] = useState<ActivityBucket>('All');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [syncingAccount, setSyncingAccount] = useState(false);

  // Batch Selection State
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([]);
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);
  const [batchReports, setBatchReports] = useState<
    Array<{ item: EbayListing; report: ForensicResult }>
  >([]);
  const [activeBatchIndex, setActiveBatchIndex] = useState(0);

  // Create Listing on eBay Modal State
  const [showCreateListing, setShowCreateListing] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newCondition, setNewCondition] = useState<'NEW' | 'USED_EXCELLENT' | 'USED_GOOD'>('USED_EXCELLENT');
  const [newDesc, setNewDesc] = useState('');
  const [newImageUrl, setNewImageUrl] = useState('');
  const [newCaseId, setNewCaseId] = useState('');
  const [creatingListing, setCreatingListing] = useState(false);
  const [listingCreatedUrl, setListingCreatedUrl] = useState<string | null>(null);

  // SpotCheck Photo / URL State
  const [manualTitle, setManualTitle] = useState('');
  const [manualPrice, setManualPrice] = useState('');
  const [manualUrl, setManualUrl] = useState('');
  const [manualNotes, setManualNotes] = useState('');
  const [uploadedImages, setUploadedImages] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const reportAnchorRef = useRef<HTMLDivElement | null>(null);

  // Forensic Scan Execution State
  const [scanningItemId, setScanningItemId] = useState<string | null>(null);
  const [scanStep, setScanStep] = useState<number>(0);
  const [activeReport, setActiveReport] = useState<ForensicResult | null>(null);
  const [activeReportMeta, setActiveReportMeta] = useState<{
    title?: string;
    url?: string;
    image?: string;
  }>({});
  const [scanError, setScanError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState(false);

  // Proxy Bid State
  const [biddingItemId, setBiddingItemId] = useState<string | null>(null);
  const [bidAmount, setBidAmount] = useState('');
  const [bidSubmitting, setBidSubmitting] = useState(false);
  const [bidFeedback, setBidFeedback] = useState<string | null>(null);

  const scrollToReport = () => {
    setTimeout(() => {
      reportAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
  };

  const handleSearchEbay = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!searchQuery.trim() && categoryId === 'all') {
      setSearchError('Enter a keyword, brand, model, or paste an eBay listing link.');
      return;
    }

    setSearching(true);
    setSearchError(null);
    setSelectedBatchIds([]);

    try {
      const { data, error } = await supabase.functions.invoke('search-ebay', {
        body: {
          query: searchQuery.trim(),
          categoryId,
          marketplace: ebayMarketplace || 'EBAY_GB',
          condition: condition || undefined,
          buyingFormat: buyingFormat || undefined,
          sort: sort || undefined,
          limit: 24,
        },
      });

      if (error) throw error;
      if (data?.error) setSearchError(data.error);
      setListings(Array.isArray(data?.items) ? data.items : []);
    } catch (err: any) {
      setSearchError(err?.message || 'Failed to search eBay.');
    } finally {
      setSearching(false);
    }
  };

  const handleSyncEbayAccount = async () => {
    if (!ebayConnected) {
      onOpenLinkEbay();
      return;
    }

    setInputMode('ebay_hub');
    setSyncingAccount(true);
    setSearchError(null);
    setSelectedBatchIds([]);

    try {
      const { data, error } = await supabase.functions.invoke('ebay-account-sync', {
        body: { action: 'sync_all' },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      const syncedItems: EbayListing[] = Array.isArray(data?.items) ? data.items : [];
      setAccountItems(syncedItems);
      if (syncedItems.length === 0) {
        setSearchError(
          `Synced with ${data?.ebayUsername || ebayUsername || 'eBay'}. No active purchases, bids, offers, or watchlist items found right now.`
        );
      }
    } catch (err: any) {
      setSearchError(err?.message || 'Could not sync eBay account.');
    } finally {
      setSyncingAccount(false);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 12 - uploadedImages.length);
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setUploadedImages((prev) => [...prev, reader.result as string].slice(0, 12));
        }
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const runForensicScan = async (params: {
    id: string;
    title: string;
    priceGBP?: number;
    listingUrl?: string;
    images?: string[];
    sellerUsername?: string;
    sellerFeedbackPct?: number;
    sellerFeedbackScore?: number;
    authenticityGuarantee?: boolean;
    returnsAccepted?: boolean;
    condition?: string;
  }) => {
    setScanningItemId(params.id);
    setScanStep(1);
    setScanError(null);
    setSavedBanner(false);
    setBatchReports([]);

    const timer1 = setTimeout(() => setScanStep(2), 900);
    const timer2 = setTimeout(() => setScanStep(3), 1900);
    const timer3 = setTimeout(() => setScanStep(4), 3000);

    try {
      const dataUrls = (params.images || []).filter((u) => u.startsWith('data:'));
      const httpUrls = (params.images || []).filter((u) => !u.startsWith('data:'));

      const result = await analyzeItemAuthenticity({
        title: params.title,
        listingPriceGBP: params.priceGBP,
        marketplace: ebayMarketplace || 'EBAY_GB',
        imageDataUrls: dataUrls,
        imageUrls: httpUrls,
        sellerUsername: params.sellerUsername,
        sellerFeedbackPct: params.sellerFeedbackPct,
        sellerFeedbackScore: params.sellerFeedbackScore,
        authenticityGuarantee: params.authenticityGuarantee,
        returnsAccepted: params.returnsAccepted,
        condition: params.condition,
        description: manualNotes.trim() || undefined,
        searchDepth,
      });

      setActiveReport(result);
      setActiveReportMeta({
        title: result.identifiedItem || params.title || 'Audited Item',
        url: params.listingUrl,
        image: params.images?.[0],
      });
      scrollToReport();
    } catch (err: any) {
      setScanError(err?.message || 'Forensic scan failed. Try again.');
    } finally {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
      setScanningItemId(null);
      setScanStep(0);
    }
  };

  const toggleBatchItem = (id: string) => {
    setSelectedBatchIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 8 ? [...prev, id] : prev
    );
  };

  const handleRunBatchAudit = async (pool: EbayListing[]) => {
    const targets = pool.filter((item) => selectedBatchIds.includes(item.id));
    if (targets.length === 0) return;

    setBatchRunning(true);
    setBatchProgress({ current: 0, total: targets.length });
    setScanError(null);
    setActiveReport(null);
    setSavedBanner(false);

    const completed: Array<{ item: EbayListing; report: ForensicResult }> = [];

    for (let i = 0; i < targets.length; i++) {
      const item = targets[i];
      setBatchProgress({ current: i + 1, total: targets.length });
      try {
        const priceGBP = convertToGBP(item.priceLocal, item.currency || 'GBP');
        const rep = await analyzeItemAuthenticity({
          title: item.title,
          listingPriceGBP: priceGBP,
          marketplace: ebayMarketplace || 'EBAY_GB',
          imageUrls: item.imageUrl ? [item.imageUrl] : [],
          sellerUsername: item.sellerUsername,
          sellerFeedbackPct: item.sellerFeedbackPct,
          sellerFeedbackScore: item.sellerFeedbackScore,
          authenticityGuarantee: item.authenticityGuarantee,
          returnsAccepted: item.returnsAccepted,
          condition: item.condition,
          searchDepth,
        });
        completed.push({ item, report: rep });
      } catch {
        // Continue remaining batch items if one fails
      }
    }

    setBatchRunning(false);
    setBatchProgress(null);

    if (completed.length > 0) {
      setBatchReports(completed);
      setActiveBatchIndex(0);
      setActiveReport(completed[0].report);
      setActiveReportMeta({
        title: completed[0].report.identifiedItem || completed[0].item.title,
        url: completed[0].item.itemUrl,
        image: completed[0].item.imageUrl,
      });
      scrollToReport();
    } else {
      setScanError('Batch audit could not complete. Try fewer items.');
    }
  };

  const handleManualAuditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualTitle.trim() && uploadedImages.length === 0) {
      setScanError('Upload at least 1 photo or enter an item title.');
      return;
    }

    runForensicScan({
      id: 'manual-audit',
      title: manualTitle.trim(),
      priceGBP: manualPrice ? Number(manualPrice) : undefined,
      listingUrl: manualUrl.trim() || undefined,
      images: uploadedImages,
    });
  };

  const handlePlaceProxyBid = async (item: EbayListing) => {
    if (!ebayConnected) {
      onOpenLinkEbay();
      return;
    }
    if (!bidAmount || Number(bidAmount) <= 0) return;

    setBidSubmitting(true);
    setBidFeedback(null);

    try {
      const { data, error } = await supabase.functions.invoke('ebay-account-sync', {
        body: {
          action: 'place_bid',
          itemId: item.id,
          amount: Number(bidAmount),
          currency: item.currency || 'GBP',
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      setBidFeedback(`Proxy bid of ${bidAmount} ${item.currency} placed!`);
      setBiddingItemId(null);
      setBidAmount('');
    } catch (err: any) {
      setBidFeedback(err?.message || 'Failed to place bid.');
    } finally {
      setBidSubmitting(false);
    }
  };

  const handleCreateEbayListing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ebayConnected) {
      onOpenLinkEbay();
      return;
    }
    if (!newTitle.trim() || !newPrice) return;

    setCreatingListing(true);
    setListingCreatedUrl(null);
    setSearchError(null);

    try {
      const { data, error } = await supabase.functions.invoke('ebay-account-sync', {
        body: {
          action: 'create_listing',
          title: newTitle.trim(),
          price: Number(newPrice),
          currency: currency || 'GBP',
          condition: newCondition,
          description: newDesc.trim(),
          imageUrl: newImageUrl.trim() || undefined,
          caseId: newCaseId.trim() || undefined,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      setListingCreatedUrl(
        data?.listingUrl ||
          (data?.listingId ? `https://www.ebay.co.uk/itm/${data.listingId}` : 'https://www.ebay.co.uk')
      );
    } catch (err: any) {
      setSearchError(err?.message || 'Could not publish eBay listing.');
    } finally {
      setCreatingListing(false);
    }
  };

  const stepLabels = [
    '',
    'Inspecting stitching, typography & hardware...',
    'Cross-checking serial & tag provenance...',
    'Evaluating seller risk & buyer protection...',
    'Calculating fair market valuation...',
  ];

  const displayedListings =
    inputMode === 'ebay_hub'
      ? activityBucket === 'All'
        ? accountItems
        : accountItems.filter((i) => i.accountBucket === activityBucket)
      : listings;

  const bucketCounts = {
    All: accountItems.length,
    Purchase: accountItems.filter((i) => i.accountBucket === 'Purchase').length,
    'Active Bid': accountItems.filter((i) => i.accountBucket === 'Active Bid').length,
    Offer: accountItems.filter((i) => i.accountBucket === 'Offer').length,
    Watchlist: accountItems.filter((i) => i.accountBucket === 'Watchlist').length,
  };

  return (
    <div className="space-y-6">
      {/* HERO & SCAN CONTROLS */}
      <div className="bg-[#ffffff] border-2 border-[#cbd5e1] rounded-2xl p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#090d16]">
              Forensic Authenticity Scanner
            </h1>
            <p className="text-xs sm:text-sm text-[#334155] mt-0.5">
              Search eBay live, audit your purchases/bids/watchlist, or upload photos for instant verification.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {ebayConnected ? (
              <>
                <button
                  type="button"
                  onClick={handleSyncEbayAccount}
                  disabled={syncingAccount}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#ecfdf5] text-[#065f46] border-2 border-[#059669] text-xs font-extrabold hover:bg-[#d1fae5]"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingAccount ? 'animate-spin' : ''}`} />
                  {syncingAccount ? 'Syncing...' : `Sync (${ebayUsername})`}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateListing((prev) => !prev);
                    setListingCreatedUrl(null);
                  }}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1d4ed8] text-[#ffffff] text-xs font-extrabold hover:bg-[#1e40af]"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  List on eBay
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onOpenLinkEbay}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#f8fafc] text-[#090d16] border-2 border-[#090d16] text-xs font-extrabold hover:bg-[#e2e8f0]"
              >
                <ShieldCheck className="w-4 h-4 text-[#1d4ed8]" />
                Connect eBay Account
              </button>
            )}
          </div>
        </div>

        {/* LIST ON EBAY DRAWER */}
        {showCreateListing && (
          <form
            onSubmit={handleCreateEbayListing}
            className="bg-[#f8fafc] border-2 border-[#1d4ed8] rounded-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#1d4ed8] flex items-center gap-1.5">
                <Tag className="w-4 h-4" />
                Publish Verified Listing to eBay ({ebayUsername})
              </span>
              <button
                type="button"
                onClick={() => setShowCreateListing(false)}
                className="p-1 text-[#475569] hover:text-[#090d16]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Listing Title (max 80 chars)..."
                maxLength={80}
                className="sm:col-span-2 px-3 py-2.5 rounded-xl border-2 border-[#cbd5e1] bg-[#ffffff] text-xs font-bold text-[#090d16]"
              />
              <input
                type="number"
                step="0.01"
                required
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
                placeholder={`Price (${currency})`}
                className="px-3 py-2.5 rounded-xl border-2 border-[#cbd5e1] bg-[#ffffff] text-xs font-bold text-[#090d16]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={newCondition}
                onChange={(e) => setNewCondition(e.target.value as any)}
                className="px-3 py-2.5 rounded-xl border-2 border-[#cbd5e1] bg-[#ffffff] text-xs font-bold text-[#090d16]"
              >
                <option value="NEW">Brand New</option>
                <option value="USED_EXCELLENT">Pre-Owned — Excellent</option>
                <option value="USED_GOOD">Pre-Owned — Good</option>
              </select>
              <input
                type="url"
                value={newImageUrl}
                onChange={(e) => setNewImageUrl(e.target.value)}
                placeholder="Primary Photo URL (optional)"
                className="px-3 py-2.5 rounded-xl border-2 border-[#cbd5e1] bg-[#ffffff] text-xs font-medium text-[#090d16]"
              />
              <input
                type="text"
                value={newCaseId}
                onChange={(e) => setNewCaseId(e.target.value)}
                placeholder="SpotTheRep Case # (optional)"
                className="px-3 py-2.5 rounded-xl border-2 border-[#cbd5e1] bg-[#ffffff] text-xs font-mono font-bold text-[#090d16]"
              />
            </div>

            <textarea
              rows={2}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Item description, measurements, provenance notes..."
              className="w-full px-3 py-2 rounded-xl border-2 border-[#cbd5e1] bg-[#ffffff] text-xs font-medium text-[#090d16]"
            />

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] text-[#475569]">
                Automatically embeds your tamper-evident SpotTheRep verification link if a Case # is added.
              </span>
              <button
                type="submit"
                disabled={creatingListing}
                className="px-4 py-2.5 rounded-xl bg-[#059669] text-[#ffffff] text-xs font-extrabold hover:bg-[#047857] disabled:opacity-60"
              >
                {creatingListing ? 'Publishing to eBay...' : 'Publish Live on eBay'}
              </button>
            </div>

            {listingCreatedUrl && (
              <div className="p-3 rounded-xl bg-[#ecfdf5] border border-[#059669] text-xs font-extrabold text-[#065f46] flex items-center justify-between">
                <span>Published live on eBay!</span>
                <a
                  href={listingCreatedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline flex items-center gap-1"
                >
                  View Listing <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </form>
        )}

        {/* PRIMARY MODE SWITCHER: SEARCH EBAY | SPOTCHECK | MY EBAY ACTIVITY */}
        <div className="grid grid-cols-3 gap-1.5 bg-[#f1f5f9] p-1 rounded-xl border border-[#cbd5e1]">
          <button
            type="button"
            onClick={() => setInputMode('search')}
            className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-lg text-xs sm:text-sm font-extrabold transition-colors ${
              inputMode === 'search'
                ? 'bg-[#1d4ed8] text-[#ffffff] shadow-xs'
                : 'text-[#090d16] hover:bg-[#e2e8f0]'
            }`}
          >
            <Search className="w-4 h-4 shrink-0" />
            <span>Search eBay</span>
          </button>
          <button
            type="button"
            onClick={() => setInputMode('upload')}
            className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-lg text-xs sm:text-sm font-extrabold transition-colors ${
              inputMode === 'upload'
                ? 'bg-[#1d4ed8] text-[#ffffff] shadow-xs'
                : 'text-[#090d16] hover:bg-[#e2e8f0]'
            }`}
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span>SpotCheck</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setInputMode('ebay_hub');
              if (ebayConnected && accountItems.length === 0) {
                handleSyncEbayAccount();
              }
            }}
            className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-lg text-xs sm:text-sm font-extrabold transition-colors ${
              inputMode === 'ebay_hub'
                ? 'bg-[#1d4ed8] text-[#ffffff] shadow-xs'
                : 'text-[#090d16] hover:bg-[#e2e8f0]'
            }`}
          >
            <ShoppingBag className="w-4 h-4 shrink-0" />
            <span>My eBay</span>
          </button>
        </div>

        {/* MULTI-ENGINE AI SEARCH DEPTH SELECTOR (Zero mention of provider names) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[#f8fafc] border border-[#cbd5e1] rounded-xl px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#1d4ed8] shrink-0" />
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#334155]">
              AI Verification Depth:
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 w-full sm:w-auto">
            {[
              { depth: 1 as SearchDepth, label: '1 Engine (Fast)' },
              { depth: 2 as SearchDepth, label: '2 Engines (Cross-Check)' },
              { depth: 3 as SearchDepth, label: '3 Engines (Consensus)' },
            ].map((opt) => (
              <button
                key={opt.depth}
                type="button"
                onClick={() => setSearchDepth(opt.depth)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold border transition-colors ${
                  searchDepth === opt.depth
                    ? 'bg-[#1d4ed8] text-[#ffffff] border-[#1d4ed8]'
                    : 'bg-[#ffffff] text-[#090d16] border-[#cbd5e1] hover:border-[#090d16]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* MODE 1: SEARCH EBAY LIVE */}
        {inputMode === 'search' && (
          <form onSubmit={handleSearchEbay} className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search anything on eBay (watches, jackets, sneakers, bags)..."
                  className="w-full pl-10 pr-4 py-3 rounded-xl border-2 border-[#cbd5e1] text-sm font-medium text-[#090d16] focus:outline-none focus:border-[#1d4ed8]"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowFilters((prev) => !prev)}
                  className="px-3.5 py-3 rounded-xl border-2 border-[#cbd5e1] text-[#090d16] font-bold text-xs sm:text-sm hover:border-[#090d16] flex items-center gap-1.5"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  Filters
                </button>
                <button
                  type="submit"
                  disabled={searching}
                  className="flex-1 sm:flex-initial px-6 py-3 rounded-xl bg-[#1d4ed8] text-[#ffffff] font-extrabold text-sm hover:bg-[#1e40af] disabled:opacity-60"
                >
                  {searching ? 'Searching...' : 'Search'}
                </button>
              </div>
            </div>

            {showFilters && (
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 pt-2">
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="px-3 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-xs font-bold bg-[#ffffff] text-[#090d16]"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <select
                  value={condition}
                  onChange={(e) => setCondition(e.target.value)}
                  className="px-3 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-xs font-bold bg-[#ffffff] text-[#090d16]"
                >
                  <option value="">Any Condition</option>
                  <option value="NEW">Brand New</option>
                  <option value="OPEN_BOX">Open Box</option>
                  <option value="USED">Pre-owned / Used</option>
                </select>
                <select
                  value={buyingFormat}
                  onChange={(e) => setBuyingFormat(e.target.value)}
                  className="px-3 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-xs font-bold bg-[#ffffff] text-[#090d16]"
                >
                  <option value="">All Formats</option>
                  <option value="FIXED_PRICE">Buy It Now</option>
                  <option value="AUCTION">Auction</option>
                </select>
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                  className="px-3 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-xs font-bold bg-[#ffffff] text-[#090d16]"
                >
                  <option value="">Best Match</option>
                  <option value="newlyListed">Newly Listed</option>
                  <option value="endingSoonest">Ending Soonest</option>
                  <option value="price">Price: Lowest First</option>
                  <option value="-price">Price: Highest First</option>
                </select>
              </div>
            )}
          </form>
        )}

        {/* MODE 2: SPOTCHECK PHOTO / URL UPLOAD (Zero manual item name needed) */}
        {inputMode === 'upload' && (
          <form onSubmit={handleManualAuditSubmit} className="space-y-4">
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleImageUpload}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-6 px-4 border-2 border-dashed border-[#94a3b8] rounded-2xl bg-[#f8fafc] hover:border-[#1d4ed8] flex flex-col items-center justify-center gap-1.5 text-center"
              >
                <Upload className="w-7 h-7 text-[#1d4ed8]" />
                <span className="text-sm font-extrabold text-[#090d16]">
                  Tap to Upload Item Photos (Up to 12)
                </span>
                <span className="text-xs text-[#475569]">
                  Include tags, serial numbers, stitching, engravings, packaging, or holograms
                </span>
              </button>

              {uploadedImages.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 mt-3">
                  {uploadedImages.map((src, idx) => (
                    <div
                      key={idx}
                      className="relative aspect-square rounded-xl overflow-hidden border-2 border-[#cbd5e1]"
                    >
                      <img
                        src={src}
                        alt={`Upload ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setUploadedImages((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="absolute top-1 right-1 w-6 h-6 rounded-full bg-[#090d16]/85 text-[#ffffff] flex items-center justify-center"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-[#475569] mb-1">
                  LISTING URL (OPTIONAL)
                </label>
                <input
                  type="url"
                  value={manualUrl}
                  onChange={(e) => setManualUrl(e.target.value)}
                  placeholder="https://www.ebay.co.uk/itm/..."
                  className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm font-medium text-[#090d16] focus:outline-none focus:border-[#1d4ed8]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-[#475569] mb-1">
                  ASKING PRICE (£) (OPTIONAL)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={manualPrice}
                  onChange={(e) => setManualPrice(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm font-medium text-[#090d16] focus:outline-none focus:border-[#1d4ed8]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-[#475569] mb-1">
                  ITEM TITLE (OPTIONAL — AUTO-DETECTED FROM PHOTOS)
                </label>
                <input
                  type="text"
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  placeholder="Leave blank to auto-identify from photos..."
                  className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm font-medium text-[#090d16] focus:outline-none focus:border-[#1d4ed8]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-[#475569] mb-1">
                  SELLER CLAIMS OR SPECIFIC CONCERNS (OPTIONAL)
                </label>
                <input
                  type="text"
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  placeholder="e.g., Seller says bought in Tokyo 2022, no receipt"
                  className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm font-medium text-[#090d16] focus:outline-none focus:border-[#1d4ed8]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={Boolean(scanningItemId)}
              className="w-full py-3.5 rounded-xl bg-[#1d4ed8] text-[#ffffff] font-extrabold text-sm hover:bg-[#1e40af] shadow-sm flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <ShieldCheck className="w-4 h-4" />
              {scanningItemId ? 'Running SpotCheck...' : 'Run SpotCheck'}
            </button>
          </form>
        )}

        {/* MODE 3: MY EBAY ACTIVITY HUB (Purchases, Bids, Offers, Watchlist) */}
        {inputMode === 'ebay_hub' && (
          <div className="space-y-3">
            {!ebayConnected ? (
              <div className="p-5 rounded-xl bg-[#f8fafc] border-2 border-dashed border-[#94a3b8] text-center space-y-2.5">
                <p className="text-sm font-extrabold text-[#090d16]">
                  Connect your eBay account to inspect your Purchases, Bids, Offers &amp; Watchlist
                </p>
                <button
                  type="button"
                  onClick={onOpenLinkEbay}
                  className="px-4 py-2.5 rounded-xl bg-[#1d4ed8] text-[#ffffff] text-xs font-extrabold hover:bg-[#1e40af]"
                >
                  Connect eBay Account
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {(['All', 'Purchase', 'Active Bid', 'Offer', 'Watchlist'] as ActivityBucket[]).map(
                    (b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setActivityBucket(b)}
                        className={`px-3 py-1.5 rounded-full text-xs font-extrabold border transition-colors ${
                          activityBucket === b
                            ? 'bg-[#090d16] text-[#ffffff] border-[#090d16]'
                            : 'bg-[#ffffff] text-[#334155] border-[#cbd5e1] hover:border-[#090d16]'
                        }`}
                      >
                        {b === 'Purchase' ? 'Purchases' : b === 'Active Bid' ? 'Bids' : b === 'Offer' ? 'Offers' : b}{' '}
                        ({bucketCounts[b]})
                      </button>
                    )
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleSyncEbayAccount}
                  disabled={syncingAccount}
                  className="text-xs font-extrabold text-[#1d4ed8] hover:underline flex items-center gap-1"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingAccount ? 'animate-spin' : ''}`} />
                  Refresh Activity
                </button>
              </div>
            )}
          </div>
        )}

        {searchError && (
          <div className="p-3 rounded-xl bg-[#fffbeb] border border-[#d97706] text-xs font-bold text-[#92400e] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{searchError}</span>
          </div>
        )}

        {scanError && (
          <div className="p-3 rounded-xl bg-[#fef2f2] border border-[#dc2626] text-xs font-bold text-[#991b1b] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{scanError}</span>
          </div>
        )}
      </div>

      {/* 4-STEP FORENSIC SCAN PROGRESS CARD */}
      {(scanningItemId || batchRunning) && (
        <div className="bg-[#ffffff] border-2 border-[#1d4ed8] rounded-2xl p-6 text-center space-y-3 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-[#eff6ff] text-[#1d4ed8] flex items-center justify-center mx-auto animate-pulse">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <p className="text-base font-extrabold text-[#090d16]">
            {batchRunning && batchProgress
              ? `Batch Auditing Item ${batchProgress.current} of ${batchProgress.total}...`
              : stepLabels[scanStep] || 'Running forensic SpotCheck...'}
          </p>
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#1d4ed8]">
            {batchRunning && batchProgress
              ? `${Math.round((batchProgress.current / batchProgress.total) * 100)}% COMPLETE`
              : `${scanStep} / 4 FORENSIC PASS`}
          </p>
          <div className="grid grid-cols-4 gap-2 max-w-sm mx-auto pt-1">
            {[1, 2, 3, 4].map((step) => (
              <div
                key={step}
                className={`h-1.5 rounded-full transition-colors ${
                  step <= (batchRunning ? 3 : scanStep) ? 'bg-[#059669]' : 'bg-[#e2e8f0]'
                }`}
              />
            ))}
          </div>
        </div>
      )}

      {/* ACTIVE FORENSIC REPORT (Single or Batch Switcher) */}
      <div ref={reportAnchorRef}>
        {activeReport && !scanningItemId && !batchRunning && (
          <div className="space-y-3">
            {/* Batch Result Switcher Bar */}
            {batchReports.length > 1 && (
              <div className="bg-[#ffffff] border-2 border-[#1d4ed8] rounded-2xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[#1d4ed8]">
                    Batch Audit Results ({batchReports.length} Items)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      batchReports.forEach(({ item, report }) => {
                        onSaveReportToVault(report, {
                          title: report.identifiedItem || item.title,
                          url: item.itemUrl,
                          image: item.imageUrl,
                        });
                      });
                      setSavedBanner(true);
                    }}
                    className="text-xs font-extrabold text-[#059669] hover:underline"
                  >
                    Save All {batchReports.length} to Vault
                  </button>
                </div>
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {batchReports.map((entry, idx) => {
                    const s = Number(entry.report.authenticityScore) || 0;
                    return (
                      <button
                        key={entry.item.id}
                        type="button"
                        onClick={() => {
                          setActiveBatchIndex(idx);
                          setActiveReport(entry.report);
                          setActiveReportMeta({
                            title: entry.report.identifiedItem || entry.item.title,
                            url: entry.item.itemUrl,
                            image: entry.item.imageUrl,
                          });
                          setSavedBanner(false);
                        }}
                        className={`px-3 py-2 rounded-xl border text-left shrink-0 max-w-[200px] ${
                          activeBatchIndex === idx
                            ? 'bg-[#eff6ff] border-[#1d4ed8]'
                            : 'bg-[#f8fafc] border-[#cbd5e1]'
                        }`}
                      >
                        <p className="text-xs font-extrabold text-[#090d16] truncate">
                          {entry.item.title}
                        </p>
                        <p
                          className={`text-[11px] font-extrabold ${
                            s >= 750
                              ? 'text-[#059669]'
                              : s >= 450
                              ? 'text-[#d97706]'
                              : 'text-[#dc2626]'
                          }`}
                        >
                          Score: {s}/1000
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {savedBanner && (
              <div className="p-3 rounded-xl bg-[#ecfdf5] border-2 border-[#059669] text-xs font-extrabold text-[#065f46] flex items-center justify-between gap-2">
                <span>Saved to My Vault!</span>
                <button
                  type="button"
                  onClick={onOpenVault}
                  className="px-3 py-1 rounded-lg bg-[#059669] text-[#ffffff] hover:bg-[#047857]"
                >
                  Open Vault
                </button>
              </div>
            )}

            <ForensicReportCard
              report={activeReport}
              currency={currency}
              listingUrl={activeReportMeta.url}
              scannedImages={
                activeReportMeta.image ? [activeReportMeta.image] : uploadedImages
              }
              isSaved={savedBanner}
              onScanAnother={() => {
                setActiveReport(null);
                setBatchReports([]);
                setSavedBanner(false);
              }}
              onSaveToVault={() => {
                onSaveReportToVault(activeReport, activeReportMeta);
                setSavedBanner(true);
              }}
              onGenerateQr={(title, cId) =>
                onGenerateQr(title, cId, activeReportMeta.url)
              }
            />
          </div>
        )}
      </div>

      {/* LIVE EBAY / MY EBAY ACTIVITY GRID WITH BATCH TESTING */}
      {displayedListings.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#ffffff] border-2 border-[#cbd5e1] rounded-2xl p-3.5">
            <div>
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#090d16]">
                {displayedListings.length}{' '}
                {inputMode === 'ebay_hub' ? 'Synced eBay Items' : 'Live eBay Listings'}
              </h2>
              <p className="text-[11px] text-[#475569]">
                Tick checkboxes to batch-audit multiple items at once
              </p>
            </div>

            <div className="flex items-center gap-2">
              {selectedBatchIds.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => setSelectedBatchIds([])}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-[#475569] hover:text-[#090d16]"
                  >
                    Clear ({selectedBatchIds.length})
                  </button>
                  <button
                    type="button"
                    disabled={batchRunning}
                    onClick={() => handleRunBatchAudit(displayedListings)}
                    className="px-3.5 py-2 rounded-xl bg-[#059669] text-[#ffffff] text-xs font-extrabold hover:bg-[#047857] flex items-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Batch Audit ({selectedBatchIds.length})
                  </button>
                </>
              )}
              {bidFeedback && (
                <span className="text-xs font-extrabold text-[#065f46] bg-[#ecfdf5] px-3 py-1 rounded-full border border-[#059669]">
                  {bidFeedback}
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {displayedListings.map((item) => {
              const priceGBP = convertToGBP(item.priceLocal, item.currency || 'GBP');
              const postageGBP = convertToGBP(item.postageLocal, item.currency || 'GBP');
              const isChecked = selectedBatchIds.includes(item.id);

              return (
                <div
                  key={item.id}
                  className={`bg-[#ffffff] border-2 rounded-2xl overflow-hidden flex flex-col justify-between transition-colors ${
                    isChecked ? 'border-[#059669] ring-2 ring-[#a7f3d0]' : 'border-[#cbd5e1] hover:border-[#1d4ed8]'
                  }`}
                >
                  <div>
                    <div className="relative aspect-[4/3] bg-[#f8fafc] border-b border-[#e2e8f0]">
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#94a3b8]">
                          <ImageIcon className="w-10 h-10" />
                        </div>
                      )}

                      {/* Batch Checkbox */}
                      <button
                        type="button"
                        onClick={() => toggleBatchItem(item.id)}
                        aria-label="Select for batch audit"
                        className="absolute top-2.5 left-2.5 p-1.5 rounded-lg bg-[#ffffff]/95 text-[#090d16] border border-[#cbd5e1] shadow-xs"
                      >
                        {isChecked ? (
                          <CheckSquare className="w-4 h-4 text-[#059669]" />
                        ) : (
                          <Square className="w-4 h-4 text-[#475569]" />
                        )}
                      </button>

                      {/* Bucket or Authenticity Badge */}
                      {item.accountBucket ? (
                        <span className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-md bg-[#eff6ff] text-[#1d4ed8] text-[10px] font-extrabold uppercase border border-[#bfdbfe]">
                          {item.accountBucket}
                        </span>
                      ) : item.authenticityGuarantee ? (
                        <span className="absolute top-2.5 right-2.5 px-2 py-1 rounded-md bg-[#ecfdf5] text-[#065f46] text-[10px] font-extrabold border border-[#059669]">
                          eBay Auth
                        </span>
                      ) : (
                        <span className="absolute top-2.5 right-2.5 px-2 py-1 rounded-md bg-[#ffffff]/95 text-[#090d16] text-[10px] font-extrabold uppercase border border-[#cbd5e1]">
                          {item.condition}
                        </span>
                      )}
                    </div>

                    <div className="p-4 space-y-2">
                      <h3 className="text-sm font-extrabold text-[#090d16] line-clamp-2">
                        {item.title}
                      </h3>
                      <div className="flex items-baseline justify-between">
                        <span className="text-lg font-black text-[#090d16]">
                          {formatMoney(priceGBP, currency)}
                        </span>
                        <span className="text-[11px] font-bold text-[#475569]">
                          {item.bidStatusLabel
                            ? item.bidStatusLabel
                            : item.freePostage
                            ? 'Free postage'
                            : `+${formatMoney(postageGBP, currency)}`}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#475569]">
                        Seller:{' '}
                        <span className="font-bold text-[#090d16]">{item.sellerUsername}</span> (
                        {item.sellerFeedbackPct}% • {item.sellerFeedbackScore})
                      </p>
                    </div>
                  </div>

                  <div className="p-4 pt-0 space-y-2">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={scanningItemId === item.id}
                        onClick={() =>
                          runForensicScan({
                            id: item.id,
                            title: item.title,
                            priceGBP,
                            listingUrl: item.itemUrl,
                            images: item.imageUrl ? [item.imageUrl] : [],
                            sellerUsername: item.sellerUsername,
                            sellerFeedbackPct: item.sellerFeedbackPct,
                            sellerFeedbackScore: item.sellerFeedbackScore,
                            authenticityGuarantee: item.authenticityGuarantee,
                            returnsAccepted: item.returnsAccepted,
                            condition: item.condition,
                          })
                        }
                        className="flex-1 py-2.5 px-3 rounded-xl bg-[#1d4ed8] text-[#ffffff] font-extrabold text-xs hover:bg-[#1e40af] flex items-center justify-center gap-1.5 disabled:opacity-60"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        {scanningItemId === item.id ? 'Scanning...' : 'SpotCheck'}
                      </button>

                      {(item.buyingFormat === 'Auction' || item.accountBucket === 'Active Bid') && (
                        <button
                          type="button"
                          onClick={() =>
                            setBiddingItemId(biddingItemId === item.id ? null : item.id)
                          }
                          className="px-3 py-2.5 rounded-xl border-2 border-[#090d16] text-[#090d16] font-extrabold text-xs hover:bg-[#f1f5f9] flex items-center gap-1"
                        >
                          <Gavel className="w-3.5 h-3.5" />
                          Bid
                        </button>
                      )}

                      {item.itemUrl && (
                        <a
                          href={item.itemUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Open on eBay"
                          className="p-2.5 rounded-xl border-2 border-[#cbd5e1] text-[#090d16] hover:border-[#090d16]"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                    </div>

                    {biddingItemId === item.id && (
                      <div className="flex gap-1.5 pt-1">
                        <input
                          type="number"
                          step="0.5"
                          value={bidAmount}
                          onChange={(e) => setBidAmount(e.target.value)}
                          placeholder={`Max bid (${item.currency})`}
                          className="flex-1 px-2.5 py-2 rounded-lg border-2 border-[#cbd5e1] text-xs font-bold text-[#090d16]"
                        />
                        <button
                          type="button"
                          disabled={bidSubmitting}
                          onClick={() => handlePlaceProxyBid(item)}
                          className="px-3 py-2 rounded-lg bg-[#059669] text-[#ffffff] text-xs font-extrabold hover:bg-[#047857]"
                        >
                          {bidSubmitting ? '...' : 'Place'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
