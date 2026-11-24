import { useEffect, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  QrCode,
  Copy,
  Check,
  ChevronLeft,
  Eye,
  BadgeCheck,
  Fingerprint,
  FileText,
} from 'lucide-react';
import QRCode from 'qrcode';
import type { CertificateRecord } from '@/lib/certificateStore';
import { sealCodeFor, type CheckpointScore } from '@/lib/sellerCerts';

interface Props {
  record: CertificateRecord;
  checkpoints: CheckpointScore[];
  /** When false, hides seller controls (buyer view). */
  sellerMode?: boolean;
  onExit?: () => void;
}

function useQr(text: string | null) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!text) return;
    let alive = true;
    QRCode.toDataURL(text, { margin: 1, width: 320, color: { dark: '#111827', light: '#FFFFFF' } })
      .then((url) => alive && setDataUrl(url))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [text]);
  return dataUrl;
}

const SEVERITY_META: Record<string, { icon: typeof ShieldCheck; cls: string; label: string }> = {
  ok: { icon: ShieldCheck, cls: 'text-emerald-600 bg-emerald-50 border-emerald-200', label: 'Pass' },
  warning: { icon: ShieldAlert, cls: 'text-amber-600 bg-amber-50 border-amber-200', label: 'Warning' },
  critical: { icon: ShieldAlert, cls: 'text-red-600 bg-red-50 border-red-200', label: 'Fail' },
};

