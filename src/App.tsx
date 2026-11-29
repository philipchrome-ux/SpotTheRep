import React, { useState } from "react";
import { Shield, ScanLine, Globe, Bookmark, Wrench, User, KeyRound } from "lucide-react";
import { ScannerTab } from "./components/ScannerTab";
import { EbaySearchPanel } from "./components/EbaySearchPanel";

type TabId = "scan" | "sites" | "vault" | "studio";

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>("scan");
  const [scansRemaining, setScansRemaining] = useState<number>(3);
  const [ebayAutoQuery, setEbayAutoQuery] = useState<string>("");
  const [listedPrice, setListedPrice] = useState<number | undefined>(undefined);

  return (
    <div className="min-h-screen bg-slate-100 text-slate-950 flex flex-col font-sans antialiased">
      {/* High-Contrast Top Header */}
      <header className="sticky top-0 z-30 bg-white border-b-2 border-slate-950 px-4 py-3 shadow-sm">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
          {/* Brand Logo */}
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-950 text-white flex items-center justify-center shadow-[2px_2px_0px_#1d4ed8]">
              <Shield className="w-5 h-5 stroke-[2.5]" />
            </div>
            <span className="text-xl font-black tracking-tight text-slate-950">
              SpotThe<span className="text-blue-700">Rep</span>
            </span>
          </div>

          {/* Scans Counter & Account Controls */}
          <div className="flex items-center gap-2">
            <div className="px-3 py-1.5 rounded-full bg-slate-950 text-white text-xs font-extrabold tracking-wide border border-slate-800">
              {scansRemaining}/3 FREE SCANS LEFT
            </div>
            <button
              type="button"
              aria-label="Account Profile"
              className="p-2 rounded-xl border-2 border-slate-950 bg-white text-slate-950 hover:bg-slate-950 hover:text-white transition-colors cursor-pointer"
            >
              <User className="w-4 h-4 stroke-[2.5]" />
            </button>
            <button
              type="button"
              aria-label="API Keys"
              className="p-2 rounded-xl border-2 border-slate-950 bg-white text-slate-950 hover:bg-slate-950 hover:text-white transition-colors cursor-pointer"
            >
              <KeyRound className="w-4 h-4 stroke-[2.5]" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 pt-5 pb-28 space-y-6">
        {activeTab === "scan" && (
          <>
            <ScannerTab
              scansRemaining={scansRemaining}
              onDecrementScan={() => setScansRemaining((prev) => Math.max(0, prev - 1))}
              onItemIdentified={(itemName, askingPrice) => {
                setEbayAutoQuery(itemName);
                setListedPrice(askingPrice);
              }}
            />
            <EbaySearchPanel
              initialQuery={ebayAutoQuery}
              askingPrice={listedPrice}
            />
          </>
        )}

        {activeTab === "sites" && (
          <div className="space-y-4">
            <EbaySearchPanel
              initialQuery={ebayAutoQuery}
              askingPrice={listedPrice}
            />
          </div>
        )}

        {activeTab === "vault" && (
          <section className="bg-white border-2 border-slate-950 rounded-2xl p-6 shadow-[4px_4px_0px_#0f172a]">
            <h2 className="text-lg font-black uppercase text-slate-950">My Forensic Vault</h2>
            <p className="text-sm font-semibold text-slate-800 mt-1">
              Saved authenticity checks, verdicts, and UK market price snapshots appear here.
            </p>
          </section>
        )}

        {activeTab === "studio" && (
          <section className="bg-white border-2 border-slate-950 rounded-2xl p-6 shadow-[4px_4px_0px_#0f172a]">
            <h2 className="text-lg font-black uppercase text-slate-950">Seller Verification Studio</h2>
            <p className="text-sm font-semibold text-slate-800 mt-1">
              Generate tamper-evident buyer proof cards and live eBay UK pricing certificates.
            </p>
          </section>
        )}
      </main>

      {/* High-Contrast Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-white border-t-2 border-slate-950 px-2 py-2">
        <div className="max-w-3xl mx-auto grid grid-cols-4 gap-1">
          {[
            { id: "scan", label: "Search & Check", icon: ScanLine },
            { id: "sites", label: "eBay UK Live", icon: Globe },
            { id: "vault", label: "My Vault", icon: Bookmark },
            { id: "studio", label: "Seller Studio", icon: Wrench },
          ].map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id as TabId)}
                className={`flex flex-col items-center justify-center py-2 px-1 rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                  active
                    ? "bg-slate-950 text-white"
                    : "bg-white text-slate-900 hover:bg-slate-200"
                }`}
              >
                <Icon className="w-5 h-5 mb-1 stroke-[2.25]" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
