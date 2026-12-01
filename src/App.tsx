import React, { useState, useEffect } from "react";
import {
  ShieldCheck,
  Search,
  Globe,
  Bookmark,
  Wrench,
  KeyRound,
  Award,
  ExternalLink,
  QrCode,
  CheckCircle2,
  Trash2,
  Download,
  Eye,
  ArrowLeft,
  Sparkles,
  Link2,
  Layers,
  SlidersHorizontal,
  RefreshCw,
} from "lucide-react";
import QRCode from "qrcode";
import { ScannerTab } from "./components/ScannerTab";
import { ForensicReportCard } from "./components/ForensicReportCard";
import { ForensicResult, formatMoney } from "./lib/gemini";

type ActiveTab = "scanner" | "sites" | "vault" | "studio";

const VERIFIED_MARKETPLACES = [
  {
    name: "eBay Authenticity Guarantee (UK / US / DE / AU / CA)",
    category: "Clothing, Sneakers, Watches, Handbags, Jewellery",
    protection:
      "Free physical inspection by independent authenticators + eBay Money Back Guarantee",
    url: "https://www.ebay.co.uk/b/Authenticity-Guarantee/bn_7117595177",
  },
  {
    name: "Vestiaire Collective",
    category: "Designer Apparel & Luxury Bags",
    protection:
      "Physical quality & authenticity control hub available before dispatch",
    url: "https://www.vestiairecollective.com/",
  },
  {
    name: "StockX",
    category: "Sneakers, Streetwear, Collectibles",
    protection:
      "Multi-stage deadstock & authenticity verification prior to payout",
    url: "https://stockx.com/",
  },
  {
    name: "Chrono24",
    category: "Luxury Watches",
    protection:
      "Escrow payment protection + Certified Authenticity option",
    url: "https://www.chrono24.com/",
  },
];

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("scanner");
  const [scansRemaining, setScansRemaining] = useState<number>(3);
  const [ebayConnected, setEbayConnected] = useState<boolean>(() => {
    try {
      return localStorage.getItem("spottherep_ebay_connected") === "true";
    } catch {
      return false;
    }
  });
  const [ebayUsername, setEbayUsername] = useState<string>(() => {
    try {
      return localStorage.getItem("spottherep_ebay_user") || "uk_collector_99";
    } catch {
      return "uk_collector_99";
    }
  });

  const [vaultItems, setVaultItems] = useState<ForensicResult[]>(() => {
    try {
      const saved = localStorage.getItem("spottherep_vault");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [selectedVaultReport, setSelectedVaultReport] =
    useState<ForensicResult | null>(null);

  const [studioItemName, setStudioItemName] = useState("");
  const [studioCaseId, setStudioCaseId] = useState("");
  const [studioQrDataUrl, setStudioQrDataUrl] = useState<string | null>(null);
  const [studioGenerated, setStudioGenerated] = useState(false);

  const hasApiKey = Boolean(
    import.meta.env.VITE_GEMINI_API_KEY || import.meta.env.VITE_GOOGLE_API_KEY
  );

  useEffect(() => {
    try {
      const saved = localStorage.getItem("spottherep_vault");
      if (saved) setVaultItems(JSON.parse(saved));
    } catch {}
  }, [activeTab]);

  const handleDecrementScan = () => {
    setScansRemaining((prev) => Math.max(0, prev - 1));
  };

  const handleToggleEbayConnection = (connected: boolean, username?: string) => {
    setEbayConnected(connected);
    if (username) setEbayUsername(username);
    try {
      localStorage.setItem("spottherep_ebay_connected", String(connected));
      if (username) localStorage.setItem("spottherep_ebay_user", username);
    } catch {}
  };

  const handleDeleteVaultItem = (caseId?: string) => {
    if (!caseId) return;
    const updated = vaultItems.filter((item) => item.caseId !== caseId);
    setVaultItems(updated);
    if (selectedVaultReport?.caseId === caseId) {
      setSelectedVaultReport(null);
    }
    localStorage.setItem("spottherep_vault", JSON.stringify(updated));
  };

  const handleGenerateSellerSeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studioItemName.trim()) return;
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    const newCaseId = `STR-2026-${randomNum}`;
    const verifyUrl = `https://spottherep.app/verify/${newCaseId}`;
    try {
      const qrUrl = await QRCode.toDataURL(verifyUrl, {
        width: 320,
        margin: 2,
        color: {
          dark: "#0f172a",
          light: "#ffffff",
        },
      });
      setStudioQrDataUrl(qrUrl);
    } catch {
      setStudioQrDataUrl(null);
    }
    setStudioCaseId(newCaseId);
    setStudioGenerated(true);
  };

  const handleDownloadQrPng = () => {
    if (!studioQrDataUrl) return;
    const a = document.createElement("a");
    a.href = studioQrDataUrl;
    a.download = `${studioCaseId}-Seller-QR-Certificate.png`;
    a.click();
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-950 flex flex-col pb-24 overflow-x-hidden">
      {/* Widescreen Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b-2 border-slate-950 px-4 sm:px-6 lg:px-8 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => {
                setSelectedVaultReport(null);
                setActiveTab("scanner");
              }}
              className="flex items-center gap-2.5 text-left cursor-pointer shrink-0"
            >
              <div className="w-10 h-10 rounded-xl bg-blue-700 border-2 border-slate-950 text-white flex items-center justify-center shadow-[2px_2px_0px_#0f172a]">
                <ShieldCheck className="w-6 h-6 stroke-[2.5]" />
              </div>
              <div>
                <span className="text-xl font-black tracking-tight text-slate-950 block leading-none">
                  SpotThe<span className="text-blue-700">Rep</span>
                </span>
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-700">
                  eBay Forensic Authenticator
                </span>
              </div>
            </button>

            {/* Desktop Primary Navigation Tabs */}
            <nav className="hidden md:flex items-center gap-1.5 ml-4">
              {[
                { id: "scanner", label: "Authenticate & Browse eBay", icon: Search },
                { id: "vault", label: `My Vault (${vaultItems.length})`, icon: Bookmark },
                { id: "sites", label: "Verified Marketplaces", icon: Globe },
                { id: "studio", label: "Seller QR Studio", icon: Wrench },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setSelectedVaultReport(null);
                      setActiveTab(tab.id as ActiveTab);
                    }}
                    style={{
                      backgroundColor: active ? "#1d4ed8" : "#ffffff",
                      color: active ? "#ffffff" : "#090d16",
                    }}
                    className={`px-3.5 py-2 rounded-xl flex items-center gap-2 text-xs font-black transition-all cursor-pointer border-2 ${
                      active
                        ? "border-slate-950 shadow-[2px_2px_0px_#0f172a]"
                        : "border-transparent hover:border-slate-950 hover:bg-slate-100"
                    }`}
                  >
                    <Icon className="w-4 h-4 stroke-[2.5]" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={() => handleToggleEbayConnection(!ebayConnected)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 border-slate-950 text-xs font-black cursor-pointer ${
                ebayConnected
                  ? "bg-emerald-100 text-slate-950"
                  : "bg-white text-slate-950 hover:bg-slate-100"
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${ebayConnected ? "text-emerald-800" : "text-blue-700"}`} />
              <span>{ebayConnected ? `eBay Synced: @${ebayUsername}` : "Connect eBay Account"}</span>
            </button>

            <span className="px-3 py-1.5 rounded-xl bg-slate-950 text-white text-[11px] font-black tracking-wide whitespace-nowrap">
              {scansRemaining}/3 FREE SCANS
            </span>

            <div
              title={
                hasApiKey
                  ? "Gemini AI Forensic Key Active"
                  : "Check VITE_GEMINI_API_KEY"
              }
              className={`p-2 rounded-xl border-2 border-slate-950 ${
                hasApiKey
                  ? "bg-emerald-100 text-emerald-950"
                  : "bg-amber-100 text-amber-950"
              }`}
            >
              <KeyRound className="w-4 h-4 stroke-[2.5]" />
            </div>
          </div>
        </div>
      </header>

      {/* Widescreen Main Canvas */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {activeTab === "scanner" && (
          <>
            {/* Purpose-Built Buyer Authentication Command Banner */}
            <section className="bg-white border-2 border-slate-950 rounded-2xl p-5 sm:p-6 shadow-[4px_4px_0px_#0f172a]">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                <div className="lg:col-span-7 space-y-2.5">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border-2 border-slate-950 text-blue-800 text-[11px] font-black uppercase tracking-wider">
                    <Sparkles className="w-3.5 h-3.5" /> AI Counterfeit Detection &amp; 2-Way eBay Buyer Suite
                  </div>
                  <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-slate-950 leading-tight">
                    Verify Before You Bid on <span className="text-blue-700">eBay Clothing &amp; Luxury</span>
                  </h1>
                  <p className="text-sm font-bold text-slate-800 leading-relaxed max-w-2xl">
                    Built for serious eBay buyers: inspect a single listing URL or 20 photos, batch-audit multiple watchlist items at once, hunt verified clothing deals filtered by your minimum 0–1000 Authenticity Score, and place bids or offers directly through your synced eBay account.
                  </p>
                </div>

                {/* 3 Core Buyer Workflows Quick-Summary */}
                <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-2.5">
                  <div className="p-3 rounded-xl bg-slate-100 border-2 border-slate-950 flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-blue-700 text-white shrink-0">
                      <Link2 className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-black uppercase text-slate-950">1. Single Listing Check</p>
                      <p className="text-[11px] font-bold text-slate-700">Paste any eBay URL or upload up to 20 macro photos for instant stitching, tag &amp; price forensics.</p>
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-100 border-2 border-slate-950 flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-blue-700 text-white shrink-0">
                      <Layers className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-black uppercase text-slate-950">2. Multi-Item Batch Audit</p>
                      <p className="text-[11px] font-bold text-slate-700">Tick multiple search results or synced watchlist items to compare authenticity scores side by side.</p>
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-100 border-2 border-slate-950 flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-blue-700 text-white shrink-0">
                      <SlidersHorizontal className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-black uppercase text-slate-950">3. AI Deal &amp; Score Hunter</p>
                      <p className="text-[11px] font-bold text-slate-700">Filter all eBay clothing departments by size, condition, budget &amp; minimum authenticity score, then bid or make offers.</p>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <ScannerTab
              scansRemaining={scansRemaining}
              onDecrementScan={handleDecrementScan}
              ebayConnected={ebayConnected}
              ebayUsername={ebayUsername}
              onToggleEbayConnection={handleToggleEbayConnection}
            />
          </>
        )}

        {activeTab === "sites" && (
          <section className="space-y-4">
            <div className="bg-white border-2 border-slate-950 rounded-2xl p-5 shadow-[4px_4px_0px_#0f172a]">
              <h2 className="text-base font-black uppercase tracking-wider text-slate-950">
                GLOBAL VERIFIED MARKETPLACES
              </h2>
              <p className="text-xs font-bold text-slate-800 mt-1">
                Trusted international platforms offering physical authentication and buyer escrow protection.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {VERIFIED_MARKETPLACES.map((site) => (
                <div
                  key={site.name}
                  className="bg-white border-2 border-slate-950 rounded-2xl p-5 shadow-[3px_3px_0px_#0f172a] space-y-2.5 flex flex-col justify-between"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-black text-slate-950">
                        {site.name}
                      </h3>
                      <p className="text-xs font-extrabold text-blue-700">
                        {site.category}
                      </p>
                    </div>
                    <a
                      href={site.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ backgroundColor: "#1d4ed8", color: "#ffffff" }}
                      className="px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1 shrink-0 border-2 border-slate-950"
                    >
                      Visit <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                  <p className="text-xs font-bold text-slate-800">
                    {site.protection}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {activeTab === "vault" && (
          <section className="space-y-4 max-w-4xl mx-auto">
            {selectedVaultReport ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between bg-white border-2 border-slate-950 rounded-2xl px-4 py-3 shadow-[3px_3px_0px_#0f172a]">
                  <button
                    type="button"
                    onClick={() => setSelectedVaultReport(null)}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-950 text-xs font-black flex items-center gap-1.5 border-2 border-slate-950 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Back to Vault
                  </button>
                  <span className="text-xs font-black text-slate-950">
                    Case #{selectedVaultReport.caseId}
                  </span>
                </div>
                <ForensicReportCard
                  report={selectedVaultReport}
                  currencyCode={selectedVaultReport.currency}
                  onReset={() => {
                    setSelectedVaultReport(null);
                    setActiveTab("scanner");
                  }}
                />
              </div>
            ) : (
              <>
                <div className="bg-white border-2 border-slate-950 rounded-2xl p-5 shadow-[4px_4px_0px_#0f172a] flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-black uppercase tracking-wider text-slate-950">
                      MY VAULT &amp; CERTIFICATES
                    </h2>
                    <p className="text-xs font-bold text-slate-800 mt-0.5">
                      Tap any saved scan to reopen its full forensic report or export dispute evidence.
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-slate-950 text-white text-xs font-black">
                    {vaultItems.length} SAVED
                  </span>
                </div>

                {vaultItems.length === 0 ? (
                  <div className="bg-white border-2 border-slate-950 rounded-2xl p-8 text-center space-y-3 shadow-[3px_3px_0px_#0f172a]">
                    <p className="text-sm font-black text-slate-950">
                      No saved scans in your vault yet
                    </p>
                    <p className="text-xs font-bold text-slate-700">
                      Run an AI authenticity scan or Batch Audit to save reports and case seals here.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab("scanner")}
                      style={{ backgroundColor: "#1d4ed8", color: "#ffffff" }}
                      className="px-5 py-2.5 rounded-xl text-xs font-black border-2 border-slate-950 cursor-pointer"
                    >
                      Start New Upload &amp; Scan
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {vaultItems.map((item, idx) => {
                      const isRep = item.verdict === "REPLICA";
                      const isAuth = item.verdict === "AUTHENTIC";
                      const itemCurrency = item.currency || "GBP";
                      const fmvAmount =
                        typeof item.fairMarketValueLocal === "number"
                          ? item.fairMarketValueLocal
                          : item.fairMarketValueGBP;
                      const formattedFmv = formatMoney(fmvAmount, itemCurrency);

                      return (
                        <div
                          key={item.caseId || idx}
                          className="bg-white border-2 border-slate-950 rounded-2xl p-4 shadow-[3px_3px_0px_#0f172a] flex items-center justify-between gap-3"
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedVaultReport(item)}
                            className="flex-1 text-left cursor-pointer min-w-0"
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`text-[10px] font-black uppercase px-2 py-0.5 rounded border border-slate-950 ${
                                  isRep
                                    ? "bg-rose-200 text-slate-950"
                                    : isAuth
                                    ? "bg-emerald-200 text-slate-950"
                                    : "bg-amber-200 text-slate-950"
                                }`}
                              >
                                {item.verdict} • {item.confidenceScore}%
                              </span>
                              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-blue-100 border border-slate-950 text-slate-950">
                                Index {item.authenticityScore}/1000
                              </span>
                              {formattedFmv && (
                                <span className="text-[10px] font-black px-2 py-0.5 rounded bg-slate-100 border border-slate-950 text-slate-950">
                                  FMV {formattedFmv}
                                </span>
                              )}
                            </div>
                            <h3 className="text-sm font-black text-slate-950 mt-1.5 truncate">
                              {item.identifiedItemName}
                            </h3>
                            <p className="text-xs font-bold text-slate-700">
                              Case #{item.caseId} • {itemCurrency}
                            </p>
                          </button>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setSelectedVaultReport(item)}
                              aria-label="Open report"
                              style={{ backgroundColor: "#1d4ed8", color: "#ffffff" }}
                              className="p-2 rounded-xl border-2 border-slate-950 cursor-pointer"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteVaultItem(item.caseId)}
                              aria-label="Remove from vault"
                              className="p-2 rounded-xl bg-white border-2 border-slate-950 text-red-700 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {activeTab === "studio" && (
          <section className="max-w-2xl mx-auto bg-white border-2 border-slate-950 rounded-2xl p-6 shadow-[4px_4px_0px_#0f172a] space-y-4">
            <div className="flex items-center gap-2">
              <QrCode className="w-5 h-5 text-blue-700 stroke-[2.5]" />
              <h2 className="text-base font-black uppercase tracking-wider text-slate-950">
                SELLER STUDIO — QR VERIFICATION SEAL
              </h2>
            </div>
            <p className="text-xs font-bold text-slate-800">
              Selling an authentic item? Generate a scannable SpotTheRep QR certificate PNG to attach as the final photo of your eBay, Vinted, or Grailed listing.
            </p>

            <form onSubmit={handleGenerateSellerSeal} className="space-y-3">
              <input
                type="text"
                value={studioItemName}
                onChange={(e) => setStudioItemName(e.target.value)}
                placeholder="Enter exact item title (e.g. Burberry Trench Coat UK 10 / Stone Island Overshirt L)"
                className="w-full px-4 py-3 rounded-xl bg-white text-slate-950 placeholder-slate-500 font-bold text-sm border-2 border-slate-950"
              />
              <button
                type="submit"
                style={{ backgroundColor: "#1d4ed8", color: "#ffffff" }}
                className="w-full py-3.5 rounded-xl font-black text-xs uppercase tracking-wider border-2 border-slate-950 shadow-[2px_2px_0px_#0f172a] cursor-pointer"
              >
                Generate Scannable Seller QR Certificate
              </button>
            </form>

            {studioGenerated && (
              <div className="p-5 rounded-2xl bg-emerald-50 border-2 border-slate-950 text-center space-y-3">
                <CheckCircle2 className="w-8 h-8 text-emerald-800 mx-auto stroke-[2.5]" />
                <p className="text-xs font-black uppercase tracking-widest text-emerald-950">
                  OFFICIAL SELLER VERIFICATION SEAL
                </p>
                <p className="text-base font-black text-slate-950">
                  {studioItemName}
                </p>
                {studioQrDataUrl && (
                  <img
                    src={studioQrDataUrl}
                    alt={`QR Verification Code for ${studioCaseId}`}
                    className="w-40 h-40 mx-auto rounded-xl border-2 border-slate-950 bg-white p-2"
                  />
                )}
                <p className="text-sm font-black text-blue-700">
                  Case #{studioCaseId}
                </p>
                <p className="text-[11px] font-bold text-slate-800">
                  Verify at spottherep.app/verify/{studioCaseId}
                </p>
                {studioQrDataUrl && (
                  <button
                    type="button"
                    onClick={handleDownloadQrPng}
                    style={{ backgroundColor: "#1d4ed8", color: "#ffffff" }}
                    className="w-full py-3 rounded-xl text-xs font-black flex items-center justify-center gap-2 border-2 border-slate-950 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Download QR Certificate (PNG)
                  </button>
                )}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t-2 border-slate-950 px-2 py-2">
        <div className="max-w-2xl mx-auto grid grid-cols-4 gap-1">
          {[
            { id: "scanner", label: "Search & Check", icon: Search },
            { id: "sites", label: "Other Sites", icon: Globe },
            { id: "vault", label: "My Vault", icon: Bookmark },
            { id: "studio", label: "Seller Studio", icon: Wrench },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setSelectedVaultReport(null);
                  setActiveTab(tab.id as ActiveTab);
                }}
                style={{
                  backgroundColor: active ? "#1d4ed8" : "#ffffff",
                  color: active ? "#ffffff" : "#090d16",
                }}
                className={`py-2 px-1 rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-black transition-colors cursor-pointer ${
                  active ? "border-2 border-slate-950" : "hover:bg-slate-100"
                }`}
              >
                <Icon className="w-4 h-4 stroke-[2.5]" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default App;
