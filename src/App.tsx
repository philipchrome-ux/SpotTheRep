import React, { useState } from "react";
import { ShieldCheck, Search, Globe, Bookmark, Wrench, KeyRound, Award, ExternalLink, QrCode, CheckCircle2, Trash2, Crown, Download, X } from "lucide-react";
import QRCode from "qrcode";
import { ScannerTab } from "./components/ScannerTab";
import { ForensicReportCard } from "./components/ForensicReportCard";
import { ForensicResult } from "./lib/gemini";

type ActiveTab = "scanner" | "sites" | "vault" | "studio";

const VERIFIED_MARKETPLACES = [
  { name: "eBay UK Authenticity Guarantee", category: "Sneakers, Watches, Handbags, Jewellery", protection: "Free physical inspection by independent authenticators + eBay Money Back Guarantee", url: "https://ebay.co.uk" },
  { name: "Vinted Item Verification", category: "Designer Streetwear, Bags & Footwear", protection: "Optional £10 hub authentication check before funds release to seller", url: "https://vinted.co.uk" },
  { name: "Vestiaire Collective", category: "Designer Apparel & Luxury Bags", protection: "Physical quality & authenticity control hub available before dispatch", url: "https://vestiairecollective.com" },
  { name: "StockX UK", category: "Sneakers, Streetwear, Collectibles", protection: "Multi-stage deadstock & authenticity verification prior to payout", url: "https://stockx.com" },
  { name: "Chrono24 UK", category: "Luxury Watches", protection: "Escrow payment protection + Certified Authenticity option", url: "https://chrono24.co.uk" },
];

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("scanner");
  const [scansRemaining, setScansRemaining] = useState<number>(3);
  const [isPro, setIsPro] = useState<boolean>(false);
  const [showProModal, setShowProModal] = useState<boolean>(false);

  const [vaultItems, setVaultItems] = useState<ForensicResult[]>(() => {
    try {
      const saved = localStorage.getItem("spottherep_vault");
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [selectedVaultReport, setSelectedVaultReport] = useState<ForensicResult | null>(null);

  const [studioItemName, setStudioItemName] = useState("");
  const [studioCaseId, setStudioCaseId] = useState("");
  const [studioQrUrl, setStudioQrUrl] = useState("");

  const hasApiKey = Boolean(import.meta.env.VITE_GEMINI_API_KEY);

  const handleDecrementScan = () => {
    if (!isPro) setScansRemaining((prev) => Math.max(0, prev - 1));
  };

  const handleDeleteVaultItem = (caseId?: string) => {
    if (!caseId) return;
    const updated = vaultItems.filter((item) => item.caseId !== caseId);
    setVaultItems(updated);
    localStorage.setItem("spottherep_vault", JSON.stringify(updated));
  };

  const handleGenerateSellerSeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studioItemName.trim()) return;
    const newCaseId = `STR-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const qrDataUrl = await QRCode.toDataURL(`https://spottherep.app{newCaseId}`, { width: 260, margin: 2 });
    setStudioCaseId(newCaseId);
    setStudioQrUrl(qrDataUrl);
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-950 flex flex-col pb-24">
      <header className="sticky top-0 z-30 bg-white border-b-2 border-slate-950 px-4 py-3">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
          <button type="button" onClick={() => { setActiveTab("scanner"); setSelectedVaultReport(null); }} className="flex items-center gap-2 text-left cursor-pointer">
            <div className="w-8 h-8 rounded-lg bg-blue-700 border-2 border-slate-950 text-white flex items-center justify-center shadow-[2px_2px_0px_#0f172a]">
              <ShieldCheck className="w-5 h-5 stroke-[2.5]" />
            </div>
            <span className="text-lg font-black tracking-tight text-slate-950">SpotThe<span className="text-blue-700">Rep</span></span>
          </button>

          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => setShowProModal(true)} className="px-2.5 py-1.5 rounded-full bg-slate-950 text-white text-[10px] font-black tracking-wide flex items-center gap-1 cursor-pointer">
              {isPro ? <><Crown className="w-3 h-3 text-amber-300" /> PRO UNLIMITED</> : `${scansRemaining}/3 FREE SCANS`}
            </button>
            <button type="button" onClick={() => setShowProModal(true)} className="px-2.5 py-1.5 rounded-xl bg-amber-300 hover:bg-amber-400 text-slate-950 border-2 border-slate-950 text-[11px] font-black flex items-center gap-1 cursor-pointer">
              <Crown className="w-3.5 h-3.5" /> Pro
            </button>
            <div title={hasApiKey ? "Gemini AI Connected" : "Missing VITE_GEMINI_API_KEY"} className={`p-1.5 rounded-xl border-2 border-slate-950 ${hasApiKey ? "bg-emerald-100 text-emerald-950" : "bg-amber-100 text-amber-950"}`}>
              <KeyRound className="w-4 h-4 stroke-[2.5]" />
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 pt-5 space-y-5">
        {activeTab === "scanner" && (
          <>
            <div className="text-center space-y-1 pb-1">
              <h1 className="text-2xl font-black tracking-tight text-slate-950">SpotThe<span className="text-blue-700">Rep</span></h1>
              <p className="text-xs font-bold text-slate-800 max-w-md mx-auto">Search eBay UK, spot the rep before you bid — AI-powered forensic authenticity report cards on every listing.</p>
            </div>
            <ScannerTab scansRemaining={isPro ? 99 : scansRemaining} onDecrementScan={handleDecrementScan} />
          </>
        )}

        {activeTab === "sites" && (
          <section className="space-y-4">
            <div className="bg-white border-2 border-slate-950 rounded-2xl p-5 shadow-[4px_4px_0px_#0f172a]">
              <h2 className="text-base font-black uppercase tracking-wider text-slate-950">VERIFIED UK MARKETPLACES & PROTECTION</h2>
              <p className="text-xs font-bold text-slate-800 mt-1">Always pay via goods & services or credit card (UK Section 75 covers £100–£30,000).</p>
            </div>
            <div className="space-y-3">
              {VERIFIED_MARKETPLACES.map((site) => (
                <div key={site.name} className="bg-white border-2 border-slate-950 rounded-2xl p-4 shadow-[3px_3px_0px_#0f172a] space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-black text-slate-950">{site.name}</h3>
                      <p className="text-[11px] font-extrabold text-blue-700">{site.category}</p>
                    </div>
                    <a href={site.url} target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 rounded-xl bg-slate-950 text-white text-xs font-black flex items-center gap-1 shrink-0">Visit <ExternalLink className="w-3 h-3" /></a>
                  </div>
                  <p className="text-xs font-bold text-slate-800">{site.protection}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {activeTab === "vault" && (
          <section className="space-y-4">
            {selectedVaultReport ? (
              <div className="space-y-3">
                <button type="button" onClick={() => setSelectedVaultReport(null)} className="px-4 py-2 rounded-xl bg-white border-2 border-slate-950 text-xs font-black text-slate-950 cursor-pointer">← Back to My Vault</button>
                <ForensicReportCard report={selectedVaultReport} uploadedImages={[]} onReset={() => setSelectedVaultReport(null)} />
              </div>
            ) : (
              <>
                <div className="bg-white border-2 border-slate-950 rounded-2xl p-5 shadow-[4px_4px_0px_#0f172a] flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-black uppercase tracking-wider text-slate-950">MY VAULT & CERTIFICATES</h2>
                    <p className="text-xs font-bold text-slate-800 mt-0.5">Tap any saved scan to reopen its full forensic report.</p>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-slate-950 text-white text-xs font-black">{vaultItems.length} SAVED</span>
                </div>
                {vaultItems.length === 0 ? (
                  <div className="bg-white border-2 border-slate-950 rounded-2xl p-8 text-center space-y-3">
                    <p className="text-sm font-black text-slate-950">No saved scans in your vault yet</p>
                    <button type="button" onClick={() => setActiveTab("scanner")} className="px-5 py-2.5 rounded-xl bg-blue-700 text-white text-xs font-black border-2 border-slate-950 cursor-pointer">Start New Scan</button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {vaultItems.map((item, idx) => (
                      <div key={item.caseId || idx} className="bg-white border-2 border-slate-950 rounded-2xl p-4 flex items-center justify-between gap-3">
                        <button type="button" onClick={() => setSelectedVaultReport(item)} className="text-left flex-1 cursor-pointer">
                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-slate-950 text-white">{item.verdict} • {item.confidenceScore}%</span>
                          <h3 className="text-sm font-black text-slate-950 mt-1">{item.identifiedItemName}</h3>
                          <p className="text-xs font-bold text-blue-700">Case #{item.caseId} — Tap to view report</p>
                        </button>
