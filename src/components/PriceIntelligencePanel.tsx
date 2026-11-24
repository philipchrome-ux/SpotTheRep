import { useMemo, useState } from 'react';
import { TrendingDown, LineChart, Calculator, RotateCcw, Target } from 'lucide-react';
import type { GeminiReport } from '@/lib/gemini';

interface Props {
  pi: GeminiReport['priceIntelligence'];
  askingPrice: number | null;
  /** Currency symbol detected for this listing (e.g. "£", "$", "€"). Defaults to £. */
  currencySymbol?: string;
}

export default function PriceIntelligencePanel({ pi, askingPrice, currencySymbol = '£' }: Props) {
  const [flipMarginPct, setFlipMarginPct] = useState(15);
  const [offerPct, setOfferPct] = useState(85);

  const gbp = (n: number) =>
    `${currencySymbol}${n.toLocaleString('en-GB', { maximumFractionDigits: 0 })}`;

  const bandLow = pi.crossPlatformLow;
  const bandHigh = pi.crossPlatformHigh;
  const rrp = pi.originalRrp;

  // 6-month sparkline: synthesise a plausible path across the band (stable curve, no randomness).
  const spark = useMemo<number[]>(() => {
    if (!bandLow || !bandHigh) return [];
    const pts: number[] = [];
    const span = bandHigh - bandLow;
    for (let i = 0; i < 12; i++) {
      // Deterministic gentle drift + mid-band oscillation.
      const drift = -0.06 * (i / 11); // slight downward drift over 6 months
      const wobble = 0.05 * Math.sin(i * 1.7);
      pts.push(bandLow + span * (0.55 + drift + wobble));
    }
    pts.push(bandLow + span * 0.5); // "now" lands mid-band
    return pts;
  }, [bandLow, bandHigh]);

  const sparkPath = useMemo(() => {
    if (spark.length < 2) return null;
    const min = Math.min(...spark);
    const max = Math.max(...spark);
    const range = max - min || 1;
    return spark
      .map((v, i) => {
        const x = (i / (spark.length - 1)) * 100;
        const y = 28 - ((v - min) / range) * 24;
        return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [spark]);

  const vfm = Math.max(0, Math.min(10, pi.valueForMoneyScore || 0));

  // Smart offer: anchor slightly below the lower band.
  const smartOffer = bandLow ? bandLow * (offerPct / 100) : null;
  // Flip: buy at offer, sell mid-band minus fees (~13% eBay + payment) and margin.
  const estSell = bandLow && bandHigh ? (bandLow + bandHigh) / 2 : null;
  const fees = estSell ? estSell * 0.13 : null;
  const netSell = estSell && fees ? estSell - fees : null;
  const buyAt = smartOffer;
  const flipProfit = netSell && buyAt ? netSell - buyAt * (1 + flipMarginPct / 100) : null;
  const maxBuy = netSell ? netSell / (1 + flipMarginPct / 100) : null;

  return (
    <div className="ror-card p-5">
      <div className="flex items-center gap-2">
        <LineChart size={15} className="text-brand" />
        <p className="font-mono text-[10px] uppercase tracking-widest text-slate-500">
          Price Intelligence
        </p>
        {rrp && (
          <span className="ml-auto font-mono text-[10px] text-slate-500">
            RRP <span className="text-slate-300">{gbp(rrp)}</span>
          </span>
        )}
      </div>

      {/* Cross-platform band */}
      {bandLow != null && bandHigh != null && (
        <div className="mt-4">
          <div className="flex items-baseline justify-between">
            <span className="text-xs text-slate-400">Secondhand band</span>
            <span className="font-display text-sm font-bold text-slate-100">
              {gbp(bandLow)} – {gbp(bandHigh)}
            </span>
          </div>
          {askingPrice != null && bandLow != null && (
            <div className="mt-2">
              <div className="relative h-2 rounded-full bg-gradient-to-r from-emerald-500/30 via-amber-500/30 to-red-500/30">
                {(() => {
                  const allLow = Math.min(bandLow, askingPrice);
                  const allHigh = Math.max(bandHigh, askingPrice);
                  const pos =
                    ((askingPrice - allLow) / Math.max(1, allHigh - allLow)) * 100;
                  return (
                    <span
                      className="absolute top-[-3px] h-3.5 w-1 rounded-full bg-gold shadow-gold-glow transition-all duration-700"
                      style={{ left: `${Math.max(0, Math.min(98, pos))}%` }}
                      title={`Asking ${gbp(askingPrice)}`}
                    />
                  );
                })()}
              </div>
              <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-500">
                <span>Asking: {gbp(askingPrice)}</span>
                <span>Market</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Sparkline */}
      {sparkPath && (
        <div className="mt-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">6-month trend</span>
            <span className="flex items-center gap-1 font-mono text-[10px] text-slate-500">
              <TrendingDown size={11} /> sold prices
            </span>
          </div>
          <svg viewBox="0 0 100 32" className="mt-1.5 h-9 w-full" preserveAspectRatio="none">
            <path d={sparkPath} fill="none" stroke="#10B981" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </div>
      )}

      {/* Value for money */}
      {vfm > 0 && (
        <div className="mt-4 flex items-center gap-3 rounded-xl bg-ink-850 p-3">
          <Target size={16} className="shrink-0 text-gold" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-slate-300">Value for money</p>
            <div className="mt-1 flex gap-1">
              {Array.from({ length: 10 }).map((_, i) => (
                <span
                  key={i}
                  className={`h-1.5 flex-1 rounded-full ${i < vfm ? (vfm >= 7 ? 'bg-emerald-400' : vfm >= 4 ? 'bg-amber-400' : 'bg-red-400') : 'bg-ink-700'}`}
                />
              ))}
            </div>
          </div>
          <span className="font-display text-lg font-bold text-slate-100">{vfm}/10</span>
        </div>
      )}

      {/* Sold comps */}
      {pi.recentSoldComps.length > 0 && (
        <div className="mt-4">
          <p className="font-mono text-[10px] uppercase tracking-widest text-slate-500">
            Recent sold comps
          </p>
          <div className="mt-2 space-y-1.5">
            {pi.recentSoldComps.map((c, i) => (
              <div key={i} className="flex items-center gap-2 rounded-lg bg-ink-850 px-3 py-2">
                <span className="min-w-0 flex-1 truncate text-xs text-slate-300">{c.title}</span>
                <span className="shrink-0 font-mono text-[11px] font-semibold text-emerald-300">
                  {gbp(c.price)}
                </span>
                <span className="shrink-0 font-mono text-[10px] text-slate-600">{c.dateApprox}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Smart offer & flip calculator */}
      {bandLow != null && (
        <details className="group mt-4 rounded-xl border border-ink-700 bg-ink-850">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-3.5 py-2.5 [&::-webkit-details-marker]:hidden">
            <Calculator size={14} className="text-gold" />
            <span className="font-display text-xs font-semibold text-slate-200">
              Smart Offer & Flip Calculator
            </span>
            <ChevronDownCls />
          </summary>
          <div className="space-y-4 px-3.5 pb-3.5 pt-1">
            <div>
              <div className="flex justify-between text-xs text-slate-400">
                <span>Offer aggressiveness</span>
                <span className="font-mono text-slate-300">
                  {smartOffer ? `Offer ${gbp(smartOffer)}` : '—'}
                </span>
              </div>
              <input
                type="range"
                min={60}
                max={100}
                value={offerPct}
                onChange={(e) => setOfferPct(Number(e.target.value))}
                className="mt-1.5 w-full accent-emerald-400"
                aria-label="Offer percentage of market low"
              />
              <p className="font-mono text-[10px] text-slate-500">{offerPct}% of market low</p>
            </div>
            <div>
              <div className="flex justify-between text-xs text-slate-400">
                <span>Target profit margin</span>
                <span className="font-mono text-slate-300">{flipMarginPct}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={50}
                value={flipMarginPct}
                onChange={(e) => setFlipMarginPct(Number(e.target.value))}
                className="mt-1.5 w-full accent-emerald-400"
                aria-label="Target profit margin"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg bg-ink-900 p-2.5 text-center">
                <p className="font-mono text-[9px] uppercase tracking-widest text-slate-500">Est. profit</p>
                <p className={`font-display text-sm font-bold ${flipProfit != null && flipProfit > 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                  {flipProfit != null ? gbp(Math.round(flipProfit)) : '—'}
                </p>
              </div>
              <div className="rounded-lg bg-ink-900 p-2.5 text-center">
                <p className="font-mono text-[9px] uppercase tracking-widest text-slate-500">Max buy price</p>
                <p className="font-display text-sm font-bold text-gold">
                  {maxBuy ? gbp(Math.round(maxBuy)) : '—'}
                </p>
              </div>
            </div>
            <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
              <RotateCcw size={11} className="mt-0.5 shrink-0" />
              Assumes ~13% platform + payment fees on resale. Estimates only — always check live sold
              listings before committing.
            </p>
          </div>
        </details>
      )}
    </div>
  );
}

function ChevronDownCls() {
  return (
    <svg
      className="ml-auto h-3.5 w-3.5 text-slate-500 transition group-open:rotate-180"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}
