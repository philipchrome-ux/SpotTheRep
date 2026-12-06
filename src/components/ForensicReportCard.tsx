import React, { useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  HelpCircle,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Tag,
  Camera,
  FileText,
  Copy,
  Check,
  Layers,
} from 'lucide-react';
import { CurrencyCode, ForensicResult, formatMoney } from '../lib/gemini';

export interface ForensicReportCardProps {
  report: ForensicResult | null | undefined;
  batchReports?: ForensicResult[];
  currency?: CurrencyCode;
}

interface NormalizedReport {
  identifiedItem: string;
  brand: string;
  category: string;
  authenticityScore: number;
  verdict: 'HIGH CONFIDENCE AUTHENTIC' | 'INCONCLUSIVE / NEEDS MORE PHOTOS' | 'HIGH COUNTERFEIT RISK';
  confidenceLevel: 'High' | 'Medium' | 'Low';
  summary: string;
  positiveMarkers: string[];
  redFlags: string[];
  priceAnalysis: {
    listingPriceGBP: number;
    estimatedMarketValueGBP: number;
    assessment: string;
    note: string;
  };
  imageObservations: string[];
  recommendations: string[];
  disputeSummary: string;
  modelUsed?: string;
}

function toSafeStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .map((item) => {
      if (typeof item === 'string') return item.trim();
      if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        return String(obj.detail || obj.description || obj.text || obj.point || '').trim();
      }
      return '';
    })
    .filter(Boolean);
}

function normalizeReport(raw: unknown): NormalizedReport {
  const safe = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;

  const rawScore = Number(safe.authenticityScore);
  const authenticityScore = Number.isFinite(rawScore)
    ? Math.max(0, Math.min(1000, Math.round(rawScore)))
    : 500;

  let verdict: NormalizedReport['verdict'] = 'INCONCLUSIVE / NEEDS MORE PHOTOS';
  if (
    safe.verdict === 'HIGH CONFIDENCE AUTHENTIC' ||
    safe.verdict === 'INCONCLUSIVE / NEEDS MORE PHOTOS' ||
    safe.verdict === 'HIGH COUNTERFEIT RISK'
  ) {
    verdict = safe.verdict;
  } else if (authenticityScore >= 750) {
    verdict = 'HIGH CONFIDENCE AUTHENTIC';
  } else if (authenticityScore < 450) {
    verdict = 'HIGH COUNTERFEIT RISK';
  }

  let confidenceLevel: NormalizedReport['confidenceLevel'] = 'Medium';
  if (safe.confidenceLevel === 'High' || safe.confidenceLevel === 'Medium' || safe.confidenceLevel === 'Low') {
    confidenceLevel = safe.confidenceLevel;
  }

  const priceRaw = (
    safe.priceAnalysis && typeof safe.priceAnalysis === 'object' ? safe.priceAnalysis : {}
  ) as Record<string, unknown>;

  const validAssessments = ['Fair Market', 'Suspiciously Low', 'Overpriced', 'Unknown'];
  const lowGBP = Number(priceRaw.estimatedMarketLowGBP) || 0;
  const highGBP = Number(priceRaw.estimatedMarketHighGBP) || 0;

  const estimatedMarketValueGBP =
    Number(priceRaw.estimatedMarketValueGBP) ||
    (lowGBP > 0 && highGBP > 0 ? (lowGBP + highGBP) / 2 : lowGBP || highGBP || 0);

  const assessment = validAssessments.includes(String(priceRaw.assessment))
    ? String(priceRaw.assessment)
    : typeof priceRaw.priceVerdict === 'string' && priceRaw.priceVerdict.trim()
    ? priceRaw.priceVerdict.trim()
    : 'Unknown';

  const note =
    typeof priceRaw.note === 'string' && priceRaw.note.trim()
      ? priceRaw.note.trim()
      : lowGBP > 0 && highGBP > 0
      ? `Typical authentic range: £${lowGBP.toFixed(0)}–£${highGBP.toFixed(0)}`
      : 'Compare asking price against verified sold listings.';

  const evidenceBreakdown = Array.isArray(safe.evidenceBreakdown) ? safe.evidenceBreakdown : [];
  const observationsFromBreakdown = evidenceBreakdown
    .map((pt: any) => (pt?.area && pt?.observation ? `${pt.area}: ${pt.observation}` : ''))
    .filter(Boolean);

  return {
    identifiedItem:
      typeof safe.identifiedItem === 'string' && safe.identifiedItem.trim()
        ? safe.identifiedItem.trim()
        : 'Unidentified Item',
    brand:
      typeof safe.brand === 'string' && safe.brand.trim()
        ? safe.brand.trim()
        : 'Unknown Brand',
    category:
      typeof safe.category === 'string' && safe.category.trim()
        ? safe.category.trim()
        : 'General Merchandise',
    authenticityScore,
    verdict,
    confidenceLevel,
    summary:
      typeof safe.executiveSummary === 'string' && safe.executiveSummary.trim()
        ? safe.executiveSummary.trim()
        : typeof safe.summary === 'string' && safe.summary.trim()
        ? safe.summary.trim()
        : 'Forensic inspection completed. Review the positive markers and risk indicators below.',
    positiveMarkers: toSafeStringArray(safe.positiveMarkers),
    redFlags: toSafeStringArray(safe.redFlags),
    priceAnalysis: {
      listingPriceGBP: Number(priceRaw.listingPriceGBP) || 0,
      estimatedMarketValueGBP,
      assessment,
      note,
    },
    imageObservations:
      toSafeStringArray(safe.imageObservations).length > 0
        ? toSafeStringArray(safe.imageObservations)
        : observationsFromBreakdown,
    recommendations: toSafeStringArray(safe.missingPhotoRequests || safe.recommendations),
    disputeSummary:
      typeof safe.disputeSummary === 'string' && safe.disputeSummary.trim()
        ? safe.disputeSummary.trim()
        : 'No dispute narrative generated for this item.',
    modelUsed: typeof safe.modelUsed === 'string' ? safe.modelUsed : undefined,
  };
}

