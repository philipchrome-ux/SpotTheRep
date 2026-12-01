import React, { useState, useRef, useMemo } from "react";
import {
  Search,
  Upload,
  Link as LinkIcon,
  Zap,
  Gauge,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Loader2,
  Camera,
  ExternalLink,
  X,
  AlertTriangle,
  Sparkles,
  Globe,
  CheckSquare,
  Square,
  SlidersHorizontal,
  Layers,
  Star,
} from "lucide-react";
import { analyzeItemAuthenticity, ForensicResult } from "../lib/gemini";
import { supabase } from "../lib/supabase";
import { ForensicReportCard } from "./ForensicReportCard";

interface ScannerTabProps {
  scansRemaining: number;
  onDecrementScan: () => void;
}

type ScanLevel = "quick" | "standard" | "deep";
type EngineMode = "flash" | "forensic" | "claude" | "consensus";
type SupportedCurrency = "GBP" | "USD" | "EUR" | "AUD" | "CAD";

interface CurrencyConfig {
  code: SupportedCurrency;
  symbol: string;
  label: string;
  regionName: string;
  ebayId: string;
  host: string;
  regionLabel: string;
  rateFromGBP: number;
}

const CURRENCY_CONFIGS: Record<SupportedCurrency, CurrencyConfig> = {
  GBP: {
    code: "GBP",
    symbol: "£",
    label: "UK (£ GBP)",
    regionName: "UK",
    ebayId: "EBAY_GB",
    host: "https://www.ebay.co.uk",
    regionLabel: "eBay UK",
    rateFromGBP: 1,
  },
  USD: {
    code: "USD",
    symbol: "$",
    label: "US ($ USD)",
    regionName: "US",
    ebayId: "EBAY_US",
    host: "https://www.ebay.com",
    regionLabel: "eBay US",
    rateFromGBP: 1.28,
  },
  EUR: {
    code: "EUR",
    symbol: "€",
    label: "EU (€ EUR)",
    regionName: "EU",
    ebayId: "EBAY_DE",
    host: "https://www.ebay.de",
    regionLabel: "eBay EU",
    rateFromGBP: 1.17,
  },
  AUD: {
    code: "AUD",
    symbol: "A$",
    label: "AU (A$ AUD)",
    regionName: "Australia",
    ebayId: "EBAY_AU",
    host: "https://www.ebay.com.au",
    regionLabel: "eBay AU",
    rateFromGBP: 1.95,
  },
  CAD: {
    code: "CAD",
    symbol: "C$",
    label: "CA (C$ CAD)",
    regionName: "Canada",
    ebayId: "EBAY_CA",
    host: "https://www.ebay.ca",
    regionLabel: "eBay CA",
    rateFromGBP: 1.78,
  },
};

const SUPPORTED_CURRENCIES_LIST: CurrencyConfig[] = Object.values(CURRENCY_CONFIGS);

