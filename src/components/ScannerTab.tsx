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
  X,
  AlertTriangle,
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

export const ScannerTab: React.FC<ScannerTabProps> = ({ scansRemaining, onDecrementScan }) => {
  const [scanLevel, setScanLevel] = useState<ScanLevel>("quick");
  const [engine, setEngine] = useState<EngineMode>("flash");
  const [engineOpen, setEngineOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedBrand, setSelectedBrand] = useState("All Brands");
  const [selectedCondition, setSelectedCondition] = useState("All");
  const [sortBy, setSortBy] = useState("bestMatch");
  const [ebayLoading, setEbayLoading] = useState(false);
  const [ebayItems, setEbayItems] = useState<any[]>([]);
  const [ebayError, setEbayError] = useState<string | null>(null);
  const [isDemoCatalog, setIsDemoCatalog] = useState(false);

  const [inputMode, setInputMode] = useState<"photos" | "url">("photos");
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
    setEbayError(null);
    try {
      const { data, error } = await supabase.functions.invoke("search-ebay", {
        body: {
          query: finalQuery,
          marketplace: "EBAY_GB",
          limit: 12,
          sort: sortBy,
          condition:
            selectedCondition === "New"
              ? "NEW"
              : selectedCondition === "Pre-owned"
              ? "USED"
              : "ALL",
        },
      });
      if (error) throw new Error(error.message);
      if (data?.error) setEbayError(data.error);
      setIsDemoCatalog(Boolean(data?.demo));
      const normalized = Array.isArray(data?.items)
        ? data.items
        : Array.isArray(data?.results)
        ? data.results.map((r: any) => ({
            id: r.itemId,
            title: r.title,
            price: Number(r.price?.value || 0),
            condition: r.condition || "Pre-owned",
            image: r.imageUrl,
            url: r.itemAffiliateWebUrl || r.itemWebUrl,
          }))
        : [];
      setEbayItems(normalized);
    } catch (err: any) {
      setEbayError(err.message || "Unable to fetch eBay UK listings.");
      setEbayItems([]);
    } finally {
      setEbayLoading(false);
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

  const medianPrice =
    ebayItems.length > 0
      ? [...ebayItems]
          .map((i) => Number(i.price || 0))
          .sort((a, b) => a - b)[Math.floor(ebayItems.length / 2)]
      : 0;

  const handleStartScan = async (overrideHint?: string, overridePrice?: number) => {
    const hintToUse = (overrideHint ?? itemHint).trim();
    if (images.length === 0 && !hintToUse && !listingUrl.trim()) {
      setScanError("Upload photos, paste a listing URL, or enter the item name.");
      return;
    }
    setAnalyzing(true);
    setScanError(null);
    setPassStep(1);
    const timer = setInterval(() => setPassStep((p) => (p < 4 ? p + 1 : 4)), 900);
    try {
      const numericPrice =
        overridePrice ?? (askingPrice ? parseFloat(askingPrice) : undefined);
      const marketHint =
        medianPrice > 0
          ? `${hintToUse || listingUrl.trim()} [Live eBay UK Search Median: £${medianPrice.toFixed(0)}]`
          : hintToUse || listingUrl.trim();
      const effectiveEngine: EngineMode =
        scanLevel === "deep" && engine === "flash" ? "forensic" : engine;

      const res = await analyzeItemAuthenticity({
        images: images.map((img) => ({ base64: img.base64, mime: img.mime })),
        itemHint: marketHint,
        askingPriceGBP: numericPrice,
        engineMode: effectiveEngine,
      });

      if (ebayItems.length > 0 && (!res.recentSoldComps || res.recentSoldComps.length === 0)) {
        res.recentSoldComps = ebayItems.slice(0, 3).map((item) => ({
          title: item.title,
          condition: item.condition || "Pre-owned",
          soldPriceGBP: Number(item.price || 0),
          dateLabel: "Live UK Comp",
        }));
      }

      try {
        const prev = JSON.parse(localStorage.getItem("spottherep_vault") || "[]");
        localStorage.setItem(
          "spottherep_vault",
          JSON.stringify([res, ...prev.slice(0, 49)])
        );
      } catch {}
      setReport(res);
      onDecrementScan();
    } catch (err: any) {
      setScanError(err.message || "Forensic scan failed. Please try again.");
    } finally {
      clearInterval(timer);
      setAnalyzing(false);
    }
  };

  const handleReset = () => {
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
      <div className="space-y-4 w-full max-w-full">
        <div className="flex items-center justify-between bg-white border-2 border-slate-950 rounded-2xl px-4 py-3 shadow-[3px_3px_0px_#0f172a]">
          <span className="text-xs font-black uppercase tracking-wider text-slate-950">
            FORENSIC AUDIT COMPLETE
          </span>
          <button
            type="button"
            onClick={handleReset}
            className="px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-black flex items-center gap-1.5 border-2 border-slate-950 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 stroke-[2.5]" /> New Upload &amp; Scan
          </button>
        </div>
        <ForensicReportCard
          report={report}
          uploadedImages={images.map((i) => i.preview)}
          onReset={handleReset}
          onSelectPreset={(preset) => {
            setReport(null);
            setItemHint(preset);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5 w-full max-w-full">
      <section className="bg-white border-2 border-slate-950 rounded-2xl p-4 sm:p-5 shadow-[4px_4px_0px_#0f172a] space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black uppercase tracking-wider text-slate-950">
            SCAN LEVEL
          </span>
          <span className="text-xs font-black text-blue-700">{activeLevel.time}</span>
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
                className={`p-2.5 sm:p-3 rounded-xl border-2 text-center cursor-pointer ${
                  active
                    ? "bg-blue-700 text-white border-slate-950 shadow-[2px_2px_0px_#0f172a]"
                    : "bg-slate-100 text-slate-950 border-slate-900 hover:bg-slate-200"
                }`}
              >
                <Icon className="w-4 h-4 mx-auto mb-1" />
                <p className="text-[11px] sm:text-xs font-black leading-tight">{lvl.title}</p>
                <p
                  className={`text-[10px] font-bold mt-0.5 ${
                    active ? "text-blue-100" : "text-slate-700"
                  }`}
                >
                  {lvl.time}
                </p>
              </button>
            );
          })}
        </div>
        <p className="text-xs font-bold text-slate-800">{activeLevel.desc}</p>
        <div className="border-t-2 border-slate-200 pt-3">
          <button
            type="button"
            onClick={() => setEngineOpen(!engineOpen)}
            className="w-full flex items-center justify-between py-1.5 text-xs font-black text-slate-950 cursor-pointer"
          >
            <span className="uppercase tracking-wider text-slate-700">ENGINE</span>
            <span className="flex items-center gap-1.5 text-slate-950">
              {activeEngine.name}
              {engineOpen ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </span>
          </button>
          {engineOpen && (
            <div className="mt-2 space-y-1.5 bg-slate-950 p-2 rounded-xl">
              {ENGINES.map((eng) => (
                <button
                  key={eng.id}
                  type="button"
                  onClick={() => {
                    setEngine(eng.id);
                    setEngineOpen(false);
                  }}
                  className={`w-full text-left p-3 rounded-lg cursor-pointer ${
                    engine === eng.id
                      ? "bg-blue-700 text-white"
                      : "bg-slate-900 text-white"
                  }`}
                >
                  <p className="text-xs font-black text-white">{eng.name}</p>
                  <p className="text-[11px] font-semibold text-slate-200 mt-0.5">
                    {eng.desc}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="bg-white border-2 border-slate-950 rounded-2xl p-4 sm:p-5 shadow-[4px_4px_0px_#0f172a] space-y-4">
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-200 border-2 border-slate-950">
          <button
            type="button"
            onClick={() => setInputMode("photos")}
            className={`py-2.5 px-2 sm:px-3 rounded-lg text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer ${
              inputMode === "photos" ? "bg-blue-700 text-white" : "text-slate-950"
            }`}
          >
            <Upload className="w-4 h-4 shrink-0" /> Upload Photos ({images.length}/20)
          </button>
          <button
            type="button"
            onClick={() => setInputMode("url")}
            className={`py-2.5 px-2 sm:px-3 rounded-lg text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer ${
              inputMode === "url" ? "bg-blue-700 text-white" : "text-slate-950"
            }`}
          >
            <LinkIcon className="w-4 h-4 shrink-0" /> Paste Listing URL
          </button>
        </div>

        {inputMode === "photos" ? (
          <div className="space-y-3">
            <label className="flex flex-col items-center justify-center p-5 rounded-xl border-2 border-dashed border-slate-950 bg-slate-100 hover:bg-slate-200 cursor-pointer text-center">
              <div className="w-10 h-10 rounded-full bg-slate-950 text-white flex items-center justify-center mb-2">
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
                      onClick={() =>
                        setImages((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-700 text-white flex items-center justify-center border border-slate-950 cursor-pointer"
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
            onChange={(e) => setListingUrl(e.target.value)}
            placeholder="https://www.ebay.co.uk/itm/... or Vinted / Depop / StockX link"
            className="w-full px-4 py-3 rounded-xl bg-white text-slate-950 placeholder-slate-600 font-bold text-sm border-2 border-slate-950"
          />
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            type="text"
            value={itemHint}
            onChange={(e) => setItemHint(e.target.value)}
            placeholder="Item name (e.g. Nike Dunk Low Panda)"
            className="sm:col-span-2 px-3.5 py-3 rounded-xl bg-white text-slate-950 placeholder-slate-600 font-bold text-sm border-2 border-slate-950"
          />
          <input
            type="number"
            value={askingPrice}
            onChange={(e) => setAskingPrice(e.target.value)}
            placeholder="Asking £ (GBP)"
            className="px-3.5 py-3 rounded-xl bg-white text-slate-950 placeholder-slate-600 font-bold text-sm border-2 border-slate-950"
          />
        </div>

        {scanError && (
          <div className="p-3 rounded-xl bg-red-100 border-2 border-slate-950 text-red-950 text-xs font-black">
            {scanError}
          </div>
        )}

        {analyzing ? (
          <div className="p-5 rounded-xl bg-slate-950 text-white text-center space-y-2">
            <Loader2 className="w-6 h-6 animate-spin mx-auto text-emerald-400" />
            <p className="text-sm font-black">
              {passStep === 1
                ? "Inspecting logo typography & alignment..."
                : passStep === 2
                ? "Checking stitching density & material weave..."
                : passStep === 3
                ? "Verifying serial & care tag kerning..."
                : "Benchmarking UK fair market value..."}
            </p>
            <p className="text-[11px] font-extrabold uppercase tracking-widest text-emerald-400">
              {passStep} / 4 FORENSIC PASS ({images.length} PHOTO{images.length === 1 ? "" : "S"})
            </p>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => handleStartScan()}
            className="w-full py-3.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-black text-sm uppercase tracking-wider border-2 border-slate-950 shadow-[3px_3px_0px_#0f172a] cursor-pointer"
          >
            Run AI Authenticity Check ({scansRemaining} Left)
          </button>
        )}
      </section>

      <section className="bg-white border-2 border-slate-950 rounded-2xl p-4 sm:p-5 shadow-[4px_4px_0px_#0f172a] space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-black uppercase tracking-wider text-slate-950 flex items-center gap-1.5">
            <Search className="w-4 h-4 stroke-[2.5]" /> LIVE EBAY UK SEARCH
          </h2>
          <span className="px-2.5 py-1 rounded-full bg-emerald-950 text-emerald-200 text-[11px] font-black">
            {isDemoCatalog ? "UK CATALOG" : "EBAY_GB LIVE"}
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
            className="flex-1 min-w-0 px-3.5 py-3 rounded-xl bg-white text-slate-950 placeholder-slate-600 font-bold text-sm border-2 border-slate-950"
          />
          <button
            type="submit"
            disabled={ebayLoading}
            className="px-4 sm:px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-black text-sm border-2 border-slate-950 cursor-pointer shrink-0"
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
              className={`px-3 py-1.5 rounded-full text-xs font-black border-2 border-slate-950 cursor-pointer ${
                selectedCategory === cat
                  ? "bg-blue-700 text-white"
                  : "bg-slate-100 text-slate-950"
              }`}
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
                className={`px-3 py-1.5 rounded-full text-xs font-black border-2 border-slate-950 cursor-pointer ${
                  selectedBrand === brand
                    ? "bg-blue-700 text-white"
                    : "bg-slate-100 text-slate-950"
                }`}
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
              className={`px-3 py-1.5 rounded-full text-xs font-black border-2 border-slate-950 cursor-pointer ${
                selectedCondition === cond
                  ? "bg-blue-700 text-white"
                  : "bg-slate-100 text-slate-950"
              }`}
            >
              {cond}
            </button>
          ))}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort eBay listings"
            className="px-3 py-1.5 rounded-full text-xs font-black border-2 border-slate-950 bg-slate-100 text-slate-950"
          >
            <option value="bestMatch">Sort: Best Match</option>
            <option value="price">Price: Lowest First</option>
            <option value="-price">Price: Highest First</option>
            <option value="newlyListed">Newly Listed</option>
          </select>
        </div>

        {medianPrice > 0 && (
          <div className="p-3 rounded-xl bg-slate-100 border-2 border-slate-950 flex items-center justify-between text-xs font-black text-slate-950">
            <span>UK Search Median: £{medianPrice.toFixed(0)}</span>
            <span className="text-blue-700">{ebayItems.length} Live Listings</span>
          </div>
        )}

        {ebayError && (
          <div className="p-3.5 rounded-xl bg-amber-100 border-2 border-slate-950 text-amber-950 text-xs font-black flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {ebayError}
            </span>
            <a
              href={`https://www.ebay.co.uk/sch/i.html?_nkw=${encodeURIComponent(
                searchQuery
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="underline shrink-0"
            >
              eBay UK ↗
            </a>
          </div>
        )}

        {ebayItems.length > 0 && (
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {ebayItems.map((item) => {
              const price = Number(item.price || 0);
              const suspicious = medianPrice > 0 && price < medianPrice * 0.55;
              return (
                <div
                  key={item.id}
                  className="border-2 border-slate-950 rounded-xl overflow-hidden bg-white flex flex-col justify-between min-w-0"
                >
                  <div>
                    <img
                      src={item.image || "https://via.placeholder.com/200?text=eBay+UK"}
                      alt={item.title}
                      className="w-full h-32 object-cover border-b-2 border-slate-950"
                    />
                    <div className="p-2.5 space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="px-1.5 py-0.5 rounded bg-slate-950 text-white text-[9px] font-black uppercase truncate">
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
                        £{price.toFixed(2)}
                      </p>
                    </div>
                  </div>
                  <div className="p-2.5 pt-0 flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleStartScan(item.title, price)}
                      className="flex-1 py-1.5 rounded-lg bg-blue-700 text-white text-[11px] font-black cursor-pointer"
                    >
                      Audit Listing
                    </button>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Open on eBay"
                      className="p-1.5 rounded-lg border-2 border-slate-950 text-slate-950 shrink-0"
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
