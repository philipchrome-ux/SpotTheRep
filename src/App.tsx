import React, { useState, useRef } from "react";
import { Search, Upload, Link as LinkIcon, Zap, Gauge, ShieldCheck, ChevronDown, ChevronUp, RotateCcw, Loader2, Camera, ExternalLink, X, AlertTriangle } from "lucide-react";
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
    const finalQuery = [base, selectedBrand !== "All Brands" ? selectedBrand : "", selectedCategory !== "All" ? selectedCategory : ""].filter(Boolean).join(" ").trim();
    if (!finalQuery) return;
    setEbayLoading(true);
    setEbayError(null);
    try {
      const { data, error } = await supabase.functions.invoke("ebay-search", {
        body: { query: finalQuery, limit: 10, sort: sortBy, condition: selectedCondition === "New" ? "NEW" : selectedCondition === "Pre-owned" ? "USED" : "ALL" },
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
    const files = Array.from(e.target.files || []).slice(0, 20 - images.length);
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const dataUrl = reader.result as string;
        setImages((prev) => [...prev.slice(0, 19), { preview: dataUrl, base64: dataUrl.split(",")[1] || "", mime: file.type || "image/jpeg" }]);
      };
      reader.readAsDataURL(file);
    });
  };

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
      const primaryImg = images[0];
      const numericPrice = overridePrice ?? (askingPrice ? parseFloat(askingPrice) : undefined);
      const res = await analyzeItemAuthenticity({
        imageBase64: primaryImg?.base64 || null,
        mimeType: primaryImg?.mime || "image/jpeg",
        itemHint: hintToUse || listingUrl.trim(),
        askingPriceGBP: numericPrice,
        engineMode: engine,
      });
      try {
        const prev = JSON.parse(localStorage.getItem("spottherep_vault") || "[]");
        localStorage.setItem("spottherep_vault", JSON.stringify([res, ...prev.slice(0, 49)]));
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

  const medianPrice = ebayItems.length > 0
    ? [...ebayItems].map((i) => Number(i.price || 0)).sort((a, b) => a - b)[Math.floor(ebayItems.length / 2)]
    : 0;

  if (report) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between bg-white border-2 border-slate-950 rounded-2xl px-4 py-3 shadow-[3px_3px_0px_#0f172a]">
          <span className="text-xs font-black uppercase tracking-wider text-slate-950">FORENSIC AUDIT COMPLETE</span>
          <button type="button" onClick={handleReset} className="px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-black flex items-center gap-1.5 border-2 border-slate-950 cursor-pointer">
            <RotateCcw className="w-3.5 h-3.5 stroke-[2.5]" /> New Upload & Scan
          </button>
        </div>
        <ForensicReportCard report={report} uploadedImages={images.map((i) => i.preview)} onReset={handleReset} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <section className="bg-white border-2 border-slate-950 rounded-2xl p-5 shadow-[4px_4px_0px_#0f172a] space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black uppercase tracking-wider text-slate-950">SCAN LEVEL</span>
          <span className="text-xs font-black text-blue-700">{activeLevel.time}</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {SCAN_LEVELS.map((lvl, i) => {
            const active = scanLevel === lvl.id;
            const Icon = i === 0 ? Zap : i === 1 ? Gauge : ShieldCheck;
            return (
              <button key={lvl.id} type="button" onClick={() => setScanLevel(lvl.id)} className={`p-3 rounded-xl border-2 text-center cursor-pointer ${active ? "bg-blue-700 text-white border-slate-950 shadow-[2px_2px_0px_#0f172a]" : "bg-slate-100 text-slate-950 border-slate-900 hover:bg-slate-200"}`}>
                <Icon className="w-4 h-4 mx-auto mb-1" />
                <p className="text-xs font-black leading-tight">{lvl.title}</p>
                <p className={`text-[10px] font-bold mt-0.5 ${active ? "text-blue-100" : "text-slate-700"}`}>{lvl.time}</p>
              </button>
            );
          })}
        </div>
        <p className="text-xs font-bold text-slate-800">{activeLevel.desc}</p>
        <div className="border-t-2 border-slate-200 pt-3">
          <button type="button" onClick={() => setEngineOpen(!engineOpen)} className="w-full flex items-center justify-between py-1.5 text-xs font-black text-slate-950 cursor-pointer">
            <span className="uppercase tracking-wider text-slate-700">ENGINE</span>
            <span className="flex items-center gap-1.5 text-slate-950">{activeEngine.name}{engineOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}</span>
          </button>
          {engineOpen && (
            <div className="mt-2 space-y-1.5 bg-slate-950 p-2 rounded-xl">
              {ENGINES.map((eng) => (
                <button key={eng.id} type="button" onClick={() => { setEngine(eng.id); setEngineOpen(false); }} className={`w-full text-left p-3 rounded-lg cursor-pointer ${engine === eng.id ? "bg-blue-700 text-white" : "bg-slate-900 text-white"}`}>
                  <p className="text-xs font-black text-white">{eng.name}</p>
                  <p className="text-[11px] font-semibold text-slate-200 mt-0.5">{eng.desc}</p>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="bg-white border-2 border-slate-950 rounded-2xl p-5 shadow-[4px_4px_0px_#0f172a] space-y-4">
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-200 border-2 border-slate-950">
