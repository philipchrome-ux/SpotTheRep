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
  Zap,
  FileSearch,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  CurrencyCode,
  EngineMode,
  ReportDetailLevel,
  ForensicResult,
  analyzeItemAuthenticity,
  convertToGBP,
  formatMoney,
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

const QUICK_MODEL_PRESETS = [
  {
    label: 'Nike Dunk / Jordan',
    hint: 'Focus on swoosh curvature, heel tab embroidery, size tag font kerning, footbed stitching, and box label typography.',
  },
  {
    label: 'Louis Vuitton Canvas',
    hint: 'Focus on monogram symmetry, heat-stamp font serifs, date code/microchip era alignment, vachetta glazing color, and brass hardware engraving.',
  },
  {
    label: 'Rolex / Omega',
    hint: 'Focus on rehaut engraving alignment, cyclops magnification (2.5x), dial printing crispness, SEL lug gaps, and lume plot symmetry.',
  },
  {
    label: 'Stone Island Compass Badge',
    hint: 'Focus on compass embroidery lettering, drop-stitch inner circle, green/yellow thread sheen, button cross-stitching, and Certilogo/ART number label.',
  },
  {
    label: "Arc'teryx Shell",
    hint: 'Focus on GORE-TEX seam taping width, archaeopteryx fossil rib count, YKK AquaGuard zipper pulls, and inner care tag font weight.',
  },
  {
    label: 'Chanel Flap Bag',
    hint: 'Focus on diamond quilt alignment across flap, CC turnlock flat-head screws, interior burgundy leather grain, and serial/microchip plate.',
  },
];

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
  onSaveReportToVault,
}: ScannerTabProps) {
  const [engineMode, setEngineMode] = useState<EngineMode>('flash');
  const [detailLevel, setDetailLevel] = useState<ReportDetailLevel>('full');
  const [engineMenuOpen, setEngineMenuOpen] = useState(false);
  const [selectedPreset, setSelectedPreset] = useState<string | null>(null);

  const [inputMode, setInputMode] = useState<'search' | 'upload'>('search');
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

  // Manual / Photo Audit State
  const [manualTitle, setManualTitle] = useState('');
  const [manualPrice, setManualPrice] = useState('');
  const [manualUrl, setManualUrl] = useState('');
  const [manualNotes, setManualNotes] = useState('');
  const [uploadedImages, setUploadedImages] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  const activePresetHint =
    QUICK_MODEL_PRESETS.find((p) => p.label === selectedPreset)?.hint || '';

  const handleSearchEbay = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!searchQuery.trim() && categoryId === 'all') {
      setSearchError('Enter a keyword, brand, model, or paste an eBay listing link.');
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
          `Synced with ${data?.ebayUsername || ebayUsername || 'eBay'}. No active auction bids found right now—search any item above to audit.`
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
    const files = Array.from(e.target.files || []).slice(0, 6 - uploadedImages.length);
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setUploadedImages((prev) => [...prev, reader.result as string].slice(0, 6));
        }
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const runForensicScan = async (params: {
    id: string;
    title: string;
    category?: string;
    listingPriceGBP?: number;
    listingUrl?: string;
    imageUrls?: string[];
    imageDataUrls?: string[];
    sellerUsername?: string;
    sellerFeedbackPct?: number;
    sellerFeedbackScore?: number;
    buyingFormat?: string;
    authenticityGuarantee?: boolean;
    returnsAccepted?: boolean;
    condition?: string;
  }) => {
    setScanningItemId(params.id);
    setScanStep(1);
    setScanError(null);
    setSavedBanner(false);

    const timer1 = setTimeout(() => setScanStep(2), 900);
    const timer2 = setTimeout(() => setScanStep(3), 1900);
    const timer3 = setTimeout(() => setScanStep(4), 3000);

    try {
      const descriptionText = [
        params.listingUrl ? `Listing URL: ${params.listingUrl}` : '',
        manualNotes.trim(),
      ]
        .filter(Boolean)
        .join(' | ');

      const result = await analyzeItemAuthenticity({
        title: params.title,
        category: params.category,
        condition: params.condition,
        listingPriceGBP: params.listingPriceGBP,
        sellerUsername: params.sellerUsername,
        sellerFeedbackPct: params.sellerFeedbackPct,
        sellerFeedbackScore: params.sellerFeedbackScore,
        marketplace: ebayMarketplace || 'EBAY_GB',
        buyingFormat: params.buyingFormat,
        authenticityGuarantee: params.authenticityGuarantee,
        returnsAccepted: params.returnsAccepted,
        description: descriptionText || undefined,
        imageUrls: params.imageUrls || [],
        imageDataUrls: params.imageDataUrls || [],
        engineMode,
        detailLevel,
        modelPreset: activePresetHint || undefined,
      });

      setActiveReport(result);
      setActiveReportMeta({
        title: params.title,
        url: params.listingUrl,
        image: params.imageUrls?.[0] || params.imageDataUrls?.[0],
      });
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

  const handleManualAuditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualTitle.trim() && uploadedImages.length === 0) {
      setScanError('Enter an item title/brand or upload at least 1 listing photo.');
      return;
    }

    runForensicScan({
      id: 'manual-audit',
      title: manualTitle.trim() || 'Uploaded Item Inspection',
      listingPriceGBP: manualPrice ? Number(manualPrice) : undefined,
      listingUrl: manualUrl.trim() || undefined,
      imageDataUrls: uploadedImages,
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
    'Evaluating seller risk & buyer protection...',
    'Calculating fair market valuation...',
  ];

  return (
    <div className="space-y-6">
      {/* HERO & SCAN CONTROLS */}
      <div className="bg-[#ffffff] border-2 border-[#cbd5e1] rounded-2xl p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#090d16]">
              AI Counterfeit &amp; Listing Scanner
            </h1>
            <p className="text-xs sm:text-sm text-[#334155] mt-0.5">
              Search live eBay listings or upload photos for an instant forensic authenticity check.
            </p>
          </div>

          {ebayConnected ? (
            <button
              type="button"
              onClick={handleSyncEbayAccount}
              disabled={syncingAccount}
              className="self-start sm:self-auto flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#ecfdf5] text-[#065f46] border-2 border-[#059669] text-xs font-extrabold hover:bg-[#d1fae5]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingAccount ? 'animate-spin' : ''}`} />
              {syncingAccount ? 'Syncing eBay...' : `Sync Bids (${ebayUsername})`}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenLinkEbay}
              className="self-start sm:self-auto flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#f8fafc] text-[#090d16] border-2 border-[#090d16] text-xs font-extrabold hover:bg-[#e2e8f0]"
            >
              <ShieldCheck className="w-4 h-4 text-[#1d4ed8]" />
              Connect eBay Account
            </button>
          )}
        </div>

        {/* REPORT DEPTH + CLEAN AI ENGINE SELECTOR */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          {/* Report Depth Toggle */}
          <div className="bg-[#f8fafc] border border-[#cbd5e1] rounded-xl p-3">
            <span className="block text-[11px] font-extrabold uppercase tracking-wider text-[#475569] mb-2">
              Report Detail Level
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDetailLevel('quick')}
                className={`py-2 px-3 rounded-lg text-xs font-extrabold border-2 transition-colors ${
                  detailLevel === 'quick'
                    ? 'bg-[#1d4ed8] text-[#ffffff] border-[#1d4ed8]'
                    : 'bg-[#ffffff] text-[#090d16] border-[#cbd5e1] hover:border-[#090d16]'
                }`}
              >
                Quick Triage
              </button>
              <button
                type="button"
                onClick={() => setDetailLevel('full')}
                className={`py-2 px-3 rounded-lg text-xs font-extrabold border-2 transition-colors ${
                  detailLevel === 'full'
                    ? 'bg-[#1d4ed8] text-[#ffffff] border-[#1d4ed8]'
                    : 'bg-[#ffffff] text-[#090d16] border-[#cbd5e1] hover:border-[#090d16]'
                }`}
              >
                Full Dossier
              </button>
            </div>
          </div>

          {/* Simplified AI Engine Selector */}
          <div className="bg-[#f8fafc] border border-[#cbd5e1] rounded-xl p-3 relative">
            <span className="block text-[11px] font-extrabold uppercase tracking-wider text-[#475569] mb-2">
              AI Engine
            </span>
            <button
              type="button"
              onClick={() => setEngineMenuOpen((prev) => !prev)}
              className="w-full flex items-center justify-between px-3.5 py-2 rounded-lg bg-[#ffffff] border-2 border-[#cbd5e1] hover:border-[#1d4ed8] text-left"
            >
              <div className="flex items-center gap-2">
                {engineMode === 'flash' ? (
                  <Zap className="w-4 h-4 text-[#1d4ed8]" />
                ) : (
                  <FileSearch className="w-4 h-4 text-[#1d4ed8]" />
                )}
                <div>
                  <span className="text-xs font-extrabold text-[#090d16] block">
                    {engineMode === 'flash' ? 'SpotTheRep Flash' : 'SpotTheRep Forensic'}
                  </span>
                </div>
              </div>
              {engineMenuOpen ? (
                <ChevronUp className="w-4 h-4 text-[#475569]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#475569]" />
              )}
            </button>

            {engineMenuOpen && (
              <div className="mt-2 space-y-1.5 bg-[#ffffff] border-2 border-[#090d16] rounded-xl p-2 shadow-lg">
                <button
                  type="button"
                  onClick={() => {
                    setEngineMode('flash');
                    setEngineMenuOpen(false);
                  }}
                  className={`w-full text-left p-2.5 rounded-lg transition-colors ${
                    engineMode === 'flash'
                      ? 'bg-[#eff6ff] border border-[#1d4ed8]'
                      : 'hover:bg-[#f1f5f9]'
                  }`}
                >
                  <p className="text-xs font-extrabold text-[#1d4ed8]">SpotTheRep Flash</p>
                  <p className="text-[11px] text-[#475569]">
                    Fastest default — tuned for speed
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEngineMode('pro');
                    setEngineMenuOpen(false);
                  }}
                  className={`w-full text-left p-2.5 rounded-lg transition-colors ${
                    engineMode === 'pro'
                      ? 'bg-[#eff6ff] border border-[#1d4ed8]'
                      : 'hover:bg-[#f1f5f9]'
                  }`}
                >
                  <p className="text-xs font-extrabold text-[#090d16]">SpotTheRep Forensic</p>
                  <p className="text-[11px] text-[#475569]">
                    Deeper, stricter forensic pass
                  </p>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* QUICK MODEL PRESETS */}
        <div className="bg-[#f8fafc] border border-[#cbd5e1] rounded-xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#475569]">
              Quick Model Presets
            </span>
            {selectedPreset && (
              <button
                type="button"
                onClick={() => setSelectedPreset(null)}
                className="text-[11px] font-bold text-[#1d4ed8] hover:underline"
              >
                Clear preset
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_MODEL_PRESETS.map((preset) => {
              const active = selectedPreset === preset.label;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setSelectedPreset(active ? null : preset.label)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                    active
                      ? 'bg-[#1d4ed8] text-[#ffffff] border-[#1d4ed8]'
                      : 'bg-[#ffffff] text-[#090d16] border-[#cbd5e1] hover:border-[#090d16]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-[#475569]">
            Select a model to inject its authentication rules into the next scan.
          </p>
        </div>

        {/* INPUT MODE SWITCHER */}
        <div className="grid grid-cols-2 gap-2 bg-[#f1f5f9] p-1 rounded-xl border border-[#cbd5e1]">
          <button
            type="button"
            onClick={() => setInputMode('search')}
            className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs sm:text-sm font-extrabold transition-colors ${
              inputMode === 'search'
                ? 'bg-[#1d4ed8] text-[#ffffff] shadow-xs'
                : 'text-[#090d16] hover:bg-[#e2e8f0]'
            }`}
          >
            <Search className="w-4 h-4" />
            Search eBay Live
          </button>
          <button
            type="button"
            onClick={() => setInputMode('upload')}
            className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs sm:text-sm font-extrabold transition-colors ${
              inputMode === 'upload'
                ? 'bg-[#1d4ed8] text-[#ffffff] shadow-xs'
                : 'text-[#090d16] hover:bg-[#e2e8f0]'
            }`}
          >
            <Upload className="w-4 h-4" />
            Upload Photos / Any URL
          </button>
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
                  placeholder="Search eBay (e.g. Prada Polo, Jordan 4 Bred, Rolex Submariner)..."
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

        {/* MODE 2: UPLOAD SCREENSHOTS / ANY LINK */}
        {inputMode === 'upload' && (
          <form onSubmit={handleManualAuditSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-extrabold uppercase text-[#090d16] mb-1">
                  Item Title / Brand &amp; Model *
                </label>
                <input
                  type="text"
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  placeholder="e.g., Prada Men's Cotton Pique Polo Shirt Lime Green"
                  className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm font-medium text-[#090d16] focus:outline-none focus:border-[#1d4ed8]"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold uppercase text-[#090d16] mb-1">
                  Asking Price (£ GBP)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={manualPrice}
                  onChange={(e) => setManualPrice(e.target.value)}
                  placeholder="e.g., 145"
                  className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm font-medium text-[#090d16] focus:outline-none focus:border-[#1d4ed8]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-extrabold uppercase text-[#090d16] mb-1">
                  Listing URL (eBay, Vinted, Depop, Vestiaire, StockX)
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
                <label className="block text-xs font-extrabold uppercase text-[#090d16] mb-1">
                  Specific Concerns / Seller Info (Optional)
                </label>
                <input
                  type="text"
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  placeholder="e.g., Seller has 81 feedback, no receipt"
                  className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm font-medium text-[#090d16] focus:outline-none focus:border-[#1d4ed8]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-extrabold uppercase text-[#090d16]">
                  Listing Photos / Close-ups ({uploadedImages.length}/6)
                </label>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-xs font-extrabold text-[#1d4ed8] hover:underline flex items-center gap-1"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Attach Photos
                </button>
              </div>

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
                  className="w-full py-6 border-2 border-dashed border-[#94a3b8] rounded-xl bg-[#f8fafc] hover:border-[#1d4ed8] flex flex-col items-center justify-center gap-1.5 text-center"
                >
                  <ImageIcon className="w-7 h-7 text-[#475569]" />
                  <span className="text-xs font-extrabold text-[#090d16]">
                    Tap to attach listing screenshots, wash tags, logos &amp; stitching
                  </span>
                  <span className="text-[11px] text-[#475569]">Up to 6 photos</span>
                </button>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {uploadedImages.map((src, idx) => (
                    <div
                      key={idx}
                      className="relative aspect-square rounded-xl overflow-hidden border border-[#cbd5e1]"
                    >
                      <img src={src} alt={`Upload ${idx + 1}`} className="w-full h-full object-cover" />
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
              )}
            </div>

            <button
              type="submit"
              disabled={Boolean(scanningItemId)}
              className="w-full py-3.5 rounded-xl bg-[#1d4ed8] text-[#ffffff] font-extrabold text-sm hover:bg-[#1e40af] shadow-sm flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4" />
              {scanningItemId ? 'Running Forensic Audit...' : 'Run AI Authenticity Check'}
            </button>
          </form>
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
            {stepLabels[scanStep] || 'Running forensic check...'}
          </p>
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#1d4ed8]">
            {scanStep} / 4 FORENSIC PASS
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

      {/* ACTIVE FORENSIC REPORT */}
      {activeReport && !scanningItemId && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#334155]">
              Forensic Dossier Result
            </span>
            <button
              type="button"
              onClick={() => {
                setActiveReport(null);
                setSavedBanner(false);
              }}
              className="text-xs font-extrabold text-[#1d4ed8] hover:underline"
            >
              Close Report
            </button>
          </div>
          {savedBanner && (
            <div className="p-3 rounded-xl bg-[#ecfdf5] border border-[#059669] text-xs font-extrabold text-[#065f46] text-center">
              Saved to My Vault! View anytime under the Vault tab.
            </div>
          )}
          <ForensicReportCard
            report={activeReport}
            currency={currency}
            detailLevel={detailLevel}
            isSaved={savedBanner}
            onSaveToVault={() => {
              onSaveReportToVault(activeReport, activeReportMeta);
              setSavedBanner(true);
            }}
          />
        </div>
      )}

      {/* LIVE EBAY RESULTS GRID */}
      {listings.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#334155]">
              {listings.length} Live eBay Listings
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
                        Seller: <span className="font-bold text-[#090d16]">{item.sellerUsername}</span> ({item.sellerFeedbackPct}% • {item.sellerFeedbackScore})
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
                            category: item.categoryName,
                            listingPriceGBP: priceGBP,
                            listingUrl: item.itemUrl,
                            imageUrls: item.imageUrl ? [item.imageUrl] : [],
                            sellerUsername: item.sellerUsername,
                            sellerFeedbackPct: item.sellerFeedbackPct,
                            sellerFeedbackScore: item.sellerFeedbackScore,
                            buyingFormat: item.buyingFormat,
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
