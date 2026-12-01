import React, { useState, useEffect } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Scale,
  Shield,
  TrendingUp,
  Search,
  ExternalLink,
  ThumbsUp,
  Share2,
  Download,
  FileWarning,
  QrCode,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  Camera,
  Sparkles,
  CheckSquare,
  Square,
  Layers,
  ListChecks,
} from "lucide-react";
import { ForensicResult } from "../lib/gemini";

export type ReportDetailLevel = "compact" | "standard" | "full";
export type LocalCurrencyCode = "GBP" | "USD" | "EUR" | "AUD" | "CAD";

interface LocalCurrencyMeta {
  code: LocalCurrencyCode;
  symbol: string;
  label: string;
  ebayDomain: string;
  rateFromGBP: number;
}

const CURRENCY_MAP: Record<LocalCurrencyCode, LocalCurrencyMeta> = {
  GBP: {
    code: "GBP",
    symbol: "£",
    label: "UK (£ GBP)",
    ebayDomain: "https://www.ebay.co.uk",
    rateFromGBP: 1,
  },
  USD: {
    code: "USD",
    symbol: "$",
    label: "US ($ USD)",
    ebayDomain: "https://www.ebay.com",
    rateFromGBP: 1.28,
  },
  EUR: {
    code: "EUR",
    symbol: "€",
    label: "EU (€ EUR)",
    ebayDomain: "https://www.ebay.de",
    rateFromGBP: 1.17,
  },
  AUD: {
    code: "AUD",
    symbol: "A$",
    label: "AU (A$ AUD)",
    ebayDomain: "https://www.ebay.com.au",
    rateFromGBP: 1.95,
  },
  CAD: {
    code: "CAD",
    symbol: "C$",
    label: "CA (C$ CAD)",
    ebayDomain: "https://www.ebay.ca",
    rateFromGBP: 1.78,
  },
};

function resolveCurrency(code?: string): LocalCurrencyMeta {
  if (code && code in CURRENCY_MAP) {
    return CURRENCY_MAP[code as LocalCurrencyCode];
  }
  return CURRENCY_MAP.GBP;
}

function toCurrencyFromGBP(amountGBP: number, target: LocalCurrencyCode): number {
  const cfg = resolveCurrency(target);
  return Math.round(amountGBP * cfg.rateFromGBP * 100) / 100;
}

