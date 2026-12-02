import React, { useState } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  XCircle,
  CheckCircle2,
  FileText,
  Download,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Layers,
  DollarSign,
} from 'lucide-react';
import { ForensicResult, CurrencyCode, formatMoney } from '../lib/gemini';

export interface ForensicReportCardProps {
  report: ForensicResult;
  batchReports?: ForensicResult[];
  currency: CurrencyCode;
  onSaveToVault?: (report: ForensicResult) => void;
}

type ReportDepth = 'compact' | 'standard' | 'full';

export default function ForensicReportCard({
  report,
  batchReports,
  currency,
  onSaveToVault,
}: ForensicReportCardProps) {
  const [depth, setDepth] = useState<ReportDepth>('standard');
  const [batchIndex, setBatchIndex] = useState(0);
  const [savedNotice, setSavedNotice] = useState(false);

  const reports = batchReports && batchReports.length > 0 ? batchReports : [report];
  const activeReport = reports[Math.min(batchIndex, reports.length - 1)];

  const score = Math.max(0, Math.min(1000, activeReport.authenticityScore ?? 0));
  const isAuthentic = score >= 750;
  const isCaution = score >= 450 && score < 750;

  const badgeStyles = isAuthentic
    ? 'bg-[#ecfdf5] text-[#065f46] border-[#059669]'
    : isCaution
    ? 'bg-[#fffbeb] text-[#92400e] border-[#d97706]'
    : 'bg-[#fef2f2] text-[#991b1b] border-[#dc2626]';

  const barColor = isAuthentic
    ? 'bg-[#059669]'
    : isCaution
    ? 'bg-[#d97706]'
    : 'bg-[#dc2626]';

  const handleExportDisputePack = () => {
    const content = [
      'SPOTTHEREP FORENSIC AUTHENTICITY & DISPUTE DOSSIER',
      `Generated: ${new Date().toISOString()}`,
      `Identified Item: ${activeReport.identifiedItem}`,
      `Category: ${activeReport.category}`,
      `Verdict: ${activeReport.verdict} (${score}/1000 — Confidence: ${activeReport.confidenceLevel})`,
      '',
      'EXECUTIVE SUMMARY:',
      activeReport.summary,
      '',
      'RED FLAGS:',
      ...(activeReport.redFlags.length ? activeReport.redFlags.map((f) => `- ${f}`) : ['- None detected']),
      '',
      'POSITIVE AUTHENTICITY SIGNALS:',
      ...(activeReport.positiveSignals.length ? activeReport.positiveSignals.map((p) => `- ${p}`) : ['- None noted']),
      '',
      'BUYER PROTECTION / DISPUTE STATEMENT:',
      activeReport.disputeEvidenceText,
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SpotTheRep-Dossier-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSave = () => {
    if (onSaveToVault) {
      onSaveToVault(activeReport);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2000);
    }
  };

  return (
    <div className="bg-[#ffffff] border-2 border-[#090d16] rounded-2xl p-6 shadow-md space-y-5 text-[#090d16]">
      {/* Batch Switcher Header */}
      {reports.length > 1 && (
        <div className="flex items-center justify-between bg-[#f1f5f9] border border-[#cbd5e1] rounded-xl px-4 py-2.5">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase text-[#090d16]">
            <Layers className="w-4 h-4 text-[#1d4ed8]" />
            <span>
              Batch Report {batchIndex + 1} of {reports.length}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={batchIndex === 0}
              onClick={() => setBatchIndex((i) => Math.max(0, i - 1))}
              className="p-1.5 rounded-lg bg-[#ffffff] border border-[#cbd5e1] disabled:opacity-40"
              aria-label="Previous report"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={batchIndex === reports.length - 1}
              onClick={() => setBatchIndex((i) => Math.min(reports.length - 1, i + 1))}
              className="p-1.5 rounded-lg bg-[#ffffff] border border-[#cbd5e1] disabled:opacity-40"
              aria-label="Next report"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Top Verdict & Depth Switcher */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b-2 border-[#e2e8f0] pb-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold border-2 ${badgeStyles}`}>
              {isAuthentic ? (
                <ShieldCheck className="w-4 h-4" />
              ) : isCaution ? (
                <AlertTriangle className="w-4 h-4" />
              ) : (
                <XCircle className="w-4 h-4" />
              )}
              {activeReport.verdict}
            </span>
            <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#f1f5f9] text-[#334155]">
              {activeReport.category}
            </span>
            <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#eff6ff] text-[#1d4ed8]">
              Confidence: {activeReport.confidenceLevel}
            </span>
          </div>
          <h2 className="text-xl font-extrabold text-[#090d16]">
            {activeReport.identifiedItem}
          </h2>
        </div>

        {/* Depth Toggle */}
        <div className="flex items-center gap-1 bg-[#f1f5f9] p-1 rounded-xl border border-[#cbd5e1] self-start">
          {(['compact', 'standard', 'full'] as ReportDepth[]).map((level) => (
            <button
              key={level}
              type="button"
              onClick={() => setDepth(level)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-colors ${
                depth === level
                  ? 'bg-[#1d4ed8] text-[#ffffff]'
                  : 'text-[#090d16] hover:bg-[#e2e8f0]'
              }`}
            >
              {level}
            </button>
          ))}
        </div>
      </div>

      {/* 0-1000 Authenticity Index Meter */}
      <div className="bg-[#f8fafc] border border-[#cbd5e1] rounded-xl p-4 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold uppercase tracking-wider text-[#334155]">
            SpotTheRep Authenticity Index
          </span>
          <span className="text-lg font-black text-[#090d16]">
            {score} <span className="text-xs font-bold text-[#475569]">/ 1000</span>
          </span>
        </div>
        <div className="w-full h-3 bg-[#e2e8f0] rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${barColor}`}
            style={{ width: `${(score / 1000) * 100}%` }}
          />
        </div>
        <p className="text-sm text-[#090d16] font-medium pt-1">
          {activeReport.summary}
        </p>
      </div>

      {/* Price Intelligence (Standard & Full) */}
      {depth !== 'compact' && activeReport.priceAnalysis && (
        <div className="border-2 border-[#cbd5e1] rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase text-[#1d4ed8]">
              <DollarSign className="w-4 h-4" />
              Price &amp; Market Benchmark
            </span>
            <span className="text-xs font-extrabold px-2.5 py-0.5 rounded bg-[#eff6ff] text-[#1d4ed8]">
              {activeReport.priceAnalysis.verdict}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-3 pt-1">
            <div className="bg-[#f1f5f9] p-2.5 rounded-lg">
              <p className="text-[11px] font-bold text-[#475569]">Listing Price</p>
              <p className="text-sm font-extrabold text-[#090d16]">
                {formatMoney(activeReport.priceAnalysis.listingPriceGBP, currency)}
              </p>
            </div>
            <div className="bg-[#f1f5f9] p-2.5 rounded-lg">
              <p className="text-[11px] font-bold text-[#475569]">Market Avg</p>
              <p className="text-sm font-extrabold text-[#090d16]">
                {formatMoney(activeReport.priceAnalysis.marketAverageGBP, currency)}
              </p>
            </div>
            <div className="bg-[#f1f5f9] p-2.5 rounded-lg">
              <p className="text-[11px] font-bold text-[#475569]">Expected Range</p>
              <p className="text-sm font-extrabold text-[#090d16]">
                {formatMoney(activeReport.priceAnalysis.marketLowGBP, currency)} –{' '}
                {formatMoney(activeReport.priceAnalysis.marketHighGBP, currency)}
              </p>
            </div>
          </div>
          <p className="text-xs text-[#334155] pt-1">
            {activeReport.priceAnalysis.explanation}
          </p>
        </div>
      )}

      {/* Evidence Breakdown (Standard & Full) */}
      {depth !== 'compact' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="border border-[#fca5a5] bg-[#fef2f2]/50 rounded-xl p-4 space-y-2">
            <h3 className="text-xs font-extrabold uppercase text-[#991b1b]">
              Risk Indicators &amp; Red Flags ({activeReport.redFlags.length})
            </h3>
            {activeReport.redFlags.length === 0 ? (
              <p className="text-xs text-[#334155]">No critical counterfeit red flags identified.</p>
            ) : (
              <ul className="space-y-1.5 text-xs text-[#090d16] list-disc pl-4">
                {activeReport.redFlags.map((flag, idx) => (
                  <li key={idx}>{flag}</li>
                ))}
              </ul>
            )}
          </div>

          <div className="border border-[#6ee7b7] bg-[#ecfdf5]/50 rounded-xl p-4 space-y-2">
            <h3 className="text-xs font-extrabold uppercase text-[#065f46]">
              Verified Positive Markers ({activeReport.positiveSignals.length})
            </h3>
            {activeReport.positiveSignals.length === 0 ? (
              <p className="text-xs text-[#334155]">Limited verifiable markers visible in listing.</p>
            ) : (
              <ul className="space-y-1.5 text-xs text-[#090d16] list-disc pl-4">
                {activeReport.positiveSignals.map((sig, idx) => (
                  <li key={idx}>{sig}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Full Forensic Matrix & Dispute Pack */}
      {depth === 'full' && (
        <div className="space-y-4 pt-2 border-t border-[#e2e8f0]">
          {activeReport.evidenceMarkers.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-extrabold uppercase text-[#090d16]">
                Detailed Inspection Checklist
              </h3>
              <div className="divide-y divide-[#e2e8f0] border border-[#cbd5e1] rounded-xl overflow-hidden">
                {activeReport.evidenceMarkers.map((m, idx) => (
                  <div key={idx} className="p-3 bg-[#ffffff] flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-extrabold text-[#090d16]">{m.category}</p>
                      <p className="text-xs text-[#334155] mt-0.5">{m.observation}</p>
                    </div>
                    <span
                      className={`text-[11px] font-extrabold uppercase px-2 py-0.5 rounded shrink-0 ${
                        m.status === 'pass'
                          ? 'bg-[#ecfdf5] text-[#065f46]'
                          : m.status === 'warning'
                          ? 'bg-[#fffbeb] text-[#92400e]'
                          : 'bg-[#fef2f2] text-[#991b1b]'
                      }`}
                    >
                      {m.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-[#f8fafc] border border-[#cbd5e1] rounded-xl p-4 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase text-[#090d16]">
              <FileText className="w-4 h-4 text-[#1d4ed8]" />
              Buyer Dispute &amp; Claim Statement
            </div>
            <p className="text-xs text-[#334155] leading-relaxed">
              {activeReport.disputeEvidenceText}
            </p>
          </div>
        </div>
      )}

      {/* Action Footer */}
      <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[#e2e8f0]">
        {onSaveToVault && (
          <button
            type="button"
            onClick={handleSave}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl border-2 border-[#090d16] text-xs font-bold text-[#090d16] hover:bg-[#f1f5f9]"
          >
            {savedNotice ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-[#059669]" />
                Saved to Vault
              </>
            ) : (
              <>
                <Bookmark className="w-4 h-4" />
                Save to Vault
              </>
            )}
          </button>
        )}
        <button
          type="button"
          onClick={handleExportDisputePack}
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1d4ed8] text-[#ffffff] text-xs font-bold hover:bg-[#1e40af]"
        >
          <Download className="w-4 h-4" />
          Export Dispute Pack (.TXT)
        </button>
      </div>
    </div>
  );
}
