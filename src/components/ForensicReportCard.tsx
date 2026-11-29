import React from "react";
import { ShieldAlert, ShieldCheck, HelpCircle, Check, X, RotateCcw } from "lucide-react";
import { ForensicResult } from "../lib/gemini";

interface ForensicReportCardProps {
  report: ForensicResult;
  onNewScan?: () => void;
}

export const ForensicReportCard: React.FC<ForensicReportCardProps> = ({ report, onNewScan }) => {
  const verdictConfig = {
    AUTHENTIC: {
      bg: "bg-emerald-950",
      badge: "bg-emerald-400 text-slate-950",
      icon: ShieldCheck,
      label: "LIKELY AUTHENTIC",
    },
    REPLICA: {
      bg: "bg-red-950",
      badge: "bg-red-400 text-slate-950",
      icon: ShieldAlert,
      label: "HIGH REPLICA RISK",
    },
    INCONCLUSIVE: {
      bg: "bg-amber-950",
      badge: "bg-amber-300 text-slate-950",
      icon: HelpCircle,
      label: "INCONCLUSIVE — MORE PHOTOS NEEDED",
    },
  }[report.verdict];

  const Icon = verdictConfig.icon;

  return (
    <section className="bg-white border-2 border-slate-950 rounded-2xl overflow-hidden shadow-[4px_4px_0px_#0f172a]">
      {/* High-Contrast Verdict Banner */}
      <div className={`${verdictConfig.bg} text-white p-5 flex items-center justify-between gap-4`}>
        <div className="flex items-center gap-3">
          <Icon className="w-8 h-8 shrink-0 text-white" />
          <div>
            <span
              className={`inline-block px-2.5 py-0.5 rounded text-xs font-black uppercase tracking-wider ${verdictConfig.badge}`}
            >
              {verdictConfig.label}
            </span>
            <h3 className="text-lg font-black mt-1 text-white">{report.identifiedItemName}</h3>
          </div>
        </div>
        <div className="text-right shrink-0">
          <p className="text-[11px] font-extrabold uppercase text-slate-200">Confidence</p>
          <p className="text-2xl font-black text-white">{report.confidenceScore}%</p>
        </div>
      </div>

      {/* Forensic Breakdown */}
      <div className="p-5 space-y-4">
        <p className="text-sm font-bold text-slate-950 leading-relaxed">{report.summary}</p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Passed Markers */}
          <div className="p-3.5 rounded-xl bg-emerald-50 border-2 border-slate-950">
            <h4 className="text-xs font-black uppercase text-emerald-950 mb-2">
              Authentic Markers Detected
            </h4>
            <ul className="space-y-1.5">
              {report.passedChecks.map((point, idx) => (
                <li key={idx} className="flex items-start gap-2 text-xs font-bold text-slate-950">
                  <Check className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5 stroke-[3]" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Red Flags */}
          <div className="p-3.5 rounded-xl bg-red-50 border-2 border-slate-950">
            <h4 className="text-xs font-black uppercase text-red-950 mb-2">
              Anomalies & Red Flags
            </h4>
            <ul className="space-y-1.5">
              {report.redFlags.length > 0 ? (
                report.redFlags.map((flag, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-xs font-bold text-slate-950">
                    <X className="w-4 h-4 text-red-800 shrink-0 mt-0.5 stroke-[3]" />
                    <span>{flag}</span>
                  </li>
                ))
              ) : (
                <li className="text-xs font-bold text-slate-800">
                  No major counterfeit markers observed in submitted photo.
                </li>
              )}
            </ul>
          </div>
        </div>

        {/* High-Contrast New Upload & Scan Action */}
        {onNewScan && (
          <div className="pt-2 border-t-2 border-slate-200">
            <button
              type="button"
              onClick={onNewScan}
              className="w-full py-3 px-4 rounded-xl bg-slate-950 hover:bg-slate-800 text-white font-black text-xs uppercase tracking-wider border-2 border-slate-950 shadow-[3px_3px_0px_#1d4ed8] flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 stroke-[2.5]" />
              Start New Upload & Scan
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
