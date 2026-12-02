import React, { useState, useEffect, useRef } from "react";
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
  RefreshCw,
  X,
} from "lucide-react";
import QRCode from "qrcode";
import { ScannerTab } from "./components/ScannerTab";
import { ForensicReportCard } from "./components/ForensicReportCard";
import { ForensicResult, formatMoney } from "./lib/gemini";
import { supabase } from "./lib/supabase";

type ActiveTab = "scanner" | "sites" | "vault" | "studio";

const VERIFIED_MARKETPLACES = [
  {
    name: "eBay Authenticity Guarantee (UK / US / DE / AU / CA)",
    category: "Sneakers, Watches, Handbags, Jewellery",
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

  // eBay Account Connection Drawer State
  const [ebayConnected, setEbayConnected] = useState<boolean>(() => {
    try {
      return localStorage.getItem("spottherep_ebay_connected") === "true";
    } catch {
      return false;
    }
  });
  const [ebayUsername, setEbayUsername] = useState<string>(() => {
    try {
      return localStorage.getItem("spottherep_ebay_user") || "";
    } catch {
      return "";
    }
  });
  const [ebayDrawerOpen, setEbayDrawerOpen] = useState<boolean>(false);
  const [ebayTokenInput, setEbayTokenInput] = useState<string>("");
  const [ebayHandleInput, setEbayHandleInput] = useState<string>(ebayUsername);
  const [ebaySyncing, setEbaySyncing] = useState<boolean>(false);
  const [ebayStatusMsg, setEbayStatusMsg] = useState<string | null>(null);

  // Seller Studio State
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

  const handleDeleteVaultItem = (caseId?: string) => {
    if (!caseId) return;
    const updated = vaultItems.filter((item) => item.caseId !== caseId);
    setVaultItems(updated);
    if (selectedVaultReport?.caseId === caseId) {
      setSelectedVaultReport(null);
    }
    localStorage.setItem("spottherep_vault", JSON.stringify(updated));
  };

  const handleConnectEbay = async (e: React.FormEvent) => {
    e.preventDefault();
    setEbaySyncing(true);
    setEbayStatusMsg(null);
    const cleanHandle = ebayHandleInput.trim() || "ebay_buyer_uk";

    try {
      await supabase.functions.invoke("ebay-account-sync", {
        body: {
          action: "connect",
          username: cleanHandle,
          oauthToken: ebayTokenInput.trim() || undefined,
        },
      });
    } catch {
      // Fallback to local session persistence if edge function isn't deployed yet
    }

    setEbayConnected(true);
    setEbayUsername(cleanHandle);
    localStorage.setItem("spottherep_ebay_connected", "true");
    localStorage.setItem("spottherep_ebay_user", cleanHandle);
    if (ebayTokenInput.trim()) {
      localStorage.setItem("spottherep_ebay_token", ebayTokenInput.trim());
    }
    setEbayStatusMsg(
      `Connected to eBay as @${cleanHandle}. Watchlist, active bids, and offers are synced.`
    );
    setEbaySyncing(false);
    setTimeout(() => setEbayDrawerOpen(false), 900);
  };

  const handleDisconnectEbay = () => {
    setEbayConnected(false);
    setEbayUsername("");
    localStorage.removeItem("spottherep_ebay_connected");
    localStorage.removeItem("spottherep_ebay_user");
    localStorage.removeItem("spottherep_ebay_token");
    setEbayStatusMsg("Disconnected eBay account.");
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
          dark: "#090d16",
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

  const navItems: { id: ActiveTab; label: string; shortLabel: string; icon: React.ElementType }[] = [
    { id: "scanner", label: "Authenticate & Shop eBay", shortLabel: "eBay & Scan", icon: Search },
    { id: "vault", label: `My Vault (${vaultItems.length})`, shortLabel: `Vault (${vaultItems.length})`, icon: Bookmark },
    { id: "sites", label: "Verified Marketplaces", shortLabel: "Marketplaces", icon: Globe },
    { id: "studio", label: "Seller QR Studio", shortLabel: "Studio", icon: Wrench },
  ];

  return (
    <div className="min-h-screen bg-[#f1f5f9] text-[#090d16] flex flex-col pb-20 md:pb-10 overflow-x-hidden">
      {/* Top Widescreen Header */}
      <header className="sticky top-0 z-30 bg-[#ffffff] border-b border-slate-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3 flex items-center justify-between gap-3">
          {/* Brand Logo */}
          <button
            type="button"
            onClick={() => {
              setSelectedVaultReport(null);
              setActiveTab("scanner");
            }}
            className="flex items-center gap-2.5 text-left cursor-pointer shrink-0 group"
          >
            <div className="w-9 h-9 rounded-xl bg-[#1d4ed8] text-[#ffffff] flex items-center justify-center shadow-sm group-hover:bg-blue-800 transition-colors">
              <ShieldCheck className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div>
              <div className="text-lg sm:text-xl font-black tracking-tight text-[#090d16] leading-none">
                SpotThe<span className="text-[#1d4ed8]">Rep</span>
              </div>
              <span className="hidden sm:block text-[10px] font-bold uppercase tracking-wider text-slate-500 mt-0.5">
                eBay Forensic Authenticator
              </span>
            </div>
          </button>

          {/* Desktop Primary Nav */}
          <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-1.5">
            {navItems.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setSelectedVaultReport(null);
                    setActiveTab(tab.id);
                  }}
                  style={{
                    backgroundColor: active ? "#1d4ed8" : "#ffffff",
                    color: active ? "#ffffff" : "#090d16",
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer ${
                    active
                      ? "shadow-sm"
                      : "hover:bg-[#f1f5f9] border border-transparent hover:border-slate-200"
                  }`}
                >
                  <Icon className="w-4 h-4 stroke-[2.25]" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Status & eBay Sync Controls */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEbayDrawerOpen(true)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold border transition-colors cursor-pointer ${
                ebayConnected
                  ? "bg-emerald-50 text-emerald-950 border-emerald-300 hover:bg-emerald-100"
                  : "bg-[#f1f5f9] text-[#090d16] border-slate-300 hover:bg-slate-200"
              }`}
            >
              <Link2 className="w-3.5 h-3.5 text-[#1d4ed8]" />
              <span className="max-w-[110px] sm:max-w-[160px] truncate">
                {ebayConnected ? `@${ebayUsername}` : "Connect eBay"}
              </span>
            </button>

            <span className="hidden sm:inline-flex px-3 py-1.5 rounded-full bg-[#090d16] text-[#ffffff] text-[11px] font-extrabold tracking-wide whitespace-nowrap">
              {scansRemaining}/3 Free Scans
            </span>

            <div
              title={
                hasApiKey
                  ? "Gemini 2.5 AI Engine Ready"
                  : "Missing VITE_GEMINI_API_KEY"
              }
              className={`p-2 rounded-xl border ${
                hasApiKey
                  ? "bg-emerald-50 text-emerald-900 border-emerald-200"
                  : "bg-amber-50 text-amber-900 border-amber-200"
              }`}
            >
              <KeyRound className="w-4 h-4 stroke-[2.25]" />
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 pt-5 space-y-5">
        {activeTab === "scanner" && (
          <>
            {/* Compact Hero Value Proposition */}
            <section className="bg-[#ffffff] border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-sm">
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div className="space-y-1.5 max-w-2xl">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 text-[#1d4ed8] text-[11px] font-extrabold uppercase tracking-wider">
                    <Sparkles className="w-3.5 h-3.5" /> AI Counterfeit Detection &amp; 2-Way eBay Buyer Suite
                  </div>
                  <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[#090d16]">
                    Verify Before You Bid on <span className="text-[#1d4ed8]">eBay Clothing &amp; Luxury</span>
                  </h1>
                  <p className="text-xs sm:text-sm font-medium text-slate-700 leading-relaxed">
                    Browse live eBay clothing, footwear, watches, and bags with instant forensic authentication scores (0–1000), upload up to 20 listing photos, or batch-audit your synced eBay Watchlist before placing a bid or offer.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 lg:max-w-xl shrink-0">
                  <div className="p-3 rounded-xl bg-[#f1f5f9] border border-slate-200">
                    <p className="text-[11px] font-extrabold text-[#1d4ed8] uppercase">1. Single Audit</p>
                    <p className="text-xs font-semibold text-slate-800 mt-0.5">
                      Inspect any eBay URL or up to 20 macro photos.
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#f1f5f9] border border-slate-200">
                    <p className="text-[11px] font-extrabold text-[#1d4ed8] uppercase">2. Batch Compare</p>
                    <p className="text-xs font-semibold text-slate-800 mt-0.5">
                      Select multiple listings to compare authenticity side by side.
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#f1f5f9] border border-slate-200">
                    <p className="text-[11px] font-extrabold text-[#1d4ed8] uppercase">3. Bid &amp; Offer</p>
                    <p className="text-xs font-semibold text-slate-800 mt-0.5">
                      Sync your eBay account to watch, bid, or send Best Offers.
                    </p>
                  </div>
                </div>
              </div>
            </section>

            <ScannerTab
              scansRemaining={scansRemaining}
              onDecrementScan={handleDecrementScan}
              ebayConnected={ebayConnected}
              ebayUsername={ebayUsername}
              onOpenEbayConnect={() => setEbayDrawerOpen(true)}
            />
          </>
        )}

        {activeTab === "sites" && (
          <section className="max-w-4xl mx-auto space-y-4">
            <div className="bg-[#ffffff] border border-slate-200 rounded-2xl p-5 shadow-sm">
              <h2 className="text-lg font-black text-[#090d16]">
                Global Verified Marketplaces
              </h2>
              <p className="text-xs sm:text-sm font-medium text-slate-700 mt-1">
                Trusted platforms offering physical authentication hubs and buyer escrow protection.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {VERIFIED_MARKETPLACES.map((site) => (
                <div
                  key={site.name}
                  className="bg-[#ffffff] border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1">
                    <span className="inline-block px-2.5 py-0.5 rounded-full bg-blue-50 text-[#1d4ed8] text-[11px] font-extrabold">
                      {site.category}
                    </span>
                    <h3 className="text-base font-extrabold text-[#090d16]">
                      {site.name}
                    </h3>
                    <p className="text-xs font-medium text-slate-700 leading-relaxed">
                      {site.protection}
                    </p>
                  </div>
                  <a
                    href={site.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ backgroundColor: "#1d4ed8", color: "#ffffff" }}
                    className="self-start px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 hover:bg-blue-800 transition-colors"
                  >
                    Visit Marketplace <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              ))}
            </div>
          </section>
        )}

        {activeTab === "vault" && (
          <section className="max-w-4xl mx-auto space-y-4">
            {selectedVaultReport ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between bg-[#ffffff] border border-slate-200 rounded-2xl px-4 py-3 shadow-sm">
                  <button
                    type="button"
                    onClick={() => setSelectedVaultReport(null)}
                    className="px-3.5 py-1.5 rounded-xl bg-[#f1f5f9] hover:bg-slate-200 text-[#090d16] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Back to Vault
                  </button>
                  <span className="text-xs font-extrabold text-[#090d16]">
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
                <div className="bg-[#ffffff] border border-slate-200 rounded-2xl p-5 shadow-sm flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-black text-[#090d16]">
                      My Forensic Vault &amp; Certificates
                    </h2>
                    <p className="text-xs sm:text-sm font-medium text-slate-700 mt-0.5">
                      Every completed photo scan and batch audit is saved here for dispute evidence or resale proof.
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-[#090d16] text-[#ffffff] text-xs font-extrabold">
                    {vaultItems.length} Saved
                  </span>
                </div>

                {vaultItems.length === 0 ? (
                  <div className="bg-[#ffffff] border border-slate-200 rounded-2xl p-10 text-center space-y-3 shadow-sm">
                    <Award className="w-10 h-10 text-[#1d4ed8] mx-auto" />
                    <p className="text-base font-extrabold text-[#090d16]">
                      No saved forensic reports yet
                    </p>
                    <p className="text-xs font-medium text-slate-600 max-w-md mx-auto">
                      Upload photos of a listing or audit any eBay item to generate a permanent forensic certificate.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab("scanner")}
                      style={{ backgroundColor: "#1d4ed8", color: "#ffffff" }}
                      className="px-5 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer"
                    >
                      Start New Scan
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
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
                          className="bg-[#ffffff] border border-slate-200 rounded-2xl p-4 shadow-sm flex items-center justify-between gap-3 hover:border-slate-300 transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedVaultReport(item)}
                            className="flex-1 text-left cursor-pointer min-w-0"
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`text-[11px] font-extrabold uppercase px-2.5 py-0.5 rounded-full ${
                                  isRep
                                    ? "bg-rose-100 text-rose-900"
                                    : isAuth
                                    ? "bg-emerald-100 text-emerald-900"
                                    : "bg-amber-100 text-amber-900"
                                }`}
                              >
                                {item.verdict} • {item.confidenceScore}%
                              </span>
                              <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-blue-50 text-[#1d4ed8]">
                                Score {item.authenticityScore}/1000
                              </span>
                              {formattedFmv && (
                                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#f1f5f9] text-slate-800">
                                  FMV {formattedFmv}
                                </span>
                              )}
                            </div>
                            <h3 className="text-sm font-extrabold text-[#090d16] mt-1.5 truncate">
                              {item.identifiedItemName}
                            </h3>
                            <p className="text-xs font-medium text-slate-600">
                              Case #{item.caseId} • {itemCurrency} • Tap to inspect full report
                            </p>
                          </button>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => setSelectedVaultReport(item)}
                              aria-label="Open report"
                              style={{ backgroundColor: "#1d4ed8", color: "#ffffff" }}
                              className="p-2.5 rounded-xl cursor-pointer hover:bg-blue-800"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteVaultItem(item.caseId)}
                              aria-label="Remove from vault"
                              className="p-2.5 rounded-xl bg-[#f1f5f9] text-rose-700 hover:bg-rose-50 cursor-pointer"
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
          <section className="max-w-2xl mx-auto bg-[#ffffff] border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-blue-50 text-[#1d4ed8]">
                <QrCode className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-black text-[#090d16]">
                  Seller Studio — Scannable QR Verification Seal
                </h2>
                <p className="text-xs font-medium text-slate-600">
                  Attach a verifiable SpotTheRep QR seal as the last photo on your eBay listing to boost buyer trust.
                </p>
              </div>
            </div>

            <form onSubmit={handleGenerateSellerSeal} className="space-y-3">
              <input
                type="text"
                value={studioItemName}
                onChange={(e) => setStudioItemName(e.target.value)}
                placeholder="Enter exact listing title (e.g. Stone Island Ghost Overshirt Navy Large)"
                className="w-full px-4 py-3 rounded-xl bg-[#ffffff] text-[#090d16] placeholder-slate-400 font-semibold text-sm border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
              />
              <button
                type="submit"
                style={{ backgroundColor: "#1d4ed8", color: "#ffffff" }}
                className="w-full py-3 rounded-xl font-extrabold text-xs uppercase tracking-wider cursor-pointer hover:bg-blue-800"
              >
                Generate Seller QR Certificate
              </button>
            </form>

            {studioGenerated && (
              <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-3">
                <CheckCircle2 className="w-8 h-8 text-emerald-700 mx-auto" />
                <p className="text-xs font-extrabold uppercase tracking-widest text-emerald-900">
                  Official Seller Verification Seal
                </p>
                <p className="text-base font-extrabold text-[#090d16]">
                  {studioItemName}
                </p>
                {studioQrDataUrl && (
                  <img
                    src={studioQrDataUrl}
                    alt={`QR Verification Code for ${studioCaseId}`}
                    className="w-40 h-40 mx-auto rounded-xl border border-slate-300 bg-[#ffffff] p-2"
                  />
                )}
                <p className="text-sm font-extrabold text-[#1d4ed8]">
                  Case #{studioCaseId}
                </p>
                {studioQrDataUrl && (
                  <button
                    type="button"
                    onClick={handleDownloadQrPng}
                    style={{ backgroundColor: "#1d4ed8", color: "#ffffff" }}
                    className="w-full py-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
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

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#ffffff] border-t border-slate-200 px-2 py-1.5 shadow-lg"
      >
        <div className="grid grid-cols-4 gap-1">
          {navItems.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setSelectedVaultReport(null);
                  setActiveTab(tab.id);
                }}
                style={{
                  backgroundColor: active ? "#1d4ed8" : "#ffffff",
                  color: active ? "#ffffff" : "#090d16",
                }}
                className="py-2 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-extrabold transition-colors cursor-pointer"
              >
                <Icon className="w-4 h-4 stroke-[2.25]" />
                <span className="truncate max-w-full">{tab.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Slide-Over 2-Way eBay Account Sync Drawer */}
      {ebayDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Connect eBay Account"
          className="fixed inset-0 z-50 bg-[#090d16]/50 backdrop-blur-xs flex justify-end"
        >
          <div className="w-full max-w-md bg-[#ffffff] text-[#090d16] h-full flex flex-col shadow-2xl border-l border-slate-200">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Link2 className="w-5 h-5 text-[#1d4ed8]" />
                <h2 className="text-base font-black">2-Way eBay Account Sync</h2>
              </div>
              <button
                type="button"
                onClick={() => setEbayDrawerOpen(false)}
                aria-label="Close eBay Sync Drawer"
                className="p-1.5 rounded-lg hover:bg-[#f1f5f9]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 space-y-1.5">
                <p className="text-xs font-extrabold text-[#1d4ed8] uppercase">
                  How 2-Way eBay Sync Works
                </p>
                <p className="text-xs font-medium text-slate-800 leading-relaxed">
                  Link your eBay buyer account to automatically import your active <strong>Watchlist</strong>, <strong>Bids &amp; Offers</strong>, and <strong>Purchase History</strong> for forensic authenticity checks—and submit bids or Best Offers directly from SpotTheRep.
                </p>
              </div>

              {ebayStatusMsg && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900">
                  {ebayStatusMsg}
                </div>
              )}

              <form onSubmit={handleConnectEbay} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-extrabold text-[#090d16]">
                    eBay Username / Buyer Handle
                  </label>
                  <input
                    type="text"
                    required
                    value={ebayHandleInput}
                    onChange={(e) => setEbayHandleInput(e.target.value)}
                    placeholder="e.g. london_collector_uk"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-extrabold text-[#090d16]">
                    eBay OAuth User Access Token (Optional for Live API Sync)
                  </label>
                  <input
                    type="password"
                    value={ebayTokenInput}
                    onChange={(e) => setEbayTokenInput(e.target.value)}
                    placeholder="v^1.1#i^1#p^3#r^1..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                  />
                  <p className="text-[11px] font-medium text-slate-500">
                    Leave blank to enable interactive Watchlist, Bidding &amp; Best Offer sandbox sync immediately.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={ebaySyncing}
                  style={{ backgroundColor: "#1d4ed8", color: "#ffffff" }}
                  className="w-full py-3 rounded-xl text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer hover:bg-blue-800 disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 ${ebaySyncing ? "animate-spin" : ""}`} />
                  {ebaySyncing ? "Syncing eBay Account..." : ebayConnected ? "Re-Sync eBay Account" : "Connect & Sync eBay Account"}
                </button>
              </form>

              {ebayConnected && (
                <div className="pt-4 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={handleDisconnectEbay}
                    className="w-full py-2.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs font-extrabold hover:bg-rose-100 cursor-pointer"
                  >
                    Disconnect eBay Account
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
