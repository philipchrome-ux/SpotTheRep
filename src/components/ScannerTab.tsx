import React, { useState, useMemo, useRef, useEffect } from "react";
import {
  Search,
  SlidersHorizontal,
  X,
  Upload,
  Link2,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  ExternalLink,
  Heart,
  Gavel,
  Tag,
  Layers,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  ChevronLeft,
  LayoutGrid,
  List,
  Square,
  RefreshCw,
  AlertCircle,
  Truck,
  RotateCcw,
  Star,
  UserCheck,
} from "lucide-react";
import {
  ForensicResult,
  CurrencyCode,
  EngineMode,
  SUPPORTED_CURRENCIES,
  getCurrencyConfig,
  convertFromGBP,
  formatMoney,
  analyzeItemAuthenticity,
  analyzeBatchItems,
} from "../lib/gemini";
import { supabase } from "../lib/supabase";
import { ForensicReportCard } from "./ForensicReportCard";

export interface ScannerTabProps {
  scansRemaining?: number;
  onDecrementScan?: () => void;
  ebayConnected?: boolean;
  ebayUsername?: string;
  onOpenEbaySync?: () => void;
}

export type BuyingFormat = "all" | "auction" | "buy_it_now" | "best_offer";
export type ConditionFilter = "all" | "new" | "open_box" | "used" | "parts";
export type LocationFilter = "default" | "domestic" | "continental" | "worldwide";
export type SortOption =
  | "best_match"
  | "price_asc"
  | "price_desc"
  | "newly_listed"
  | "ending_soonest";
export type ViewLayout = "grid" | "list" | "gallery";
export type BrowserSubTab = "search" | "watchlist" | "bids" | "offers" | "purchases";
export type FilterDrawerPage =
  | "main"
  | "sort"
  | "buying_format"
  | "price"
  | "category"
  | "location"
  | "delivery";

export interface EbayCategoryNode {
  id: string;
  name: string;
  children?: EbayCategoryNode[];
}

export interface MarketplaceListing {
  id: string;
  title: string;
  categoryId?: string;
  categoryName?: string;
  condition: string;
  priceLocal: number;
  currency: CurrencyCode;
  postageLocal: number;
  freePostage: boolean;
  authenticityGuarantee: boolean;
  returnsAccepted: boolean;
  buyingFormat: "Buy It Now" | "Auction" | "Best Offer";
  bidsCount?: number;
  timeLeft?: string;
  watchersCount?: number;
  imageUrl: string;
  itemUrl: string;
  location: string;
  sellerUsername: string;
  sellerFeedbackPct: number;
  sellerFeedbackScore: number;
  accountBucket?: "watchlist" | "bids" | "offers" | "purchases";
  userBidOrOfferLocal?: number;
  bidStatusLabel?: string;
}

export const EBAY_ALL_CATEGORIES: EbayCategoryNode[] = [
  { id: "20081", name: "Antiques" },
  { id: "550", name: "Art" },
  { id: "2984", name: "Baby" },
  { id: "267", name: "Books, Comics & Magazines" },
  { id: "12576", name: "Business, Office & Industrial" },
  { id: "625", name: "Cameras & Photography" },
  { id: "11450", name: "Clothes, Shoes & Accessories" },
  { id: "11116", name: "Coins" },
  { id: "1", name: "Collectables" },
  { id: "58058", name: "Computers/Tablets & Networking" },
  { id: "293", name: "Consumer Electronics" },
  { id: "14339", name: "Crafts" },
  { id: "237", name: "Dolls & Bears" },
  { id: "11232", name: "Films & TV" },
  { id: "11700", name: "Home, Furniture & DIY" },
  { id: "281", name: "Jewellery & Watches" },
  { id: "15032", name: "Mobile Phones & Communication" },
  { id: "11233", name: "Music" },
  { id: "619", name: "Musical Instruments" },
  { id: "1281", name: "Pet Supplies" },
  { id: "870", name: "Pottery, Ceramics & Glass" },
  { id: "10542", name: "Property" },
  { id: "888", name: "Sporting Goods" },
  { id: "64482", name: "Sports Memorabilia" },
  { id: "260", name: "Stamps" },
  { id: "220", name: "Toys & Games" },
  { id: "9800", name: "Vehicle Parts & Accessories" },
  { id: "1249", name: "Video Games & Consoles" },
];

