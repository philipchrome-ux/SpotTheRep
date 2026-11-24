import { useEffect, useState } from 'react';
import { ShieldCheck, CircleAlert, CheckCircle2, AlertTriangle, Loader2, ImageOff, ExternalLink } from 'lucide-react';
import Logo from '@/components/Logo';
import { getCertificate, type CertificateRecord } from '@/lib/certificateStore';
import { marketplaceFromUrl } from '@/lib/marketplaces';

export function readCaseIdFromPath(): string | null {
  const match = window.location.pathname.match(/\/verify\/([A-Za-z0-9-]+)/);
  return match ? match[1] : null;
}

export default function VerifyPage({ caseId, onExit }: { caseId: string; onExit: () => void }) {
  const [record, setRecord] = useState<CertificateRecord | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    getCertificate(caseId).then((r) => {
      if (alive) {
        setRecord(r);
        setLoading(false);
      }
    });
    return () => {
      alive = false;
    };
  }, [caseId]);

  const vMeta = record
    ? record.verdict === 'Likely Authentic'
      ? { cls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300', icon: <ShieldCheck size={14} /> }
      : record.verdict === 'High Risk / Likely Counterfeit'
        ? { cls: 'border-red-500/40 bg-red-500/15 text-red-300', icon: <AlertTriangle size={14} /> }
        : { cls: 'border-amber-500/40 bg-amber-500/15 text-amber-300', icon: <CircleAlert size={14} /> }
    : null;

  const marketplace = record?.listingUrl ? marketplaceFromUrl(record.listingUrl) : null;

  return (
    <div className="bg-grid min-h-screen bg-ink-950">
      <header className="border-b border-ink-800/70 bg-ink-950/80 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-md items-center px-4">
          <Logo className="h-8 w-auto" />
          <span className="ml-auto font-mono text-[11px] uppercase tracking-widest text-slate-500">
            Certificate verification
          </span>
        </div>
      </header>

      <div className="mx-auto max-w-md px-4 pb-16 pt-8">
        {loading ? (
          <p className="flex items-center justify-center gap-2 py-20 text-sm text-slate-400">
            <Loader2 size={16} className="animate-spin" /> Looking up {caseId}…
          </p>
        ) : !record ? (
          <div className="rounded-3xl border border-red-500/30 bg-red-500/10 p-6 text-center shadow-card">
            <CircleAlert size={28} className="mx-auto text-red-400" />
            <h1 className="mt-3 font-display text-lg font-bold text-slate-50">
              Certificate not found
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              No verification record exists for <span className="font-mono">#{caseId}</span>. A
              missing certificate can mean the Case ID was mistyped — or that the certificate image
              was altered. Never rely on a certificate that cannot be verified here.
            </p>
            <button
              onClick={onExit}
              className="mt-5 rounded-xl bg-brand px-5 py-3 font-display text-sm font-semibold text-ink-950 transition hover:bg-brand-soft"
            >
              Go to SpotTheRep
            </button>
          </div>
        ) : (
          <div className="animate-fade-up space-y-4">
            {/* Verdict header */}
            <div className="rounded-3xl border border-ink-700 bg-ink-900 p-6 shadow-card">
              <div className="flex items-center justify-between">
                <p className="font-mono text-sm font-bold tracking-wider text-slate-100">
                  #{record.caseId}
                </p>
                <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider ${vMeta!.cls}`}>
                  {vMeta!.icon}
                  {record.verdict}
                </span>
              </div>
              <div className="mt-4 flex items-end justify-between">
                <div className="min-w-0">
                  <p className="font-mono text-[11px] uppercase tracking-widest text-slate-500">
                    Item authenticated
                  </p>
                  <p className="mt-1 font-display text-lg font-bold leading-snug text-slate-50">
                    {record.itemIdentified}
                  </p>
                </div>
                <div className="shrink-0 pl-4 text-right">
                  <p className="font-display text-3xl font-bold text-emerald-400">
                    {record.confidence}%
                  </p>
                  <p className="font-mono text-[10px] uppercase tracking-widest text-slate-500">
                    Confidence
                  </p>
                </div>
              </div>
              <p className="mt-4 border-t border-white/5 pt-3 text-sm leading-relaxed text-slate-300">
                {record.summary}
              </p>
              <p className="mt-3 font-mono text-[11px] uppercase tracking-widest text-slate-500">
                Scanned {new Date(record.scannedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}
              </p>
            </div>

            {/* Photo gallery */}
            {record.imageUrls.length > 0 && (
              <div className="rounded-3xl border border-ink-700 bg-ink-900 p-5 shadow-card">
                <p className="font-mono text-[11px] uppercase tracking-widest text-slate-500">
                  Authenticated photos ({record.imageUrls.length})
                </p>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {record.imageUrls.map((url, i) => (
                    <a key={i} href={url} target="_blank" rel="noopener noreferrer" className="aspect-square overflow-hidden rounded-xl bg-ink-850">
                      <img src={url} alt={`Authenticated photo ${i + 1}`} className="h-full w-full object-cover" />
                    </a>
                  ))}
                </div>
                <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-200">
                  <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                  Always confirm the item photos above match the seller&apos;s listing before purchasing.
                </p>
              </div>
            )}

            {/* Component breakdown */}
            <div className="rounded-3xl border border-ink-700 bg-ink-900 p-5 shadow-card">
              <div className="grid gap-4">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-widest text-emerald-400">
                    Verified details
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {record.positiveIndicators.slice(0, 4).map((item, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-slate-300">
                        <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-400" />
                        {item}
                      </li>
                    ))}
                    {record.positiveIndicators.length === 0 && (
                      <li className="text-sm text-slate-500">None recorded.</li>
                    )}
                  </ul>
                </div>
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-widest text-red-400">
                    Red flags
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {record.redFlags.slice(0, 4).map((item, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-slate-300">
                        <AlertTriangle size={14} className="mt-0.5 shrink-0 text-red-400" />
                        {item}
                      </li>
                    ))}
                    {record.redFlags.length === 0 && (
                      <li className="text-sm text-slate-500">None recorded.</li>
                    )}
                  </ul>
                </div>
                {(record.stockPhotoLevel || record.sellerRiskAssessment) && (
                  <div className="rounded-2xl bg-ink-850 p-4">
                    {record.stockPhotoLevel && (
                      <p className="flex items-start gap-2 text-sm text-slate-300">
                        <ImageOff size={14} className="mt-0.5 shrink-0 text-brand" />
                        <span>
                          <span className="font-semibold text-slate-100">Stolen / stock photo risk:</span>{' '}
                          {record.stockPhotoLevel}
                          {record.stockPhotoReason ? ` — ${record.stockPhotoReason}` : ''}
                        </span>
                      </p>
                    )}
                    {record.sellerRiskAssessment && (
                      <p className="mt-2 text-sm leading-relaxed text-slate-400">
                        <span className="font-semibold text-slate-200">Seller risk:</span>{' '}
                        {record.sellerRiskAssessment}
                      </p>
                    )}
                  </div>
                )}
                {record.estimatedMarketValue && (
                  <p className="font-mono text-sm text-slate-300">
                    Market value: <span className="text-brand">{record.estimatedMarketValue}</span>
                  </p>
                )}
              </div>
            </div>

            {record.listingUrl && (
              <a
                href={record.listingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 rounded-xl border border-ink-700 px-4 py-3 text-sm font-semibold text-slate-200 transition hover:border-brand hover:text-brand"
              >
                <ExternalLink size={15} />
                View original listing{marketplace ? ` on ${marketplace.label}` : ''}
              </a>
            )}

            <p className="text-center text-xs leading-relaxed text-slate-500">
              Verified by SpotTheRep AI · spottherep.app
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
