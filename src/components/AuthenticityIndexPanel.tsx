import { ShieldCheck, Scale, Tag, UserCheck, PoundSterling } from 'lucide-react';
import type { GeminiReport } from '@/lib/gemini';

interface Props {
  index: GeminiReport['authenticityIndex'];
}

const SUBS = [
  { key: 'visualCraftsmanship', max: 400, label: 'Visual Craftsmanship', icon: ShieldCheck, cls: 'bg-brand' },
  { key: 'tagSerialProvenance', max: 250, label: 'Tag & Serial Provenance', icon: Tag, cls: 'bg-gold' },
  { key: 'sellerTrust', max: 200, label: 'Seller Trust', icon: UserCheck, cls: 'bg-sky-400' },
  { key: 'marketPriceAlignment', max: 150, label: 'Market Price Alignment', icon: PoundSterling, cls: 'bg-amber-400' },
] as const;

export function indexTier(total: number): { label: string; cls: string; bar: string } {
  if (total >= 800) return { label: 'Elite Confidence', cls: 'text-emerald-400', bar: 'bg-emerald-400' };
  if (total >= 600) return { label: 'Solid Signals', cls: 'text-emerald-300', bar: 'bg-emerald-400/80' };
  if (total >= 400) return { label: 'Mixed Signals', cls: 'text-amber-400', bar: 'bg-amber-400' };
  return { label: 'High Risk', cls: 'text-red-400', bar: 'bg-red-400' };
}

export default function AuthenticityIndexPanel({ index }: Props) {
  const total = Math.max(0, Math.min(1000, index.total || 0));
  const tier = indexTier(total);

  return (
    <div className="ror-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-widest text-slate-500">
            SpotTheRep Authenticity Index
          </p>
          <div className="mt-1 flex items-end gap-2">
            <span className={`font-display text-4xl font-bold leading-none ${tier.cls}`}>{total}</span>
            <span className="pb-0.5 font-mono text-xs text-slate-500">/1000</span>
          </div>
          <p className={`mt-1 font-mono text-[11px] font-semibold uppercase tracking-wider ${tier.cls}`}>
            {tier.label}
          </p>
        </div>
        <Scale size={22} className="shrink-0 text-slate-600" />
      </div>

      <div className="mt-5 space-y-3.5">
        {SUBS.map(({ key, max, label, icon: Icon, cls }) => {
          const raw = index[key] ?? 0;
          const val = Math.max(0, Math.min(max, raw));
          const pct = Math.round((val / max) * 100);
          return (
            <div key={key}>
              <div className="flex items-center gap-1.5">
                <Icon size={12} className="shrink-0 text-slate-500" />
                <span className="min-w-0 flex-1 truncate text-xs font-medium text-slate-300">{label}</span>
                <span className="font-mono text-[11px] text-slate-400">
                  {val}<span className="text-slate-600">/{max}</span>
                </span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ink-800">
                <div
                  className={`h-full rounded-full ${cls} transition-all duration-[1200ms] ease-out`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
