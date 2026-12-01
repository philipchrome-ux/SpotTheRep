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
  Sparkles,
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

const QUICK_DEMOS = [
  { label: "Nike Dunk Low Panda (£65)", hint: "Nike Dunk Low Retro White Black Panda UK 9", price: 65 },
  { label: "LV Neverfull MM (£1,150)", hint: "Louis Vuitton Neverfull MM Monogram Canvas Tote", price: 1150 },
  { label: "Rolex Submariner (£8,900)", hint: "Rolex Submariner Date 116610LN Box & Papers", price: 8900 },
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
  const [ebayNotice, setEbayNotice] = useState<string | null>(null);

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
    setEbayNotice(null);

    const payload = {
      query: finalQuery,
      marketplace: "EBAY_GB",
      limit: 10,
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

      const rawList = Array.isArray(res.data?.items)
        ? res.data.items
        : Array.isArray(res.data?.results)
        ? res.data.results.map((r: any) => ({
            id: r.itemId,
            title: r.title,
            price: Number(r.price?.value || 0),
            condition: r.condition || "Pre-owned",
            image: r.imageUrl,
            url: r.itemAffiliateWebUrl || r.itemWebUrl,
          }))
        : [];

      setEbayItems(rawList);
      if (res.data?.demo) {
        setEbayNotice("Showing UK reference listings — tap any item to audit or view live eBay UK.");
      }
    } catch {
      setEbayItems([]);
      setEbayNotice("Live Edge Function offline — open eBay UK directly or audit any item above.");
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
          .filter((n) => n > 0)
          .sort((a, b) => a - b)[Math.floor(ebayItems.length / 2)] || 0
      : 0;

  const handleStartScan = async (overrideHint?: string, overridePrice?: number) => {
    const hintToUse = (overrideHint ?? itemHint).trim();
    if (images.length === 0 && !hintToUse && !listingUrl.trim()) {
      setScanError("Upload photos, paste a listing URL, or tap a Quick Test sample below.");
      return;
    }
    setAnalyzing(true);
    setScanError(null);
    setPassStep(1);
    const timer = setInterval(() => setPassStep((p) => (p < 4 ? p + 1 : 4)), 900);
    try {
      const numericPrice =
        overridePrice ?? (askingPrice ? parseFloat(askingPrice) : undefined);
      const marketContext =
        medianPrice > 0 ? ` [Live eBay UK Median Benchmark: £${medianPrice.toFixed(0)}]` : "";
      const res = await analyzeItemAuthenticity({
        imageBase64: images[0]?.base64 || null,
        mimeType: images[0]?.mime || "image/jpeg",
        images: images.slice(0, 10).map((img) => ({ base64: img.base64, mime: img.mime })),
        itemHint: `${hintToUse || listingUrl.trim()}${marketContext}`,
        askingPriceGBP: numericPrice,
        engineMode: engine,
      });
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
      <div className="space-y-4">
        <div className="flex items-center justify-between bg-white border-2 border-slate-900 rounded-2xl px-4 py-3 shadow-sm">
          <span className="text-xs font-black uppercase tracking-wider text-slate-900">
            FORENSIC AUDIT COMPLETE
          </span>
          <button
            type="button"
            onClick={handleReset}
            style={{ backgroundColor: "#1d4ed8", color: "#ffffff" }}
            className="px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 border border-slate-900 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 stroke-[2.5]" /> New Upload & Scan
          </button>
        </div>
        <ForensicReportCard
          report={report}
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
      <section className="bg-white border-2 border-slate-900 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black uppercase tracking-wider text-slate-900">
            SCAN LEVEL
          </span>
          <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-xs font-black">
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
                  color: active ? "#ffffff" : "#0f172a",
                }}
                className="p-2.5 sm:p-3 rounded-xl border-2 border-slate-900 text-center cursor-pointer transition-all"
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
        <p className="text-xs font-bold text-slate-700">{activeLevel.desc}</p>

        <div className="border-t border-slate-200 pt-2.5">
          <button
            type="button"
            onClick={() => setEngineOpen(!engineOpen)}
            style={{ backgroundColor: "#f8fafc", color: "#0f172a" }}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl border border-slate-300 text-xs font-black cursor-pointer"
          >
            <span className="uppercase tracking-wider text-slate-600">AI ENGINE</span>
            <span className="flex items-center gap-1.5 text-slate-900">
              {activeEngine.name}
              {engineOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </span>
          </button>
          {engineOpen && (
            <div className="mt-2 space-y-1.5 bg-slate-100 p-2 rounded-xl border border-slate-300">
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
                    color: engine === eng.id ? "#ffffff" : "#0f172a",
                  }}
                  className="w-full text-left p-2.5 rounded-lg border border-slate-300 cursor-pointer"
                >
                  <p className="text-xs font-black">{eng.name}</p>
                  <p
                    style={{ color: engine === eng.id ? "#dbeafe" : "#475569" }}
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

      <section className="bg-white border-2 border-slate-900 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 border-2 border-slate-900">
          <button
            type="button"
            onClick={() => setInputMode("photos")}
            style={{
              backgroundColor: inputMode === "photos" ? "#1d4ed8" : "#ffffff",
              color: inputMode === "photos" ? "#ffffff" : "#0f172a",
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
              color: inputMode === "url" ? "#ffffff" : "#0f172a",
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
              style={{ backgroundColor: "#eff6ff", color: "#0f172a" }}
              className="flex flex-col items-center justify-center p-5 rounded-xl border-2 border-dashed border-blue-700 cursor-pointer text-center"
            >
              <div
                style={{ backgroundColor: "#1d4ed8", color: "#ffffff" }}
                className="w-11 h-11 rounded-full flex items-center justify-center mb-2 shadow-sm"
              >
                <Camera className="w-5 h-5" />
              </div>
              <p className="text-sm font-black text-slate-900">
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
                      className="w-full h-16 object-cover rounded-lg border-2 border-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                      style={{ backgroundColor: "#b91c1c", color: "#ffffff" }}
                      className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full flex items-center justify-center border border-slate-900 cursor-pointer"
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
            placeholder="https://www.ebay.co.uk/itm/... or Vinted / Depop link"
            className="w-full px-3.5 py-3 rounded-xl bg-white text-slate-900 placeholder-slate-500 font-bold text-sm border-2 border-slate-900"
          />
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            type="text"
            value={itemHint}
            onChange={(e) => setItemHint(e.target.value)}
            placeholder="Item name (e.g. Nike Dunk Low Panda)"
            className="sm:col-span-2 px-3.5 py-3 rounded-xl bg-white text-slate-900 placeholder-slate-500 font-bold text-sm border-2 border-slate-900"
          />
          <input
            type="number"
            value={askingPrice}
            onChange={(e) => setAskingPrice(e.target.value)}
            placeholder="Asking £ (GBP)"
            className="px-3.5 py-3 rounded-xl bg-white text-slate-900 placeholder-slate-500 font-bold text-sm border-2 border-slate-900"
          />
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-black uppercase tracking-wider text-slate-600 flex items-center gap-1">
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
                style={{ backgroundColor: "#f1f5f9", color: "#0f172a" }}
                className="px-2.5 py-1 rounded-lg border border-slate-400 text-[11px] font-extrabold cursor-pointer"
              >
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
            className="p-5 rounded-xl text-center space-y-2"
          >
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
              {passStep} / 4 FORENSIC PASS
            </p>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => handleStartScan()}
            style={{ backgroundColor: "#1d4ed8", color: "#ffffff" }}
            className="w-full py-3.5 rounded-xl font-black text-sm uppercase tracking-wider border-2 border-slate-900 shadow-sm cursor-pointer"
          >
            Run AI Authenticity Check ({scansRemaining} Left)
          </button>
        )}
      </section>

      <section className="bg-white border-2 border-slate-900 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-black uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
            <Search className="w-4 h-4 stroke-[2.5] text-blue-700" /> LIVE EBAY UK SEARCH
          </h2>
          <span
            style={{ backgroundColor: "#065f46", color: "#ffffff" }}
            className="px-2.5 py-1 rounded-full text-[10px] font-black tracking-wide"
          >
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
            placeholder="Search eBay UK (e.g. Prada bag, Dunk Low)..."
            className="flex-1 min-w-0 px-3.5 py-3 rounded-xl bg-white text-slate-900 placeholder-slate-500 font-bold text-sm border-2 border-slate-900"
          />
          <button
            type="submit"
            disabled={ebayLoading}
            style={{ backgroundColor: "#1d4ed8", color: "#ffffff" }}
            className="px-4 py-3 rounded-xl font-black text-sm border-2 border-slate-900 shrink-0 cursor-pointer"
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
                color: selectedCategory === cat ? "#ffffff" : "#0f172a",
              }}
              className="px-2.5 py-1 rounded-full text-xs font-black border border-slate-900 cursor-pointer"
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
                  color: selectedBrand === brand ? "#ffffff" : "#0f172a",
                }}
                className="px-2.5 py-1 rounded-full text-xs font-black border border-slate-900 cursor-pointer"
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
                color: selectedCondition === cond ? "#ffffff" : "#0f172a",
              }}
              className="px-2.5 py-1 rounded-full text-xs font-black border border-slate-900 cursor-pointer"
            >
              {cond}
            </button>
          ))}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort eBay listings"
            style={{ backgroundColor: "#f1f5f9", color: "#0f172a" }}
            className="px-2.5 py-1 rounded-full text-xs font-black border border-slate-900"
          >
            <option value="bestMatch">Sort: Best Match</option>
            <option value="price">Price: Lowest First</option>
            <option value="-price">Price: Highest First</option>
            <option value="newlyListed">Newly Listed</option>
          </select>
        </div>

        {medianPrice > 0 && (
          <div className="p-3 rounded-xl bg-blue-50 border border-slate-900 flex items-center justify-between text-xs font-black text-slate-900">
            <span>UK Search Median: £{medianPrice.toFixed(0)}</span>
            <span className="text-blue-700">{ebayItems.length} Listings</span>
          </div>
        )}

        {ebayNotice && (
          <div className="p-3 rounded-xl bg-amber-50 border-2 border-amber-600 text-slate-900 text-xs font-bold flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              {ebayNotice}
            </span>
            <a
              href={`https://www.ebay.co.uk/sch/i.html?_nkw=${encodeURIComponent(
                searchQuery || "designer"
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-black text-blue-700 shrink-0"
            >
              eBay UK ↗
            </a>
          </div>
        )}

        {ebayItems.length > 0 && (
          <div className="grid grid-cols-2 gap-2.5">
            {ebayItems.map((item) => {
              const price = Number(item.price || 0);
              const suspicious = medianPrice > 0 && price < medianPrice * 0.55;
              return (
                <div
                  key={item.id}
                  className="border-2 border-slate-900 rounded-xl overflow-hidden bg-white flex flex-col justify-between"
                >
                  <div>
                    <img
                      src={item.image || "https://via.placeholder.com/200?text=eBay+UK"}
                      alt={item.title}
                      className="w-full h-32 object-cover border-b border-slate-300"
                    />
                    <div className="p-2.5 space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <span
                          style={{ backgroundColor: "#0f172a", color: "#ffffff" }}
                          className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase"
                        >
                          {item.condition}
                        </span>
                        {suspicious && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-300 text-slate-900 text-[9px] font-black">
                            LOW PRICE
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-extrabold text-slate-900 line-clamp-2">
                        {item.title}
                      </p>
                      <p className="text-sm font-black text-slate-900">£{price.toFixed(2)}</p>
                    </div>
                  </div>
                  <div className="p-2.5 pt-0 flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleStartScan(item.title, price)}
                      style={{ backgroundColor: "#1d4ed8", color: "#ffffff" }}
                      className="flex-1 py-1.5 rounded-lg text-[11px] font-black cursor-pointer"
                    >
                      Audit Listing
                    </button>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Open on eBay"
                      className="p-1.5 rounded-lg border border-slate-900 text-slate-900"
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
