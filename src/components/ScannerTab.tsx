import React, { useState, useRef } from "react";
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
  AlertTriangle,
  Sparkles,
  CheckCircle2,
  X,
} from "lucide-react";
import { analyzeItemAuthenticity, ForensicResult, EngineMode } from "../lib/gemini";
import { supabase } from "../lib/supabase";
import { ForensicReportCard } from "./ForensicReportCard";

interface ScannerTabProps {
  scansRemaining: number;
  onDecrementScan: () => void;
}

type ScanLevel = "quick" | "standard" | "deep";

const SCAN_LEVELS: { id: ScanLevel; title: string; time: string; desc: string }[] = [
  {
    id: "quick",
    title: "Quick Triage",
    time: "~2s",
    desc: "Fast first look — ideal for a rapid pre-bid authenticity check.",
  },
  {
    id: "standard",
    title: "Standard Forensic",
    time: "~5s",
    desc: "Full logo typography, stitching density, and care-label inspection.",
  },
  {
    id: "deep",
    title: "Deep Master Audit",
    time: "~10s",
    desc: "Strictest multi-point forensic audit with UK resale valuation.",
  },
];

const ENGINES: { id: EngineMode; name: string; desc: string }[] = [
  { id: "flash", name: "SpotTheRep Flash", desc: "Fastest default — tuned for instant mobile scans" },
  { id: "forensic", name: "SpotTheRep Forensic", desc: "Deeper, stricter multi-marker forensic pass" },
  { id: "claude", name: "Second-Opinion Pass", desc: "Cross-checks subtle typography & tag kerning" },
  { id: "consensus", name: "Dual-Pass Consensus", desc: "Maximum scrutiny before high-value bids" },
];

const DEMO_UK_LISTINGS = [
  {
    id: "demo-1",
    title: "Nike Air Jordan 1 Retro High OG Chicago Lost & Found UK 9",
    price: 315.0,
    condition: "New with box",
    image: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=500&q=80",
    url: "https://www.ebay.co.uk/sch/i.html?_nkw=Nike+Air+Jordan+1+Retro+High+OG+Chicago",
  },
  {
    id: "demo-2",
    title: "Prada Men's Cotton Pique Polo Shirt Enamel Triangle Logo",
    price: 165.0,
    condition: "Pre-owned",
    image: "https://images.unsplash.com/photo-1586363104862-3a5e2ab60d99?auto=format&fit=crop&w=500&q=80",
    url: "https://www.ebay.co.uk/sch/i.html?_nkw=Prada+Cotton+Pique+Polo+Shirt",
  },
  {
    id: "demo-3",
    title: "Louis Vuitton Monogram Keepall Bandouliere 45 Travel Bag",
    price: 890.0,
    condition: "Pre-owned",
    image: "https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=500&q=80",
    url: "https://www.ebay.co.uk/sch/i.html?_nkw=Louis+Vuitton+Keepall+45",
  },
  {
    id: "demo-4",
    title: "Omega Seamaster Diver 300M Co-Axial Master Chronometer 42mm",
    price: 3450.0,
    condition: "Pre-owned",
    image: "https://images.unsplash.com/photo-1523170335258-f5ed11844a49?auto=format&fit=crop&w=500&q=80",
    url: "https://www.ebay.co.uk/sch/i.html?_nkw=Omega+Seamaster+Diver+300M",
  },
];

