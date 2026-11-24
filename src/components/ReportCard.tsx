import { useState } from 'react';
import {
  ShieldCheck,
  CircleAlert,
  AlertTriangle,
  CheckCircle2,
  Circle,
  MessageCircleQuestion,
  RotateCcw,
  ChevronDown,
  ExternalLink,
  Share2,
  ShieldAlert,
  ImageOff,
  Copy,
  CopyCheck,
  ScanSearch,
  Search,
  Camera,
  QrCode,
  FileWarning,
  UserCheck,
} from 'lucide-react';
import type { GeminiReport, Verdict } from '@/lib/gemini';
import AuthenticityIndexPanel from '@/components/AuthenticityIndexPanel';
import PriceIntelligencePanel from '@/components/PriceIntelligencePanel';
import {
  ThreatMeter,
  StockPhotoRiskCard,
  BuyerProtectionGuardrail,
} from '@/components/ThreatAndProtection';
import { downloadCertificate, shareCertificate, downloadSellerCertificate } from '@/lib/certificate';
import { generateDisputePack } from '@/lib/disputePack';
import { MODEL_PRESETS } from '@/lib/presets';
import { marketplaceById } from '@/lib/marketplaces';

export const VERDICT_META: Record<
  Verdict,
  {
    label: string;
    badgeBg: string;
    badgeText: string;
    ring: string;
    bar: string;
    icon: typeof ShieldCheck;
  }
> = {
  'Likely Authentic': {
    label: 'Likely Authentic',
    badgeBg: 'bg-emerald-500/15',
    badgeText: 'text-emerald-400',
    ring: 'border-emerald-500/40',
    bar: 'bg-emerald-400',
    icon: ShieldCheck,
  },
  'Inconclusive - More Photos Needed': {
    label: 'Inconclusive',
    badgeBg: 'bg-amber-500/15',
    badgeText: 'text-amber-400',
    ring: 'border-amber-500/40',
    bar: 'bg-amber-400',
    icon: CircleAlert,
  },
  'High Risk / Likely Counterfeit': {
    label: 'High Risk / Likely Counterfeit',
    badgeBg: 'bg-red-500/15',
    badgeText: 'text-red-400',
    ring: 'border-red-500/40',
    bar: 'bg-red-400',
    icon: AlertTriangle,
  },
};

interface Props {
  report: GeminiReport;
  imageUrls: string[];
  listingUrl?: string | null;
  caseId?: string;
  scannedAt?: string;
  platform?: string;
  askingPrice?: number | null;
  presetId?: string | null;
  onPresetChange?: (id: string | null) => void;
  onBuyClick?: () => void;
  onExpertReview?: () => void;
  onReset: () => void;
}

