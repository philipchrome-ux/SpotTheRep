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
  RefreshCw,
  ShoppingBag,
  Layers,
  Target,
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
    url: "https://ebay.co.uk",
  },
  {
    name: "Vestiaire Collective",
    category: "Designer Clothing & Luxury Bags",
    protection:
      "Physical quality & authenticity control hub available before dispatch",
    url: "https://vestiairecollective.com",
  },
  {
    name: "StockX",
    category: "Sneakers, Streetwear, Collectibles",
    protection:
      "Multi-stage deadstock & authenticity verification prior to payout",
    url: "https://stockx.com",
  },
  {
    name: "Chrono24",
    category: "Luxury Watches",
    protection:
      "Escrow payment protection + Certified Authenticity option",
    url: "https://chrono24.com",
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

  const [ebayConnected, setEbayConnected] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem("spottherep_ebay_token"));
    } catch {
      return false;
    }
  });

  const hasApiKey = Boolean(
    import.meta.env.VITE_GEMINI_API_KEY || import.meta.env.VITE_GOOGLE_API_KEY
  );

  useEffect(() => {
    try {
      const saved = localStorage.getItem("spottherep_vault");
      if (saved) setVaultItems(JSON.parse(saved));
      setEbayConnected(Boolean(localStorage.getItem("spottherep_ebay_token")));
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
    const verifyUrl = `https://spottherep.app{newCaseId}`;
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
    <div className="min-h-screen bg-[#f1f5f9] text-[#090d16] flex flex-col pb-24 overflow-x-hidden">
      {/* Widescreen Top Header Bar */}
      <header className="sticky top-0 z-30 bg-[#ffffff]/95 backdrop-blur border-b-2 border-[#090d16] px-4 sm:px-6 lg:px-8 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          {/* Brand Logo */}
          <button
            type="button"
            onClick={() => {
              setSelectedVaultReport(null);
              setActiveTab("scanner");
            }}
            className="flex items-center gap-3 text-left cursor-pointer shrink-0 group"
          >
            <div className="w-10 h-10 rounded-xl bg-[#1d4ed8] border-2 border-[#090d16] text-[#ffffff] flex items-center justify-center shadow-[2px_2px_0px_#090d16] group-hover:translate-x-0.5 transition-transform">
              <svg
                viewBox="0 0 24 24"
                className="w-6 h-6 fill-none stroke-current"
                strokeWidth="2.4"
              >
                <path d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3z" />
                <path d="M9 12l2 2 4-4" />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl font-black tracking-tight text-[#090d16]">
                  SpotThe<span className="text-[#1d4ed8]">Rep</span>
                </span>
                <span className="hidden md:inline-block px-2 py-0.5 rounded bg-[#090d16] text-[#ffffff] text-[10px] font-black uppercase tracking-wider">
                  eBay Buyer Guard
                </span>
              </div>
              <p className="text-[11px] font-bold text-[#090d16]/75 hidden sm:block">
                AI Clothing &amp; Luxury Authentication + 2-Way eBay Sync
              </p>
            </div>
          </button>

          {/* Desktop Navigation Pills */}
          <nav className="hidden lg:flex items-center gap-2">
            {[
              { id: "scanner", label: "Authenticate & Shop eBay", icon: Search },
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
                  className="px-4 py-2 rounded-xl border-2 border-[#090d16] text-xs font-black flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <Icon className="w-4 h-4 stroke-[2.5]" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Status Badges */}
          <div className="flex items-center gap-2">
            <span
              className={`px-3 py-1.5 rounded-full border-2 border-[#090d16] text-[11px] font-black flex items-center gap-1.5 ${
                ebayConnected
                  ? "bg-emerald-100 text-[#090d16]"
                  : "bg-[#f1f5f9] text-[#090d16]"
              }`}
            >
              <Link2 className="w-3.5 h-3.5 text-[#1d4ed8]" />
              <span>{ebayConnected ? "eBay Synced" : "eBay Guest Mode"}</span>
            </span>

            <span className="px-3 py-1.5 rounded-full bg-[#090d16] text-[#ffffff] text-[11px] font-black tracking-wide whitespace-nowrap">
              {scansRemaining}/3 FREE SCANS
            </span>

            <div
              title={
                hasApiKey
                  ? "Gemini Forensic Engine Connected"
                  : "Check VITE_GEMINI_API_KEY"
              }
              className={`p-2 rounded-xl border-2 border-[#090d16] ${
                hasApiKey
                  ? "bg-emerald-100 text-[#090d16]"
                  : "bg-amber-100 text-[#090d16]"
              }`}
            >
              <KeyRound className="w-4 h-4 stroke-[2.5]" />
            </div>
          </div>
        </div>
      </header>

      {/* Full-Width Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {activeTab === "scanner" && (
          <>
            {/* Purpose-Built Buyer Authentication Hero */}
            <section className="bg-[#ffffff] border-2 border-[#090d16] rounded-2xl p-5 sm:p-6 shadow-[4px_4px_0px_#090d16]">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                <div className="lg:col-span-7 space-y-2.5">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-100 border border-[#090d16] text-[#1d4ed8] text-[11px] font-black uppercase tracking-wider">
                    <Sparkles className="w-3.5 h-3.5" /> Forensic Authentication Command Center for eBay Buyers
                  </div>
                  <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-[#090d16] leading-tight">
                    Verify Before You Bid on <span className="text-[#1d4ed8]">eBay Clothing &amp; Luxury</span>
                  </h1>
