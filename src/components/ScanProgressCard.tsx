import React, { useState, useEffect } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

export const ENGINES = [
  { id: 'SpotTheRep Flash', desc: 'Fastest default — tuned for speed' },
  { id: 'SpotTheRep Forensic', desc: 'Deeper, stricter forensic pass' },
  { id: 'Claude Specialist', desc: 'Second opinion engine' },
  { id: 'Dual-AI Consensus', desc: 'Two engines, cross-checked verdict' },
];

const PASS_STEPS = [
  'Inspecting logo typography...',
  'Checking stitching density & symmetry...',
  'Verifying serial & date code kerning...',
  'Cross-checking hardware & material grain...',
];

export const EngineAccordion: React.FC<{
  selected: string;
  onSelect: (name: string) => void;
}> = ({ selected, onSelect }) => {
  const [open, setOpen] = useState(true);

  return (
    <div className="pt-2.5 border-t border-slate-100 space-y-2">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between text-xs"
      >
        <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
          ENGINE
        </span>
        <span className="inline-flex items-center gap-1 font-bold text-slate-800">
          {selected}
          {open ? <ChevronUp className="w-3.5 h-3.5 text-slate-400" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-400" />}
        </span>
      </button>

      {open && (
        <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-1.5 space-y-1">
          {ENGINES.map((eng) => {
            const active = selected === eng.id;
            return (
              <button
                key={eng.id}
                type="button"
                onClick={() => { onSelect(eng.id); setOpen(false); }}
                className={`w-full text-left px-3 py-2.5 rounded-xl flex items-start gap-2.5 transition ${
                  active ? 'bg-blue-100/80 text-blue-900' : 'hover:bg-white text-slate-700'
                }`}
              >
                <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${active ? 'bg-blue-600' : 'bg-slate-300'}`} />
                <div>
                  <div className={`text-xs font-extrabold ${active ? 'text-blue-700' : 'text-slate-800'}`}>
                    {eng.id}
                  </div>
                  <div className="text-[11px] text-slate-500">{eng.desc}</div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const ForensicScannerProgress: React.FC<{ previewUrl?: string }> = ({ previewUrl }) => {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setStep((prev) => (prev < 3 ? prev + 1 : prev));
    }, 1100);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm text-center space-y-4">
      <div className="relative w-48 h-48 mx-auto rounded-2xl bg-slate-50 border border-slate-200 overflow-hidden flex items-center justify-center">
        {previewUrl && <img src={previewUrl} alt="" className="w-full h-full object-cover opacity-85" />}
        <span className="absolute top-3 left-3 w-5 h-5 border-t-2 border-l-2 border-blue-600" />
        <span className="absolute top-3 right-3 w-5 h-5 border-t-2 border-r-2 border-blue-600" />
        <span className="absolute bottom-3 left-3 w-5 h-5 border-b-2 border-l-2 border-blue-600" />
        <span className="absolute bottom-3 right-3 w-5 h-5 border-b-2 border-r-2 border-blue-600" />
        <div
          className="absolute inset-x-0 h-0.5 bg-emerald-500 shadow-[0_0_12px_2px_rgba(16,185,129,0.75)] transition-all duration-700"
          style={{ top: `${22 + step * 22}%` }}
        />
      </div>

      <div className="space-y-1">
        <p className="text-sm font-extrabold text-slate-900">{PASS_STEPS[step]}</p>
        <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
          {step + 1} / 4 FORENSIC PASS
        </p>
      </div>

      <div className="grid grid-cols-4 gap-1.5 max-w-xs mx-auto pt-1">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className={`h-1 rounded-full transition-colors ${idx <= step ? 'bg-emerald-500' : 'bg-slate-200'}`}
          />
        ))}
      </div>
    </div>
  );
};