export default function SellerCertificateCard({ record, checkpoints, sellerMode = false, onExit }: Props) {
  const [previewAsBuyer, setPreviewAsBuyer] = useState(false);
  const [copied, setCopied] = useState(false);
  const [idCopied, setIdCopied] = useState(false);
  const [activePhoto, setActivePhoto] = useState(0);
  const [lightbox, setLightbox] = useState(false);

  const isAuthentic = record.verdict === 'Verified Authentic';
  const showBuyerView = sellerMode ? previewAsBuyer : true;
  const seal = sealCodeFor(record);
  const verifyUrl = `${window.location.origin}/verify/${record.caseId}`;
  const qr = useQr(verifyUrl);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(verifyUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(record.caseId);
      setIdCopied(true);
      setTimeout(() => setIdCopied(false), 2500);
    } catch {
      setIdCopied(false);
    }
  };

  return (
    <div className="animate-fade-up space-y-4">
      {onExit && (
        <button
          onClick={onExit}
          className="flex items-center gap-1.5 text-sm font-semibold text-slate-400 transition hover:text-slate-600"
        >
          <ChevronLeft size={16} />
          All certificates
        </button>
      )}

      {/* Tamper-evident certificate card */}
      <div className="ror-card overflow-hidden">
        {/* Holo seal strip */}
        <div className="holo-seal h-2 w-full" />

        <div className="p-6">
          {/* Header: brand + certificate ID */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className={`flex h-11 w-11 items-center justify-center rounded-2xl ${isAuthentic ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
                {isAuthentic ? <BadgeCheck size={24} /> : <ShieldAlert size={24} />}
              </span>
              <div>
                <h2 className="font-display text-lg font-bold text-slate-50">
                  SpotThe<span className="text-red-500 font-bold">Rep</span>
                </h2>
                <p className="font-mono text-[10px] uppercase tracking-widest text-slate-500">
                  Digital Authenticity Certificate
                </p>
              </div>
            </div>
            <span
              className="rounded-lg border border-ink-700 bg-ink-850 px-2.5 py-1.5 font-mono text-[11px] font-bold text-slate-700"
              title="Tamper-evident seal — derived from this certificate's contents"
            >
              SEAL {seal}
            </span>
          </div>

          {/* Verdict badge */}
          <div
            className={`mt-5 flex items-center justify-between rounded-2xl border p-4 ${
              isAuthentic
                ? 'border-emerald-200 bg-emerald-50'
                : 'border-red-200 bg-red-50'
            }`}
          >
            <div>
              <p className={`font-display text-lg font-bold ${isAuthentic ? 'text-emerald-700' : 'text-red-700'}`}>
                {record.verdict}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                {new Date(record.scannedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}
              </p>
            </div>
            <div className="text-right">
              <p className={`font-display text-3xl font-bold ${isAuthentic ? 'text-emerald-600' : 'text-red-600'}`}>
                {record.confidence}%
              </p>
              <p className="font-mono text-[10px] uppercase tracking-widest text-slate-500">confidence</p>
            </div>
          </div>

          {/* Item + certificate ID + QR */}
          <div className="mt-5 flex items-start gap-4">
            <div className="min-w-0 flex-1">
              <p className="font-mono text-[10px] uppercase tracking-widest text-slate-500">Item certified</p>
              <h3 className="mt-1 font-display text-base font-bold leading-snug text-slate-50">
                {record.itemIdentified}
              </h3>
              <div className="mt-2 flex items-center gap-2">
                <p className="font-mono text-xs font-bold text-brand">ID: {record.caseId}</p>
                <button
                  onClick={copyId}
                  className="flex items-center gap-1 rounded-md border border-ink-700 bg-ink-850 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-slate-500 transition hover:border-brand hover:text-brand"
                  aria-label="Copy Certificate ID"
                >
                  {idCopied ? <Check size={10} /> : <FileText size={10} />}
                  {idCopied ? 'Copied' : 'Copy ID'}
                </button>
              </div>
            </div>
            {qr && (
              <div className="shrink-0 rounded-xl border border-ink-700 bg-white p-2 text-center">
                <img src={qr} alt="Verification QR code" className="h-20 w-20" />
                <p className="mt-1 flex items-center justify-center gap-1 font-mono text-[9px] uppercase tracking-wider text-slate-500">
                  <QrCode size={9} /> Scan to verify
                </p>
              </div>
            )}
          </div>

          {/* Checkpoint breakdown */}
          <div className="mt-5">
            <p className="font-mono text-[10px] uppercase tracking-widest text-slate-500">
              AI checkpoint breakdown
            </p>
            <div className="mt-2 space-y-2">
              {checkpoints.map((cp) => {
                const meta = SEVERITY_META[cp.severity] ?? SEVERITY_META.ok;
                const Icon = meta.icon;
                return (
                  <div key={cp.area} className={`rounded-xl border p-3 ${meta.cls}`}>
                    <div className="flex items-center gap-2">
                      <Icon size={15} className="shrink-0" />
                      <p className="font-display text-xs font-bold">{cp.area}</p>
                      <span className="ml-auto font-display text-sm font-bold">{cp.score}%</span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{cp.finding}</p>
                  </div>
                );
              })}
              {checkpoints.length === 0 && (
                <p className="rounded-xl bg-ink-850 p-3 text-xs text-slate-500">
                  Checkpoint detail is not available for this certificate.
                </p>
            )}
            </div>
          </div>

          {/* Summary */}
          {record.summary && (
            <p className="mt-4 rounded-xl bg-ink-850 p-3.5 text-sm leading-relaxed text-slate-700">
              {record.summary}
            </p>
          )}

          {/* Verification photos gallery */}
          <div className="mt-5">
            <p className="font-mono text-[10px] uppercase tracking-widest text-slate-500">
              Seller verification photos ({record.imageUrls.length})
            </p>
            <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
              {record.imageUrls.map((url, i) => (
                <button
                  key={`${url.slice(0, 24)}-${i}`}
                  onClick={() => {
                    setActivePhoto(i);
                    setLightbox(true);
                  }}
                  className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 transition ${
                    activePhoto === i ? 'border-brand' : 'border-transparent hover:border-ink-600'
                  }`}
                  aria-label={`View verification photo ${i + 1}`}
                >
                  <img src={url} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
            {record.imageUrls[activePhoto] && (
              <button
                onClick={() => setLightbox(true)}
                className="mt-2 block w-full overflow-hidden rounded-2xl border border-ink-700"
                aria-label="Expand photo"
              >
                <img
                  src={record.imageUrls[activePhoto]}
                  alt="Verification photo"
                  className="max-h-64 w-full object-cover"
                />
              </button>
            )}
          </div>

          {/* Footer: issue line */}
          <p className="mt-5 flex items-center justify-center gap-1.5 border-t border-ink-700 pt-4 text-center font-mono text-[10px] uppercase tracking-widest text-slate-500">
            <Fingerprint size={11} />
            Issued by SpotTheRep AI · {record.caseId} · Seal {seal}
          </p>
        </div>
      </div>

      {/* Seller-only controls */}
      {sellerMode && (
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={copyLink}
            className="flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 font-display text-sm font-semibold text-white transition hover:bg-brand-soft active:scale-[0.98]"
          >
            {copied ? <Check size={16} /> : <Copy size={16} />}
            {copied ? 'Link Copied' : 'Copy Buyer Verification Link'}
          </button>
          <button
            onClick={() => setPreviewAsBuyer((v) => !v)}
            className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 font-display text-sm font-semibold transition ${
              previewAsBuyer
                ? 'border-brand bg-brand/10 text-brand'
                : 'border-ink-700 bg-white text-slate-700 hover:border-brand hover:text-brand'
            }`}
          >
            <Eye size={16} />
            {showBuyerView ? 'Exit Buyer Preview' : 'Preview as Buyer'}
          </button>
        </div>
      )}

      {sellerMode && (
        <p className="text-center text-[11px] leading-relaxed text-slate-500">
          Buyers open the link or scan the QR to see this exact certificate — verdict, checkpoints
          and photos — with no seller edits possible.
        </p>
      )}

      {/* Photo lightbox */}
      {lightbox && record.imageUrls[activePhoto] && (
        <div
          onClick={() => setLightbox(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/90 p-4 backdrop-blur-sm"
        >
          <img
            src={record.imageUrls[activePhoto]}
            alt="Verification photo enlarged"
            className="max-h-[85vh] max-w-full rounded-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
