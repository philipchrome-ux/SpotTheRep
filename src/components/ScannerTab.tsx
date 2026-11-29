import React, { useState, useRef } from "react";
import { Camera, Upload, Cpu, CheckCircle2, Loader2, RotateCcw } from "lucide-react";
import { analyzeItemAuthenticity, ForensicResult } from "../lib/gemini";
import { ForensicReportCard } from "./ForensicReportCard";

interface ScannerTabProps {
  scansRemaining: number;
  onDecrementScan: () => void;
  onItemIdentified: (itemName: string, askingPrice?: number) => void;
}

type EngineMode = "flash" | "forensic" | "claude" | "consensus";

const ENGINES: { id: EngineMode; name: string; desc: string }[] = [
  { id: "flash", name: "SpotTheRep Flash", desc: "Fastest default — tuned for speed" },
  { id: "forensic", name: "SpotTheRep Forensic", desc: "Deeper, stricter forensic pass" },
  { id: "claude", name: "Claude Specialist", desc: "Second opinion engine" },
  { id: "consensus", name: "Dual-AI Consensus", desc: "Two engines, cross-checked verdict" },
];

export const ScannerTab: React.FC<ScannerTabProps> = ({
  scansRemaining,
  onDecrementScan,
  onItemIdentified,
}) => {
  const [engine, setEngine] = useState<EngineMode>("forensic");
  const [itemHint, setItemHint] = useState("");
  const [askingPrice, setAskingPrice] = useState("");
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>("image/jpeg");
  const [analyzing, setAnalyzing] = useState(false);
  const [report, setReport] = useState<ForensicResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const topSectionRef = useRef<HTMLElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setMimeType(file.type || "image/jpeg");
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      setImagePreview(result);
      const base64Data = result.split(",")[1];
      setImageBase64(base64Data);
      setError(null);
    };
    reader.readAsDataURL(file);
  };

  const handleNewScan = () => {
    setReport(null);
    setImagePreview(null);
    setImageBase64(null);
    setItemHint("");
    setAskingPrice("");
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    topSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleRunScan = async () => {
    if (!imageBase64 && !itemHint.trim()) {
      setError("Upload an item photo or enter a brand/model description first.");
      return;
    }

    setAnalyzing(true);
    setError(null);

    try {
      const numericPrice = askingPrice ? parseFloat(askingPrice) : undefined;
      const result = await analyzeItemAuthenticity({
        imageBase64,
        mimeType,
        itemHint: itemHint.trim(),
        askingPriceGBP: numericPrice,
        engineMode: engine,
      });

      setReport(result);
      onDecrementScan();
      if (result.identifiedItemName) {
        onItemIdentified(result.identifiedItemName, numericPrice);
      }
    } catch (err: any) {
      setError(err.message || "Forensic analysis failed. Check your API configuration.");
    } finally {
      setAnalyzing(false);
    }
  };

  const hasActiveData = Boolean(report || imagePreview || itemHint.trim() || askingPrice.trim());

  return (
    <div className="space-y-6">
      <section
        ref={topSectionRef}
        className="bg-white border-2 border-slate-950 rounded-2xl p-5 shadow-[4px_4px_0px_#0f172a]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <Cpu className="w-5 h-5 text-slate-950 stroke-[2.5]" />
            <h2 className="text-base font-black uppercase tracking-wider text-slate-950">
              AI Forensic Engine
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {hasActiveData && (
              <button
                type="button"
                onClick={handleNewScan}
                className="inline-flex items-center gap-1.5 text-xs font-black px-3 py-1 rounded-md bg-white hover:bg-slate-100 text-slate-950 border-2 border-slate-950 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 stroke-[2.5]" />
                New Upload & Scan
              </button>
            )}
            <span className="text-xs font-black px-2.5 py-1 rounded-md bg-slate-950 text-white">
              {scansRemaining} CREDITS
            </span>
          </div>
        </div>

        {/* High-Contrast Engine Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-5">
          {ENGINES.map((item) => {
            const selected = engine === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setEngine(item.id)}
                className={`text-left p-3.5 rounded-xl border-2 transition-all cursor-pointer flex items-start justify-between gap-2 ${
                  selected
                    ? "bg-slate-950 text-white border-slate-950 shadow-[2px_2px_0px_#1d4ed8]"
                    : "bg-white text-slate-950 border-slate-900 hover:bg-slate-100"
                }`}
              >
                <div>
                  <p className="text-sm font-black">{item.name}</p>
                  <p
                    className={`text-xs font-semibold mt-0.5 ${
                      selected ? "text-slate-200" : "text-slate-700"
                    }`}
                  >
                    {item.desc}
                  </p>
                </div>
                {selected && <CheckCircle2 className="w-5 h-5 text-blue-400 shrink-0" />}
              </button>
            );
          })}
        </div>

        {/* Photo Upload & Optional Metadata */}
        <div className="space-y-3">
          <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-950 rounded-xl p-5 bg-slate-50 hover:bg-slate-100 cursor-pointer transition-colors">
            {imagePreview ? (
              <div className="text-center space-y-2">
                <img
                  src={imagePreview}
                  alt="Uploaded item preview"
                  className="max-h-56 mx-auto rounded-lg border-2 border-slate-950 object-contain"
                />
                <p className="text-xs font-black text-blue-800 underline">
                  Tap photo to replace image
                </p>
              </div>
            ) : (
              <div className="text-center">
                <div className="w-11 h-11 rounded-full bg-slate-950 text-white flex items-center justify-center mx-auto mb-2">
                  <Camera className="w-5 h-5" />
                </div>
                <p className="text-sm font-black text-slate-950">
                  Tap to Upload Close-Up Photo
                </p>
                <p className="text-xs font-bold text-slate-700 mt-0.5">
                  Stitching, serial stamp, wash tag, hallmark, or box label
                </p>
              </div>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              value={itemHint}
              onChange={(e) => setItemHint(e.target.value)}
              placeholder="Brand & Model (e.g. Dunhill Rollagas)"
              className="sm:col-span-2 px-3.5 py-3 rounded-xl bg-white text-slate-950 placeholder-slate-600 font-bold text-sm border-2 border-slate-950"
            />
            <input
              type="number"
              value={askingPrice}
              onChange={(e) => setAskingPrice(e.target.value)}
              placeholder="Asking £ (Optional)"
              className="px-3.5 py-3 rounded-xl bg-white text-slate-950 placeholder-slate-600 font-bold text-sm border-2 border-slate-950"
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-100 border-2 border-slate-950 text-red-950 text-xs font-extrabold">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={analyzing}
            onClick={handleRunScan}
            className="w-full py-3.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:bg-slate-500 text-white font-black text-sm uppercase tracking-wider border-2 border-slate-950 shadow-[3px_3px_0px_#0f172a] flex items-center justify-center gap-2 cursor-pointer"
          >
            {analyzing ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Running Forensic Inspection...
              </>
            ) : (
              <>
                <Upload className="w-4 h-4 stroke-[2.5]" />
                Run Authenticity Scan & Pull UK Comps
              </>
            )}
          </button>
        </div>
      </section>

      {report && <ForensicReportCard report={report} onNewScan={handleNewScan} />}
    </div>
  );
};