function formatMoney(
  amount: number | undefined | null,
  currency: SupportedCurrency = "GBP",
  decimals = 0
): string {
  if (typeof amount !== "number" || Number.isNaN(amount)) return "";
  const cfg = CURRENCY_CONFIGS[currency] || CURRENCY_CONFIGS.GBP;
  const formatted = amount.toLocaleString("en-GB", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${cfg.symbol}${formatted}`;
}

interface EbayListingItem {
  id: string;
  title: string;
  price: number;
  currency: string;
  condition: string;
  image: string | null;
  url: string;
  seller?: {
    username?: string;
    feedbackPercentage?: string;
    feedbackScore?: string;
  } | null;
  estimatedScore?: number;
}

const SCAN_LEVELS: { id: ScanLevel; title: string; time: string; desc: string }[] = [
  { id: "quick", title: "Quick Triage", time: "~2s", desc: "Fast first look before you bid." },
  { id: "standard", title: "Standard Forensic", time: "~5s", desc: "Full label, stitching, and serial check." },
  { id: "deep", title: "Deep Master Audit", time: "~10s", desc: "Strictest multi-point forensic inspection." },
];

const ENGINES: { id: EngineMode; name: string; desc: string }[] = [
  { id: "flash", name: "SpotTheRep Flash", desc: "Fastest default — tuned for speed" },
  { id: "forensic", name: "SpotTheRep Forensic", desc: "Deeper, stricter forensic pass" },
  { id: "claude", name: "Claude Specialist", desc: "Second opinion engine" },
  { id: "consensus", name: "Dual-AI Consensus", desc: "Two engines, cross-checked verdict" },
];

const PRODUCT_TYPE_PRESETS = [
  "Sneakers & Trainers",
  "Designer Handbags",
  "Luxury Watches",
  "Streetwear & Hoodies",
  "Outerwear & Jackets",
  "Jewellery & Accessories",
];

const SCORE_BAND_PRESETS = [
  { label: "Verified Safe (750–1000)", min: 750, max: 1000 },
  { label: "Moderate / Check Tags (450–749)", min: 450, max: 749 },
  { label: "High Replica Risk (0–449)", min: 0, max: 449 },
  { label: "All Scores (0–1000)", min: 0, max: 1000 },
];

const QUICK_DEMOS = [
  { label: "Nike Dunk Low Panda (65)", hint: "Nike Dunk Low Retro White Black Panda UK 9", price: 65 },
  { label: "LV Neverfull MM (1,150)", hint: "Louis Vuitton Neverfull MM Monogram Canvas Tote", price: 1150 },
  { label: "Rolex Submariner (8,900)", hint: "Rolex Submariner Date 116610LN Box & Papers", price: 8900 },
];

function estimateListingAuthenticityScore(
  item: { title: string; price: number; condition: string; seller?: any },
  medianPrice: number
): number {
  let score = 680;
  const titleLower = item.title.toLowerCase();

  if (
    titleLower.includes("authenticity guarantee") ||
    titleLower.includes("box & papers") ||
    titleLower.includes("receipt") ||
    titleLower.includes("clg") ||
    titleLower.includes("certilogo") ||
    titleLower.includes("deadstock")
  ) {
    score += 130;
  }

  if (
    titleLower.includes("1:1") ||
    titleLower.includes("rep ") ||
    titleLower.includes("replica") ||
    titleLower.includes("ua ") ||
    titleLower.includes("no box no receipt") ||
    titleLower.includes("custom made")
  ) {
    score -= 360;
  }

  const fbPct = parseFloat(item.seller?.feedbackPercentage || "0");
  const fbCount = parseInt(item.seller?.feedbackScore || "0", 10);
  if (fbPct >= 99.5 && fbCount >= 500) score += 90;
  else if (fbPct >= 98.5 && fbCount >= 100) score += 45;
  else if (fbPct > 0 && fbPct < 96) score -= 140;

  if (medianPrice > 0 && item.price > 0) {
    const ratio = item.price / medianPrice;
    if (ratio < 0.4) score -= 290;
    else if (ratio < 0.6) score -= 160;
    else if (ratio >= 0.8 && ratio <= 1.35) score += 60;
  }

  return Math.max(40, Math.min(985, Math.round(score)));
}

export const ScannerTab: React.FC<ScannerTabProps> = ({
  scansRemaining,
  onDecrementScan,
}) => {
  const [currency, setCurrency] = useState<SupportedCurrency>("GBP");
  const currencyCfg = CURRENCY_CONFIGS[currency] || CURRENCY_CONFIGS.GBP;

  const [scanLevel, setScanLevel] = useState<ScanLevel>("quick");
  const [engine, setEngine] = useState<EngineMode>("flash");
  const [engineOpen, setEngineOpen] = useState(false);

  // Marketplace search & filters
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedBrand, setSelectedBrand] = useState("All Brands");
  const [selectedCondition, setSelectedCondition] = useState("All");
  const [sortBy, setSortBy] = useState("bestMatch");
  const [ebayLoading, setEbayLoading] = useState(false);
  const [ebayItems, setEbayItems] = useState<EbayListingItem[]>([]);
  const [ebayNotice, setEbayNotice] = useState<string | null>(null);

  // Multi-select for Batch Audit
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [batchProgress, setBatchProgress] = useState<{
    completed: number;
    total: number;
    currentTitle: string;
  } | null>(null);

  // Authenticity Score Range Finder (0 - 1000)
  const [rangeFinderOpen, setRangeFinderOpen] = useState(false);
  const [rangeProductType, setRangeProductType] = useState("Sneakers & Trainers");
  const [rangeKeyword, setRangeKeyword] = useState("");
  const [minAuthScore, setMinAuthScore] = useState<number>(750);
  const [maxAuthScore, setMaxAuthScore] = useState<number>(1000);
  const [rangeFilterActive, setRangeFilterActive] = useState<boolean>(false);

  // Manual upload / URL scan
  const [inputMode, setInputMode] = useState<"photos" | "url">("photos");
  const [listingUrl, setListingUrl] = useState("");
  const [itemHint, setItemHint] = useState("");
  const [askingPrice, setAskingPrice] = useState("");
  const [images, setImages] = useState<{ preview: string; base64: string; mime: string }[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [passStep, setPassStep] = useState(1);
  const [report, setReport] = useState<ForensicResult | null>(null);
  const [batchReports, setBatchReports] = useState<ForensicResult[]>([]);
  const [activeBatchIndex, setActiveBatchIndex] = useState<number>(0);
  const [scanError, setScanError] = useState<string | null>(null);

  const activeLevel = SCAN_LEVELS.find((l) => l.id === scanLevel) || SCAN_LEVELS[0];
  const activeEngine = ENGINES.find((e) => e.id === engine) || ENGINES[0];

  const handleUrlChange = (val: string) => {
    setListingUrl(val);
    if (!itemHint.trim() && val.includes("/")) {
      const slug = val
        .split("/")
        .filter((seg) => seg.length > 6 && !/^\d+$/.test(seg) && !seg.includes("."))
        .pop();
      if (slug) {
        const cleaned = decodeURIComponent(slug.split("?")[0])
          .replace(/[-_]+/g, " ")
          .replace(/\b\d{6,}\b/g, "")
          .trim();
        if (cleaned.length > 3) setItemHint(cleaned);
      }
    }
  };

  const handleEbaySearch = async (overrideQuery?: string, enforceScoreBand = false) => {
    const base = (overrideQuery ?? searchQuery).trim();
    const finalQuery = [
      base,
      selectedBrand !== "All Brands" ? selectedBrand : "",
      selectedCategory !== "All" ? selectedCategory : "",
    ]
      .filter(Boolean)
      .join(" ")
      .trim();

    if (!finalQuery) return;
    setEbayLoading(true);
    setEbayNotice(null);
    setSelectedIds({});
    if (enforceScoreBand) {
      setRangeFilterActive(true);
    }

    const payload = {
      query: finalQuery,
      marketplace: currencyCfg.ebayId,
      currency,
      limit: 16,
      sort: sortBy,
      condition:
        selectedCondition === "New"
          ? "NEW"
          : selectedCondition === "Pre-owned"
          ? "USED"
          : "ALL",
    };

    try {
      let res = await supabase.functions.invoke("ebay-search", { body: payload });
      if (res.error) {
        res = await supabase.functions.invoke("search-ebay", { body: payload });
      }
      if (res.error) throw new Error(res.error.message);

      const rawList: EbayListingItem[] = Array.isArray(res.data?.items)
        ? res.data.items.map((r: any, idx: number) => ({
            id: String(r.id || r.itemId || `item-${idx}`),
            title: String(r.title || "Marketplace Listing"),
            price: Number(r.price || 0),
            currency: String(r.currency || currency),
            condition: String(r.condition || "Pre-owned"),
            image: r.image || r.imageUrl || null,
            url: String(r.url || r.itemWebUrl || currencyCfg.host),
            seller: r.seller || null,
          }))
        : Array.isArray(res.data?.results)
        ? res.data.results.map((r: any, idx: number) => ({
            id: String(r.itemId || `item-${idx}`),
            title: String(r.title || "Marketplace Listing"),
            price: Number(r.price?.value || 0),
            currency: String(r.price?.currency || currency),
            condition: String(r.condition || "Pre-owned"),
            image: r.imageUrl || null,
            url: String(r.itemAffiliateWebUrl || r.itemWebUrl || currencyCfg.host),
            seller: r.seller || null,
          }))
        : [];

      const prices = rawList.map((i) => i.price).filter((p) => p > 0).sort((a, b) => a - b);
      const med = prices.length ? prices[Math.floor(prices.length / 2)] : 0;

      const enriched = rawList.map((item) => ({
        ...item,
        estimatedScore: estimateListingAuthenticityScore(item, med),
      }));

      setEbayItems(enriched);
      if (res.data?.demo) {
        setEbayNotice(
          `Showing ${currencyCfg.label} reference listings — select multiple items for Batch Audit or tap Audit Listing.`
        );
      }
    } catch {
      setEbayItems([]);
      setEbayNotice(
        `Live Edge Function offline — open ${currencyCfg.regionLabel} directly or run an AI audit above.`
      );
    } finally {
      setEbayLoading(false);
    }
  };

  const handleRunRangeFinder = () => {
    const combined = [rangeKeyword.trim(), rangeProductType].filter(Boolean).join(" ");
    setSearchQuery(combined);
    handleEbaySearch(combined, true);
  };

  const medianPrice = useMemo(() => {
    const valid = ebayItems
      .map((i) => Number(i.price || 0))
      .filter((n) => n > 0)
      .sort((a, b) => a - b);
    return valid.length ? valid[Math.floor(valid.length / 2)] : 0;
  }, [ebayItems]);

  const displayedEbayItems = useMemo(() => {
    if (!rangeFilterActive) return ebayItems;
    const low = Math.min(minAuthScore, maxAuthScore);
    const high = Math.max(minAuthScore, maxAuthScore);
    return ebayItems.filter((item) => {
      const score = item.estimatedScore ?? 650;
      return score >= low && score <= high;
    });
  }, [ebayItems, rangeFilterActive, minAuthScore, maxAuthScore]);

  const selectedItemsList = useMemo(
    () => displayedEbayItems.filter((item) => selectedIds[item.id]),
    [displayedEbayItems, selectedIds]
  );

  const toggleSelectItem = (id: string) => {
    setSelectedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleSelectAllDisplayed = () => {
    if (selectedItemsList.length === displayedEbayItems.length && displayedEbayItems.length > 0) {
      setSelectedIds({});
    } else {
      const next: Record<string, boolean> = {};
      displayedEbayItems.slice(0, 8).forEach((i) => {
        next[i.id] = true;
      });
      setSelectedIds(next);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 20 - images.length);
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const dataUrl = reader.result as string;
        const base64Part = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
        setImages((prev) => [
          ...prev.slice(0, 19),
          { preview: dataUrl, base64: base64Part || "", mime: file.type || "image/jpeg" },
        ]);
      };
      reader.readAsDataURL(file);
    });
  };

  const handleStartScan = async (overrideHint?: string, overridePrice?: number) => {
    const hintToUse = (overrideHint ?? itemHint).trim();
    if (images.length === 0 && !hintToUse && !listingUrl.trim()) {
      setScanError("Upload photos, paste a listing URL, or tap a Quick Test sample below.");
      return;
    }
    setAnalyzing(true);
    setScanError(null);
    setBatchReports([]);
    setActiveBatchIndex(0);
    setPassStep(1);
    const timer = setInterval(() => setPassStep((p) => (p < 4 ? p + 1 : 4)), 900);
    try {
      const numericPrice =
        overridePrice ?? (askingPrice ? parseFloat(askingPrice) : undefined);
      const askingPriceGBP =
        typeof numericPrice === "number" && !Number.isNaN(numericPrice)
          ? Math.round((numericPrice / currencyCfg.rateFromGBP) * 100) / 100
          : undefined;
      const marketContext =
        medianPrice > 0
          ? ` [Live ${currencyCfg.regionLabel} Median Benchmark: ${formatMoney(medianPrice, currency)}]`
          : "";
      const res = await analyzeItemAuthenticity({
        imageBase64: images[0]?.base64 || null,
        mimeType: images[0]?.mime || "image/jpeg",
        images: images.slice(0, 10).map((img) => ({ base64: img.base64, mime: img.mime })),
        itemHint: `${hintToUse || listingUrl.trim()}${marketContext}`,
        askingPriceGBP,
        engineMode: engine as any,
      });
      const enrichedRes: any = {
        ...res,
        currency,
        currencyCode: currency,
        marketplaceLabel: currencyCfg.regionLabel,
      };
      try {
        const prev = JSON.parse(localStorage.getItem("spottherep_vault") || "[]");
        localStorage.setItem(
          "spottherep_vault",
          JSON.stringify([enrichedRes, ...prev.slice(0, 49)])
        );
      } catch {}
      setReport(enrichedRes);
      onDecrementScan();
    } catch (err: any) {
      setScanError(err.message || "Forensic scan failed. Please try again.");
    } finally {
      clearInterval(timer);
      setAnalyzing(false);
    }
  };

  const handleBatchAuditSelected = async () => {
    if (selectedItemsList.length === 0) return;
    setAnalyzing(true);
    setScanError(null);
    const total = selectedItemsList.length;
    const results: ForensicResult[] = [];

    try {
      for (let idx = 0; idx < total; idx++) {
        const item = selectedItemsList[idx];
        setBatchProgress({
          completed: idx,
          total,
          currentTitle: item.title,
        });

        const askingPriceGBP =
          typeof item.price === "number" && item.price > 0
            ? Math.round((item.price / currencyCfg.rateFromGBP) * 100) / 100
            : undefined;

        const res = await analyzeItemAuthenticity({
          imageBase64: null,
          mimeType: "image/jpeg",
          itemHint: `${item.title} (${item.condition}) [${currencyCfg.regionLabel} ${formatMoney(
            item.price,
            currency
          )}]`,
          askingPriceGBP,
          engineMode: engine as any,
        });

        const enrichedRes: any = {
          ...res,
          currency,
          currencyCode: currency,
          marketplaceLabel: currencyCfg.regionLabel,
        };
        results.push(enrichedRes);
      }

      if (results.length > 0) {
        try {
          const prev = JSON.parse(localStorage.getItem("spottherep_vault") || "[]");
          localStorage.setItem(
            "spottherep_vault",
            JSON.stringify([...results, ...prev].slice(0, 50))
          );
        } catch {}
        setBatchReports(results);
        setActiveBatchIndex(0);
        setReport(results[0]);
        onDecrementScan();
      }
    } catch (err: any) {
      setScanError(err.message || "Batch forensic audit failed. Please try again.");
    } finally {
      setAnalyzing(false);
      setBatchProgress(null);
    }
  };

  const handleReset = () => {
    setReport(null);
    setBatchReports([]);
    setActiveBatchIndex(0);
    setImages([]);
    setListingUrl("");
    setItemHint("");
    setAskingPrice("");
    setScanError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (report) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between bg-white border-2 border-slate-950 rounded-2xl px-4 py-3 shadow-[3px_3px_0px_#0f172a]">
          <span className="text-xs font-black uppercase tracking-wider text-slate-950">
            {batchReports.length > 1
              ? `BATCH AUDIT (${batchReports.length} ITEMS)`
              : "FORENSIC AUDIT COMPLETE"}
          </span>
          <button
            type="button"
            onClick={handleReset}
            style={{ backgroundColor: "#1d4ed8", color: "#ffffff" }}
            className="px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 border-2 border-slate-950 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 stroke-[2.5]" /> New Upload &amp; Scan
          </button>
        </div>
        <ForensicReportCard
          report={report}
          batchReports={batchReports.length > 1 ? batchReports : undefined}
          activeBatchIndex={activeBatchIndex}
          onSelectBatchReport={(nextReport, idx) => {
            setReport(nextReport);
            setActiveBatchIndex(idx);
          }}
          currencyCode={currency}
          uploadedImages={images.map((i) => i.preview)}
          onReset={handleReset}
          onSelectPreset={(preset) => {
            handleReset();
            setItemHint(preset);
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* GLOBAL MARKETPLACE & CURRENCY SWITCHER */}
      <section className="bg-white border-2 border-slate-950 rounded-2xl p-4 shadow-[3px_3px_0px_#0f172a] space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black uppercase tracking-wider text-slate-950 flex items-center gap-1.5">
            <Globe className="w-4 h-4 text-blue-700 stroke-[2.5]" />
            GLOBAL MARKETPLACE &amp; CURRENCY
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-blue-100 border border-slate-950 text-slate-950 text-[10px] font-black">
            {currencyCfg.regionLabel} • {currencyCfg.symbol}
          </span>
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {SUPPORTED_CURRENCIES_LIST.map((c) => {
            const active = currency === c.code;
            return (
              <button
                key={c.code}
                type="button"
                onClick={() => setCurrency(c.code)}
                style={{
                  backgroundColor: active ? "#1d4ed8" : "#f1f5f9",
                  color: active ? "#ffffff" : "#090d16",
                }}
                className="py-2 px-1 rounded-xl border-2 border-slate-950 text-center cursor-pointer transition-all"
              >
                <p className="text-xs font-black">{c.code}</p>
                <p
                  style={{ color: active ? "#dbeafe" : "#334155" }}
                  className="text-[10px] font-extrabold"
                >
                  {c.symbol}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* SCAN LEVEL & AI ENGINE */}
      <section className="bg-white border-2 border-slate-950 rounded-2xl p-4 sm:p-5 shadow-[3px_3px_0px_#0f172a] space-y-3.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black uppercase tracking-wider text-slate-950">
            SCAN LEVEL
          </span>
          <span className="px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-blue-800 text-xs font-black">
            {activeLevel.time}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {SCAN_LEVELS.map((lvl, i) => {
            const active = scanLevel === lvl.id;
            const Icon = i === 0 ? Zap : i === 1 ? Gauge : ShieldCheck;
            return (
              <button
                key={lvl.id}
                type="button"
                onClick={() => setScanLevel(lvl.id)}
                style={{
                  backgroundColor: active ? "#1d4ed8" : "#f1f5f9",
                  color: active ? "#ffffff" : "#090d16",
                }}
                className="p-2.5 sm:p-3 rounded-xl border-2 border-slate-950 text-center cursor-pointer transition-all"
              >
                <Icon className="w-4 h-4 mx-auto mb-1" />
                <p className="text-[11px] sm:text-xs font-black leading-tight">{lvl.title}</p>
                <p
                  style={{ color: active ? "#dbeafe" : "#334155" }}
                  className="text-[10px] font-bold mt-0.5"
                >
                  {lvl.time}
                </p>
              </button>
            );
          })}
        </div>
        <p className="text-xs font-bold text-slate-800">{activeLevel.desc}</p>

        <div className="border-t border-slate-200 pt-2.5">
          <button
            type="button"
            onClick={() => setEngineOpen(!engineOpen)}
            style={{ backgroundColor: "#f8fafc", color: "#090d16" }}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl border-2 border-slate-950 text-xs font-black cursor-pointer"
          >
            <span className="uppercase tracking-wider text-slate-700">AI ENGINE</span>
            <span className="flex items-center gap-1.5 text-slate-950">
              {activeEngine.name}
              {engineOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </span>
          </button>
          {engineOpen && (
            <div className="mt-2 space-y-1.5 bg-slate-100 p-2 rounded-xl border-2 border-slate-950">
              {ENGINES.map((eng) => (
                <button
                  key={eng.id}
                  type="button"
                  onClick={() => {
                    setEngine(eng.id);
                    setEngineOpen(false);
                  }}
                  style={{
                    backgroundColor: engine === eng.id ? "#1d4ed8" : "#ffffff",
                    color: engine === eng.id ? "#ffffff" : "#090d16",
                  }}
                  className="w-full text-left p-2.5 rounded-lg border border-slate-950 cursor-pointer"
                >
                  <p className="text-xs font-black">{eng.name}</p>
                  <p
                    style={{ color: engine === eng.id ? "#dbeafe" : "#334155" }}
                    className="text-[11px] font-semibold mt-0.5"
                  >
                    {eng.desc}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* UPLOAD PHOTOS OR PASTE LISTING URL */}
      <section className="bg-white border-2 border-slate-950 rounded-2xl p-4 sm:p-5 shadow-[3px_3px_0px_#0f172a] space-y-4">
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 border-2 border-slate-950">
          <button
            type="button"
            onClick={() => setInputMode("photos")}
            style={{
              backgroundColor: inputMode === "photos" ? "#1d4ed8" : "#ffffff",
              color: inputMode === "photos" ? "#ffffff" : "#090d16",
            }}
            className="py-2.5 px-2 rounded-lg text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-4 h-4 shrink-0" />
            <span>Upload Photos ({images.length}/20)</span>
          </button>
          <button
            type="button"
            onClick={() => setInputMode("url")}
            style={{
              backgroundColor: inputMode === "url" ? "#1d4ed8" : "#ffffff",
              color: inputMode === "url" ? "#ffffff" : "#090d16",
            }}
            className="py-2.5 px-2 rounded-lg text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LinkIcon className="w-4 h-4 shrink-0" />
            <span>Paste Listing URL</span>
          </button>
        </div>

        {inputMode === "photos" ? (
          <div className="space-y-3">
            <label
              style={{ backgroundColor: "#eff6ff", color: "#090d16" }}
              className="flex flex-col items-center justify-center p-5 rounded-xl border-2 border-dashed border-blue-700 cursor-pointer text-center"
            >
              <div
                style={{ backgroundColor: "#1d4ed8", color: "#ffffff" }}
                className="w-11 h-11 rounded-full flex items-center justify-center mb-2 border-2 border-slate-950"
              >
                <Camera className="w-5 h-5" />
              </div>
              <p className="text-sm font-black text-slate-950">
                Tap to Upload Up to 20 Listing Photos
              </p>
              <p className="text-xs font-bold text-slate-700 mt-1">
                Logo, wash tag, stitching, serial engraving, hardware &amp; box
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
            {images.length > 0 && (
              <div className="grid grid-cols-4 gap-2">
                {images.map((img, idx) => (
                  <div key={idx} className="relative">
                    <img
                      src={img.preview}
                      alt={`Evidence ${idx + 1}`}
                      className="w-full h-16 object-cover rounded-lg border-2 border-slate-950"
                    />
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                      style={{ backgroundColor: "#b91c1c", color: "#ffffff" }}
                      className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full flex items-center justify-center border border-slate-950 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <input
            type="url"
            value={listingUrl}
            onChange={(e) => handleUrlChange(e.target.value)}
            placeholder={`${currencyCfg.host}/itm/... or Vinted / Depop link`}
            className="w-full px-3.5 py-3 rounded-xl bg-white text-slate-950 placeholder-slate-500 font-bold text-sm border-2 border-slate-950"
          />
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            type="text"
            value={itemHint}
            onChange={(e) => setItemHint(e.target.value)}
            placeholder="Item name (e.g. Nike Dunk Low Panda)"
            className="sm:col-span-2 px-3.5 py-3 rounded-xl bg-white text-slate-950 placeholder-slate-500 font-bold text-sm border-2 border-slate-950"
          />
          <input
            type="number"
            value={askingPrice}
            onChange={(e) => setAskingPrice(e.target.value)}
            placeholder={`Asking (${currencyCfg.symbol})`}
            className="px-3.5 py-3 rounded-xl bg-white text-slate-950 placeholder-slate-500 font-bold text-sm border-2 border-slate-950"
          />
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-black uppercase tracking-wider text-slate-700 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-blue-700" /> Quick-Test Listing Samples
          </p>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_DEMOS.map((demo) => (
              <button
                key={demo.label}
                type="button"
                onClick={() => {
                  setItemHint(demo.hint);
                  setAskingPrice(String(demo.price));
                }}
                style={{ backgroundColor: "#f1f5f9", color: "#090d16" }}
                className="px-2.5 py-1 rounded-lg border border-slate-950 text-[11px] font-extrabold cursor-pointer"
              >
                {currencyCfg.symbol}
                {demo.label}
              </button>
            ))}
          </div>
        </div>

        {scanError && (
          <div className="p-3 rounded-xl bg-rose-50 border-2 border-rose-700 text-rose-950 text-xs font-black">
            {scanError}
          </div>
        )}

        {analyzing ? (
          <div
            style={{ backgroundColor: "#0f172a", color: "#ffffff" }}
            className="p-5 rounded-xl text-center space-y-2 border-2 border-slate-950"
          >
            <Loader2 className="w-6 h-6 animate-spin mx-auto text-emerald-400" />
            {batchProgress ? (
              <>
                <p className="text-sm font-black">
                  Auditing Item {batchProgress.completed + 1} of {batchProgress.total}...
                </p>
                <p className="text-xs font-bold text-slate-300 truncate px-2">
                  {batchProgress.currentTitle}
                </p>
              </>
            ) : (
              <>
                <p className="text-sm font-black">
                  {passStep === 1
                    ? "Inspecting logo typography & alignment..."
                    : passStep === 2
                    ? "Checking stitching density & material weave..."
                    : passStep === 3
                    ? "Verifying serial & care tag kerning..."
                    : `Benchmarking ${currencyCfg.label} fair market value...`}
                </p>
                <p className="text-[11px] font-extrabold uppercase tracking-widest text-emerald-400">
                  {passStep} / 4 FORENSIC PASS
                </p>
              </>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => handleStartScan()}
            style={{ backgroundColor: "#1d4ed8", color: "#ffffff" }}
            className="w-full py-3.5 rounded-xl font-black text-sm uppercase tracking-wider border-2 border-slate-950 shadow-[2px_2px_0px_#0f172a] cursor-pointer"
          >
            Run AI Authenticity Check ({scansRemaining} Left)
          </button>
        )}
      </section>

      {/* AUTHENTICITY SCORE RANGE FINDER (0 - 1000) */}
      <section className="bg-white border-2 border-slate-950 rounded-2xl p-4 sm:p-5 shadow-[3px_3px_0px_#0f172a] space-y-3">
        <button
          type="button"
          onClick={() => setRangeFinderOpen(!rangeFinderOpen)}
          className="w-full flex items-center justify-between text-left cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-blue-700 stroke-[2.5]" />
            <div>
              <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-950">
                AUTHENTICITY SCORE RANGE FINDER (0–1000)
              </h2>
              <p className="text-[11px] font-bold text-slate-700">
                Pick a product type + target Authenticity Index band to filter listings.
              </p>
            </div>
          </div>
          {rangeFinderOpen ? (
            <ChevronUp className="w-4 h-4 text-slate-950 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-950 shrink-0" />
          )}
        </button>

        {rangeFinderOpen && (
          <div className="pt-2 border-t-2 border-slate-200 space-y-3">
            <div className="space-y-1.5">
              <p className="text-[11px] font-black uppercase tracking-wider text-slate-700">
                1. PRODUCT CATEGORY
              </p>
              <div className="flex flex-wrap gap-1.5">
                {PRODUCT_TYPE_PRESETS.map((ptype) => {
                  const active = rangeProductType === ptype;
                  return (
                    <button
                      key={ptype}
                      type="button"
                      onClick={() => setRangeProductType(ptype)}
                      style={{
                        backgroundColor: active ? "#1d4ed8" : "#f1f5f9",
                        color: active ? "#ffffff" : "#090d16",
                      }}
                      className="px-2.5 py-1 rounded-full text-xs font-black border border-slate-950 cursor-pointer"
                    >
                      {ptype}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-black uppercase tracking-wider text-slate-700">
                2. TARGET AUTHENTICITY SCORE BAND ({minAuthScore} – {maxAuthScore})
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {SCORE_BAND_PRESETS.map((band) => {
                  const active = minAuthScore === band.min && maxAuthScore === band.max;
                  return (
                    <button
                      key={band.label}
                      type="button"
                      onClick={() => {
                        setMinAuthScore(band.min);
                        setMaxAuthScore(band.max);
                      }}
                      style={{
                        backgroundColor: active ? "#1d4ed8" : "#f1f5f9",
                        color: active ? "#ffffff" : "#090d16",
                      }}
                      className="px-2.5 py-2 rounded-xl text-[11px] font-black border border-slate-950 text-left cursor-pointer"
                    >
                      {band.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-700 mb-1">
                    Min Score (0–1000)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={minAuthScore}
                    onChange={(e) =>
                      setMinAuthScore(Math.max(0, Math.min(1000, Number(e.target.value) || 0)))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-white border-2 border-slate-950 text-xs font-black text-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-700 mb-1">
                    Max Score (0–1000)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={maxAuthScore}
                    onChange={(e) =>
                      setMaxAuthScore(Math.max(0, Math.min(1000, Number(e.target.value) || 0)))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-white border-2 border-slate-950 text-xs font-black text-slate-950"
                  />
                </div>
              </div>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={rangeKeyword}
                onChange={(e) => setRangeKeyword(e.target.value)}
                placeholder="Optional brand/model (e.g. Jordan 1, Rolex, Prada)"
                className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-white border-2 border-slate-950 text-xs font-bold text-slate-950"
              />
              <button
                type="button"
                onClick={handleRunRangeFinder}
                style={{ backgroundColor: "#1d4ed8", color: "#ffffff" }}
                className="px-4 py-2.5 rounded-xl text-xs font-black border-2 border-slate-950 shrink-0 cursor-pointer"
              >
                Find Matches
              </button>
            </div>

            {rangeFilterActive && (
              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-blue-50 border border-slate-950 text-xs font-black text-slate-950">
                <span>
                  Active Band: {minAuthScore}–{maxAuthScore} / 1000
                </span>
                <button
                  type="button"
                  onClick={() => setRangeFilterActive(false)}
                  className="text-blue-800 underline cursor-pointer"
                >
                  Clear Filter
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* LIVE GLOBAL MARKETPLACE SEARCH + MULTI-SELECT BATCH AUDIT */}
      <section className="bg-white border-2 border-slate-950 rounded-2xl p-4 sm:p-5 shadow-[3px_3px_0px_#0f172a] space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-black uppercase tracking-wider text-slate-950 flex items-center gap-1.5">
            <Search className="w-4 h-4 stroke-[2.5] text-blue-700" /> LIVE {currencyCfg.regionLabel.toUpperCase()} SEARCH
          </h2>
          <span
            style={{ backgroundColor: "#065f46", color: "#ffffff" }}
            className="px-2.5 py-1 rounded-full text-[10px] font-black tracking-wide"
          >
            {currencyCfg.ebayId} LIVE
          </span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setRangeFilterActive(false);
            handleEbaySearch();
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${currencyCfg.regionLabel} (e.g. Prada bag, Dunk Low)...`}
            className="flex-1 min-w-0 px-3.5 py-3 rounded-xl bg-white text-slate-950 placeholder-slate-500 font-bold text-sm border-2 border-slate-950"
          />
          <button
            type="submit"
            disabled={ebayLoading}
            style={{ backgroundColor: "#1d4ed8", color: "#ffffff" }}
            className="px-4 py-3 rounded-xl font-black text-sm border-2 border-slate-950 shrink-0 cursor-pointer"
          >
            {ebayLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Search"}
          </button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {["All", "Sneakers", "Designer Bags", "Watches", "Streetwear"].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              style={{
                backgroundColor: selectedCategory === cat ? "#1d4ed8" : "#f1f5f9",
                color: selectedCategory === cat ? "#ffffff" : "#090d16",
              }}
              className="px-2.5 py-1 rounded-full text-xs font-black border border-slate-950 cursor-pointer"
            >
              {cat}
            </button>
          ))}
          {["All Brands", "Nike", "Louis Vuitton", "Prada", "Rolex", "Stone Island"].map(
            (brand) => (
              <button
                key={brand}
                type="button"
                onClick={() => setSelectedBrand(brand)}
                style={{
                  backgroundColor: selectedBrand === brand ? "#1d4ed8" : "#f1f5f9",
                  color: selectedBrand === brand ? "#ffffff" : "#090d16",
                }}
                className="px-2.5 py-1 rounded-full text-xs font-black border border-slate-950 cursor-pointer"
              >
                {brand}
              </button>
            )
          )}
          {["All", "New", "Pre-owned"].map((cond) => (
            <button
              key={cond}
              type="button"
              onClick={() => setSelectedCondition(cond)}
              style={{
                backgroundColor: selectedCondition === cond ? "#1d4ed8" : "#f1f5f9",
                color: selectedCondition === cond ? "#ffffff" : "#090d16",
              }}
              className="px-2.5 py-1 rounded-full text-xs font-black border border-slate-950 cursor-pointer"
            >
              {cond}
            </button>
          ))}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort eBay listings"
            style={{ backgroundColor: "#f1f5f9", color: "#090d16" }}
            className="px-2.5 py-1 rounded-full text-xs font-black border border-slate-950"
          >
            <option value="bestMatch">Sort: Best Match</option>
            <option value="price">Price: Lowest First</option>
            <option value="-price">Price: Highest First</option>
            <option value="newlyListed">Newly Listed</option>
          </select>
        </div>

        {medianPrice > 0 && (
          <div className="p-3 rounded-xl bg-blue-50 border-2 border-slate-950 flex items-center justify-between gap-2 text-xs font-black text-slate-950">
            <span>
              {currencyCfg.regionLabel} Median: {formatMoney(medianPrice, currency)}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleSelectAllDisplayed}
                className="underline text-blue-800 cursor-pointer"
              >
                {selectedItemsList.length > 0 ? "Clear Selection" : "Select All"}
              </button>
              <span className="text-blue-800">{displayedEbayItems.length} Shown</span>
            </div>
          </div>
        )}

        {/* BATCH AUDIT ACTION BAR */}
        {selectedItemsList.length > 0 && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border-2 border-slate-950 flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-black text-slate-950">
                {selectedItemsList.length} Item{selectedItemsList.length > 1 ? "s" : ""} Selected
              </p>
              <p className="text-[11px] font-bold text-slate-700">
                Audits all selected listings &amp; saves every report to My Vault
              </p>
            </div>
            <button
              type="button"
              disabled={analyzing}
              onClick={handleBatchAuditSelected}
              style={{ backgroundColor: "#1d4ed8", color: "#ffffff" }}
              className="px-3.5 py-2.5 rounded-xl text-xs font-black flex items-center gap-1.5 border-2 border-slate-950 shrink-0 cursor-pointer"
            >
              <Layers className="w-4 h-4" />
              Batch Audit ({selectedItemsList.length})
            </button>
          </div>
        )}

        {ebayNotice && (
          <div className="p-3 rounded-xl bg-amber-50 border-2 border-amber-600 text-slate-950 text-xs font-bold flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-800 shrink-0" />
              {ebayNotice}
            </span>
            <a
              href={`${currencyCfg.host}/sch/i.html?_nkw=${encodeURIComponent(
                searchQuery || "designer"
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-black text-blue-800 shrink-0"
            >
              {currencyCfg.regionLabel} ↗
            </a>
          </div>
        )}

        {displayedEbayItems.length > 0 && (
          <div className="grid grid-cols-2 gap-2.5">
            {displayedEbayItems.map((item) => {
              const price = Number(item.price || 0);
              const suspicious = medianPrice > 0 && price < medianPrice * 0.55;
              const isSelected = !!selectedIds[item.id];
              const estScore = item.estimatedScore ?? 680;
              return (
                <div
                  key={item.id}
                  className={`border-2 rounded-xl overflow-hidden bg-white flex flex-col justify-between transition-all ${
                    isSelected
                      ? "border-blue-700 ring-2 ring-blue-700"
                      : "border-slate-950"
                  }`}
                >
                  <div>
                    <div className="relative">
                      <img
                        src={
                          item.image ||
                          `https://placehold.co/300x220/f1f5f9/0f172a?text=${encodeURIComponent(
                            currencyCfg.regionLabel
                          )}`
                        }
                        alt={item.title}
                        className="w-full h-32 object-cover border-b border-slate-300"
                      />
                      <button
                        type="button"
                        onClick={() => toggleSelectItem(item.id)}
                        aria-label={`Select ${item.title} for batch audit`}
                        style={{
                          backgroundColor: isSelected ? "#1d4ed8" : "#ffffff",
                          color: isSelected ? "#ffffff" : "#090d16",
                        }}
                        className="absolute top-2 left-2 p-1.5 rounded-lg border-2 border-slate-950 shadow-sm cursor-pointer"
                      >
                        {isSelected ? (
                          <CheckSquare className="w-4 h-4" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>
                      <span
                        className={`absolute bottom-2 right-2 px-2 py-0.5 rounded-md border border-slate-950 text-[10px] font-black ${
                          estScore >= 750
                            ? "bg-emerald-200 text-slate-950"
                            : estScore >= 450
                            ? "bg-amber-200 text-slate-950"
                            : "bg-rose-200 text-slate-950"
                        }`}
                      >
                        Index ~{estScore}
                      </span>
                    </div>

                    <div className="p-2.5 space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <span
                          style={{ backgroundColor: "#0f172a", color: "#ffffff" }}
                          className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase truncate"
                        >
                          {item.condition}
                        </span>
                        {suspicious && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-300 text-slate-950 text-[9px] font-black shrink-0">
                            LOW PRICE
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-extrabold text-slate-950 line-clamp-2">
                        {item.title}
                      </p>
                      <p className="text-sm font-black text-slate-950">
                        {formatMoney(price, currency)}
                      </p>
                      {item.seller?.username && (
                        <p className="text-[10px] font-bold text-slate-700 flex items-center gap-1 truncate">
                          <Star className="w-3 h-3 text-amber-600 shrink-0" />
                          <span>
                            {item.seller.username}
                            {item.seller.feedbackPercentage
                              ? ` (${item.seller.feedbackPercentage}%)`
                              : ""}
                          </span>
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="p-2.5 pt-0 flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleStartScan(item.title, price)}
                      style={{ backgroundColor: "#1d4ed8", color: "#ffffff" }}
                      className="flex-1 py-1.5 rounded-lg text-[11px] font-black border border-slate-950 cursor-pointer"
                    >
                      Audit Listing
                    </button>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open on ${currencyCfg.regionLabel}`}
                      className="p-1.5 rounded-lg border border-slate-950 text-slate-950 bg-white hover:bg-slate-100"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
