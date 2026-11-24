import { useMemo, useState } from 'react';
import {
  BookmarkCheck,
  Trash2,
  ArrowUpRight,
  MousePointerClick,
  TrendingUp,
  Columns2,
  X,
  ChevronLeft,
  Award,
} from 'lucide-react';
import type { ReactNode } from 'react';
import {
  listSavedChecks,
  deleteSavedCheck,
  getEpnStats,
  trackEpnClick,
  type SavedCheck,
} from '@/lib/savedChecks';
import { VERDICT_META } from '@/components/ReportCard';
import type { Verdict } from '@/lib/gemini';

interface Props {
  savedVersion: number;
  onDelete: () => void;
}

export default function SavedChecks({ savedVersion, onDelete }: Props) {
  const [detail, setDetail] = useState<SavedCheck | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);

  const saved = useMemo(() => listSavedChecks(), [savedVersion]);
  const stats = useMemo(() => getEpnStats(), [savedVersion]);

  const compareItems = compareIds
    .map((id) => saved.find((c) => c.id === id))
    .filter((c): c is SavedCheck => Boolean(c));

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return [prev[1], prev[2], id];
      return [...prev, id];
    });
  };

  const handleDelete = (id: string) => {
    deleteSavedCheck(id);
    setCompareIds((prev) => prev.filter((x) => x !== id));
    setDetail((d) => (d?.id === id ? null : d));
    onDelete();
  };

  if (detail) {
    return (
      <div className="animate-fade-up space-y-4">
        <button
          onClick={() => setDetail(null)}
          className="flex items-center gap-1.5 text-sm font-semibold text-slate-400 transition hover:text-slate-200"
        >
          <ChevronLeft size={16} />
          All saved checks
        </button>
        <SavedCheckCard check={detail} />
        {detail.listingUrl && (
          <a
            href={detail.listingUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackEpnClick(detail.listingTitle)}
            className="flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 font-display text-sm font-semibold text-ink-950 transition hover:bg-brand-soft active:scale-[0.98]"
          >
            <ArrowUpRight size={16} />
            Buy on eBay
          </a>
        )}
        {detail.listingUrl && (
          <p className="text-center text-[11px] leading-relaxed text-slate-500">
            As an eBay Partner, SpotTheRep may earn a commission from qualifying purchases.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="animate-fade-up space-y-5">
      {/* Commission analytics dashboard */}
      <div className="rounded-3xl border border-ink-700 bg-ink-900 p-5 shadow-card">
        <div className="flex items-center gap-2">
          <MousePointerClick size={16} className="text-brand" />
          <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-slate-200">
            eBay click analytics
          </h3>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-brand/5 p-4">
            <p className="font-mono text-[11px] uppercase tracking-widest text-slate-500">
              Total clicks
            </p>
            <p className="mt-1 font-display text-3xl font-bold text-slate-50">{stats.total}</p>
          </div>
          <div className="rounded-2xl bg-brand/5 p-4">
            <p className="font-mono text-[11px] uppercase tracking-widest text-slate-500">
              This week
            </p>
            <p className="mt-1 font-display text-3xl font-bold text-slate-50">{stats.thisWeek}</p>
          </div>
        </div>
        {stats.topListings.length > 0 && (
          <div className="mt-4">
            <p className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-widest text-slate-500">
              <TrendingUp size={12} />
              Most clicked listings
            </p>
            <ul className="mt-2 space-y-1.5">
              {stats.topListings.map((item) => (
                <li key={item.title} className="flex items-center gap-2 text-sm">
                  <span className="truncate text-slate-300">{item.title}</span>
                  <span className="ml-auto shrink-0 rounded-full bg-ink-800 px-2 py-0.5 font-mono text-[11px] text-slate-400">
                    {item.count}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {stats.total === 0 && (
          <p className="mt-3 text-sm leading-relaxed text-slate-500">
            Every time you open a listing from a saved check with “Buy on eBay”, the click is
            counted here for your eBay Partner Network commission tracking.
          </p>
        )}
      </div>

      {/* Compare bar */}
      {compareItems.length > 0 && (
        <div className="rounded-2xl border border-brand/30 bg-brand/5 p-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-200">
              Comparing {compareItems.length} of 3 listings
            </p>
            <button
              onClick={() => setCompareIds([])}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-ink-800 hover:text-slate-200"
              aria-label="Clear comparison"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Saved list */}
      {saved.length === 0 ? (
        <div className="rounded-2xl border border-ink-800 bg-ink-900/60 p-6 text-center">
          <BookmarkCheck size={24} className="mx-auto text-slate-600" />
          <p className="mt-2 text-sm leading-relaxed text-slate-500">
            No saved checks yet. Completed report cards are saved here automatically — available
            offline and ready to compare.
          </p>
        </div>
      ) : compareItems.length >= 2 ? (
        <CompareTable items={compareItems.slice(0, 3)} onClear={() => setCompareIds([])} />
      ) : (
        <ul className="space-y-2">
          {saved.map((check) => {
            const meta = VERDICT_META[check.report.verdict as Verdict] ?? VERDICT_META['Inconclusive - More Photos Needed'];
            return (
              <li
                key={check.id}
                className={`flex items-center gap-3 rounded-2xl border bg-ink-900/60 p-3 transition ${
                  compareIds.includes(check.id) ? 'border-brand' : 'border-ink-800'
                }`}
              >
                {check.imageUrl ? (
                  <img
                    src={check.imageUrl}
                    alt=""
                    className="h-12 w-12 shrink-0 rounded-xl object-cover"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.visibility = 'hidden';
                    }}
                  />
                ) : (
                  <div className="h-12 w-12 shrink-0 rounded-xl bg-ink-800" />
                )}
                <button onClick={() => setDetail(check)} className="min-w-0 flex-1 text-left">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${meta.bar}`} />
                    <p className="truncate text-sm font-medium text-slate-200">
                      {check.listingTitle || 'Untitled listing'}
                    </p>
                  </div>
                  <p className="mt-0.5 font-mono text-xs text-slate-500">
                    {check.report.verdict} · {check.report.confidenceScore}% ·{' '}
                    {new Date(check.savedAt).toLocaleDateString('en-GB', {
                      day: 'numeric',
                      month: 'short',
                    })}
                  </p>
                </button>
                {check.listingUrl && (
                  <button
                    onClick={() => toggleCompare(check.id)}
                    aria-label="Toggle comparison"
                    className={`rounded-lg p-2 transition ${
                      compareIds.includes(check.id)
                        ? 'bg-brand text-ink-950'
                        : 'text-slate-600 hover:bg-ink-800 hover:text-slate-300'
                    }`}
                  >
                    <Columns2 size={15} />
                  </button>
                )}
                <button
                  onClick={() => handleDelete(check.id)}
                  aria-label="Delete saved check"
                  className="rounded-lg p-2 text-slate-600 transition hover:bg-ink-800 hover:text-red-400"
                >
                  <Trash2 size={15} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function CompareTable({ items, onClear }: { items: SavedCheck[]; onClear: () => void }) {
  const safestId = useMemo(() => {
    const score = (c: SavedCheck) => {
      const r = c.report;
      let s = r.confidenceScore;
      if (r.verdict !== 'Likely Authentic') s -= 60;
      if (r.priceAnomalyAlert) s -= 12;
      s -= r.redFlags.length * 4;
      s += r.positiveIndicators.length * 2;
      const risk = r.stolenOrStockPhotoRisk?.level;
      if (risk === 'High') s -= 15;
      else if (risk === 'Medium') s -= 7;
      return s;
    };
    return items.reduce((best, c) => (score(c) > score(best) ? c : best), items[0]).id;
  }, [items]);

  const rows: { label: string; render: (c: SavedCheck) => ReactNode }[] = [
    {
      label: 'Marketplace',
      render: (c) => <span className="text-slate-300">{platformOf(c)}</span>,
    },
    {
      label: 'Confidence',
      render: (c) => (
        <span className="font-display text-base font-bold text-slate-100">{c.report.confidenceScore}%</span>
      ),
    },
    {
      label: 'Price vs market',
      render: (c) => (
        <span className={`text-xs leading-snug ${c.report.priceAnomalyAlert ? 'text-amber-300' : 'text-emerald-300'}`}>
          {c.report.priceAnomalyAlert ? 'Flagged' : 'No anomaly'}
        </span>
      ),
    },
    {
      label: 'Seller risk',
      render: (c) => (
        <span className="text-xs leading-snug text-slate-300">
          {c.report.sellerRiskAssessment?.slice(0, 80) ?? '—'}
        </span>
      ),
    },
    {
      label: 'Checks passed',
      render: (c) => (
        <span className="text-xs text-slate-300">
          <span className="font-semibold text-emerald-400">{c.report.positiveIndicators.length} ok</span>
          {' / '}
          <span className="font-semibold text-red-400">{c.report.redFlags.length} flags</span>
        </span>
      ),
    },
  ];

  return (
    <div className="rounded-3xl border border-ink-700 bg-ink-900 p-4 shadow-card">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-slate-200">
          Side-by-side comparison
        </h3>
        <button
          onClick={onClear}
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-ink-800 hover:text-slate-200"
          aria-label="Clear comparison"
        >
          <X size={14} />
        </button>
      </div>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[420px] border-collapse">
          <thead>
            <tr>
              <th className="w-20" />
              {items.map((c) => (
                <th key={c.id} className="px-1 pb-2 align-bottom">
                  {c.imageUrl ? (
                    <img src={c.imageUrl} alt="" className="mx-auto h-16 w-16 rounded-xl object-cover" />
                  ) : (
                    <div className="mx-auto h-16 w-16 rounded-xl bg-ink-800" />
                  )}
                  {c.id === safestId && (
                    <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-emerald-300">
                      <Award size={10} />
                      Safest pick
                    </span>
                  )}
                  <p className="mt-1 line-clamp-2 text-[11px] font-medium leading-tight text-slate-300">
                    {c.listingTitle || 'Untitled'}
                  </p>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="border-t border-ink-800">
                <td className="py-2.5 pr-2 align-top font-mono text-[10px] uppercase tracking-wider text-slate-500">
                  {row.label}
                </td>
                {items.map((c) => (
                  <td key={c.id} className="px-1 py-2.5 align-top text-center">
                    {row.render(c)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function platformOf(c: SavedCheck): string {
  if (c.listingUrl?.includes('ebay.')) return 'eBay';
  if (c.listingUrl?.includes('vinted.')) return 'Vinted';
  if (c.listingUrl?.includes('depop.')) return 'Depop';
  if (c.listingUrl?.includes('vestiaire')) return 'Vestiaire';
  if (c.listingUrl?.includes('stockx.')) return 'StockX';
  if (c.listingUrl?.includes('grailed.')) return 'Grailed';
  if (c.listingUrl?.includes('chrono24.')) return 'Chrono24';
  return 'Saved scan';
}

function SavedCheckCard({ check, compact }: { check: SavedCheck; compact?: boolean }) {  const meta = VERDICT_META[check.report.verdict as Verdict] ?? VERDICT_META['Inconclusive - More Photos Needed'];
  const VerdictIcon = meta.icon;
  return (
    <div className={`rounded-3xl border ${meta.ring} ${meta.badgeBg} p-4 shadow-card`}>
      <span
        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider ${meta.badgeBg} ${meta.badgeText}`}
      >
        <VerdictIcon size={12} />
        {check.report.verdict}
      </span>
      <p className="mt-2 line-clamp-2 text-sm font-medium text-slate-100">
        {check.listingTitle || 'Untitled listing'}
      </p>
      <p className="mt-1 font-display text-lg font-bold text-slate-50">
        {check.report.confidenceScore}% confidence
      </p>
      <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-slate-300">
        {check.report.summary}
      </p>
      {!compact && (
        <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-xl bg-emerald-500/10 p-2">
            <p className="font-mono text-[10px] uppercase tracking-widest text-emerald-400">
              Positive
            </p>
            <p className="font-display text-base font-bold text-slate-100">
              {check.report.positiveIndicators.length}
            </p>
          </div>
          <div className="rounded-xl bg-red-500/10 p-2">
            <p className="font-mono text-[10px] uppercase tracking-widest text-red-400">
              Red flags
            </p>
            <p className="font-display text-base font-bold text-slate-100">
              {check.report.redFlags.length}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