export default function ForensicReportCard({
  report,
  batchReports,
  currency = 'GBP',
}: ForensicReportCardProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [copiedDispute, setCopiedDispute] = useState(false);

  const safeBatch = Array.isArray(batchReports) ? batchReports.filter(Boolean) : [];
  const activeRaw = safeBatch.length > 0 ? safeBatch[selectedIndex] || safeBatch[0] : report;

  if (!activeRaw) {
    return null;
  }

  const data = normalizeReport(activeRaw);

  const isAuthentic = data.verdict === 'HIGH CONFIDENCE AUTHENTIC';
  const isFake = data.verdict === 'HIGH COUNTERFEIT RISK';

  const verdictBadgeClass = isAuthentic
    ? 'bg-[#ecfdf5] text-[#065f46] border-[#059669]'
    : isFake
    ? 'bg-[#fff1f2] text-[#9f1239] border-[#e11d48]'
    : 'bg-[#fffbeb] text-[#92400e] border-[#d97706]';

  const scoreColorClass = isAuthentic
    ? 'text-[#047857]'
    : isFake
    ? 'text-[#be123c]'
    : 'text-[#b45309]';

  const progressFillClass = isAuthentic
    ? 'bg-[#059669]'
    : isFake
    ? 'bg-[#e11d48]'
    : 'bg-[#d97706]';

  const handleCopyDispute = () => {
    navigator.clipboard?.writeText(data.disputeSummary);
    setCopiedDispute(true);
    setTimeout(() => setCopiedDispute(false), 2000);
  };

  return (
    <div className="bg-[#ffffff] border-2 border-[#cbd5e1] rounded-2xl shadow-sm overflow-hidden text-[#090d16]">
      {safeBatch.length > 1 && (
        <div className="bg-[#f1f5f9] border-b border-[#cbd5e1] px-4 py-3 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#334155] mr-2">
            <Layers className="w-4 h-4 text-[#1d4ed8]" />
            Batch ({safeBatch.length}):
          </span>
          {safeBatch.map((item, idx) => {
            const norm = normalizeReport(item);
            const active = idx === selectedIndex;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => setSelectedIndex(idx)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                  active
                    ? 'bg-[#1d4ed8] text-[#ffffff] border-[#1d4ed8]'
                    : 'bg-[#ffffff] text-[#090d16] border-[#cbd5e1] hover:border-[#1d4ed8]'
                }`}
              >
                #{idx + 1} {norm.identifiedItem.slice(0, 24)} ({norm.authenticityScore})
              </button>
            );
          })}
        </div>
      )}

      <div className="p-5 sm:p-6 border-b border-[#e2e8f0] bg-[#ffffff]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-bold bg-[#eff6ff] text-[#1e40af] border border-[#bfdbfe]">
                <Tag className="w-3.5 h-3.5" />
                {data.brand} · {data.category}
              </span>
              {data.modelUsed && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-[#f1f5f9] text-[#334155] border border-[#cbd5e1]">
                  <Sparkles className="w-3 h-3 text-[#1d4ed8]" />
                  {data.modelUsed}
                </span>
              )}
            </div>

            <h2 className="text-xl sm:text-2xl font-extrabold text-[#090d16] tracking-tight">
              {data.identifiedItem}
            </h2>
          </div>

          <div className="flex flex-col items-end">
            <div className="text-xs font-bold uppercase tracking-wider text-[#475569]">
              Authenticity Score
            </div>
            <div className={`text-3xl sm:text-4xl font-black ${scoreColorClass}`}>
              {data.authenticityScore}
              <span className="text-base font-bold text-[#64748b]"> / 1000</span>
            </div>
          </div>
        </div>

        <div className="mt-4 w-full h-3 bg-[#e2e8f0] rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-500 ${progressFillClass}`}
            style={{ width: `${Math.min(100, Math.max(2, (data.authenticityScore / 1000) * 100))}%` }}
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <span
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-extrabold border-2 ${verdictBadgeClass}`}
          >
            {isAuthentic ? (
              <ShieldCheck className="w-4 h-4" />
            ) : isFake ? (
              <ShieldAlert className="w-4 h-4" />
            ) : (
              <HelpCircle className="w-4 h-4" />
            )}
            {data.verdict}
          </span>

          <span className="text-xs font-bold text-[#334155]">
            Confidence: <strong className="text-[#090d16]">{data.confidenceLevel}</strong>
          </span>
        </div>

        <p className="mt-4 text-sm sm:text-base text-[#1e293b] leading-relaxed bg-[#f8fafc] p-4 rounded-xl border border-[#e2e8f0]">
          {data.summary}
        </p>
      </div>

      <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-5 border-b border-[#e2e8f0] bg-[#ffffff]">
        <div className="rounded-xl border border-[#a7f3d0] bg-[#ecfdf5] p-4">
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#065f46] uppercase tracking-wider mb-3">
            <CheckCircle2 className="w-4 h-4 text-[#059669]" />
            Authentic Markers ({data.positiveMarkers.length})
          </h3>
          {data.positiveMarkers.length > 0 ? (
            <ul className="space-y-2 text-sm text-[#064e3b]">
              {data.positiveMarkers.map((marker, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="font-bold text-[#059669] mt-0.5">•</span>
                  <span>{marker}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-[#065f46]">
              No definitive positive authentication markers could be verified from the available angles.
            </p>
          )}
        </div>

        <div className="rounded-xl border border-[#fecdd3] bg-[#fff1f2] p-4">
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#9f1239] uppercase tracking-wider mb-3">
            <AlertTriangle className="w-4 h-4 text-[#e11d48]" />
            Red Flags &amp; Anomalies ({data.redFlags.length})
          </h3>
          {data.redFlags.length > 0 ? (
            <ul className="space-y-2 text-sm text-[#881337]">
              {data.redFlags.map((flag, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="font-bold text-[#e11d48] mt-0.5">•</span>
                  <span>{flag}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-[#9f1239]">
              No obvious counterfeit red flags detected in the submitted evidence.
            </p>
          )}
        </div>
      </div>

      <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-5 border-b border-[#e2e8f0] bg-[#ffffff]">
        <div className="rounded-xl border border-[#cbd5e1] bg-[#f8fafc] p-4 space-y-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#334155]">
            Market &amp; Price Benchmark
          </h3>
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <div>
              <span className="text-[#475569] block text-xs">Listing Price</span>
              <strong className="text-base font-extrabold text-[#090d16]">
                {data.priceAnalysis.listingPriceGBP > 0
                  ? formatMoney(data.priceAnalysis.listingPriceGBP, currency)
                  : 'Not provided'}
              </strong>
            </div>
            <div>
              <span className="text-[#475569] block text-xs">Est. Authentic Market</span>
              <strong className="text-base font-extrabold text-[#090d16]">
                {data.priceAnalysis.estimatedMarketValueGBP > 0
                  ? formatMoney(data.priceAnalysis.estimatedMarketValueGBP, currency)
                  : 'Varies'}
              </strong>
            </div>
            <div>
              <span className="text-[#475569] block text-xs">Assessment</span>
              <span className="inline-block px-2 py-0.5 rounded text-xs font-bold bg-[#dbeafe] text-[#1e40af]">
                {data.priceAnalysis.assessment}
              </span>
            </div>
          </div>
          <p className="text-xs text-[#334155] pt-1">{data.priceAnalysis.note}</p>
        </div>

        <div className="rounded-xl border border-[#cbd5e1] bg-[#f8fafc] p-4 space-y-2">
          <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#334155]">
            <Camera className="w-3.5 h-3.5 text-[#1d4ed8]" />
            Inspection Notes &amp; Next Steps
          </h3>
          {data.imageObservations.length > 0 && (
            <ul className="space-y-1 text-xs text-[#1e293b]">
              {data.imageObservations.map((obs, idx) => (
                <li key={idx}>• {obs}</li>
              ))}
            </ul>
          )}
          {data.recommendations.length > 0 ? (
            <ul className="space-y-1 text-xs font-semibold text-[#1e40af] pt-1">
              {data.recommendations.map((rec, idx) => (
                <li key={idx}>→ {rec}</li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-[#475569]">
              Request close-up macro shots of serial tags, stitching, and original receipts before purchasing.
            </p>
          )}
        </div>
      </div>

      <div className="p-5 sm:p-6 bg-[#f8fafc]">
        <div className="flex items-center justify-between gap-2 mb-2">
          <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#334155]">
            <FileText className="w-3.5 h-3.5 text-[#1d4ed8]" />
            eBay / Payment Dispute Evidence Summary
          </h3>
          <button
            type="button"
            onClick={handleCopyDispute}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-[#ffffff] border border-[#cbd5e1] text-[#090d16] hover:border-[#1d4ed8]"
          >
            {copiedDispute ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#059669]" />
                Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy Text
              </>
            )}
          </button>
        </div>
        <p className="text-xs sm:text-sm text-[#1e293b] bg-[#ffffff] p-3.5 rounded-xl border border-[#cbd5e1] leading-relaxed">
          {data.disputeSummary}
        </p>
      </div>
    </div>
  );
}
