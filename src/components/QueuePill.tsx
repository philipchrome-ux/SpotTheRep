import { useEffect, useState } from 'react';
import { Loader2, CheckCircle2, XCircle, X, Layers } from 'lucide-react';
import { subscribeQueue, dismissQueueItem, clearFinishedQueueItems, type QueueItem } from '@/lib/scanQueue';
import { scanLevelById } from '@/lib/scanLevels';

export default function QueuePill() {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => subscribeQueue(setItems), []);

  const active = items.filter((i) => i.status === 'queued' || i.status === 'running');
  const finished = items.filter((i) => i.status === 'done' || i.status === 'failed');
  if (items.length === 0) return null;

  const running = active.find((i) => i.status === 'running');
  const overall = active.length
    ? Math.round(
        (active.reduce((sum, i) => sum + i.progress, 0) / active.length) * 100
      )
    : 100;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[76px] z-40 flex justify-center px-4">
      <div className="ror-card pointer-events-auto w-full max-w-md overflow-hidden animate-slide-up">
        <button
          onClick={() => setExpanded((v) => !v)}
          className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left"
        >
          {active.length > 0 ? (
            <Loader2 size={15} className="shrink-0 animate-spin text-brand" />
          ) : finished.some((f) => f.status === 'failed') ? (
            <XCircle size={15} className="shrink-0 text-red-400" />
          ) : (
            <CheckCircle2 size={15} className="shrink-0 text-brand" />
          )}
          <span className="min-w-0 flex-1 truncate font-display text-xs font-semibold text-slate-100">
            {active.length > 0
              ? `Scanning ${active.length} listing${active.length > 1 ? 's' : ''}${running ? ` — ${running.label}` : ''}`
              : `${finished.length} scan${finished.length > 1 ? 's' : ''} complete`}
          </span>
          {active.length > 0 && (
            <span className="font-mono text-[11px] font-bold text-brand">{overall}%</span>
          )}
          <Layers size={13} className={`shrink-0 text-slate-500 transition ${expanded ? 'rotate-180' : ''}`} />
        </button>

        {active.length > 0 && (
          <div className="h-0.5 bg-ink-800">
            <div
              className="h-full bg-brand transition-all duration-500"
              style={{ width: `${overall}%` }}
            />
          </div>
        )}

        {expanded && (
          <div className="border-t border-ink-800 px-3 py-2">
            {items.map((item) => (
              <div key={item.id} className="flex items-center gap-2 py-1.5">
                {item.status === 'running' && <Loader2 size={13} className="shrink-0 animate-spin text-brand" />}
                {item.status === 'queued' && <span className="h-2 w-2 shrink-0 rounded-full bg-ink-600" />}
                {item.status === 'done' && <CheckCircle2 size={13} className="shrink-0 text-brand" />}
                {item.status === 'failed' && <XCircle size={13} className="shrink-0 text-red-400" />}
                <span className="min-w-0 flex-1 truncate text-xs text-slate-300">{item.label}</span>
                <span className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-slate-500">
                  {item.status === 'done' || item.status === 'failed'
                    ? scanLevelById(item.level).label
                    : item.status}
                </span>
                {(item.status === 'done' || item.status === 'failed') && (
                  <button
                    onClick={() => dismissQueueItem(item.id)}
                    className="shrink-0 text-slate-600 hover:text-slate-300"
                    aria-label="Dismiss"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            ))}
            {finished.length > 1 && (
              <button
                onClick={clearFinishedQueueItems}
                className="mt-1 w-full rounded-lg py-1.5 font-mono text-[10px] uppercase tracking-widest text-slate-500 hover:text-slate-300"
              >
                Clear finished
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
