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
} from "lucide-react";
import QRCode from "qrcode";
import { ScannerTab } from "./components/ScannerTab";
import { ForensicReportCard } from "./components/ForensicReportCard";
import { ForensicResult, formatMoney } from "./lib/gemini";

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
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b-2 border-slate-950 px-3 sm:px-4 py-3">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setSelectedVaultReport(null);
              setActiveTab("scanner");
            }}
            className="flex items-center gap-2 text-left cursor-pointer shrink-0"
          >
            <div className="w-8 h-8 rounded-lg bg-blue-700 border-2 border-slate-950 text-white flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 stroke-[2.5]" />
            </div>
            <span className="text-lg font-black tracking-tight text-slate-950">
              SpotThe<span className="text-blue-700">Rep</span>
            </span>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <span className="px-2.5 sm:px-3 py-1.5 rounded-full bg-slate-950 text-white text-[10px] sm:text-[11px] font-black tracking-wide whitespace-nowrap">
              {scansRemaining}/3 FREE SCANS
            </span>

            <button
              type="button"
              onClick={() => {
                setSelectedVaultReport(null);
                setActiveTab("vault");
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-950 border-2 border-slate-950 text-xs font-black cursor-pointer"
            >
              <Award className="w-3.5 h-3.5 text-blue-700" />
              <span className="hidden sm:inline">Vault</span>
              <span>({vaultItems.length})</span>
            </button>

            <div
              title={
                hasApiKey
                  ? "Gemini AI Key Connected"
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

      <main className="flex-1 max-w-2xl w-full mx-auto px-3 sm:px-4 pt-5 space-y-5">
        {activeTab === "scanner" && (
          <>
            <div className="bg-white border-2 border-slate-950 rounded-2xl p-4 sm:p-5 shadow-[4px_4px_0px_#0f172a] text-center space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-[11px] font-black uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5" /> Global Forensic Authentication Engine
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-950">
                SpotThe<span className="text-blue-700">Rep</span>
              </h1>
              <p className="text-xs sm:text-sm font-bold text-slate-800 max-w-md mx-auto">
                Search global eBay marketplaces, batch-audit listings, and upload photos for an AI forensic report before you bid.
              </p>
            </div>

            <ScannerTab
              scansRemaining={scansRemaining}
              onDecrementScan={handleDecrementScan}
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

            <div className="space-y-3">
              {VERIFIED_MARKETPLACES.map((site) => (
                <div
                  key={site.name}
                  className="bg-white border-2 border-slate-950 rounded-2xl p-4 shadow-[3px_3px_0px_#0f172a] space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-black text-slate-950">
                        {site.name}
                      </h3>
                      <p className="text-[11px] font-extrabold text-blue-700">
                        {site.category}
                      </p>
                    </div>
                    <a
                      href={site.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ backgroundColor: "#1d4ed8", color: "#ffffff" }}
                      className="px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1 shrink-0 border-2 border-slate-950"
                    >
                      Visit <ExternalLink className="w-3 h-3" />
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
          <section className="space-y-4">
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
                      Tap any saved scan to reopen its full forensic report.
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
                              Case #{item.caseId} • {itemCurrency} • Tap to view full report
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
          <section className="bg-white border-2 border-slate-950 rounded-2xl p-5 shadow-[4px_4px_0px_#0f172a] space-y-4">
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
                placeholder="Enter exact item title (e.g. Nike Air Jordan 1 Chicago UK 9 / US 10)"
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

      <nav className="fixed bottom-0 inset-x-0 z-30 bg-white border-t-2 border-slate-950 px-2 py-2">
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
