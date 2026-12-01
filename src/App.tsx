import React, { useState } from "react";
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
} from "lucide-react";
import { ScannerTab } from "./components/ScannerTab";
import { ForensicResult } from "./lib/gemini";

type ActiveTab = "scanner" | "sites" | "vault" | "studio";

const VERIFIED_MARKETPLACES = [
  {
    name: "eBay UK Authenticity Guarantee",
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
    name: "StockX UK",
    category: "Sneakers, Streetwear, Collectibles",
    protection:
      "Multi-stage deadstock & authenticity verification prior to payout",
    url: "https://stockx.com/",
  },
  {
    name: "Chrono24 UK",
    category: "Luxury Watches",
    protection:
      "Escrow payment protection + Certified Authenticity option",
    url: "https://www.chrono24.co.uk/",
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
  const [studioItemName, setStudioItemName] = useState("");
  const [studioCaseId, setStudioCaseId] = useState("");
  const [studioGenerated, setStudioGenerated] = useState(false);

  const hasApiKey = Boolean(import.meta.env.VITE_GEMINI_API_KEY);

  const handleDecrementScan = () => {
    setScansRemaining((prev) => Math.max(0, prev - 1));
  };

  const handleDeleteVaultItem = (caseId?: string) => {
    if (!caseId) return;
    const updated = vaultItems.filter((item) => item.caseId !== caseId);
    setVaultItems(updated);
    localStorage.setItem("spottherep_vault", JSON.stringify(updated));
  };

  const handleGenerateSellerSeal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!studioItemName.trim()) return;
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    setStudioCaseId(`STR-2026-${randomNum}`);
    setStudioGenerated(true);
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-950 flex flex-col pb-24">
      <header className="sticky top-0 z-30 bg-white border-b-2 border-slate-950 px-4 py-3">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("scanner")}
            className="flex items-center gap-2 text-left cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg bg-blue-700 border-2 border-slate-950 text-white flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 stroke-[2.5]" />
            </div>
            <span className="text-lg font-black tracking-tight text-slate-950">
              SpotThe<span className="text-blue-700">Rep</span>
            </span>
          </button>

          <div className="flex items-center gap-2">
            <span className="px-3 py-1.5 rounded-full bg-slate-950 text-white text-[11px] font-black tracking-wide">
              {scansRemaining}/3 FREE SCANS LEFT
            </span>

            <button
              type="button"
              onClick={() => setActiveTab("vault")}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-950 border-2 border-slate-950 text-xs font-black cursor-pointer"
            >
              <Award className="w-3.5 h-3.5" />
              Certificates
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

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 pt-5 space-y-5">
        {activeTab === "scanner" && (
          <>
            <div className="text-center space-y-1.5 pb-1">
              <h1 className="text-2xl font-black tracking-tight text-slate-950">
                SpotThe<span className="text-blue-700">Rep</span>
              </h1>
              <p className="text-xs font-bold text-slate-800 max-w-md mx-auto">
                Search eBay UK, spot the rep before you bid — AI-powered forensic authenticity report cards on every listing.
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
                VERIFIED UK MARKETPLACES
              </h2>
              <p className="text-xs font-bold text-slate-800 mt-1">
                Trusted platforms offering physical authentication and buyer escrow protection.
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
                      className="px-3 py-1.5 rounded-xl bg-slate-950 text-white text-xs font-black flex items-center gap-1 shrink-0"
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
            <div className="bg-white border-2 border-slate-950 rounded-2xl p-5 shadow-[4px_4px_0px_#0f172a] flex items-center justify-between">
              <div>
                <h2 className="text-base font-black uppercase tracking-wider text-slate-950">
                  MY VAULT & CERTIFICATES
                </h2>
                <p className="text-xs font-bold text-slate-800 mt-0.5">
                  Saved forensic reports and STR security seals.
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-slate-950 text-white text-xs font-black">
                {vaultItems.length} SAVED
              </span>
            </div>

            {vaultItems.length === 0 ? (
              <div className="bg-white border-2 border-slate-950 rounded-2xl p-8 text-center space-y-3">
                <p className="text-sm font-black text-slate-950">
                  No saved scans in your vault yet
                </p>
                <p className="text-xs font-bold text-slate-700">
                  Run an AI authenticity scan to generate a downloadable report and case seal.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab("scanner")}
                  className="px-5 py-2.5 rounded-xl bg-blue-700 text-white text-xs font-black border-2 border-slate-950 cursor-pointer"
                >
                  Start New Upload & Scan
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {vaultItems.map((item, idx) => (
                  <div
                    key={item.caseId || idx}
                    className="bg-white border-2 border-slate-950 rounded-2xl p-4 flex items-center justify-between gap-3"
                  >
                    <div>
                      <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-slate-950 text-white">
                        {item.verdict} • {item.confidenceScore}%
                      </span>
                      <h3 className="text-sm font-black text-slate-950 mt-1">
                        {item.identifiedItemName}
                      </h3>
                      <p className="text-xs font-bold text-slate-700">
                        Case #{item.caseId}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteVaultItem(item.caseId)}
                      aria-label="Remove from vault"
                      className="p-2 rounded-xl border-2 border-slate-950 text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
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
              Selling an authentic item? Generate a SpotTheRep verification badge to attach as the final photo of your eBay or Vinted listing.
            </p>

            <form onSubmit={handleGenerateSellerSeal} className="space-y-3">
              <input
                type="text"
                value={studioItemName}
                onChange={(e) => setStudioItemName(e.target.value)}
                placeholder="Enter exact item title (e.g. Nike Air Jordan 1 Chicago UK 9)"
                className="w-full px-4 py-3 rounded-xl bg-white text-slate-950 placeholder-slate-600 font-bold text-sm border-2 border-slate-950"
              />
              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-black text-xs uppercase tracking-wider border-2 border-slate-950 cursor-pointer"
              >
                Generate Seller QR Certificate
              </button>
            </form>

            {studioGenerated && (
              <div className="p-5 rounded-2xl bg-emerald-50 border-2 border-slate-950 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-800 mx-auto stroke-[2.5]" />
                <p className="text-xs font-black uppercase tracking-widest text-emerald-950">
                  OFFICIAL SELLER VERIFICATION SEAL
                </p>
                <p className="text-base font-black text-slate-950">
                  {studioItemName}
                </p>
                <p className="text-sm font-black text-blue-700">
                  Case #{studioCaseId}
                </p>
                <p className="text-[11px] font-bold text-slate-800">
                  Verify at spottherep.app/verify/{studioCaseId}
                </p>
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
                onClick={() => setActiveTab(tab.id as ActiveTab)}
                className={`py-2 px-1 rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-black transition-colors cursor-pointer ${
                  active
                    ? "bg-blue-700 text-white border-2 border-slate-950"
                    : "text-slate-950 hover:bg-slate-100"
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