function fileToBase64(file: File): Promise<{ base64: string; mime: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      resolve({ base64, mime: file.type || "image/jpeg" });
    };
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export const ScannerTab: React.FC<ScannerTabProps> = ({
  scansRemaining = 3,
  onDecrementScan,
  ebayConnected = false,
  ebayUsername = "",
  onOpenEbaySync,
}) => {
  // Global Marketplace Region & AI Engine State
  const [currency, setCurrency] = useState<CurrencyCode>("USD");
  const [engineMode, setEngineMode] = useState<EngineMode>("forensic");
  const [engineAccordionOpen, setEngineAccordionOpen] = useState(false);
  const [minAuthThreshold, setMinAuthThreshold] = useState<number>(0);

  // Direct Evidence Scanner State (Any Item: Photos or Listing URL)
  const [evidenceMode, setEvidenceMode] = useState<"photos" | "url">("photos");
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);
  const [photoPreviews, setPhotoPreviews] = useState<string[]>([]);
  const [itemHintInput, setItemHintInput] = useState("");
  const [askingPriceInput, setAskingPriceInput] = useState("");
  const [listingUrlInput, setListingUrlInput] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Forensic Report State
  const [isAuditing, setIsAuditing] = useState(false);
  const [batchProgressText, setBatchProgressText] = useState<string | null>(null);
  const [activeReport, setActiveReport] = useState<ForensicResult | null>(null);
  const [batchReports, setBatchReports] = useState<ForensicResult[]>([]);
  const [activeBatchIdx, setActiveBatchIdx] = useState<number>(0);
  const [auditError, setAuditError] = useState<string | null>(null);

  // General eBay Search & Native Filter Drawer State (Any Item on eBay)
  const [searchQuery, setSearchQuery] = useState("");
  const [hasSearched, setHasSearched] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [selectedCategoryLabel, setSelectedCategoryLabel] = useState<string>("All categories");

  const [buyingFormat, setBuyingFormat] = useState<BuyingFormat>("all");
  const [conditionFilter, setConditionFilter] = useState<ConditionFilter>("all");
  const [minPriceLocal, setMinPriceLocal] = useState("");
  const [maxPriceLocal, setMaxPriceLocal] = useState("");
  const [itemLocation, setItemLocation] = useState<LocationFilter>("default");
  const [deliveryPostalCode, setDeliveryPostalCode] = useState("");
  const [authenticityOnly, setAuthenticityOnly] = useState(false);
  const [freePostageOnly, setFreePostageOnly] = useState(false);
  const [returnsOnly, setReturnsOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>("best_match");
  const [viewLayout, setViewLayout] = useState<ViewLayout>("list");

  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [drawerPage, setDrawerPage] = useState<FilterDrawerPage>("main");
  const [showMoreDrawer, setShowMoreDrawer] = useState(false);

  // 2-Way Linked eBay Account State (Watchlist, Bids, Offers, Purchases)
  const [browserTab, setBrowserTab] = useState<BrowserSubTab>("search");
  const [searchListings, setSearchListings] = useState<MarketplaceListing[]>([]);
  const [accountListings, setAccountListings] = useState<MarketplaceListing[]>([]);
  const [watchlistIds, setWatchlistIds] = useState<Set<string>>(new Set());
  const [selectedForBatch, setSelectedForBatch] = useState<Set<string>>(new Set());
  const [isSearching, setIsSearching] = useState(false);
  const [isSyncingAccount, setIsSyncingAccount] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Inline Bid / Best Offer Modal State
  const [actionListing, setActionListing] = useState<MarketplaceListing | null>(null);
  const [actionType, setActionType] = useState<"bid" | "offer">("bid");
  const [offerAmountInput, setOfferAmountInput] = useState("");
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const currCfg = getCurrencyConfig(currency);

  const saveReportToVault = (report: ForensicResult) => {
    try {
      const existing = JSON.parse(localStorage.getItem("spottherep_vault") || "[]");
      const updated = [
        report,
        ...existing.filter((r: ForensicResult) => r.caseId !== report.caseId),
      ];
      localStorage.setItem("spottherep_vault", JSON.stringify(updated.slice(0, 50)));
    } catch {
      // Ignore storage quota errors
    }
  };
  useEffect(() => {
    return () => {
      photoPreviews.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [photoPreviews]);

  // Pull user's Watchlist, Active Bids, Offers, and Purchases when linked
  const syncLinkedEbayAccount = async () => {
    setIsSyncingAccount(true);
    setSearchError(null);
    try {
      const { data, error } = await supabase.functions.invoke("ebay-account-sync", {
        body: {
          action: "fetch_all",
          marketplace: currCfg.marketplace,
          username: ebayUsername,
        },
      });

      if (error) throw error;

      const syncedItems: MarketplaceListing[] = Array.isArray(data?.items)
        ? data.items.map((item: any, idx: number) => ({
            id: String(item.id || item.itemId || `acct-${idx}`),
            title: String(item.title || "Linked eBay Item"),
            categoryId: item.categoryId,
            categoryName: item.categoryName || selectedCategoryLabel,
            condition: String(item.condition || "Pre-owned"),
            priceLocal: Number(item.price || 0),
            currency: (item.currency as CurrencyCode) || currency,
            postageLocal: Number(item.postage || 0),
            freePostage: Number(item.postage || 0) === 0,
            authenticityGuarantee: Boolean(item.authenticityGuarantee),
            returnsAccepted: item.returnsAccepted !== false,
            buyingFormat:
              item.buyingFormat === "Auction" || item.buyingFormat === "Best Offer"
                ? item.buyingFormat
                : "Buy It Now",
            bidsCount: typeof item.bidsCount === "number" ? item.bidsCount : undefined,
            timeLeft: item.timeLeft,
            watchersCount: item.watchersCount,
            imageUrl: item.imageUrl || item.image || "",
            itemUrl: item.itemWebUrl || item.url || `${currCfg.ebayDomain}/itm/${item.id}`,
            location: item.location || currCfg.regionName,
            sellerUsername: item.seller?.username || item.sellerUsername || "ebay_seller",
            sellerFeedbackPct: Number(item.seller?.feedbackPercentage || 99.5),
            sellerFeedbackScore: Number(item.seller?.feedbackScore || 500),
            accountBucket: item.accountBucket || "watchlist",
            userBidOrOfferLocal: item.userBidOrOfferLocal,
            bidStatusLabel: item.bidStatusLabel,
          }))
        : [];

      setAccountListings(syncedItems);
      setWatchlistIds(
        new Set(
          syncedItems
            .filter((i) => i.accountBucket === "watchlist")
            .map((i) => i.id)
        )
      );
    } catch (err: unknown) {
      setSearchError(
        err instanceof Error
          ? `eBay Account Sync: ${err.message}. Ensure your eBay OAuth User Token is connected.`
          : "Unable to sync eBay account lists right now."
      );
    } finally {
      setIsSyncingAccount(false);
    }
  };

  useEffect(() => {
    if (ebayConnected) {
      syncLinkedEbayAccount();
    }
  }, [ebayConnected, currency]);

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(e.target.files || []).slice(0, 20);
    setPhotoFiles(incoming);
    setPhotoPreviews(incoming.map((f) => URL.createObjectURL(f)));
  };

  const handleRunDirectAudit = async () => {
    setIsAuditing(true);
    setAuditError(null);
    try {
      const parsedAsking = askingPriceInput ? Number(askingPriceInput) : undefined;
      if (evidenceMode === "photos") {
        if (photoFiles.length === 0) {
          setAuditError("Select at least 1 photo (up to 20) to run a forensic check.");
          return;
        }
        const encoded = await Promise.all(photoFiles.map(fileToBase64));
        const res = await analyzeItemAuthenticity({
          images: encoded,
          itemHint: itemHintInput.trim(),
          askingPriceLocal: parsedAsking,
          currency,
          marketplaceLabel: currCfg.label,
          engineMode,
        });
        setActiveReport(res);
        setBatchReports([]);
        saveReportToVault(res);
        onDecrementScan?.();
      } else {
        if (!listingUrlInput.trim()) {
          setAuditError("Paste a valid eBay listing URL.");
          return;
        }
        const res = await analyzeItemAuthenticity({
          itemHint: `${itemHintInput.trim() || "eBay Listing"} — URL: ${listingUrlInput.trim()}`,
          askingPriceLocal: parsedAsking,
          currency,
          marketplaceLabel: currCfg.label,
          engineMode,
        });
        setActiveReport(res);
        setBatchReports([]);
        saveReportToVault(res);
        onDecrementScan?.();
      }
    } catch (err: unknown) {
      setAuditError(
        err instanceof Error ? err.message : "Forensic authentication check failed."
      );
    } finally {
      setIsAuditing(false);
    }
  };

  const handleSearchEbay = async (overrideQuery?: string) => {
    const activeQ = (overrideQuery ?? searchQuery).trim();
    if (!activeQ && selectedCategoryId === "all") {
      setSearchError("Enter any search term or select a category to search eBay.");
      return;
    }

    setIsSearching(true);
    setSearchError(null);
    setHasSearched(true);
    setBrowserTab("search");

    const effectiveQuery = activeQ || selectedCategoryLabel;

    try {
      const { data, error } = await supabase.functions.invoke("search-ebay", {
        body: {
          query: effectiveQuery,
          categoryId: selectedCategoryId !== "all" ? selectedCategoryId : undefined,
          marketplace: currCfg.marketplace,
          limit: 24,
          sort:
            sortBy === "price_asc"
              ? "price"
              : sortBy === "price_desc"
              ? "-price"
              : sortBy === "newly_listed"
              ? "newlyListed"
              : undefined,
          condition:
            conditionFilter === "new"
              ? "NEW"
              : conditionFilter !== "all"
              ? "USED"
              : undefined,
          buyingFormat: buyingFormat !== "all" ? buyingFormat : undefined,
          minPrice: minPriceLocal ? Number(minPriceLocal) : undefined,
          maxPrice: maxPriceLocal ? Number(maxPriceLocal) : undefined,
          postalCode: deliveryPostalCode.trim() || undefined,
        },
      });

      if (error) throw error;

      const rawItems = Array.isArray(data?.items) ? data.items : [];
      const mapped: MarketplaceListing[] = rawItems.map((item: any, idx: number) => ({
        id: String(item.id || item.itemId || `ebay-${idx}`),
        title: String(item.title || "eBay Listing"),
        categoryId: item.categoryId || selectedCategoryId,
        categoryName: item.categoryName || selectedCategoryLabel,
        condition: String(item.condition || "Pre-owned"),
        priceLocal:
          typeof item.price === "number"
            ? item.price
            : Number(item.price?.value || 0),
        currency: (item.currency as CurrencyCode) || currency,
        postageLocal: Number(item.postage || 0),
        freePostage: Number(item.postage || 0) === 0,
        authenticityGuarantee: Boolean(item.authenticityGuarantee),
        returnsAccepted: item.returnsAccepted !== false,
        buyingFormat:
          item.buyingFormat === "Auction" || item.buyingFormat === "Best Offer"
            ? item.buyingFormat
            : "Buy It Now",
        bidsCount: typeof item.bidsCount === "number" ? item.bidsCount : undefined,
        timeLeft: item.timeLeft,
        watchersCount: item.watchersCount,
        imageUrl: item.imageUrl || item.image || "",
        itemUrl:
          item.itemWebUrl ||
          item.url ||
          `${currCfg.ebayDomain}/sch/i.html?_nkw=${encodeURIComponent(effectiveQuery)}`,
        location: item.location || currCfg.regionName,
        sellerUsername: item.seller?.username || "ebay_seller",
        sellerFeedbackPct: Number(item.seller?.feedbackPercentage || 99.0),
        sellerFeedbackScore: Number(item.seller?.feedbackScore || 250),
      }));

      setSearchListings(mapped);
    } catch (err: unknown) {
      setSearchError(
        err instanceof Error
          ? err.message
          : "Unable to query eBay right now. Check your search-ebay Edge Function."
      );
      setSearchListings([]);
    } finally {
      setIsSearching(false);
    }
  };

  const handleAuditSingleListing = async (item: MarketplaceListing) => {
    setIsAuditing(true);
    setAuditError(null);
    try {
      const res = await analyzeItemAuthenticity({
        itemHint: `${item.title} — Condition: ${item.condition} — Seller: ${item.sellerUsername} (${item.sellerFeedbackPct}% feedback) — URL: ${item.itemUrl}`,
        askingPriceLocal: item.priceLocal,
        currency: item.currency || currency,
        marketplaceLabel: currCfg.label,
        engineMode,
      });
      setActiveReport(res);
      setBatchReports([]);
      saveReportToVault(res);
      onDecrementScan?.();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: unknown) {
      setAuditError(
        err instanceof Error ? err.message : `Failed to audit "${item.title}".`
      );
    } finally {
      setIsAuditing(false);
    }
  };

  const handleRunBatchAudit = async () => {
    const pool = browserTab === "search" ? searchListings : accountListings;
    const chosen = pool.filter((l) => selectedForBatch.has(l.id));
    if (chosen.length === 0) return;

    setIsAuditing(true);
    setAuditError(null);
    setBatchProgressText(`Auditing Item 1 of ${chosen.length}...`);

    try {
      const reports = await analyzeBatchItems(
        chosen.map((c) => ({
          id: c.id,
          title: c.title,
          askingPriceLocal: c.priceLocal,
          currency: c.currency || currency,
          condition: c.condition,
          imageUrl: c.imageUrl,
          listingUrl: c.itemUrl,
          marketplaceLabel: currCfg.label,
        })),
        {
          currency,
          engineMode,
