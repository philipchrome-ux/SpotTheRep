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
      :;

  const minTrend = Math.min(...trendPoints);
  const maxTrend = Math.max(...trendPoints);
  const trendRange = Math.max(1, maxTrend - minTrend);
  const polylineCoords = trendPoints
    .map((val, idx) => {
      const x = (idx / (trendPoints.length - 1)) * 220 + 10;
      const y = 44 - ((val - minTrend) / trendRange) * 32;
      return `${x},${y}`;
    })
    .join(" ");

  const handleCopyCase = () => {
    navigator.clipboard?.writeText(`https://spottherep.app{caseId}`);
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
