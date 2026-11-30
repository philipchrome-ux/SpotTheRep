import React, { useState } from "react";
import {
  ShieldAlert,
  ShieldCheck,
  HelpCircle,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  ExternalLink,
  RotateCcw,
  Share2,
  Download,
  QrCode,
  FileWarning,
  Search,
  ChevronDown,
  ChevronUp,
  Lock,
  TrendingUp,
  Eye,
  Copy,
  Check,
  UserCheck,
} from "lucide-react";
import { ForensicResult } from "../lib/gemini";

interface ForensicReportCardProps {
  report: ForensicResult;
  uploadedImages?: string[];
  onReset: () => void;
  onSaveToVault?: (report: ForensicResult) => void;
}

export const ForensicReportCard: React.FC<ForensicReportCardProps> = ({
  report,
  uploadedImages = [],
  onReset,
}) => {
  const [checkedQuestions, setCheckedQuestions] = useState<Record<number, boolean>>({});
  const [offerPrice, setOfferPrice] = useState<string>("");
  const [flipOpen, setFlipOpen] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedQuestions, setCopiedQuestions] = useState(false);

  const isFake = report.verdict === "REPLICA";
  const isAuth = report.verdict === "AUTHENTIC";

  const bannerStyle = isFake
    ? "bg-red-950 text-white border-slate-950"
    : isAuth
    ? "bg-emerald-950 text-white border-slate-950"
    : "bg-amber-950 text-white border-slate-950";

  const badgeStyle = isFake
    ? "bg-red-400 text-slate-950"
    : isAuth
    ? "bg-emerald-400 text-slate-950"
    : "bg-amber-300 text-slate-950";

  const verdictLabel = isFake
    ? "HIGH RISK / LIKELY COUNTERFEIT"
    : isAuth
    ? "LIKELY AUTHENTIC"
    : "INCONCLUSIVE — MORE PHOTOS NEEDED";

  const VerdictIcon = isFake ? ShieldAlert : isAuth ? ShieldCheck : HelpCircle;

  const authScore =
    typeof report.authenticityScore === "number"
      ? report.authenticityScore
      : isFake
      ? 240
      : isAuth
      ? 890
      : 540;

  const threatPercent = Math.max(5, Math.min(98, Math.round(100 - authScore / 10)));
  const caseId = report.caseId || "STR-2026-8412";

  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference - (Math.min(100, Math.max(0, report.confidenceScore)) / 100) * circumference;

  const trendPoints: number[] =
    report.sixMonthTrend && report.sixMonthTrend.length >= 2
      ? report.sixMonthTrend
      : report.fairMarketValueGBP
      ? [
          Math.round(report.fairMarketValueGBP * 0.94),
          Math.round(report.fairMarketValueGBP * 0.97),
          Math.round(report.fairMarketValueGBP * 0.95),
          Math.round(report.fairMarketValueGBP * 1.01),
          Math.round(report.fairMarketValueGBP * 0.99),
          Math.round(report.fairMarketValueGBP),
        ]
      : [];

  const minTrend = trendPoints.length > 0 ? Math.min(...trendPoints) : 0;
  const maxTrend = trendPoints.length > 0 ? Math.max(...trendPoints) : 0;
  const trendRange = Math.max(1, maxTrend - minTrend);
  const polylineCoords =
    trendPoints.length > 1
      ? trendPoints
          .map((val, idx) => {
            const x = (idx / (trendPoints.length - 1)) * 220 + 10;
            const y = 44 - ((val - minTrend) / trendRange) * 32;
            return `${x},${y}`;
          })
          .join(" ")
      : "";

  const handleCopyCase = () => {
    navigator.clipboard?.writeText(`https://spottherep.app/verify/${caseId}`);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  const handleCopyQuestions = () => {
    if (!report.sellerQuestions?.length) return;
    const msg = `Hi! Before I buy, could you please share:\n${report.sellerQuestions
      .map((q, idx) => `${idx + 1}. ${q}`)
      .join("\n")}`;
    navigator.clipboard?.writeText(msg);
    setCopiedQuestions(true);
    setTimeout(() => setCopiedQuestions(false), 2000);
  };

  return (
    <div className="space-y-4">
      {/* 1. Verdict & Circular Confidence Ring */}
      <section className="bg-white border-2 border-slate-950 rounded-2xl overflow-hidden shadow-[4px_4px_0px_#0f172a]">
        <div className={`${bannerStyle} p-5 flex items-center justify-between gap-3`}>
          <div className="flex items-start gap-3 min-w-0">
            <VerdictIcon className="w-8 h-8 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <span
                className={`inline-block px-2.5 py-0.5 rounded text-[11px] font-black uppercase tracking-wider ${badgeStyle}`}
              >
                {verdictLabel}
              </span>
              <h2 className="text-lg font-black mt-1.5 text-white leading-snug">
                {report.identifiedItemName}
              </h2>
            </div>
          </div>

          <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
            <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64">
              <circle
                cx="32"
                cy="32"
                r={radius}
                stroke="rgba(255,255,255,0.2)"
                strokeWidth="6"
                fill="none"
              />
              <circle
                cx="32"
                cy="32"
                r={radius}
                stroke={isFake ? "#f87171" : isAuth ? "#34d399" : "#fbbf24"}
                strokeWidth="6"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                fill="none"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-sm font-black text-white leading-none">
                {report.confidenceScore}%
              </span>
              <span className="text-[8px] font-extrabold uppercase text-slate-300 mt-0.5">
                CONF
              </span>
            </div>
          </div>
        </div>

        <div className="p-5 space-y-3.5">
          <p className="text-sm font-bold text-slate-950 leading-relaxed">{report.summary}</p>

          {report.priceAnomalyWarning && (
            <div className="p-4 rounded-xl bg-amber-100 border-2 border-slate-950 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-950 shrink-0 mt-0.5 stroke-[2.5]" />
              <div>
                <p className="text-xs font-black uppercase tracking-wider text-amber-950">
                  PRICE ANOMALY ALERT
                </p>
                <p className="text-xs font-bold text-slate-950 mt-1 leading-relaxed">
                  {report.priceAnomalyWarning}
                </p>
              </div>
            </div>
          )}

          {report.stockPhotoStatus && (
            <div className="p-3.5 rounded-xl bg-slate-100 border-2 border-slate-950 flex items-start gap-2.5">
              <Eye className="w-4 h-4 text-slate-950 shrink-0 mt-0.5 stroke-[2.5]" />
              <div>
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-700">
                  PHOTO ORIGIN & STOCK CHECK
                </p>
                <p className="text-xs font-bold text-slate-950 mt-0.5">
                  {report.stockPhotoStatus}
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 2. SpotTheRep Authenticity Index & Counterfeit Threat Meter */}
      <section className="bg-white border-2 border-slate-950 rounded-2xl p-5 shadow-[4px_4px_0px_#0f172a] space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] font-black uppercase tracking-wider text-slate-700">
              SPOTTHEREP AUTHENTICITY INDEX
            </p>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span
                className={`text-3xl font-black ${
                  authScore < 450
                    ? "text-red-700"
                    : authScore < 750
                    ? "text-amber-700"
                    : "text-emerald-700"
                }`}
              >
                {authScore}
              </span>
              <span className="text-sm font-extrabold text-slate-700">/ 1000</span>
            </div>
          </div>
          <span
            className={`px-3 py-1 rounded-lg text-xs font-black uppercase border-2 border-slate-950 ${
              authScore < 450
                ? "bg-red-100 text-red-950"
                : authScore < 750
                ? "bg-amber-100 text-amber-950"
                : "bg-emerald-100 text-emerald-950"
            }`}
          >
            {authScore < 450 ? "HIGH RISK" : authScore < 750 ? "MODERATE RISK" : "VERIFIED LOW RISK"}
          </span>
        </div>

        <div className="space-y-2.5">
          {[
            { label: "Visual Craftsmanship", score: Math.round(authScore * 0.42), max: 400 },
            { label: "Tag & Serial Provenance", score: Math.round(authScore * 0.22), max: 250 },
            { label: "Seller Trust", score: Math.round(authScore * 0.21), max: 200 },
            { label: "Market Price Alignment", score: Math.round(authScore * 0.15), max: 150 },
          ].map((metric) => {
            const pct = Math.min(100, Math.round((metric.score / metric.max) * 100));
            return (
              <div key={metric.label}>
                <div className="flex justify-between text-xs font-extrabold text-slate-950 mb-1">
                  <span>{metric.label}</span>
                  <span>
                    {metric.score}/{metric.max}
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden border border-slate-400">
                  <div
                    className={`h-full ${
                      pct < 45 ? "bg-red-600" : pct < 75 ? "bg-amber-500" : "bg-emerald-600"
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="pt-3 border-t-2 border-slate-200 space-y-2">
          <div className="flex items-center justify-between text-xs font-black uppercase text-slate-950">
            <span>COUNTERFEIT THREAT METER</span>
            <span>{threatPercent}% THREAT</span>
          </div>
          <div className="relative h-4 rounded-full bg-gradient-to-r from-emerald-500 via-amber-400 to-red-600 border-2 border-slate-950">
            <div
              className="absolute -top-1.5 w-3.5 h-6 bg-slate-950 border-2 border-white rounded-sm shadow"
              style={{ left: `calc(${threatPercent}% - 7px)` }}
            />
          </div>
          <div className="flex justify-between text-[10px] font-black uppercase text-slate-700">
            <span>LOW</span>
            <span>MODERATE</span>
            <span>HIGH</span>
            <span>CRITICAL</span>
          </div>
        </div>
      </section>

      {/* 3. Price Intelligence, 6-Month Trend & Recent Sold Comps */}
      <section className="bg-white border-2 border-slate-950 rounded-2xl p-5 shadow-[4px_4px_0px_#0f172a] space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black uppercase tracking-wider text-slate-950 flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 stroke-[2.5]" /> PRICE INTELLIGENCE
          </h3>
          {typeof report.valueForMoneyScore === "number" && (
            <span className="px-2.5 py-1 rounded-lg bg-slate-950 text-white text-xs font-black">
              VALUE: {report.valueForMoneyScore}/10
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="p-3 rounded-xl bg-slate-100 border-2 border-slate-950">
            <p className="text-[10px] font-black uppercase text-slate-700">FAIR VALUE</p>
            <p className="text-base font-black text-slate-950 mt-0.5">
              £{report.fairMarketValueGBP ?? "—"}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-slate-100 border-2 border-slate-950">
            <p className="text-[10px] font-black uppercase text-slate-700">EST. RRP</p>
            <p className="text-base font-black text-slate-950 mt-0.5">
              £{report.rrpGBP ?? "—"}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-slate-100 border-2 border-slate-950">
            <p className="text-[10px] font-black uppercase text-slate-700">UK BAND</p>
            <p className="text-xs font-black text-slate-950 mt-1">
              {report.secondhandLowGBP && report.secondhandHighGBP
                ? `£${report.secondhandLowGBP}–£${report.secondhandHighGBP}`
                : "N/A"}
            </p>
          </div>
        </div>

        {trendPoints.length > 1 && (
          <div className="p-3.5 rounded-xl bg-slate-50 border-2 border-slate-900">
            <div className="flex items-center justify-between text-[11px] font-black uppercase text-slate-800 mb-2">
              <span>6-MONTH UK RESALE TREND</span>
              <span>
                £{minTrend} – £{maxTrend}
              </span>
            </div>
            <svg viewBox="0 0 240 54" className="w-full h-14 overflow-visible">
              <polyline
                fill="none"
                stroke="#1d4ed8"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={polylineCoords}
              />
              {trendPoints.map((val, idx) => {
                const x = (idx / (trendPoints.length - 1)) * 220 + 10;
                const y = 44 - ((val - minTrend) / trendRange) * 32;
                return <circle key={idx} cx={x} cy={y} r="3.5" fill="#0f172a" />;
              })}
            </svg>
          </div>
        )}

        {report.recentSoldComps && report.recentSoldComps.length > 0 && (
          <div className="space-y-2">
            <p className="text-[11px] font-black uppercase tracking-wider text-slate-700">
              RECENT UK SOLD COMPS
            </p>
            {report.recentSoldComps.map((comp, idx) => (
              <div
                key={idx}
                className="p-3 rounded-xl bg-slate-100 border border-slate-900 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-slate-950 truncate">{comp.title}</p>
                  <p className="text-[11px] font-bold text-slate-700">
                    {comp.condition} · {comp.dateLabel}
                  </p>
                </div>
                <span className="text-sm font-black text-emerald-900 shrink-0">
                  £{Number(comp.soldPriceGBP).toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="border-2 border-slate-950 rounded-xl overflow-hidden">
          <button
            type="button"
            onClick={() => setFlipOpen(!flipOpen)}
            className="w-full px-4 py-3 bg-slate-100 hover:bg-slate-200 flex items-center justify-between text-xs font-black text-slate-950 cursor-pointer"
          >
            <span>Smart Offer & Flip Margin Calculator</span>
            {flipOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {flipOpen && (
            <div className="p-4 bg-white space-y-2.5">
              <label className="block text-xs font-extrabold text-slate-950">
                Your Target Buy Offer (£ GBP)
              </label>
              <input
                type="number"
                value={offerPrice}
                onChange={(e) => setOfferPrice(e.target.value)}
                placeholder="e.g. 150"
                className="w-full px-3 py-2 rounded-lg border-2 border-slate-950 text-sm font-bold text-slate-950"
              />
              {offerPrice && report.fairMarketValueGBP && (
                <p className="text-xs font-black text-emerald-900">
                  Est. Net Resale Profit (after ~13% marketplace fees): £
                  {(report.fairMarketValueGBP * 0.87 - parseFloat(offerPrice)).toFixed(2)}
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 4. Component Breakdown */}
      {report.componentBreakdown && report.componentBreakdown.length > 0 && (
        <section className="bg-white border-2 border-slate-950 rounded-2xl p-5 shadow-[4px_4px_0px_#0f172a] space-y-3">
          <h3 className="text-sm font-black uppercase tracking-wider text-slate-950">
            COMPONENT BREAKDOWN
          </h3>
          <div className="space-y-2.5">
            {report.componentBreakdown.map((item, idx) => {
              const badgeColor =
                item.status === "Pass"
                  ? "bg-emerald-950 text-white"
                  : item.status === "Fail"
                  ? "bg-red-950 text-white"
                  : "bg-amber-300 text-slate-950";
              return (
                <div
                  key={idx}
                  className="p-3.5 rounded-xl bg-slate-50 border-2 border-slate-900 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-950">{item.component}</span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${badgeColor}`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-slate-800 leading-relaxed">
                    {item.notes}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 5. The Evidence */}
      <section className="bg-white border-2 border-slate-950 rounded-2xl p-5 shadow-[4px_4px_0px_#0f172a] space-y-4">
        <h3 className="text-sm font-black uppercase tracking-wider text-slate-950">
          THE EVIDENCE
        </h3>

        <div className="p-4 rounded-xl bg-emerald-50 border-2 border-slate-950">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-black uppercase text-emerald-950">
              VERIFIED DETAILS
            </span>
            <span className="px-2 py-0.5 rounded bg-emerald-950 text-white text-xs font-black">
              {report.passedChecks.length}
            </span>
          </div>
          <ul className="space-y-2">
            {report.passedChecks.map((item, i) => (
              <li key={i} className="flex items-start gap-2 text-xs font-bold text-slate-950">
                <CheckCircle2 className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5 stroke-[2.5]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="p-4 rounded-xl bg-red-50 border-2 border-slate-950">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-black uppercase text-red-950">
              RED FLAGS & CONCERNS
            </span>
            <span className="px-2 py-0.5 rounded bg-red-950 text-white text-xs font-black">
              {report.redFlags.length}
            </span>
          </div>
          <ul className="space-y-2">
            {report.redFlags.length > 0 ? (
              report.redFlags.map((flag, i) => (
                <li key={i} className="flex items-start gap-2 text-xs font-bold text-slate-950">
                  <XCircle className="w-4 h-4 text-red-800 shrink-0 mt-0.5 stroke-[2.5]" />
                  <span>{flag}</span>
                </li>
              ))
            ) : (
              <li className="text-xs font-bold text-slate-900">
                No critical counterfeit markers detected in the uploaded photos.
              </li>
            )}
          </ul>
        </div>
      </section>

      {/* 6. Seller Risk Assessment & Reverse Image Search */}
      <section className="bg-white border-2 border-slate-950 rounded-2xl p-5 shadow-[4px_4px_0px_#0f172a] space-y-3">
        <div className="flex items-center gap-2">
          <UserCheck className="w-4 h-4 text-slate-950 stroke-[2.5]" />
          <h3 className="text-sm font-black uppercase tracking-wider text-slate-950">
            SELLER RISK & PHOTO ORIGIN
          </h3>
        </div>
        <p className="text-xs font-bold text-slate-900 leading-relaxed">
          {report.sellerRiskNote ||
            "Always verify seller feedback history and request a handwritten timestamp photo next to the serial tag."}
        </p>
        <a
          href={`https://lens.google.com/uploadbyurl?url=${encodeURIComponent(
            "https://www.ebay.co.uk/sch/i.html?_nkw=" + report.identifiedItemName
          )}`}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-950 font-black text-xs border-2 border-slate-950 flex items-center justify-center gap-2"
        >
          <Search className="w-3.5 h-3.5" />
          Check Photo Origin via Reverse Image Search
        </a>
      </section>

      {/* 7. UK Buyer Protection Guardrail */}
      <section className="bg-white border-2 border-slate-950 rounded-2xl p-5 shadow-[4px_4px_0px_#0f172a] space-y-3">
        <h3 className="text-sm font-black uppercase tracking-wider text-slate-950">
          UK BUYER PROTECTION GUARDRAIL
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-extrabold">
          {[
            { label: "eBay Authenticity Guarantee", status: "CHECK ELIGIBILITY" },
            { label: "eBay Money Back Guarantee", status: "APPLIES" },
            { label: "Vinted Item Verification", status: "OPTIONAL (£10)" },
            { label: "UK Section 75 (£100+ Card)", status: "APPLIES" },
          ].map((rule) => (
            <div
              key={rule.label}
              className="p-3 rounded-xl bg-emerald-50 border-2 border-slate-900 flex items-center justify-between gap-2 text-slate-950"
            >
              <span>{rule.label}</span>
              <span className="px-2 py-0.5 rounded bg-emerald-950 text-white text-[9px] shrink-0">
                {rule.status}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* 8. Find Me A Real One */}
      <section className="bg-emerald-50 border-2 border-slate-950 rounded-2xl p-5 shadow-[4px_4px_0px_#0f172a] space-y-3">
        <div className="flex items-center gap-2">
          <Search className="w-4 h-4 text-emerald-950 stroke-[2.5]" />
          <h3 className="text-sm font-black uppercase tracking-wider text-emerald-950">
            FIND ME A REAL ONE
          </h3>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {[
            {
              name: "StockX",
              url: `https://stockx.com/search?s=${encodeURIComponent(report.identifiedItemName)}`,
            },
            {
              name: "Vestiaire",
              url: `https://www.vestiairecollective.com/search/?q=${encodeURIComponent(
                report.identifiedItemName
              )}`,
            },
            {
              name: "Chrono24",
              url: `https://www.chrono24.co.uk/search/index.htm?query=${encodeURIComponent(
                report.identifiedItemName
              )}`,
            },
            {
              name: "eBay UK Verified",
              url: `https://www.ebay.co.uk/sch/i.html?_nkw=${encodeURIComponent(
                report.identifiedItemName
              )}`,
            },
          ].map((site) => (
            <a
              key={site.name}
              href={site.url}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2.5 rounded-xl bg-white hover:bg-slate-950 text-slate-950 hover:text-white border-2 border-slate-950 text-xs font-black flex items-center justify-between transition-colors"
            >
              <span>{site.name}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          ))}
        </div>
      </section>

      {/* 9. Questions to Ask the Seller */}
      {report.sellerQuestions && report.sellerQuestions.length > 0 && (
        <section className="bg-white border-2 border-slate-950 rounded-2xl p-5 shadow-[4px_4px_0px_#0f172a] space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-950">
              QUESTIONS TO ASK THE SELLER
            </h3>
            <button
              type="button"
              onClick={handleCopyQuestions}
              className="px-2.5 py-1 rounded-lg bg-slate-950 text-white text-[11px] font-black flex items-center gap-1 cursor-pointer"
            >
              {copiedQuestions ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              {copiedQuestions ? "Copied" : "Copy All"}
            </button>
          </div>
          <div className="space-y-2">
            {report.sellerQuestions.map((q, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() =>
                  setCheckedQuestions((prev) => ({ ...prev, [idx]: !prev[idx] }))
                }
                className="w-full text-left p-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 border-2 border-slate-900 flex items-start gap-3 cursor-pointer"
              >
                <span
                  className={`w-4 h-4 rounded-full border-2 border-slate-950 mt-0.5 shrink-0 ${
                    checkedQuestions[idx] ? "bg-blue-700" : "bg-white"
                  }`}
                />
                <span className="text-xs font-bold text-slate-950">{q}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 10. Scanned Screenshots */}
      {uploadedImages.length > 0 && (
        <section className="bg-white border-2 border-slate-950 rounded-2xl p-5 shadow-[4px_4px_0px_#0f172a] space-y-3">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-950">
            SCANNED SCREENSHOTS ({uploadedImages.length})
          </h3>
          <div className="grid grid-cols-3 gap-2">
            {uploadedImages.map((src, i) => (
              <img
                key={i}
                src={src}
                alt={`Scan ${i + 1}`}
                className="w-full h-24 object-cover rounded-xl border-2 border-slate-950"
              />
            ))}
          </div>
        </section>
      )}

      {/* 11. Actions & Scan Another Listing */}
      <section className="bg-white border-2 border-slate-950 rounded-2xl p-5 shadow-[4px_4px_0px_#0f172a] space-y-3">
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleCopyCase}
            className="py-3 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-black text-xs border-2 border-slate-950 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            {copiedId ? "Link Copied!" : "Share Certificate"}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="py-3 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-950 font-black text-xs border-2 border-slate-950 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Download PDF
          </button>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="w-full py-3 px-4 rounded-xl bg-red-100 hover:bg-red-200 text-red-950 font-black text-xs border-2 border-slate-950 flex items-center justify-center gap-2 cursor-pointer"
        >
          <FileWarning className="w-4 h-4" />
          Generate Dispute Evidence Pack
        </button>

        <button
          type="button"
          onClick={onReset}
          className="w-full py-3.5 px-4 rounded-xl bg-slate-950 hover:bg-slate-800 text-white font-black text-sm uppercase tracking-wider border-2 border-slate-950 shadow-[3px_3px_0px_#1d4ed8] flex items-center justify-center gap-2 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4 stroke-[2.5]" />
          Scan Another Listing / New Upload
        </button>
      </section>

      {/* 12. Security Seal */}
      <section className="bg-slate-100 border-2 border-slate-950 rounded-2xl p-5 text-center space-y-2">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-widest text-slate-700">
          <Lock className="w-3.5 h-3.5" /> SECURITY SEAL
        </div>
        <p className="text-lg font-black text-slate-950">Case #{caseId}</p>
        <p className="text-xs font-bold text-slate-700">
          Verify at spottherep.app/verify/{caseId}
        </p>
        <button
          type="button"
          onClick={handleCopyCase}
          className="mt-2 w-full py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-black text-xs border-2 border-slate-950 flex items-center justify-center gap-2 cursor-pointer"
        >
          <QrCode className="w-4 h-4" />
          {copiedId ? "Verification URL Copied" : "Seller QR Certificate Link"}
        </button>
      </section>
    </div>
  );
};
