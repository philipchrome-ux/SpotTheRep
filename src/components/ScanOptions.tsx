import { Gauge, Zap, Microscope, ChevronDown } from 'lucide-react';
import { SCAN_LEVELS, ENGINES, type ScanLevelId, type EngineId } from '@/lib/scanLevels';

interface Props {
  level: ScanLevelId;
  onLevelChange: (id: ScanLevelId) => void;
  engine: EngineId;
  onEngineChange: (id: EngineId) => void;
}

const LEVEL_ICONS = { quick: Zap, standard: Gauge, deep: Microscope } as const;

export default function ScanOptions({
  level,
  onLevelChange,
  engine,
  onEngineChange,
}: Props) {
  const activeLevel = SCAN_LEVELS.find((l) => l.id === level) ?? SCAN_LEVELS[1];
  const activeEngine = ENGINES.find((e) => e.id === engine) ?? ENGINES[0];

  return (
    <div className="space-y-2.5">
      {/* Scan level */}
      <div>
        <div className="mb-1.5 flex items-center justify-between px-1">
          <p className="font-mono text-[10px] uppercase tracking-widest text-slate-500">Scan level</p>
          <p className="font-mono text-[10px] text-slate-500">~{activeLevel.approxSeconds}s</p>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {SCAN_LEVELS.map((l) => {
            const Icon = LEVEL_ICONS[l.id];
            const active = l.id === level;
            return (
              <button
                key={l.id}
                onClick={() => onLevelChange(l.id)}
                className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-2 transition ${
                  active
                    ? 'border-brand bg-brand/10 text-brand'
                    : 'border-ink-700 bg-ink-850 text-slate-400 hover:border-ink-600 hover:text-slate-200'
                }`}
              >
                <Icon size={14} />
                <span className="font-display text-[11px] font-semibold leading-tight">{l.label}</span>
                <span className="font-mono text-[9px] opacity-70">~{l.approxSeconds}s</span>
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 px-1 text-[11px] leading-relaxed text-slate-500">{activeLevel.detail}</p>
      </div>

      {/* Multi-AI engine */}
      <details className="group rounded-xl border border-ink-700 bg-ink-850">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-3.5 py-2.5 [&::-webkit-details-marker]:hidden">
          <span className="font-mono text-[10px] uppercase tracking-widest text-slate-500">Engine</span>
          <span className="ml-auto font-display text-xs font-semibold text-slate-200">{activeEngine.label}</span>
          <ChevronDown size={14} className="text-slate-500 transition group-open:rotate-180" />
        </summary>
        <div className="grid gap-1 px-2 pb-2">
          {ENGINES.map((e) => (
            <button
              key={e.id}
              onClick={() => onEngineChange(e.id)}
              className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition ${
                e.id === engine ? 'bg-brand/10' : 'hover:bg-ink-800'
              }`}
            >
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${e.id === engine ? 'bg-brand' : 'bg-ink-600'}`}
              />
              <span className="min-w-0">
                <span className={`block font-display text-xs font-semibold ${e.id === engine ? 'text-brand' : 'text-slate-200'}`}>
                  {e.label}
                </span>
                <span className="block text-[11px] text-slate-500">{e.detail}</span>
              </span>
            </button>
          ))}
        </div>
      </details>
    </div>
  );
}