export default function ReportCard({
  report,
  imageUrls,
  listingUrl,
  caseId,
  scannedAt,
  platform,
  askingPrice,
  presetId,
  onPresetChange,
  onBuyClick,
  onExpertReview,
  onReset,
}: Props) {
  const meta = VERDICT_META[report.verdict];
  const VerdictIcon = meta.icon;
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [askedSteps, setAskedSteps] = useState<Set<number>>(new Set());
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [copiedDraft, setCopiedDraft] = useState(false);

  const lensUrl = `https://lens.google.com/uploadbyurl?url=${encodeURIComponent(listingUrl ?? '')}`;

  // Currency auto-detection: trust the symbol Gemini used in its own price
  // strings, falling back to the listing's marketplace TLD.
  const currencySymbol = (() => {
    const allPrices = [
      report.estimatedMarketValue ?? '',
      report.priceAnomalyAlert ?? '',
    ].join(' ');
    if (allPrices.includes('$')) return '$';
    if (allPrices.includes('\u20ac')) return '\u20ac';
    if (allPrices.includes('\u00a3')) return '\u00a3';
    if (listingUrl && /\.co\.uk/i.test(listingUrl)) return '\u00a3';
    if (listingUrl && /\.com/i.test(listingUrl)) return '$';
    return '\u00a3';
  })();

  const priceRange = (() => {
    if (!report.estimatedMarketValue) return null;
    const nums = (report.estimatedMarketValue.match(/\d[\d,]*/g) || []).map((n) =>
      parseFloat(n.replace(/,/g, ''))
    );
    if (nums.length === 0) return null;
    const min = Math.min(...nums);
    const max = Math.max(...nums, min * 1.2);
    return { min, max };
  })();

  const needsAlternative =
    report.verdict !== 'Likely Authentic' || !!report.priceAnomalyAlert;

  const showExpertCard =
    !!onExpertReview &&
    (report.verdict === 'Inconclusive - More Photos Needed' ||
      /watch|handbag|jewel|necklace|bracelet|rolex|omega|cartier|chanel|ring|earring/i.test(
        report.itemIdentified || ''
      ));

  const copySellerDraft = async () => {
    if (!report.sellerMessageDraft) return;
    try {
      const badge = `Verified via SpotTheRep — Certificate ID: ${caseId ?? 'STR-XXXXX'}`;
      await navigator.clipboard.writeText(`${report.sellerMessageDraft}\n\n${badge}`);
      setCopiedDraft(true);
      setTimeout(() => setCopiedDraft(false), 2500);
    } catch {
      setShareError('Could not copy the message - long-press to copy it manually.');
    }
  };

  const toggleStep = (i: number) => {
    setAskedSteps((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  };

  const handleSellerQr = async () => {
    if (!caseId) return;
    setSharing(true);
    setShareError(null);
    try {
      await downloadSellerCertificate({
        caseId,
        scannedAt: scannedAt ?? new Date().toISOString(),
        report,
        imageUrl: imageUrls[0] ?? null,
      });
    } catch (e) {
      setShareError(
        e instanceof Error ? e.message : 'Could not create the seller certificate.'
      );
    } finally {
      setSharing(false);
    }
  };

  const handleShare = async (mode: 'download' | 'share') => {
    if (!caseId) return;
    setSharing(true);
    setShareError(null);
    try {
      const input = {
        caseId,
        scannedAt: scannedAt ?? new Date().toISOString(),
        report,
        imageUrl: imageUrls[0] ?? null,
      };
      if (mode === 'share') await shareCertificate(input);
      else await downloadCertificate(input);
    } catch (e) {
      setShareError(
        e instanceof Error ? e.message : 'Could not create the certificate. Try again.'
      );
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="view-enter space-y-4">
      {/* Bento top row: gauge + item identity */}
      <div className="grid gap-4 sm:grid-cols-2">
        {/* Top-left: animated radial confidence gauge + verdict badge */}
        <div className={`ror-card flex flex-col items-center justify-center p-8 ${meta.ring} ${meta.badgeBg}`}>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-center font-mono text-[11px] font-semibold uppercase tracking-wider ${meta.badgeBg} ${meta.badgeText}`}
          >
            <VerdictIcon size={13} />
            {meta.label}
          </span>
          <div className="relative mt-5 h-36 w-36">
            <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
              <circle cx="60" cy="60" r="50" fill="none" stroke="currentColor" strokeWidth="9" className="text-ink-800" />
              <circle
                cx="60"
                cy="60"
                r="50"
                fill="none"
                stroke="currentColor"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={`${(report.confidenceScore / 100) * 314} 314`}
                className={`${meta.bar} transition-all duration-[1200ms] ease-out`}
                style={{ filter: 'drop-shadow(0 0 8px currentColor)' }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-3xl font-bold text-slate-50">{report.confidenceScore}%</span>
              <span className="font-mono text-[9px] uppercase tracking-widest text-slate-500">confidence</span>
            </div>
          </div>
          {report.summary && (
            <p className="mt-4 text-center text-sm leading-relaxed text-slate-300">{report.summary}</p>
          )}
        </div>

        {/* Top-right: item identity, marketplace, price panel, stock risk */}
        <div className="ror-card flex flex-col p-8">
          <p className="font-mono text-[11px] uppercase tracking-widest text-slate-500">Item authenticated</p>
          <h2 className="mt-1 font-display text-xl font-bold leading-snug text-slate-50">
            {report.itemIdentified || 'Unidentified item'}
          </h2>
          {platform && marketplaceById(platform) && (
            <span
              className={`mt-3 inline-flex w-fit items-center rounded-full border px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider ${
                marketplaceById(platform)!.badge.bg
              } ${marketplaceById(platform)!.badge.text} ${marketplaceById(platform)!.badge.border}`}
            >
              {marketplaceById(platform)!.label}
            </span>
          )}
          {report.estimatedMarketValue && (
            <div className="mt-5 rounded-2xl bg-brand/5 p-4">
              <p className="font-mono text-[11px] uppercase tracking-widest text-slate-500">
                Fair market value
              </p>
              <p className="mt-1 font-display text-lg font-bold text-slate-100">
                {report.estimatedMarketValue}
              </p>
              {priceRange && (
                <div className="mt-3">
                  <div className="relative h-1.5 rounded-full bg-ink-800">
                    <div
                      className="absolute inset-y-0 rounded-full bg-gradient-to-r from-brand/50 to-brand transition-all duration-1000 ease-out"
                      style={{ left: '6%', right: '6%' }}
                    />
                  </div>
                  <div className="mt-1.5 flex justify-between font-mono text-[10px] text-slate-500">
                    <span>{currencySymbol}{Math.round(priceRange.min).toLocaleString()}</span>
                    <span className="uppercase tracking-widest">Resale band</span>
                    <span>{currencySymbol}{Math.round(priceRange.max).toLocaleString()}</span>
                  </div>
                </div>
              )}
            </div>
          )}
          {report.priceAnomalyAlert && (
            <div className="mt-3 flex items-start gap-2.5 rounded-2xl bg-amber-500/10 p-4">
              <ShieldAlert size={16} className="mt-0.5 shrink-0 text-amber-400" />
              <div>
                <p className="font-display text-xs font-semibold uppercase tracking-wider text-amber-400">
                  Price anomaly alert
                </p>
                <p className="mt-1 text-sm leading-relaxed text-amber-100/90">
                  {report.priceAnomalyAlert}
                </p>
              </div>
            </div>
          )}
          {report.platformProtectionNote && (
            <p className="mt-3 flex items-start gap-2 text-sm leading-relaxed text-slate-400">
              <ShieldCheck size={15} className="mt-0.5 shrink-0 text-emerald-400" />
              {report.platformProtectionNote}
            </p>
          )}
          {report.stolenOrStockPhotoRisk && (
            <div className="mt-auto pt-5">
              <StockPhotoRiskCard stock={report.stolenOrStockPhotoRisk} />
            </div>
          )}
        </div>
      </div>

      {/* Proprietary scoring bento: Authenticity Index + threat meter */}
      <div className="grid gap-4 sm:grid-cols-2">
        <AuthenticityIndexPanel index={report.authenticityIndex} />
        <div className="space-y-4">
          <ThreatMeter threat={report.counterfeitThreat} />
          <BuyerProtectionGuardrail prot={report.buyerProtection} />
        </div>
      </div>

      {/* Price intelligence: band, sparkline, comps, offer/flip calculator */}
      <PriceIntelligencePanel
        pi={report.priceIntelligence}
        askingPrice={askingPrice ?? null}
        currencySymbol={currencySymbol}
      />

      {/* Find authentic alternatives CTA */}
      {needsAlternative && (
        <div className="rounded-3xl border border-emerald-500/30 bg-gradient-to-b from-emerald-500/10 to-emerald-500/[0.03] p-5 shadow-card">
          <div className="flex items-center gap-2">
            <Search size={16} className="text-emerald-400" />
            <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-emerald-300">
              Find me a real one
            </h3>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            Skip the risk. Search trusted sellers and verified marketplaces for an authentic{' '}
            <span className="font-semibold text-emerald-200">{report.itemIdentified || 'version of this item'}</span>.
          </p>
          <div className="mt-4 space-y-2">
            <a
              href={`https://www.ebay.co.uk/sch/i.html?_nkw=${encodeURIComponent(report.itemIdentified || '')}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onBuyClick}
              className="flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3.5 font-display text-sm font-bold text-emerald-950 transition hover:bg-emerald-400 active:scale-[0.98]"
            >
              <Search size={16} />
              Find Authentic Alternatives
            </a>
            <div className="grid grid-cols-2 gap-2">
              <a
                href={`https://stockx.com/search?s=${encodeURIComponent(report.itemIdentified || '')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-xl border border-ink-700 bg-ink-900 px-3 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-emerald-500/50 hover:text-emerald-300"
              >
                <ExternalLink size={13} /> StockX
              </a>
              <a
                href={`https://www.vestiairecollective.com/search/?q=${encodeURIComponent(report.itemIdentified || '')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-xl border border-ink-700 bg-ink-900 px-3 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-emerald-500/50 hover:text-emerald-300"
              >
                <ExternalLink size={13} /> Vestiaire
              </a>
              <a
                href={`https://www.chrono24.com/search/index.htm?dosearch=true&searchtext=${encodeURIComponent(report.itemIdentified || '')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-xl border border-ink-700 bg-ink-900 px-3 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-emerald-500/50 hover:text-emerald-300"
              >
                <ExternalLink size={13} /> Chrono24
              </a>
              <a
                href={`https://www.farfetch.com/search?q=${encodeURIComponent(report.itemIdentified || '')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-xl border border-ink-700 bg-ink-900 px-3 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-emerald-500/50 hover:text-emerald-300"
              >
                <ExternalLink size={13} /> Farfetch
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Forensic photo & seller checks */}
      <div className="ror-card p-6">
        <div className="flex items-center gap-2">
          <ScanSearch size={16} className="text-brand" />
          <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-slate-200">
            Forensic checks
          </h3>
        </div>

        {report.sellerRiskAssessment && (
          <div className="mt-4 rounded-2xl bg-ink-850 p-4">
            <p className="font-mono text-[11px] uppercase tracking-widest text-slate-500">
              Seller risk assessment
            </p>
            <p className="mt-1 text-sm leading-relaxed text-slate-300">
              {report.sellerRiskAssessment}
            </p>
          </div>
        )}

        {/* Reverse image search guidance */}
        <a
          href={lensUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-ink-700 bg-ink-850 px-4 py-3 transition hover:border-brand hover:text-brand"
        >
          <span className="flex items-center gap-2.5 text-sm font-semibold text-slate-200">
            <Camera size={15} className="text-brand" />
            Check photo origin
          </span>
          <span className="flex items-center gap-1 text-xs text-slate-500">
            Reverse image search <ExternalLink size={12} />
          </span>
        </a>

        {/* Annotated callouts — component matrix */}
        {report.annotatedCallouts.length > 0 && (
          <div className="mt-4">
            <p className="font-mono text-[11px] uppercase tracking-widest text-slate-500">
              Component breakdown
            </p>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {report.annotatedCallouts.map((c, i) => {
                const sev =
                  c.severity === 'ok'
                    ? { dot: 'bg-emerald-400', label: 'Pass', text: 'text-emerald-400' }
                    : c.severity === 'critical'
                      ? { dot: 'bg-red-400', label: 'Fail', text: 'text-red-400' }
                      : { dot: 'bg-amber-400', label: 'Warning', text: 'text-amber-400' };
                return (
                  <li key={i} className="flex items-start gap-2.5 rounded-2xl bg-ink-850 p-3.5">
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${sev.dot}`} />
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 font-display text-xs font-semibold uppercase tracking-wider text-slate-200">
                        {c.area}
                        <span className={`rounded-full bg-ink-800 px-1.5 py-0.5 font-mono text-[9px] normal-case ${sev.text}`}>
                          {sev.label}
                        </span>
                      </p>
                      <p className="mt-0.5 text-sm leading-relaxed text-slate-300">{c.finding}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Seller message draft */}
        {report.sellerMessageDraft && (
          <div className="mt-4 rounded-2xl border border-brand/30 bg-brand/5 p-4">
            <p className="font-mono text-[11px] uppercase tracking-widest text-brand">
              Message to ask the seller
            </p>
            <p className="mt-2 text-sm leading-relaxed text-slate-200">
              {report.sellerMessageDraft}
            </p>
            <button
              onClick={copySellerDraft}
              className={`mt-3 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 font-display text-sm font-semibold transition active:scale-[0.98] ${
                copiedDraft
                  ? 'bg-emerald-500 text-emerald-950'
                  : 'bg-brand text-ink-950 hover:bg-brand-soft'
              }`}
            >
              {copiedDraft ? <CopyCheck size={16} /> : <Copy size={16} />}
              {copiedDraft ? 'Copied - paste it to the seller' : 'Copy Message to Ask Seller'}
            </button>
          </div>
        )}
      </div>

      {/* Human master authenticator escalation */}
      {showExpertCard && (
        <button
          onClick={onExpertReview}
          className="flex w-full items-center gap-4 rounded-3xl border border-emerald-500/30 bg-emerald-500/5 p-5 text-left shadow-card transition hover:bg-emerald-500/10"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
            <UserCheck size={20} />
          </span>
          <span className="min-w-0">
            <span className="block font-display text-sm font-bold text-slate-50">
              Request Human Master Review (£12)
            </span>
            <span className="mt-0.5 block text-xs leading-relaxed text-slate-400">
              Second opinion from a specialist human authenticator on this high-value or inconclusive item.
            </span>
          </span>
        </button>
      )}

      {/* Model-specific tell library */}
      {onPresetChange && (
        <div className="ror-card p-6">
          <p className="font-mono text-[11px] uppercase tracking-widest text-slate-500">
            Quick model preset
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {MODEL_PRESETS.map((p) => (
              <button
                key={p.id}
                onClick={() => onPresetChange(presetId === p.id ? null : p.id)}
                className={`rounded-full px-3 py-1.5 font-display text-xs font-semibold transition ${
                  presetId === p.id
                    ? 'bg-brand text-ink-950'
                    : 'bg-ink-850 text-slate-300 hover:text-slate-100'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <p className="mt-2.5 text-[11px] leading-relaxed text-slate-500">
            Select a model to inject its authentication rules into the next scan.
          </p>
        </div>
      )}

      {/* Verified details vs red flags */}
      <div className="ror-card p-6">
        <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-slate-200">
          The evidence
        </h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {/* Verified details */}
          <div className="rounded-2xl bg-emerald-500/5 p-4">
            <div className="flex items-center gap-2">
              <ThumbsUpIcon />
              <p className="font-display text-xs font-semibold uppercase tracking-wider text-emerald-400">
                Verified details
              </p>
              <span className="ml-auto rounded-full bg-ink-800 px-2 py-0.5 font-mono text-[11px] text-slate-400">
                {report.positiveIndicators.length}
              </span>
            </div>
            {report.positiveIndicators.length === 0 ? (
              <p className="mt-3 text-sm leading-relaxed text-slate-400">
                Nothing in these screenshots looks confirmed genuine yet.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {report.positiveIndicators.map((item, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-emerald-400" />
                    <p className="text-sm leading-relaxed text-slate-300">{item}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Red flags */}
          <div className="rounded-2xl bg-red-500/5 p-4">
            <div className="flex items-center gap-2">
              <AlertTriangle size={15} className="shrink-0 text-red-400" />
              <p className="font-display text-xs font-semibold uppercase tracking-wider text-red-400">
                Red flags &amp; concerns
              </p>
              <span className="ml-auto rounded-full bg-ink-800 px-2 py-0.5 font-mono text-[11px] text-slate-400">
                {report.redFlags.length}
              </span>
            </div>
            {report.redFlags.length === 0 ? (
              <p className="mt-3 text-sm leading-relaxed text-slate-400">
                No anomalies spotted in these screenshots.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {report.redFlags.map((item, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <AlertTriangle size={15} className="mt-0.5 shrink-0 text-red-400" />
                    <p className="text-sm leading-relaxed text-slate-300">{item}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Questions to ask the seller */}
      {report.recommendedNextSteps.length > 0 && (
        <div className="ror-card p-6">
          <div className="flex items-center gap-2">
            <MessageCircleQuestion size={16} className="text-brand" />
            <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-slate-200">
              Questions to ask the seller
            </h3>
            <span className="ml-auto rounded-full bg-ink-800 px-2.5 py-0.5 font-mono text-xs text-slate-400">
              {report.recommendedNextSteps.length - askedSteps.size} left
            </span>
          </div>
          <ul className="mt-4 space-y-2">
            {report.recommendedNextSteps.map((step, i) => {
              const asked = askedSteps.has(i);
              return (
                <li key={i}>
                  <button
                    onClick={() => toggleStep(i)}
                    className={`flex w-full items-start gap-3 rounded-2xl p-3.5 text-left transition ${
                      asked ? 'bg-ink-850 opacity-50' : 'bg-brand/5 hover:bg-brand/10'
                    }`}
                  >
                    <span
                      className={`mt-0.5 shrink-0 ${asked ? 'text-emerald-400' : 'text-brand'}`}
                    >
                      {asked ? <CheckCircle2 size={16} /> : <Circle size={16} />}
                    </span>
                    <span
                      className={`text-sm leading-relaxed ${
                        asked ? 'text-slate-500 line-through' : 'text-slate-300'
                      }`}
                    >
                      {step}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {askedSteps.size > 0 && (
            <p className="mt-3 text-xs text-slate-500">
              Tap a question to mark it as asked. {askedSteps.size} of {report.recommendedNextSteps.length} done.
            </p>
          )}
        </div>
      )}

      {/* Screenshots + actions */}
      <div className="ror-card p-8">
        <p className="font-mono text-[11px] uppercase tracking-widest text-slate-500">
          Scanned screenshots ({imageUrls.length})
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {imageUrls.map((url, i) => (
            <button
              key={i}
              onClick={() => setLightbox(url)}
              className="aspect-square overflow-hidden rounded-xl bg-ink-850"
              aria-label={`View screenshot ${i + 1}`}
            >
              <img src={url} alt={`Screenshot ${i + 1}`} className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
        {/* Certificate actions */}
        {caseId && (
          <div className="mt-4">
            <div className="flex gap-2">
              <button
                onClick={() => handleShare('share')}
                disabled={sharing}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 font-display text-sm font-semibold text-ink-950 transition hover:bg-brand-soft active:scale-[0.98] disabled:opacity-40"
              >
                <Share2 size={16} />
                {sharing ? 'Creating…' : 'Share Certificate'}
              </button>
              <button
                onClick={() => handleShare('download')}
                disabled={sharing}
                className="rounded-xl border border-ink-700 px-4 py-3 text-sm font-semibold text-slate-200 transition hover:border-brand hover:text-brand disabled:opacity-40"
              >
                Download
              </button>
            </div>
            {report.verdict !== 'Likely Authentic' && (
              <button
                onClick={() =>
                  generateDisputePack({
                    caseId: caseId!,
                    scannedAt: scannedAt ?? new Date().toISOString(),
                    report,
                    listingUrl: listingUrl ?? null,
                    imageUrl: imageUrls[0] ?? null,
                  })
                }
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 font-display text-sm font-semibold text-red-300 transition hover:bg-red-500/20"
              >
                <FileWarning size={16} />
                Generate Dispute Evidence Pack
              </button>
            )}
            {shareError && (
              <p className="mt-2 text-center text-xs text-red-400">{shareError}</p>
            )}
            <button
              onClick={handleSellerQr}
              disabled={sharing}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 font-display text-sm font-semibold text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-40"
            >
              <QrCode size={16} />
              Seller QR Certificate (for your listing)
            </button>
            <p className="mt-1.5 text-center text-[11px] leading-relaxed text-slate-500">
              Selling this item? Download the square certificate and attach it as the last photo of your listing.
            </p>
          </div>
        )}
        <button
          onClick={onReset}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-ink-700 px-4 py-3 font-display text-sm font-semibold text-slate-200 transition hover:border-brand hover:text-brand active:scale-[0.98]"
        >
          <RotateCcw size={16} />
          Scan another listing
        </button>
      </div>

      {/* Holographic Security Seal footer */}
      {caseId && (
        <div className="holo-seal ror-card relative overflow-hidden p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-center sm:text-left">
              <p className="font-mono text-[11px] uppercase tracking-widest text-slate-400">
                Security seal
              </p>
              <p className="mt-1 font-display text-lg font-bold text-slate-50">Case #{caseId}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                Anyone can verify this report at spottherep.app/verify/{caseId}
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
              <button
                onClick={handleSellerQr}
                disabled={sharing}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 font-display text-sm font-semibold text-ink-950 transition hover:bg-brand-soft active:scale-[0.98] disabled:opacity-40"
              >
                <QrCode size={16} />
                QR Certificate
              </button>
              {listingUrl && (
                <a
                  href={listingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={onBuyClick}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-ink-600 bg-ink-900/80 px-4 py-3 font-display text-sm font-semibold text-slate-100 transition hover:border-brand hover:text-brand active:scale-[0.98]"
                >
                  <ExternalLink size={16} />
                  Buy on eBay
                </a>
              )}
            </div>
          </div>
          {listingUrl && (
            <p className="mt-4 text-center text-[11px] leading-relaxed text-slate-500 sm:text-left">
              As an eBay Partner, SpotTheRep may earn a commission from qualifying purchases.
            </p>
          )}
        </div>
      )}

      {/* Lightbox */}
      {lightbox && (
        <div
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/90 p-4 backdrop-blur-sm"
        >
          <img src={lightbox} alt="Screenshot" className="max-h-full max-w-full rounded-2xl object-contain" />
          <button
            aria-label="Close"
            className="absolute right-4 top-4 rounded-xl bg-ink-900/80 p-2 text-slate-300"
          >
            <ChevronDown size={20} />
          </button>
        </div>
      )}
    </div>
  );
}

function ThumbsUpIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-emerald-400">
      <path d="M7 10v12" />
      <path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" />
    </svg>
  );
}
