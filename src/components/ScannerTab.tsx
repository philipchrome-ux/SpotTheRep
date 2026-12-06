import React, { useState, useRef } from 'react';
import {
  Search,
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
  Upload,
  Layers,
  CheckCircle2,
  ArrowRight,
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
  onSaveReportToVault: (
    report: ForensicResult,
    meta?: { title?: string; url?: string; image?: string }
  ) => void;
  onGenerateQr?: (itemTitle: string, caseId: string, listingUrl?: string) => void;
  onOpenVault?: () => void;
}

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
  accountBucket?: string;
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

const SEARCH_DEPTH_OPTIONS: {
  depth: SearchDepth;
  title: string;
  subtitle: string;
}[] = [
  {
    depth: 1,
    title: 'Single Engine',
    subtitle: 'Fastest scan',
  },
  {
    depth: 2,
    title: 'Dual Cross-Check',
    subtitle: '2 independent passes',
  },
  {
    depth: 3,
    title: 'Triple Consensus',
    subtitle: '3-engine verification',
  },
];

export default function ScannerTab({
  currency,
  ebayConnected,
  ebayUsername,
  ebayMarketplace,
  onOpenLinkEbay,
  onSaveReportToVault,
  onGenerateQr,
  onOpenVault,
}: ScannerTabProps) {
  const [searchDepth, setSearchDepth] = useState<SearchDepth>(1);
  const [inputMode, setInputMode] = useState<'search' | 'upload' | 'sync'>('search');

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryId, setCategoryId] = useState('all');
  const [condition, setCondition] = useState('');
  const [buyingFormat, setBuyingFormat] = useState('');
  const [sort, setSort] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  const [listings, setListings] = useState<EbayListing[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [syncingAccount, setSyncingAccount] = useState(false);

  // SpotCheck Upload State (Zero manual title required)
  const [uploadedImages, setUploadedImages] = useState<string[]>([]);
  const [manualUrl, setManualUrl] = useState('');
  const [manualPrice, setManualPrice] = useState('');
  const [manualNotes, setManualNotes] = useState('');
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
      setSearchError('Enter a brand, model, or paste an eBay listing link.');
      return;
    }

    setSearching(true);
    setSearchError(null);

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

    setSyncingAccount(true);
    setSearchError(null);

    try {
      const { data, error } = await supabase.functions.invoke('ebay-account-sync', {
        body: { action: 'sync_all' },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      const syncedItems: EbayListing[] = Array.isArray(data?.items) ? data.items : [];
      if (syncedItems.length === 0) {
        setSearchError(
          `Synced with ${data?.ebayUsername || ebayUsername || 'eBay'}. No active bids or watchlist items found right now.`
        );
      } else {
        setListings(syncedItems);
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
    title?: string;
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

    const timer1 = setTimeout(() => setScanStep(2), 900);
    const timer2 = setTimeout(() => setScanStep(3), 1800);
    const timer3 = setTimeout(() => setScanStep(4), 2800);

    try {
      const isDataUrls = (params.images || []).some((u) => u.startsWith('data:'));

      const result = await analyzeItemAuthenticity({
        title: params.title,
        listingPriceGBP: params.priceGBP,
        listingUrl: params.listingUrl,
        imageDataUrls: isDataUrls ? params.images : undefined,
        imageUrls: !isDataUrls ? params.images : undefined,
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
      setScanError(err?.message || 'Forensic check failed. Please retry.');
    } finally {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
      setScanningItemId(null);
      setScanStep(0);
    }
  };

  const handleSpotCheckSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadedImages.length === 0 && !manualUrl.trim()) {
      setScanError('Upload at least 1 item photo or paste a listing URL to run SpotCheck.');
      return;
    }

    const parsedLocal = manualPrice ? Number(manualPrice) : 0;
    const priceGBP = parsedLocal > 0 ? convertToGBP(parsedLocal, currency) : undefined;

    runForensicScan({
      id: 'spotcheck-upload',
      priceGBP,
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

  const stepLabels = [
    '',
    'Inspecting stitching, typography & hardware...',
    'Cross-checking serial & tag provenance...',
    searchDepth > 1
      ? `Running ${searchDepth}-engine consensus cross-check...`
      : 'Evaluating seller risk & buyer protection...',
    'Calculating fair market valuation...',
  ];

  return (
    <div className="space-y-6">
      {/* PRIMARY SCANNER CARD */}
      <div className="bg-[#ffffff] border-2 border-[#cbd5e1] rounded-2xl p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#090d16]">
              AI Counterfeit &amp; Listing Scanner
            </h1>
            <p className="text-xs sm:text-sm text-[#334155] mt-0.5">
              Search live eBay listings, sync your bids, or upload photos for instant authentication.
            </p>
          </div>
        </div>

        {/* 3-MODE NAVIGATION: SEARCH EBAY LIVE | SPOTCHECK | MY EBAY SYNC */}
        <div className="grid grid-cols-3 gap-1.5 bg-[#f1f5f9] p-1.5 rounded-xl border border-[#cbd5e1]">
          <button
            type="button"
            onClick={() => {
              setInputMode('search');
              setSearchError(null);
            }}
            className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-lg text-xs font-extrabold transition-colors ${
              inputMode === 'search'
                ? 'bg-[#1d4ed8] text-[#ffffff] shadow-xs'
                : 'text-[#090d16] hover:bg-[#e2e8f0]'
            }`}
          >
            <Search className="w-3.5 h-3.5 shrink-0" />
            <span>Search eBay Live</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setInputMode('upload');
              setSearchError(null);
            }}
            className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-lg text-xs font-extrabold transition-colors ${
              inputMode === 'upload'
                ? 'bg-[#1d4ed8] text-[#ffffff] shadow-xs'
                : 'text-[#090d16] hover:bg-[#e2e8f0]'
            }`}
          >
            <Camera className="w-3.5 h-3.5 shrink-0" />
            <span>SpotCheck</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setInputMode('sync');
              setSearchError(null);
              if (ebayConnected) handleSyncEbayAccount();
            }}
            className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-lg text-xs font-extrabold transition-colors ${
              inputMode === 'sync'
                ? 'bg-[#1d4ed8] text-[#ffffff] shadow-xs'
                : 'text-[#090d16] hover:bg-[#e2e8f0]'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${syncingAccount ? 'animate-spin' : ''}`} />
            <span>My eBay Sync</span>
          </button>
        </div>

        {/* MULTI-ENGINE AI SEARCH DEPTH SELECTOR */}
        <div className="bg-[#f8fafc] border border-[#cbd5e1] rounded-xl p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#475569] flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#1d4ed8]" />
              AI Verification Depth
            </span>
            <span className="text-[11px] font-bold text-[#1d4ed8]">
              {searchDepth === 1
                ? '1 Engine Active'
                : `${searchDepth} Engines Cross-Checking`}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {SEARCH_DEPTH_OPTIONS.map((opt) => {
              const active = searchDepth === opt.depth;
              return (
                <button
                  key={opt.depth}
                  type="button"
                  onClick={() => setSearchDepth(opt.depth)}
                  className={`p-2.5 rounded-xl border-2 text-left transition-colors ${
                    active
                      ? 'bg-[#eff6ff] border-[#1d4ed8] text-[#090d16]'
                      : 'bg-[#ffffff] border-[#cbd5e1] text-[#090d16] hover:border-[#090d16]'
                  }`}
                >
                  <p className="text-xs font-extrabold leading-tight">{opt.title}</p>
                  <p className="text-[10px] font-semibold text-[#475569] mt-0.5">{opt.subtitle}</p>
                </button>
              );
            })}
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
                  placeholder="Search eBay (e.g. Canada Goose Langford, Jordan 4, Rolex)..."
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

        {/* MODE 2: SPOTCHECK (Upload Photos — Auto-Identifies Brand & Model) */}
        {inputMode === 'upload' && (
          <form onSubmit={handleSpotCheckSubmit} className="space-y-4">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleImageUpload}
              className="hidden"
            />

            {uploadedImages.length === 0 ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-8 px-4 border-2 border-dashed border-[#94a3b8] rounded-2xl bg-[#f8fafc] hover:border-[#1d4ed8] flex flex-col items-center justify-center gap-2 text-center transition-colors"
              >
                <Upload className="w-8 h-8 text-[#1d4ed8]" />
                <span className="text-sm font-extrabold text-[#090d16]">
                  Tap to Upload Item Photos (Up to 12)
                </span>
                <span className="text-xs text-[#475569] max-w-sm">
                  Include tags, serial numbers, stitching, engravings, packaging, or holograms — brand &amp; model are identified automatically
                </span>
              </button>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase text-[#090d16]">
                    Attached Photos ({uploadedImages.length}/12)
                  </span>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-xs font-extrabold text-[#1d4ed8] hover:underline"
                  >
                    + Add More Photos
                  </button>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {uploadedImages.map((src, idx) => (
                    <div
                      key={idx}
                      className="relative aspect-square rounded-xl overflow-hidden border border-[#cbd5e1]"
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
                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[#090d16]/80 text-[#ffffff] flex items-center justify-center"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-extrabold uppercase text-[#475569] mb-1">
                  Listing URL (Optional)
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
                <label className="block text-[11px] font-extrabold uppercase text-[#475569] mb-1">
                  Asking Price ({currency}) (Optional)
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

            <div>
              <label className="block text-[11px] font-extrabold uppercase text-[#475569] mb-1">
                Seller Claims or Specific Concerns (Optional)
              </label>
              <input
                type="text"
                value={manualNotes}
                onChange={(e) => setManualNotes(e.target.value)}
                placeholder="e.g., Seller says bought in London 2023, no receipt"
                className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm font-medium text-[#090d16] focus:outline-none focus:border-[#1d4ed8]"
              />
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

        {/* MODE 3: MY EBAY SYNC */}
        {inputMode === 'sync' && (
          <div className="p-4 rounded-xl bg-[#f8fafc] border border-[#cbd5e1] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {ebayConnected ? (
              <>
                <div>
                  <p className="text-xs font-extrabold uppercase text-[#065f46]">
                    Connected as {ebayUsername}
                  </p>
                  <p className="text-xs text-[#334155] mt-0.5">
                    Pull your active bids and watchlist items to run 1-click forensic checks.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSyncEbayAccount}
                  disabled={syncingAccount}
                  className="px-4 py-2.5 rounded-xl bg-[#059669] text-[#ffffff] font-extrabold text-xs hover:bg-[#047857] flex items-center gap-1.5 self-start sm:self-auto"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingAccount ? 'animate-spin' : ''}`} />
                  {syncingAccount ? 'Syncing...' : 'Refresh eBay Activity'}
                </button>
              </>
            ) : (
              <>
                <div>
                  <p className="text-xs font-extrabold text-[#090d16]">
                    Link your eBay account in 1 click
                  </p>
                  <p className="text-xs text-[#334155] mt-0.5">
                    Sign in with eBay to audit your active bids and place proxy bids directly.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenLinkEbay}
                  className="px-4 py-2.5 rounded-xl bg-[#1d4ed8] text-[#ffffff] font-extrabold text-xs hover:bg-[#1e40af] self-start sm:self-auto"
                >
                  Continue with eBay
                </button>
              </>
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
      {scanningItemId && (
        <div className="bg-[#ffffff] border-2 border-[#1d4ed8] rounded-2xl p-6 text-center space-y-3 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-[#eff6ff] text-[#1d4ed8] flex items-center justify-center mx-auto animate-pulse">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <p className="text-base font-extrabold text-[#090d16]">
            {stepLabels[scanStep] || 'Running forensic SpotCheck...'}
          </p>
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#1d4ed8]">
            {scanStep} / 4 FORENSIC PASS •{' '}
            {searchDepth === 1 ? 'SINGLE ENGINE' : `${searchDepth}-ENGINE CONSENSUS`}
          </p>
          <div className="grid grid-cols-4 gap-2 max-w-sm mx-auto pt-1">
            {[1, 2, 3, 4].map((step) => (
              <div
                key={step}
                className={`h-1.5 rounded-full transition-colors ${
                  step <= scanStep ? 'bg-[#059669]' : 'bg-[#e2e8f0]'
                }`}
              />
            ))}
          </div>
        </div>
      )}

      {/* COMPLETED FORENSIC REPORT ANCHOR */}
      <div ref={reportAnchorRef}>
        {activeReport && !scanningItemId && (
          <div className="space-y-3">
            {savedBanner && (
              <div className="p-3.5 rounded-xl bg-[#ecfdf5] border-2 border-[#059669] text-xs font-extrabold text-[#065f46] flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  Saved to My Vault!
                </span>
                {onOpenVault && (
                  <button
                    type="button"
                    onClick={onOpenVault}
                    className="inline-flex items-center gap-1 text-[#065f46] underline"
                  >
                    Open Vault
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
            <ForensicReportCard
              report={activeReport}
              currency={currency}
              listingUrl={activeReportMeta.url}
              scannedImages={
                uploadedImages.length > 0
                  ? uploadedImages
                  : activeReportMeta.image
                  ? [activeReportMeta.image]
                  : []
              }
              isSaved={savedBanner}
              onScanAnother={() => {
                setActiveReport(null);
                setSavedBanner(false);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onSaveToVault={() => {
                onSaveReportToVault(activeReport, activeReportMeta);
                setSavedBanner(true);
              }}
              onGenerateQr={
                onGenerateQr
                  ? (title, caseId) => onGenerateQr(title, caseId, activeReportMeta.url)
                  : undefined
              }
            />
          </div>
        )}
      </div>

      {/* LIVE EBAY RESULTS GRID */}
      {listings.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#334155]">
              {listings.length} eBay Listings
            </h2>
            {bidFeedback && (
              <span className="text-xs font-extrabold text-[#065f46] bg-[#ecfdf5] px-3 py-1 rounded-full border border-[#059669]">
                {bidFeedback}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {listings.map((item) => {
              const priceGBP = convertToGBP(item.priceLocal, item.currency || 'GBP');
              const postageGBP = convertToGBP(item.postageLocal, item.currency || 'GBP');

              return (
                <div
                  key={item.id}
                  className="bg-[#ffffff] border-2 border-[#cbd5e1] rounded-2xl overflow-hidden flex flex-col justify-between hover:border-[#1d4ed8] transition-colors"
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
                      <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-md bg-[#ffffff]/95 text-[#090d16] text-[10px] font-extrabold uppercase border border-[#cbd5e1]">
                        {item.condition}
                      </span>
                      {item.authenticityGuarantee && (
                        <span className="absolute top-2.5 right-2.5 px-2 py-1 rounded-md bg-[#ecfdf5] text-[#065f46] text-[10px] font-extrabold border border-[#059669]">
                          eBay Auth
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
                          {item.freePostage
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
                        <Sparkles className="w-4 h-4" />
                        {scanningItemId === item.id ? 'Scanning...' : 'SpotCheck Item'}
                      </button>

                      {item.buyingFormat === 'Auction' && (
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