export const ScannerTab: React.FC<ScannerTabProps> = ({
  scansRemaining,
  onDecrementScan,
}) => {
  const [scanLevel, setScanLevel] = useState<ScanLevel>("quick");
  const [engine, setEngine] = useState<EngineMode>("flash");
  const [engineOpen, setEngineOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All Categories");
  const [selectedBrand, setSelectedBrand] = useState("All Brands");
  const [selectedSize, setSelectedSize] = useState("Any Size");
  const [selectedCondition, setSelectedCondition] = useState("All");
  const [ebayLoading, setEbayLoading] = useState(false);
  const [ebayItems, setEbayItems] = useState<any[]>(DEMO_UK_LISTINGS);
  const [isDemoFeed, setIsDemoFeed] = useState(true);
  const [ebayNotice, setEbayNotice] = useState<string | null>(null);

  const [inputMode, setInputMode] = useState<"url" | "photos">("photos");
  const [listingUrl, setListingUrl] = useState("");
  const [itemHint, setItemHint] = useState("");
  const [askingPrice, setAskingPrice] = useState("");
  const [images, setImages] = useState<{ preview: string; base64: string; mime: string }[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [passStep, setPassStep] = useState(1);
  const [report, setReport] = useState<ForensicResult | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  const activeLevel = SCAN_LEVELS.find((l) => l.id === scanLevel) || SCAN_LEVELS[0];
  const activeEngine = ENGINES.find((e) => e.id === engine) || ENGINES[0];

  const handleEbaySearch = async (overrideQuery?: string) => {
    const base = (overrideQuery ?? searchQuery).trim();
    const parts = [
      base,
      selectedBrand !== "All Brands" ? selectedBrand : "",
      selectedCategory !== "All Categories" ? selectedCategory : "",
      selectedSize !== "Any Size" ? selectedSize : "",
    ].filter(Boolean);

    const finalQuery = parts.join(" ").trim();
    if (!finalQuery) return;

    setEbayLoading(true);
    setEbayNotice(null);

    try {
      const { data, error } = await supabase.functions.invoke("ebay-search", {
        body: {
          query: finalQuery,
          limit: 8,
          condition:
            selectedCondition === "New"
              ? "NEW"
              : selectedCondition === "Pre-owned"
              ? "USED"
              : "ALL",
        },
      });

      if (error) throw new Error(error.message);

      if (Array.isArray(data?.items) && data.items.length > 0) {
        setEbayItems(data.items);
        setIsDemoFeed(false);
      } else {
        // Graceful fallback to filtered UK sample comps when eBay OAuth secret needs updating
        const filtered = DEMO_UK_LISTINGS.filter((item) =>
          item.title.toLowerCase().includes(base.toLowerCase())
        );
        setEbayItems(filtered.length > 0 ? filtered : DEMO_UK_LISTINGS);
        setIsDemoFeed(true);
        setEbayNotice(
          "Showing UK preview listings — update EBAY_CLIENT_ID / EBAY_CLIENT_SECRET in Supabase Secrets for live feed, or open eBay UK directly."
        );
      }
    } catch {
      const filtered = DEMO_UK_LISTINGS.filter((item) =>
        item.title.toLowerCase().includes(base.toLowerCase())
      );
      setEbayItems(filtered.length > 0 ? filtered : DEMO_UK_LISTINGS);
      setIsDemoFeed(true);
      setEbayNotice(
        "Showing UK preview listings — update EBAY_CLIENT_ID / EBAY_CLIENT_SECRET in Supabase Secrets for live feed, or open eBay UK directly."
      );
    } finally {
      setEbayLoading(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 6 - images.length);
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const dataUrl = reader.result as string;
        setImages((prev) => [
          ...prev.slice(0, 5),
          {
            preview: dataUrl,
            base64: dataUrl.split(",")[1] || "",
            mime: file.type || "image/jpeg",
          },
        ]);
      };
      reader.readAsDataURL(file);
    });
  };

  const removeImage = (idx: number) => {
    setImages((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleStartScan = async (overrideHint?: string, overridePrice?: number) => {
    const hintToUse = (overrideHint ?? itemHint).trim();
    if (images.length === 0 && !hintToUse && !listingUrl.trim()) {
      setScanError("Upload at least one photo, paste a listing URL, or enter the item name.");
      return;
    }

    setAnalyzing(true);
    setScanError(null);
    setPassStep(1);

    const timer = setInterval(() => {
      setPassStep((prev) => (prev < 4 ? prev + 1 : 4));
    }, 850);

    try {
      const primaryImg = images[0];
      const numericPrice =
        overridePrice ?? (askingPrice ? parseFloat(askingPrice) : undefined);

      const res = await analyzeItemAuthenticity({
        imageBase64: primaryImg?.base64 || null,
        mimeType: primaryImg?.mime || "image/jpeg",
        itemHint: hintToUse || listingUrl.trim(),
        askingPriceGBP: numericPrice,
        engineMode: engine,
      });

      setReport(res);
      onDecrementScan();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: any) {
      setScanError(err.message || "Forensic scan failed. Please try again.");
    } finally {
      clearInterval(timer);
      setAnalyzing(false);
    }
  };

  const handleNewUploadAndScan = () => {
    setReport(null);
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
        <div className="flex items-center justify-between bg-white border border-slate-300 rounded-2xl px-4 py-3 shadow-sm">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-950">
              FORENSIC AUDIT COMPLETE
            </span>
          </div>
          <button
            type="button"
            onClick={handleNewUploadAndScan}
            className="px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 active:scale-[0.99] text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 stroke-[2.5]" />
            New Upload & Scan
          </button>
        </div>

        <ForensicReportCard
          report={report}
          uploadedImages={images.map((i) => i.preview)}
          onReset={handleNewUploadAndScan}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* SECTION 1: SCAN LEVEL & ENGINE */}
      <section className="bg-white border border-slate-300 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-extrabold uppercase tracking-widest text-slate-700">
            SCAN DEPTH
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-900 font-mono-code text-xs font-extrabold">
            {activeLevel.time}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {SCAN_LEVELS.map((lvl, i) => {
            const active = scanLevel === lvl.id;
            const Icon = i === 0 ? Zap : i === 1 ? Gauge : ShieldCheck;
            return (
              <button
                key={lvl.id}
                type="button"
                onClick={() => setScanLevel(lvl.id)}
                className={`p-3 rounded-xl border text-center transition-all cursor-pointer ${
                  active
                    ? "bg-blue-700 text-white border-blue-800 shadow-sm"
                    : "bg-slate-50 text-slate-950 border-slate-300 hover:bg-slate-100"
                }`}
              >
                <Icon
                  className={`w-4 h-4 mx-auto mb-1.5 ${
                    active ? "text-white" : "text-blue-700"
                  }`}
                />
                <p
                  className={`text-xs font-extrabold leading-tight ${
                    active ? "text-white" : "text-slate-950"
                  }`}
                >
                  {lvl.title}
                </p>
                <p
                  className={`font-mono-code text-[10px] font-bold mt-1 ${
                    active ? "text-blue-100" : "text-slate-600"
                  }`}
                >
                  {lvl.time}
                </p>
              </button>
            );
          })}
        </div>

        <p className="text-xs font-medium text-slate-700 leading-relaxed">
          {activeLevel.desc}
        </p>

        <div className="border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={() => setEngineOpen(!engineOpen)}
            className="w-full flex items-center justify-between py-1 text-xs font-extrabold text-slate-950 cursor-pointer"
          >
            <span className="text-[11px] uppercase tracking-widest text-slate-600">
              AI ENGINE
            </span>
            <span className="flex items-center gap-1.5 text-slate-950 font-extrabold">
              <Sparkles className="w-3.5 h-3.5 text-blue-700" />
              {activeEngine.name}
              {engineOpen ? (
                <ChevronUp className="w-4 h-4 text-slate-700" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-700" />
              )}
            </span>
          </button>

          {engineOpen && (
            <div className="mt-2.5 space-y-1.5 bg-slate-900 p-2 rounded-xl border border-slate-800">
              {ENGINES.map((eng) => {
                const isSelected = engine === eng.id;
                return (
                  <button
                    key={eng.id}
                    type="button"
                    onClick={() => {
                      setEngine(eng.id);
                      setEngineOpen(false);
                    }}
                    className={`w-full text-left p-3 rounded-lg transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-blue-700 text-white"
                        : "bg-slate-800 hover:bg-slate-700 text-white"
                    }`}
                  >
                    <p className="text-xs font-extrabold text-white">{eng.name}</p>
                    <p className="text-[11px] font-medium text-slate-200 mt-0.5">
                      {eng.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* SECTION 2: UPLOAD SCREENSHOTS OR PASTE URL */}
      <section className="bg-white border border-slate-300 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-300">
          <button
            type="button"
            onClick={() => setInputMode("photos")}
            className={`py-2.5 px-3 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              inputMode === "photos"
                ? "bg-blue-700 text-white shadow-sm"
                : "bg-transparent text-slate-900 hover:bg-slate-200/70"
            }`}
          >
            <Upload className="w-4 h-4" />
            Upload Screenshots
          </button>
          <button
            type="button"
            onClick={() => setInputMode("url")}
            className={`py-2.5 px-3 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              inputMode === "url"
                ? "bg-blue-700 text-white shadow-sm"
                : "bg-transparent text-slate-900 hover:bg-slate-200/70"
            }`}
          >
            <LinkIcon className="w-4 h-4" />
            Paste eBay URL
          </button>
        </div>

        {inputMode === "photos" ? (
          <div className="space-y-3">
            <label className="flex flex-col items-center justify-center p-6 rounded-xl border-2 border-dashed border-slate-400 bg-slate-50 hover:bg-blue-50/40 hover:border-blue-600 transition-colors cursor-pointer text-center">
              <div className="w-11 h-11 rounded-xl bg-blue-700 text-white flex items-center justify-center mb-2.5 shadow-sm">
                <Camera className="w-5 h-5" />
              </div>
              <p className="text-sm font-extrabold text-slate-950">
                Attach Listing Photos ({images.length}/6)
              </p>
              <p className="text-xs font-medium text-slate-700 mt-1 max-w-xs">
                Upload close-ups of logo, wash tag, stitching, serial code, or box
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
              <div className="grid grid-cols-3 gap-2.5">
                {images.map((img, idx) => (
                  <div key={idx} className="relative group">
                    <img
                      src={img.preview}
                      alt={`Upload ${idx + 1}`}
                      className="w-full h-20 object-cover rounded-xl border border-slate-300"
                    />
                    <button
                      type="button"
                      onClick={() => removeImage(idx)}
                      aria-label="Remove image"
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-slate-950 text-white flex items-center justify-center shadow"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-slate-700 text-center">
              Supports eBay UK, Vinted, Depop, Vestiaire, StockX, Grailed & Chrono24
            </p>
            <input
              type="url"
              value={listingUrl}
              onChange={(e) => setListingUrl(e.target.value)}
              placeholder="https://www.ebay.co.uk/itm/..."
              className="w-full px-4 py-3 rounded-xl bg-slate-50 text-slate-950 placeholder-slate-500 font-semibold text-sm border border-slate-300 focus:outline-none focus:border-blue-700 focus:bg-white"
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            type="text"
            value={itemHint}
            onChange={(e) => setItemHint(e.target.value)}
            placeholder="Item name (e.g. Prada Pique Polo)"
            className="sm:col-span-2 px-3.5 py-3 rounded-xl bg-slate-50 text-slate-950 placeholder-slate-500 font-semibold text-sm border border-slate-300 focus:outline-none focus:border-blue-700 focus:bg-white"
          />
          <input
            type="number"
            value={askingPrice}
            onChange={(e) => setAskingPrice(e.target.value)}
            placeholder="Asking £ (GBP)"
            className="px-3.5 py-3 rounded-xl bg-slate-50 text-slate-950 placeholder-slate-500 font-mono-code font-bold text-sm border border-slate-300 focus:outline-none focus:border-blue-700 focus:bg-white"
          />
        </div>

        {scanError && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-300 text-red-950 text-xs font-bold leading-relaxed">
            {scanError}
          </div>
        )}

        {analyzing ? (
          <div className="p-5 rounded-xl bg-slate-950 text-white text-center space-y-2.5 shadow-md">
            <Loader2 className="w-6 h-6 animate-spin mx-auto text-emerald-400" />
            <p className="text-sm font-extrabold text-white">
              {passStep === 1 && "Inspecting logo typography & alignment..."}
              {passStep === 2 && "Checking stitching density & material weave..."}
              {passStep === 3 && "Verifying serial & inner care tag kerning..."}
              {passStep === 4 && "Calculating UK fair market valuation..."}
            </p>
            <p className="font-mono-code text-[11px] font-bold uppercase tracking-widest text-emerald-300">
              {passStep} / 4 FORENSIC PASS
            </p>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => handleStartScan()}
            className="w-full py-3.5 rounded-xl bg-blue-700 hover:bg-blue-800 active:scale-[0.99] text-white font-extrabold text-sm tracking-wide shadow-sm transition-all cursor-pointer"
          >
            Run AI Authenticity Check ({scansRemaining} Left)
          </button>
        )}
      </section>

      {/* SECTION 3: LIVE EBAY UK SEARCH */}
      <section className="bg-white border border-slate-300 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-950 flex items-center gap-1.5">
            <Search className="w-4 h-4 text-blue-700 stroke-[2.5]" />
            LIVE EBAY UK SEARCH
          </h2>
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold tracking-wide ${
              isDemoFeed
                ? "bg-amber-100 text-amber-950 border border-amber-300"
                : "bg-emerald-900 text-white"
            }`}
          >
            {isDemoFeed ? "UK PREVIEW FEED" : "EBAY_GB LIVE"}
          </span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleEbaySearch();
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search eBay UK listings..."
            className="flex-1 px-4 py-3 rounded-xl bg-slate-50 text-slate-950 placeholder-slate-500 font-semibold text-sm border border-slate-300 focus:outline-none focus:border-blue-700 focus:bg-white"
          />
          <button
            type="submit"
            disabled={ebayLoading}
            className="px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-extrabold text-sm shadow-sm transition-all cursor-pointer"
          >
            {ebayLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Search"}
          </button>
        </form>

        <div className="space-y-2">
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {["All Categories", "Sneakers", "Designer Bags", "Watches"].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-full text-xs font-extrabold shrink-0 border transition-colors cursor-pointer ${
                  selectedCategory === cat
                    ? "bg-blue-700 text-white border-blue-800"
                    : "bg-slate-100 text-slate-900 border-slate-300 hover:bg-slate-200"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {["All Brands", "Nike", "Adidas", "Louis Vuitton", "Prada"].map((brand) => (
              <button
                key={brand}
                type="button"
                onClick={() => setSelectedBrand(brand)}
                className={`px-3 py-1.5 rounded-full text-xs font-extrabold shrink-0 border transition-colors cursor-pointer ${
                  selectedBrand === brand
                    ? "bg-blue-700 text-white border-blue-800"
                    : "bg-slate-100 text-slate-900 border-slate-300 hover:bg-slate-200"
                }`}
              >
                {brand}
              </button>
            ))}
          </div>

          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {["Any Size", "UK 6", "UK 7", "UK 8", "UK 9", "UK 10"].map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setSelectedSize(sz)}
                className={`px-3 py-1.5 rounded-full text-xs font-extrabold shrink-0 border transition-colors cursor-pointer ${
                  selectedSize === sz
                    ? "bg-blue-700 text-white border-blue-800"
                    : "bg-slate-100 text-slate-900 border-slate-300 hover:bg-slate-200"
                }`}
              >
                {sz}
              </button>
            ))}
          </div>

          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {["All", "New", "Pre-owned"].map((cond) => (
              <button
                key={cond}
                type="button"
                onClick={() => setSelectedCondition(cond)}
                className={`px-3 py-1.5 rounded-full text-xs font-extrabold shrink-0 border transition-colors cursor-pointer ${
                  selectedCondition === cond
                    ? "bg-blue-700 text-white border-blue-800"
                    : "bg-slate-100 text-slate-900 border-slate-300 hover:bg-slate-200"
                }`}
              >
                {cond}
              </button>
            ))}
          </div>
        </div>

        {ebayNotice && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs font-semibold flex items-center justify-between gap-3">
            <span className="flex items-start gap-2 leading-relaxed">
              <AlertTriangle className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" />
              <span>{ebayNotice}</span>
            </span>
            <a
              href={`https://www.ebay.co.uk/sch/i.html?_nkw=${encodeURIComponent(
                searchQuery || "designer streetwear"
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1.5 rounded-lg bg-slate-950 text-white text-[11px] font-extrabold shrink-0 hover:bg-slate-800"
            >
              eBay UK ↗
            </a>
          </div>
        )}

        {ebayItems.length > 0 && (
          <div className="grid grid-cols-2 gap-3 pt-1">
            {ebayItems.map((item) => (
              <div
                key={item.id}
                className="border border-slate-300 rounded-xl overflow-hidden bg-white shadow-sm flex flex-col justify-between hover:border-blue-600 transition-colors"
              >
                <div>
                  <img
                    src={item.image || "https://via.placeholder.com/200?text=eBay+UK"}
                    alt={item.title}
                    className="w-full h-32 object-cover border-b border-slate-200 bg-slate-100"
                  />
                  <div className="p-2.5 space-y-1">
                    <span className="inline-block px-2 py-0.5 rounded-md bg-slate-900 text-white text-[10px] font-extrabold uppercase tracking-wide">
                      {item.condition}
                    </span>
                    <p className="text-xs font-bold text-slate-950 line-clamp-2 leading-snug">
                      {item.title}
                    </p>
                    <p className="font-mono-code text-sm font-extrabold text-slate-950">
                      £{Number(item.price || 0).toFixed(2)}
                    </p>
                  </div>
                </div>
                <div className="p-2.5 pt-0 flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleStartScan(item.title, Number(item.price))}
                    className="flex-1 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-[11px] font-extrabold cursor-pointer"
                  >
                    Audit Listing
                  </button>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Open on eBay UK"
                    className="p-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-950 flex items-center justify-center"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