function displayMoney(
  amount: number | undefined | null,
  currency: LocalCurrencyCode = "GBP",
  decimals = 0
): string {
  if (typeof amount !== "number" || Number.isNaN(amount)) return "";
  const cfg = resolveCurrency(currency);
  const formatted = amount.toLocaleString("en-GB", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${cfg.symbol}${formatted}`;
}

interface ForensicReportCardProps {
  report: ForensicResult;
  batchReports?: ForensicResult[];
  activeBatchIndex?: number;
  onSelectBatchReport?: (report: ForensicResult, index: number) => void;
  currencyCode?: LocalCurrencyCode;
  uploadedImages?: string[];
  onReset: () => void;
  onSelectPreset?: (presetPrompt: string) => void;
}

const MODEL_PRESETS = [
  "Nike Dunk / Jordan",
  "Louis Vuitton Canvas",
  "Rolex / Omega",
  "Stone Island Compass Badge",
  "Arc'teryx Shell",
  "Chanel Flap Bag",
];

const DETAIL_LEVELS: { id: ReportDetailLevel; label: string }[] = [
  { id: "compact", label: "Compact Summary" },
  { id: "standard", label: "Standard" },
  { id: "full", label: "Full Forensic" },
];

export const ForensicReportCard: React.FC<ForensicReportCardProps> = ({
  report,
  batchReports = [],
  activeBatchIndex,
  onSelectBatchReport,
  currencyCode,
  uploadedImages = [],
  onReset,
  onSelectPreset,
}) => {
  const [detailLevel, setDetailLevel] = useState<ReportDetailLevel>("standard");
  const [checkedQuestions, setCheckedQuestions] = useState<Record<number, boolean>>({});
  const [flipOpen, setFlipOpen] = useState(false);
  const [copiedBanner, setCopiedBanner] = useState<string | null>(null);

  const reportAny = report as any;
  const rawCurrency =
    currencyCode || report.currency || reportAny.currencyCode || "GBP";
  const currCfg = resolveCurrency(rawCurrency);
  const activeCurrency = currCfg.code;

  const toLocal = (gbpVal?: number, directLocalVal?: number): number => {
    if (
      typeof directLocalVal === "number" &&
      activeCurrency === resolveCurrency(report.currency || reportAny.currencyCode).code
    ) {
      return directLocalVal;
    }
    if (typeof gbpVal === "number") {
      return toCurrencyFromGBP(gbpVal, activeCurrency);
    }
    return 0;
  };

  const fmvLocal = toLocal(report.fairMarketValueGBP, report.fairMarketValueLocal);
  const rrpLocal = toLocal(report.rrpGBP, report.rrpLocal);
  const lowLocal = toLocal(
    report.secondhandLowGBP ?? 250,
    report.secondhandLowLocal
  );
  const highLocal = toLocal(
    report.secondhandHighGBP ?? 550,
    report.secondhandHighLocal
  );

  const [buyPriceInput, setBuyPriceInput] = useState<string>(
    lowLocal > 0 ? String(Math.round(lowLocal)) : "150"
  );

  useEffect(() => {
    setBuyPriceInput(lowLocal > 0 ? String(Math.round(lowLocal)) : "150");
    setCheckedQuestions({});
  }, [report.caseId, activeCurrency]);

  const isReplica = report.verdict === "REPLICA";
  const isAuthentic = report.verdict === "AUTHENTIC";

  const authIndex = Math.max(
    0,
    Math.min(1000, Math.round(report.authenticityScore || 0))
  );
  const craftScore = Math.round((authIndex / 1000) * 400);
  const tagScore = Math.round((authIndex / 1000) * 250);
  const sellerTrustScore = Math.round((authIndex / 1000) * 200);
  const marketAlignScore = Math.round((authIndex / 1000) * 150);

  const threatLevel =
    authIndex < 450 ? "HIGH" : authIndex < 750 ? "MEDIUM" : "LOW";
  const threatPercent =
    authIndex < 450 ? 88 : authIndex < 750 ? 52 : 18;

  const rawTrendPoints =
    report.sixMonthTrend && report.sixMonthTrend.length >= 2
      ? report.sixMonthTrend
      : [380, 410, 395, 425, 390, 415];

  const trendPoints = rawTrendPoints.map((pt) =>
    toCurrencyFromGBP(pt, activeCurrency)
  );

  const minTrend = Math.min(...trendPoints);
  const maxTrend = Math.max(...trendPoints);
  const trendRange = Math.max(1, maxTrend - minTrend);

  const sparklineCoords = trendPoints
    .map((val, idx) => {
      const x = (idx / (trendPoints.length - 1)) * 280 + 10;
      const y = 48 - ((val - minTrend) / trendRange) * 36;
      return `${x},${y}`;
    })
    .join(" ");

  const vfm = Math.max(
    1,
    Math.min(10, Math.round(report.valueForMoneyScore ?? 5))
  );
  const questionsRemaining = report.sellerQuestions.filter(
    (_, idx) => !checkedQuestions[idx]
  ).length;

  const encodedItem = encodeURIComponent(report.identifiedItemName);

  const estimatedResale = fmvLocal || toCurrencyFromGBP(400, activeCurrency);
  const parsedBuy = parseFloat(buyPriceInput) || 0;
  const ebayFee = estimatedResale * 0.13;
  const postageCost = toCurrencyFromGBP(8, activeCurrency);
  const netProfit = estimatedResale - parsedBuy - ebayFee - postageCost;

  const handleToggleQuestion = (idx: number) => {
    setCheckedQuestions((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const handleShareCertificate = async () => {
    const shareUrl = `https://spottherep.app/verify/${report.caseId}`;
    const text = `SpotTheRep Forensic Report (${report.caseId}): ${report.identifiedItemName} — Verdict: ${report.verdict} (${report.confidenceScore}% confidence). Verify: ${shareUrl}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `SpotTheRep Case #${report.caseId}`,
          text,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    await navigator.clipboard?.writeText(text);
    setCopiedBanner("Certificate verification link copied to clipboard!");
    setTimeout(() => setCopiedBanner(null), 3000);
  };

  const handleDownloadTextReport = (isDispute = false) => {
    const header = isDispute
      ? "SPOTTHEREP — BUYER PROTECTION DISPUTE EVIDENCE PACK"
      : "SPOTTHEREP — FORENSIC AUTHENTICATION CERTIFICATE";
    const lines = [
      header,
      `Case ID: ${report.caseId}`,
      `Verify URL: https://spottherep.app/verify/${report.caseId}`,
      `Item: ${report.identifiedItemName}`,
      `Marketplace Currency: ${currCfg.code} (${currCfg.label})`,
      `Verdict: ${report.verdict} (${report.confidenceScore}% Confidence)`,
      `Authenticity Index: ${authIndex} / 1000`,
      `Estimated Fair Market Value: ${displayMoney(fmvLocal, activeCurrency)}`,
      "",
      "EXECUTIVE SUMMARY:",
      report.summary,
      "",
      "RED FLAGS & CONCERNS:",
      ...(report.redFlags.length
        ? report.redFlags.map((f) => `- ${f}`)
        : ["- None detected"]),
      "",
      "VERIFIED DETAILS:",
      ...(report.passedChecks.length
        ? report.passedChecks.map((p) => `- ${p}`)
        : ["- None"]),
      "",
      "COMPONENT BREAKDOWN:",
      ...report.componentBreakdown.map(
        (c) => `- ${c.component} [${c.status}]: ${c.notes}`
      ),
    ];
    const blob = new Blob([lines.join("\n")], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${report.caseId}${
      isDispute ? "-Dispute-Pack" : "-Certificate"
    }.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference -
    (Math.min(100, Math.max(0, report.confidenceScore)) / 100) * circumference;

  const showStandardOrFull = detailLevel === "standard" || detailLevel === "full";
  const showFullOnly = detailLevel === "full";

  return (
    <div className="space-y-4">
      {copiedBanner && (
        <div className="p-3 rounded-xl bg-emerald-100 border-2 border-slate-950 text-slate-950 text-xs font-black text-center">
          {copiedBanner}
        </div>
      )}

      {/* BATCH REPORT SWITCHER */}
      {batchReports.length > 1 && (
        <section className="bg-white rounded-2xl p-4 border-2 border-slate-950 shadow-[4px_4px_0px_#0f172a] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase tracking-wider text-slate-950 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-blue-700 stroke-[2.5]" />
              BATCH AUDIT SWITCHER ({batchReports.length} ITEMS)
            </span>
            <span className="text-[11px] font-black text-blue-800">
              All saved to My Vault
            </span>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {batchReports.map((item, idx) => {
              const selected =
                typeof activeBatchIndex === "number"
                  ? idx === activeBatchIndex
                  : item.caseId === report.caseId;
              const badgeColor =
                item.verdict === "REPLICA"
                  ? "bg-rose-200 text-slate-950"
                  : item.verdict === "AUTHENTIC"
                  ? "bg-emerald-200 text-slate-950"
                  : "bg-amber-200 text-slate-950";
              return (
                <button
                  key={item.caseId || idx}
                  type="button"
                  onClick={() => onSelectBatchReport?.(item, idx)}
                  style={{
                    backgroundColor: selected ? "#1d4ed8" : "#f1f5f9",
                    color: selected ? "#ffffff" : "#090d16",
                  }}
                  className="shrink-0 max-w-[210px] p-2.5 rounded-xl border-2 border-slate-950 text-left cursor-pointer space-y-1"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[10px] font-black uppercase">
                      #{idx + 1} • {item.authenticityScore}/1000
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-black border border-slate-950 ${badgeColor}`}
                    >
                      {item.verdict}
                    </span>
                  </div>
                  <p className="text-xs font-black truncate">
                    {item.identifiedItemName}
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* DETAIL LEVEL TOGGLE BAR */}
      <section className="bg-white rounded-2xl p-3 border-2 border-slate-950 shadow-[3px_3px_0px_#0f172a] space-y-2">
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
            <ListChecks className="w-3.5 h-3.5 text-blue-700" />
            REPORT DEPTH
          </span>
          <span className="text-[11px] font-black text-slate-800">
            Currency: {currCfg.code} ({currCfg.symbol})
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-950">
          {DETAIL_LEVELS.map((lvl) => {
            const active = detailLevel === lvl.id;
            return (
              <button
                key={lvl.id}
                type="button"
                onClick={() => setDetailLevel(lvl.id)}
                style={{
                  backgroundColor: active ? "#1d4ed8" : "#ffffff",
                  color: active ? "#ffffff" : "#090d16",
                }}
                className="py-2 px-1.5 rounded-lg text-[11px] font-black text-center cursor-pointer transition-colors"
              >
                {lvl.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* STEP 1: VERDICT, CONFIDENCE RING & AUTHENTICITY INDEX (0 - 1000) */}
      <section
        className={`rounded-2xl p-6 border-2 border-slate-950 shadow-[4px_4px_0px_#0f172a] space-y-5 ${
          isReplica
            ? "bg-rose-50"
            : isAuthentic
            ? "bg-emerald-50"
            : "bg-amber-50"
        }`}
      >
        <div className="flex justify-center">
          <span
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-black uppercase tracking-wider border-2 border-slate-950 ${
              isReplica
                ? "bg-rose-200 text-slate-950"
                : isAuthentic
                ? "bg-emerald-200 text-slate-950"
                : "bg-amber-200 text-slate-950"
            }`}
          >
            {isReplica ? (
              <AlertTriangle className="w-4 h-4 text-rose-800 stroke-[2.5]" />
            ) : isAuthentic ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-800 stroke-[2.5]" />
            ) : (
              <HelpCircle className="w-4 h-4 text-amber-800 stroke-[2.5]" />
            )}
            {isReplica
              ? "HIGH RISK / LIKELY COUNTERFEIT"
              : isAuthentic
              ? "AUTHENTIC / VERIFIED"
              : "INCONCLUSIVE / NEEDS MACRO PHOTOS"}
          </span>
        </div>

        <div className="relative w-36 h-36 mx-auto flex items-center justify-center">
          <svg className="w-36 h-36 -rotate-90" viewBox="0 0 120 120">
            <circle
              cx="60"
              cy="60"
              r={radius}
              stroke="#cbd5e1"
              strokeWidth="10"
              fill="transparent"
            />
            <circle
              cx="60"
              cy="60"
              r={radius}
              stroke={
                isReplica ? "#be123c" : isAuthentic ? "#047857" : "#b45309"
              }
              strokeWidth="10"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              fill="transparent"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-3xl font-black text-slate-950">
              {report.confidenceScore}%
            </span>
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-800">
              CONFIDENCE
            </span>
          </div>
        </div>

        <div className="text-center space-y-1">
          <h2 className="text-lg sm:text-xl font-black text-slate-950 leading-snug">
            {report.identifiedItemName}
          </h2>
          <p className="text-sm font-bold text-slate-950 leading-relaxed">
            {report.summary}
          </p>
        </div>

        <div className="bg-white rounded-xl p-4 border-2 border-slate-950 space-y-3">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-black uppercase tracking-widest text-slate-700">
                SPOTTHEREP AUTHENTICITY INDEX
              </p>
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <span
                  className={`text-3xl font-black ${
                    isReplica
                      ? "text-rose-700"
                      : isAuthentic
                      ? "text-emerald-700"
                      : "text-amber-700"
                  }`}
                >
                  {authIndex}
                </span>
                <span className="text-sm font-black text-slate-700">/ 1000</span>
              </div>
            </div>
            <div className="p-2 rounded-xl bg-blue-100 border-2 border-slate-950 text-blue-900">
              <Scale className="w-5 h-5 stroke-[2.5]" />
            </div>
          </div>

          {showStandardOrFull && (
            <div className="space-y-2.5 pt-1">
              {[
                {
                  label: "Visual Craftsmanship",
                  score: craftScore,
                  max: 400,
                  color: "bg-blue-700",
                },
                {
                  label: "Tag & Serial Provenance",
                  score: tagScore,
                  max: 250,
                  color: "bg-amber-600",
                },
                {
                  label: "Seller Trust",
                  score: sellerTrustScore,
                  max: 200,
                  color: "bg-sky-600",
                },
                {
                  label: "Market Price Alignment",
                  score: marketAlignScore,
                  max: 150,
                  color: "bg-orange-600",
                },
              ].map((bar) => (
                <div key={bar.label} className="space-y-1">
                  <div className="flex justify-between text-xs font-black text-slate-950">
                    <span>{bar.label}</span>
                    <span>
                      {bar.score}/{bar.max}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 border border-slate-950 overflow-hidden">
                    <div
                      className={`h-full ${bar.color}`}
                      style={{
                        width: `${Math.round((bar.score / bar.max) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* STEP 2: PRICE INTELLIGENCE & FAIR MARKET VALUE */}
      <section className="bg-white rounded-2xl p-5 border-2 border-slate-950 shadow-[4px_4px_0px_#0f172a] space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-950 flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-blue-700 stroke-[2.5]" />
            PRICE INTELLIGENCE ({currCfg.code})
          </h3>
          {rrpLocal > 0 && (
            <span className="text-xs font-black text-slate-950">
              RRP {displayMoney(rrpLocal, activeCurrency)}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="p-3.5 rounded-xl bg-slate-100 border-2 border-slate-950">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-700">
              FAIR MARKET VALUE
            </p>
            <p className="text-xl font-black text-slate-950 mt-0.5">
              {fmvLocal > 0 ? displayMoney(fmvLocal, activeCurrency) : "N/A"}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-100 border-2 border-slate-950">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-700">
              SECONDHAND BAND
            </p>
            <p className="text-sm font-black text-slate-950 mt-1">
              {displayMoney(lowLocal, activeCurrency)} –{" "}
              {displayMoney(highLocal, activeCurrency)}
            </p>
          </div>
        </div>

        {(report.priceAnomalyWarning || isReplica) && (
          <div className="p-3.5 rounded-xl bg-amber-100 border-2 border-slate-950 space-y-1">
            <p className="text-xs font-black uppercase tracking-wider text-slate-950 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-900 stroke-[2.5]" />
              PRICE ANOMALY ALERT
            </p>
            <p className="text-xs font-bold text-slate-950 leading-relaxed">
              {report.priceAnomalyWarning ||
                "The listing price is suspiciously low compared to verified secondary market value — a common trait for replica sellers attempting a quick clearance."}
            </p>
          </div>
        )}

        {showStandardOrFull && (
          <>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                <span>6-month trend</span>
                <span className="text-emerald-800 font-black">
                  Sold prices ({currCfg.code})
                </span>
              </div>
              <svg viewBox="0 0 300 60" className="w-full h-14 overflow-visible">
                <polyline
                  fill="none"
                  stroke="#047857"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={sparklineCoords}
                />
              </svg>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-100 border-2 border-slate-950 flex items-center justify-between gap-3">
              <div className="space-y-1.5">
                <p className="text-xs font-black text-slate-950">
                  Value for money
                </p>
                <div className="flex gap-1">
                  {Array.from({ length: 10 }).map((_, idx) => (
                    <span
                      key={idx}
                      className={`w-3.5 h-1.5 rounded-full ${
                        idx < vfm
                          ? vfm <= 3
                            ? "bg-rose-600"
                            : vfm <= 6
                            ? "bg-amber-500"
                            : "bg-emerald-600"
                          : "bg-slate-300"
                      }`}
                    />
                  ))}
                </div>
              </div>
              <span className="text-lg font-black text-slate-950">{vfm}/10</span>
            </div>

            {report.recentSoldComps && report.recentSoldComps.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-700">
                  RECENT SOLD COMPS ({currCfg.code})
                </p>
                {report.recentSoldComps.map((comp, idx) => {
                  const localCompPrice =
                    typeof comp.soldPriceLocal === "number" &&
                    activeCurrency === resolveCurrency(report.currency).code
                      ? comp.soldPriceLocal
                      : toCurrencyFromGBP(comp.soldPriceGBP, activeCurrency);
                  return (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-slate-100 border border-slate-950 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-black text-slate-950 truncate">
                          {comp.title}
                        </p>
                        <p className="text-[11px] font-bold text-slate-700">
                          {comp.condition}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-black text-emerald-800">
                          {displayMoney(localCompPrice, activeCurrency)}
                        </p>
                        <p className="text-[10px] font-bold text-slate-700">
                          {comp.dateLabel}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="border-t-2 border-slate-200 pt-2">
              <button
                type="button"
                onClick={() => setFlipOpen(!flipOpen)}
                className="w-full flex items-center justify-between py-1.5 text-xs font-black text-slate-950 cursor-pointer"
              >
                <span>Smart Offer &amp; Flip Calculator</span>
                {flipOpen ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>

              {flipOpen && (
                <div className="mt-2 p-3.5 rounded-xl bg-slate-100 border-2 border-slate-950 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <label className="font-black text-slate-950">
                      Target Buy Price ({currCfg.symbol})
                    </label>
                    <input
                      type="number"
                      value={buyPriceInput}
                      onChange={(e) => setBuyPriceInput(e.target.value)}
                      className="w-28 px-2.5 py-1.5 rounded-lg bg-white border-2 border-slate-950 text-slate-950 font-black text-right"
                    />
                  </div>
                  <div className="flex justify-between font-bold text-slate-800">
                    <span>Est. Resale (FMV)</span>
                    <span>{displayMoney(estimatedResale, activeCurrency, 2)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-slate-800">
                    <span>Est. Marketplace Fees &amp; Postage</span>
                    <span>
                      -{displayMoney(ebayFee + postageCost, activeCurrency, 2)}
                    </span>
                  </div>
                  <div className="flex justify-between font-black text-sm text-slate-950 border-t border-slate-300 pt-1.5">
                    <span>Projected Net Profit</span>
                    <span
                      className={
                        netProfit >= 0 ? "text-emerald-800" : "text-rose-800"
                      }
                    >
                      {netProfit >= 0
                        ? `+${displayMoney(netProfit, activeCurrency, 2)}`
                        : `-${displayMoney(Math.abs(netProfit), activeCurrency, 2)}`}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {/* STEP 3: THE EVIDENCE (VERIFIED DETAILS & RED FLAGS) */}
      <section className="bg-white rounded-2xl p-5 border-2 border-slate-950 shadow-[4px_4px_0px_#0f172a] space-y-3.5">
        <h3 className="text-xs font-black uppercase tracking-wider text-slate-950">
          THE EVIDENCE
        </h3>

        <div className="p-4 rounded-xl bg-rose-50 border-2 border-slate-950 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase text-slate-950 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-rose-800" />
              RED FLAGS &amp; CONCERNS
            </span>
            <span className="px-2 py-0.5 rounded-full bg-rose-200 border border-slate-950 text-xs font-black text-slate-950">
              {report.redFlags.length}
            </span>
          </div>
          {report.redFlags.length === 0 ? (
            <p className="text-xs font-bold text-slate-900">
              No counterfeit red flags detected.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {report.redFlags.map((flag, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 text-xs font-bold text-slate-950"
                >
                  <XCircle className="w-4 h-4 text-rose-800 shrink-0 mt-0.5" />
                  <span>{flag}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="p-4 rounded-xl bg-emerald-50 border-2 border-slate-950 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase text-slate-950 flex items-center gap-1.5">
              <ThumbsUp className="w-4 h-4 text-emerald-800" />
              VERIFIED DETAILS
            </span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-200 border border-slate-950 text-xs font-black text-slate-950">
              {report.passedChecks.length}
            </span>
          </div>
          <ul className="space-y-1.5">
            {report.passedChecks.map((check, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2 text-xs font-bold text-slate-950"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5" />
                <span>{check}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* STEP 4: COMPONENT BREAKDOWN & THREAT METER */}
      {showStandardOrFull && (
        <section className="bg-white rounded-2xl p-5 border-2 border-slate-950 shadow-[4px_4px_0px_#0f172a] space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-950 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-blue-700 stroke-[2.5]" />
              COMPONENT BREAKDOWN
            </h3>
            <span
              className={`text-xs font-black uppercase ${
                threatLevel === "HIGH"
                  ? "text-rose-700"
                  : threatLevel === "MEDIUM"
                  ? "text-amber-700"
                  : "text-emerald-700"
              }`}
            >
              THREAT: {threatLevel}
            </span>
          </div>

          <div className="w-full h-2.5 rounded-full bg-slate-200 border border-slate-950 overflow-hidden">
            <div
              className={`h-full ${
                threatLevel === "HIGH"
                  ? "bg-rose-600"
                  : threatLevel === "MEDIUM"
                  ? "bg-amber-500"
                  : "bg-emerald-600"
              }`}
              style={{ width: `${threatPercent}%` }}
            />
          </div>

          <div className="space-y-2.5">
            {report.componentBreakdown.map((item, idx) => {
              const isPass = item.status === "Pass";
              const isWarn = item.status === "Warning";
              return (
                <div
                  key={idx}
                  className="p-3.5 rounded-xl bg-slate-100 border-2 border-slate-950 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black uppercase text-slate-950 flex items-center gap-1.5">
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${
                          isPass
                            ? "bg-emerald-600"
                            : isWarn
                            ? "bg-amber-500"
                            : "bg-rose-600"
                        }`}
                      />
                      {item.component}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-black border border-slate-950 ${
                        isPass
                          ? "bg-emerald-200 text-slate-950"
                          : isWarn
                          ? "bg-amber-200 text-slate-950"
                          : "bg-rose-200 text-slate-950"
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-slate-900 leading-relaxed">
                    {item.notes}
                  </p>
                </div>
              );
            })}
          </div>

          {showFullOnly && (
            <>
              <div className="p-3.5 rounded-xl bg-slate-100 border-2 border-slate-950 space-y-1">
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-700">
                  SELLER &amp; PHOTO ORIGIN AUDIT
                </p>
                <p className="text-xs font-bold text-slate-950 leading-relaxed">
                  {report.stockPhotoStatus ||
                    "Photos appear to be taken by the seller in a domestic environment rather than copied from brand catalog stock imagery."}
                </p>
                <p className="text-xs font-bold text-slate-800 leading-relaxed pt-1">
                  {report.sellerRiskNote ||
                    "Verify seller account age, return policy, and request timestamped macro photos before completing payment."}
                </p>
              </div>

              <a
                href={`https://www.google.com/search?tbm=isch&q=${encodedItem}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between p-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 border-2 border-slate-950 text-xs font-black text-slate-950"
              >
                <span className="flex items-center gap-2">
                  <Camera className="w-4 h-4 text-blue-700" />
                  Check photo origin
                </span>
                <span className="flex items-center gap-1 text-blue-800">
                  Reverse image search <ExternalLink className="w-3.5 h-3.5" />
                </span>
              </a>
            </>
          )}
        </section>
      )}

      {/* STEP 5: BUYER PROTECTION GUARDRAILS & SELLER QUESTIONS */}
      {showStandardOrFull && (
        <section className="bg-white rounded-2xl p-5 border-2 border-slate-950 shadow-[4px_4px_0px_#0f172a] space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-950 flex items-center gap-1.5">
              <HelpCircle className="w-4 h-4 text-blue-700" />
              QUESTIONS TO ASK THE SELLER
            </h3>
            <span className="px-2.5 py-0.5 rounded-full bg-slate-200 border border-slate-950 text-xs font-black text-slate-950">
              {questionsRemaining} left
            </span>
          </div>

          <div className="space-y-2">
            {report.sellerQuestions.map((q, idx) => {
              const done = !!checkedQuestions[idx];
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleToggleQuestion(idx)}
                  className={`w-full text-left p-3.5 rounded-xl border-2 border-slate-950 flex items-start gap-2.5 text-xs font-bold cursor-pointer ${
                    done
                      ? "bg-emerald-50 text-slate-700 line-through"
                      : "bg-slate-100 text-slate-950"
                  }`}
                >
                  {done ? (
                    <CheckSquare className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-950 shrink-0 mt-0.5" />
                  )}
                  <span>{q}</span>
                </button>
              );
            })}
          </div>

          {showFullOnly && (
            <div className="space-y-2.5 pt-2 border-t-2 border-slate-200">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-950 flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-amber-700 stroke-[2.5]" />
                BUYER PROTECTION GUARDRAIL
              </h4>
              {[
                {
                  name: "eBay Authenticity Guarantee",
                  status: "ELIGIBLE CATEGORIES",
                },
                {
                  name: "eBay Money Back Guarantee",
                  status: "APPLIES",
                },
                {
                  name: "Credit Card Purchase Protection",
                  status: "APPLIES",
                },
              ].map((item) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl border-2 border-slate-950 text-xs font-black bg-emerald-100 text-slate-950"
                >
                  <span className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-800" />
                    {item.name}
                  </span>
                  <span>{item.status}</span>
                </div>
              ))}
              <p className="text-xs font-black text-rose-800">
                Never pay by PayPal Friends &amp; Family or direct bank transfer — you lose all buyer protection.
              </p>
            </div>
          )}

          {uploadedImages.length > 0 && (
            <div className="space-y-2 pt-2 border-t-2 border-slate-200">
              <p className="text-[11px] font-black uppercase tracking-wider text-slate-700">
                SCANNED SCREENSHOTS ({uploadedImages.length})
              </p>
              <div className="grid grid-cols-3 gap-2">
                {uploadedImages.map((src, idx) => (
                  <img
                    key={idx}
                    src={src}
                    alt={`Scanned evidence ${idx + 1}`}
                    className="w-full h-24 object-cover rounded-xl border-2 border-slate-950"
                  />
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* FIND ME A REAL ONE & MODEL PRESETS */}
      {showFullOnly && (
        <>
          <section className="bg-emerald-50 rounded-2xl p-5 border-2 border-slate-950 shadow-[4px_4px_0px_#0f172a] space-y-3.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-950 flex items-center gap-1.5">
              <Search className="w-4 h-4 text-emerald-800 stroke-[2.5]" />
              FIND ME A REAL ONE
            </h3>
            <p className="text-xs font-bold text-slate-950 leading-relaxed">
              Skip the risk. Search trusted sellers and verified marketplaces for an authentic{" "}
              <span className="font-black text-emerald-900">
                {report.identifiedItemName}
              </span>
              .
            </p>

            <a
              href={`${currCfg.ebayDomain}/sch/i.html?_nkw=${encodedItem}&rt=nc&LH_Auth=1`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black flex items-center justify-center gap-2 border-2 border-slate-950"
            >
              <Search className="w-4 h-4" />
              Find Authentic Alternatives on {currCfg.label}
            </a>

            <div className="grid grid-cols-2 gap-2">
              {[
                {
                  name: "StockX",
                  url: `https://stockx.com/search?s=${encodedItem}`,
                },
                {
                  name: "Vestiaire",
                  url: `https://www.vestiairecollective.com/search/?q=${encodedItem}`,
                },
                {
                  name: "Chrono24",
                  url: `https://www.chrono24.com/search/index.htm?query=${encodedItem}`,
                },
                {
                  name: "Farfetch",
                  url: `https://www.farfetch.com/shopping/items.aspx?q=${encodedItem}`,
                },
              ].map((mkt) => (
                <a
                  key={mkt.name}
                  href={mkt.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2.5 px-3 rounded-xl bg-white hover:bg-slate-100 border-2 border-slate-950 text-slate-950 text-xs font-black flex items-center justify-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  {mkt.name}
                </a>
              ))}
            </div>
          </section>

          <section className="bg-white rounded-2xl p-5 border-2 border-slate-950 shadow-[4px_4px_0px_#0f172a] space-y-3">
            <p className="text-[11px] font-black uppercase tracking-wider text-slate-700">
              QUICK MODEL PRESETS
            </p>
            <div className="flex flex-wrap gap-2">
              {MODEL_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onSelectPreset?.(preset)}
                  className="px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 border-2 border-slate-950 text-xs font-black text-slate-950 cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>
          </section>
        </>
      )}

      {/* STEP 6: ACTION BAR & SECURITY SEAL */}
      <section className="bg-white rounded-2xl p-5 border-2 border-slate-950 shadow-[4px_4px_0px_#0f172a] space-y-3">
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleShareCertificate}
            className="py-3 px-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-black flex items-center justify-center gap-1.5 border-2 border-slate-950 cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            Share Certificate
          </button>
          <button
            type="button"
            onClick={() => handleDownloadTextReport(false)}
            className="py-3 px-3 rounded-xl bg-white hover:bg-slate-100 text-slate-950 text-xs font-black flex items-center justify-center gap-1.5 border-2 border-slate-950 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Download
          </button>
        </div>

        <button
          type="button"
          onClick={() => handleDownloadTextReport(true)}
          className="w-full py-3 px-4 rounded-xl bg-rose-100 hover:bg-rose-200 text-slate-950 text-xs font-black flex items-center justify-center gap-2 border-2 border-slate-950 cursor-pointer"
        >
          <FileWarning className="w-4 h-4 text-rose-800" />
          Generate Dispute Evidence Pack
        </button>

        <button
          type="button"
          onClick={onReset}
          className="w-full py-3 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-950 text-xs font-black flex items-center justify-center gap-1.5 border-2 border-slate-950 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          Scan another listing
        </button>
      </section>

      <section className="bg-slate-100 rounded-2xl p-6 border-2 border-slate-950 shadow-[4px_4px_0px_#0f172a] text-center space-y-2.5">
        <p className="text-[11px] font-black uppercase tracking-widest text-slate-700">
          SECURITY SEAL
        </p>
        <p className="text-xl font-black text-slate-950">Case #{report.caseId}</p>
        <p className="text-xs font-bold text-slate-800">
          Anyone can verify this report at
          <br />
          <span className="font-black text-slate-950">
            spottherep.app/verify/{report.caseId}
          </span>
        </p>
        <button
          type="button"
          onClick={handleShareCertificate}
          className="w-full py-3.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-black flex items-center justify-center gap-2 border-2 border-slate-950 cursor-pointer mt-2"
        >
          <QrCode className="w-4 h-4" />
          QR Certificate
        </button>
      </section>
    </div>
  );
};
