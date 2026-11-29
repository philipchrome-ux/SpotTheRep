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

const SCAN_LEVELS: { id: ScanLevel; title: string; time: string; desc: string }[] = [
  { id: "quick", title: "Quick Triage", time: "~2s", desc: "Fast first look — great for a quick pre-bid check." },
  { id: "standard", title: "Standard Forensic", time: "~5s", desc: "Full label, stitching, and serial check." },
  { id: "deep", title: "Deep Master Audit", time: "~10s", desc: "Strictest multi-point forensic inspection." },
];

const ENGINES: { id: EngineMode; name: string; desc: string }[] = [
  { id: "flash", name: "SpotTheRep Flash", desc: "Fastest default — tuned for speed" },
  { id: "forensic", name: "SpotTheRep Forensic", desc: "Deeper, stricter forensic pass" },
  { id: "claude", name: "Claude Specialist", desc: "Second opinion engine" },
  { id: "consensus", name: "Dual-AI Consensus", desc: "Two engines, cross-checked verdict" },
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
  const [ebayItems, setEbayItems] = useState<any[]>([]);
  const [ebayError, setEbayError] = useState<string | null>(null);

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
    setEbayError(null);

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
      if (data?.error) setEbayError(data.error);
      setEbayItems(Array.isArray(data?.items) ? data.items : []);
    } catch (err: any) {
      setEbayError(err.message || "Unable to fetch eBay UK listings.");
      setEbayItems([]);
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
    }, 900);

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
        <div className="flex items-center justify-between bg-white border-2 border-slate-950 rounded-2xl px-4 py-3 shadow-[3px_3px_0px_#0f172a]">
          <span className="text-xs font-black uppercase tracking-wider text-slate-950">
            FORENSIC AUDIT COMPLETE
          </span>
          <button
            type="button"
            onClick={handleNewUploadAndScan}
            className="px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-black flex items-center gap-1.5 border-2 border-slate-950 cursor-pointer"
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
      <section className="bg-white border-2 border-slate-950 rounded-2xl p-5 shadow-[4px_4px_0px_#0f172a] space-y-4">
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
                className={`p-3 rounded-xl border-2 text-center transition-all cursor-pointer ${
                  active
                    ? "bg-blue-700 text-white border-slate-950 shadow-[2px_2px_0px_#0f172a]"
                    : "bg-slate-100 text-slate-950 border-slate-900 hover:bg-slate-200"
                }`}
              >
                <Icon className="w-4 h-4 mx-auto mb-1" />
                <p className="text-xs font-black leading-tight">{lvl.title}</p>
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
              {engineOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </span>
          </button>

          {engineOpen && (
            <div className="mt-2 space-y-1.5 bg-slate-950 p-2 rounded-xl">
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
                        : "bg-slate-900 hover:bg-slate-800 text-white"
                    }`}
                  >
                    <p className="text-xs font-black text-white">{eng.name}</p>
                    <p className="text-[11px] font-semibold text-slate-200 mt-0.5">{eng.desc}</p>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <section className="bg-white border-2 border-slate-950 rounded-2xl p-5 shadow-[4px_4px_0px_#0f172a] space-y-4">
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-200 border-2 border-slate-950">
          <button
            type="button"
            onClick={() => setInputMode("photos")}
            className={`py-2.5 px-3 rounded-lg text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer ${
              inputMode === "photos"
                ? "bg-blue-700 text-white"
                : "bg-transparent text-slate-950"
            }`}
          >
            <Upload className="w-4 h-4" />
            Upload Screenshots
          </button>
          <button
            type="button"
            onClick={() => setInputMode("url")}
            className={`py-2.5 px-3 rounded-lg text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer ${
              inputMode === "url"
                ? "bg-blue-700 text-white"
                : "bg-transparent text-slate-950"
            }`}
          >
            <LinkIcon className="w-4 h-4" />
            Paste eBay URL
          </button>
        </div>

        {inputMode === "photos" ? (
          <div className="space-y-3">
            <label className="flex flex-col items-center justify-center p-6 rounded-xl border-2 border-dashed border-slate-950 bg-slate-100 hover:bg-slate-200 cursor-pointer text-center">
              <div className="w-11 h-11 rounded-full bg-slate-950 text-white flex items-center justify-center mb-2">
                <Camera className="w-5 h-5" />
              </div>
              <p className="text-sm font-black text-slate-950">
                Attach Listing Photos ({images.length}/6)
              </p>
              <p className="text-xs font-bold text-slate-700 mt-1">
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
              <div className="grid grid-cols-3 gap-2">
                {images.map((img, idx) => (
                  <img
                    key={idx}
                    src={img.preview}
                    alt={`Upload ${idx + 1}`}
                    className="w-full h-20 object-cover rounded-lg border-2 border-slate-950"
                  />
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2 text-center">
            <p className="text-xs font-bold text-slate-800">
              eBay, Vinted, Depop, Vestiaire, StockX, Grailed, Chrono24
            </p>
            <input
              type="url"
              value={listingUrl}
              onChange={(e) => setListingUrl(e.target.value)}
              placeholder="https://www.ebay.co.uk/itm/..."
              className="w-full px-4 py-3 rounded-xl bg-white text-slate-950 placeholder-slate-600 font-bold text-sm border-2 border-slate-950"
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            type="text"
            value={itemHint}
            onChange={(e) => setItemHint(e.target.value)}
            placeholder="Item name (e.g. Prada Pique Polo)"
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
          <div className="p-5 rounded-xl bg-slate-950 text-white text-center space-y-2.5">
            <Loader2 className="w-6 h-6 animate-spin mx-auto text-emerald-400" />
            <p className="text-sm font-black">
              {passStep === 1 && "Inspecting logo typography & alignment..."}
              {passStep === 2 && "Checking stitching density & material weave..."}
              {passStep === 3 && "Verifying serial & inner care tag kerning..."}
              {passStep === 4 && "Calculating fair market valuation..."}
            </p>
            <p className="text-[11px] font-extrabold uppercase tracking-widest text-emerald-400">
              {passStep} / 4 FORENSIC PASS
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

      <section className="bg-white border-2 border-slate-950 rounded-2xl p-5 shadow-[4px_4px_0px_#0f172a] space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-black uppercase tracking-wider text-slate-950 flex items-center gap-1.5">
            <Search className="w-4 h-4 stroke-[2.5]" /> LIVE EBAY UK SEARCH
          </h2>
          <span className="px-2.5 py-1 rounded-full bg-emerald-950 text-emerald-200 text-[11px] font-black">
            EBAY_GB LIVE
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
            className="flex-1 px-4 py-3 rounded-xl bg-slate-950 text-white placeholder-slate-400 font-bold text-sm border-2 border-slate-950"
          />
          <button
            type="submit"
            disabled={ebayLoading}
            className="px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-black text-sm border-2 border-slate-950 cursor-pointer"
          >
            {ebayLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Search"}
          </button>
        </form>

        <div className="space-y-2">
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {["All Categories", "Sneakers", "Designer Bags", "Watches"].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-full text-xs font-black shrink-0 border-2 border-slate-950 cursor-pointer ${
                  selectedCategory === cat
                    ? "bg-blue-700 text-white"
                    : "bg-slate-100 text-slate-950"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {["All Brands", "Nike", "Adidas", "Louis Vuitton", "Prada"].map((brand) => (
              <button
                key={brand}
                type="button"
                onClick={() => setSelectedBrand(brand)}
                className={`px-3 py-1.5 rounded-full text-xs font-black shrink-0 border-2 border-slate-950 cursor-pointer ${
                  selectedBrand === brand
                    ? "bg-blue-700 text-white"
                    : "bg-slate-100 text-slate-950"
                }`}
              >
                {brand}
              </button>
            ))}
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {["Any Size", "UK 6", "UK 7", "UK 8", "UK 9", "UK 10"].map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setSelectedSize(sz)}
                className={`px-3 py-1.5 rounded-full text-xs font-black shrink-0 border-2 border-slate-950 cursor-pointer ${
                  selectedSize === sz ? "bg-blue-700 text-white" : "bg-slate-100 text-slate-950"
                }`}
              >
                {sz}
              </button>
            ))}
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {["All", "New", "Pre-owned"].map((cond) => (
              <button
                key={cond}
                type="button"
                onClick={() => setSelectedCondition(cond)}
                className={`px-3 py-1.5 rounded-full text-xs font-black shrink-0 border-2 border-slate-950 cursor-pointer ${
                  selectedCondition === cond
                    ? "bg-blue-700 text-white"
                    : "bg-slate-100 text-slate-950"
                }`}
              >
                {cond}
              </button>
            ))}
          </div>
        </div>

        {ebayError && (
          <div className="p-3.5 rounded-xl bg-amber-100 border-2 border-slate-950 text-amber-950 text-xs font-black flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {ebayError}
            </span>
            <a
              href={`https://www.ebay.co.uk/sch/i.html?_nkw=${encodeURIComponent(searchQuery)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="underline shrink-0"
            >
              eBay UK
            </a>
          </div>
        )}

        {ebayItems.length > 0 && (
          <div className="grid grid-cols-2 gap-3 pt-1">
            {ebayItems.map((item) => (
              <div
                key={item.id}
                className="border-2 border-slate-950 rounded-xl overflow-hidden bg-white flex flex-col justify-between"
              >
                <div>
                  <img
                    src={item.image || "https://via.placeholder.com/200?text=eBay+UK"}
                    alt={item.title}
                    className="w-full h-32 object-cover border-b-2 border-slate-950"
                  />
                  <div className="p-2.5 space-y-1">
                    <span className="inline-block px-1.5 py-0.5 rounded bg-slate-950 text-white text-[9px] font-black uppercase">
                      {item.condition}
                    </span>
                    <p className="text-xs font-extrabold text-slate-950 line-clamp-2">
                      {item.title}
                    </p>
                    <p className="text-sm font-black text-slate-950">
                      £{Number(item.price || 0).toFixed(2)}
                    </p>
                  </div>
                </div>
                <div className="p-2.5 pt-0 flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleStartScan(item.title, Number(item.price))}
                    className="flex-1 py-1.5 rounded-lg bg-blue-700 text-white text-[11px] font-black cursor-pointer"
                  >
                    Audit Listing
                  </button>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Open on eBay"
                    className="p-1.5 rounded-lg border-2 border-slate-950 text-slate-950"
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
