import { useEffect, useState } from 'react';
import {
  Search,
  ShieldCheck,
  ShieldAlert,
  Loader2,
  ChevronRight,
  FileBadge,
  Plus,
  KeyRound,
  Lock,
  SearchX,
} from 'lucide-react';
import type { CertificateRecord } from '@/lib/certificateStore';
import { getCertificate } from '@/lib/certificateStore';
import {
  listIssuedCertificates,
  seedSampleCertificates,
  checkpointsFromCallouts,
} from '@/lib/sellerCerts';
import CreateCertificateForm from './CreateCertificateForm';
import SellerCertificateCard from './SellerCertificateCard';

interface Props {
  apiKey: string | null;
  savedVersion: number;
  onSavedChanged: () => void;
}

type View =
  | { kind: 'home' }
  | { kind: 'create' }
  | { kind: 'detail'; record: CertificateRecord; sellerMode: boolean };

function recordToCheckpoints(record: CertificateRecord) {
  return checkpointsFromCallouts(record.callouts ?? []);
}

function resultRow(record: CertificateRecord, onOpen: () => void) {
  const isAuthentic = record.verdict === 'Verified Authentic';
  return (
    <button
      key={record.caseId}
      onClick={onOpen}
      className="ror-card flex w-full items-center gap-3 p-4 text-left transition hover:border-brand"
    >
      {record.imageUrls[0] ? (
        <img
          src={record.imageUrls[0]}
          alt=""
          className="h-14 w-14 shrink-0 rounded-xl border border-ink-700 object-cover"
        />
      ) : (
        <span
          className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-xl ${
            isAuthentic ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'
          }`}
        >
          {isAuthentic ? <ShieldCheck size={24} /> : <ShieldAlert size={24} />}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate font-display text-sm font-bold text-slate-50">
          {record.itemIdentified}
        </p>
        <p className="mt-0.5 font-mono text-[11px] text-slate-500">
          {record.caseId} · {new Date(record.scannedAt).toLocaleDateString('en-GB', { dateStyle: 'medium' })}
        </p>
        <span
          className={`mt-1 inline-block rounded-md px-2 py-0.5 font-display text-[10px] font-bold ${
            isAuthentic ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
          }`}
        >
          {record.verdict} · {record.confidence}%
        </span>
      </div>
      <ChevronRight size={18} className="shrink-0 text-slate-400" />
    </button>
  );
}

export default function CertificatesTab({
  apiKey,
  savedVersion,
  onSavedChanged,
}: Props) {
  const [view, setView] = useState<View>({ kind: 'home' });
  const [lookup, setLookup] = useState('');
  const [looking, setLooking] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [issued, setIssued] = useState<CertificateRecord[]>([]);

  useEffect(() => {
    seedSampleCertificates().finally(() => setIssued(listIssuedCertificates()));
  }, [savedVersion]);

  const runLookup = async () => {
    const id = lookup.trim().toUpperCase();
    setLookupError(null);
    if (!id) return;
    setLooking(true);
    try {
      const record = await getCertificate(id);
      if (record) {
        setView({ kind: 'detail', record, sellerMode: false });
      } else {
        setLookupError(
          `No certificate found for "${id}". Check the ID with the seller — it looks like STR-2026-1234.`
        );
      }
    } catch (e) {
      setLookupError(
        e instanceof Error ? `Lookup failed: ${e.message}` : 'Lookup failed. Please try again.'
      );
    } finally {
      setLooking(false);
    }
  };

  if (view.kind === 'create') {
    return (
      <CreateCertificateForm
        apiKey={apiKey}
        onCreated={() => {
          setIssued(listIssuedCertificates());
          onSavedChanged();
        }}
      />
    );
  }

  if (view.kind === 'detail') {
    return (
      <SellerCertificateCard
        record={view.record}
        checkpoints={recordToCheckpoints(view.record)}
        sellerMode={view.sellerMode}
        onExit={() => setView({ kind: 'home' })}
      />
    );
  }

  const samples = issued.filter((c) => c.caseId === 'STR-2026-1042' || c.caseId === 'STR-2026-2759');
  const own = issued.filter((c) => !samples.includes(c));

  return (
    <div className="animate-fade-up space-y-5">
      {/* Buyer lookup */}
      <div className="ror-card p-5">
        <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-50">
          <Search size={18} className="text-brand" />
          Verify a Certificate ID
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">
          Enter a Certificate ID from a seller to view the locked AI report and verification photos.
        </p>
        <div className="mt-3 flex gap-2">
          <input
            value={lookup}
            onChange={(e) => setLookup(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && runLookup()}
            placeholder="Enter Certificate ID e.g. STR-2026-1042"
            className="min-w-0 flex-1 rounded-xl border border-ink-700 bg-ink-850 px-3.5 py-2.5 font-mono text-sm uppercase text-slate-50 placeholder:normal-case placeholder:text-slate-500 focus:border-brand focus:outline-none"
          />
          <button
            onClick={runLookup}
            disabled={looking || !lookup.trim()}
            className="shrink-0 rounded-xl bg-brand px-4 font-display text-sm font-semibold text-white transition hover:bg-brand-soft disabled:opacity-40"
          >
            {looking ? <Loader2 size={16} className="animate-spin" /> : 'Verify'}
          </button>
        </div>
        {lookupError && (
          <p className="mt-2 flex items-start gap-1.5 text-xs leading-relaxed text-red-600">
            <SearchX size={14} className="mt-0.5 shrink-0" />
            {lookupError}
          </p>
        )}
        {samples.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {samples.map((s) => (
              <button
                key={s.caseId}
                onClick={() => setView({ kind: 'detail', record: s, sellerMode: false })}
                className="rounded-lg border border-ink-700 bg-ink-850 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-600 transition hover:border-brand hover:text-brand"
              >
                Try {s.caseId}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Seller studio entry */}
      <button
        onClick={() => setView({ kind: 'create' })}
        className="flex w-full items-center gap-3 rounded-2xl bg-brand p-5 text-left transition hover:bg-brand-soft active:scale-[0.99]"
      >
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15">
          <Plus size={24} className="text-white" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-base font-bold text-white">
            Create Certificate
          </span>
          <span className="mt-0.5 block text-xs text-white/80">
            Certify an item with photos — issue a tamper-evident certificate buyers can verify
          </span>
        </span>
        <ChevronRight size={20} className="shrink-0 text-white/80" />
      </button>

      {/* Your issued certificates */}
      <div>
        <h3 className="mb-2 flex items-center gap-2 font-display text-sm font-bold text-slate-50">
          <FileBadge size={16} className="text-brand" />
          Your issued certificates
          {own.length > 0 && (
            <span className="rounded-full bg-ink-800 px-2 py-0.5 font-mono text-[10px] text-slate-500">
              {own.length}
            </span>
          )}
        </h3>
        {own.length === 0 ? (
          <div className="ror-card p-5 text-center">
            <Lock size={22} className="mx-auto text-slate-400" />
            <p className="mt-2 font-display text-sm font-bold text-slate-50">No certificates yet</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Create your first certificate to give buyers verifiable proof of authenticity.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {own.map((r) => resultRow(r, () => setView({ kind: 'detail', record: r, sellerMode: true })))}
          </div>
        )}
      </div>

      {/* Sample certificates */}
      {samples.length > 0 && (
        <div>
          <h3 className="mb-2 flex items-center gap-2 font-display text-sm font-bold text-slate-50">
            <KeyRound size={16} className="text-brand" />
            Sample certificates
          </h3>
          <div className="space-y-3">
            {samples.map((r) => resultRow(r, () => setView({ kind: 'detail', record: r, sellerMode: false })))}
          </div>
        </div>
      )}

      {/* Key hint */}
      {!apiKey && (
        <div className="rounded-xl border border-ink-700 bg-white p-3.5 text-center text-xs leading-relaxed text-slate-500">
          Connect a Gemini key in Settings to run full AI photo verification on your certificates.
        </div>
      )}
    </div>
  );
}
