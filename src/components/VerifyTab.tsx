import React, { useState, useEffect } from 'react';
import { lookupCertificate, CertificateRecord } from '../lib/supabase';

interface VerifyTabProps {
  initialCode?: string;
}

export const VerifyTab: React.FC<VerifyTabProps> = ({ initialCode = '' }) => {
  const [code, setCode] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [certificate, setCertificate] = useState<CertificateRecord | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [copied, setCopied] = useState(false);

  const runLookup = async (searchCode: string) => {
    if (!searchCode.trim()) return;
    setLoading(true);
    setNotFound(false);
    setCertificate(null);

    const record = await lookupCertificate(searchCode);
    if (!record) {
      setNotFound(true);
    } else {
      setCertificate(record);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (initialCode) {
      setCode(initialCode);
      runLookup(initialCode);
    }
  }, [initialCode]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runLookup(code);
  };

  const copyBadgeText = () => {
    if (!certificate) return;
    const badge = `Verified via SpotTheRep — Certificate ID: ${certificate.certificate_code}`;
    navigator.clipboard.writeText(badge);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="space-y-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
        <h2 className="text-lg font-bold text-white">Verify a SpotTheRep Certificate</h2>
        <p className="text-xs text-zinc-400">
          Enter the Certificate ID from a seller’s Vinted, Depop, or eBay listing (e.g.,{' '}
          <span className="text-zinc-200 font-mono">STR-84920</span>).
        </p>

        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="STR-XXXXX"
            className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white uppercase font-mono placeholder-zinc-500 focus:outline-none focus:border-red-500"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2.5 rounded-xl bg-red-500 hover:bg-red-600 text-white font-bold text-sm transition"
          >
            {loading ? '...' : 'Verify'}
          </button>
        </form>

        {notFound && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400">
            No active certificate found for <strong>{code.toUpperCase()}</strong>. Check the ID and try again.
          </div>
        )}
      </div>

      {certificate && certificate.scans && (
        <div className="bg-zinc-900 border border-emerald-500/40 rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
            <div>
              <span className="text-[11px] font-mono text-emerald-400 font-bold">
                {certificate.certificate_code}
              </span>
              <h3 className="text-base font-bold text-white">{certificate.scans.item_title}</h3>
              <p className="text-[11px] text-zinc-400">
                Issued {new Date(certificate.created_at).toLocaleDateString('en-GB')}
              </p>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-xs font-extrabold ${
                certificate.scans.verdict === 'AUTHENTIC'
                  ? 'bg-emerald-500 text-zinc-950'
                  : certificate.scans.verdict === 'REP'
                  ? 'bg-red-500 text-white'
                  : 'bg-amber-500 text-zinc-950'
              }`}
            >
              {certificate.scans.verdict} ({certificate.scans.confidence}%)
            </span>
          </div>

          <button
            type="button"
            onClick={copyBadgeText}
            className="w-full py-2 px-3 rounded-xl bg-zinc-950 border border-zinc-700 hover:border-emerald-500 text-xs text-zinc-200 font-semibold transition"
          >
            {copied
              ? '✓ Copied Listing Badge Text!'
              : `Copy Listing Text: "Verified via SpotTheRep — Certificate ID: ${certificate.certificate_code}"`}
          </button>

          {certificate.scans.image_urls.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {certificate.scans.image_urls.map((url, i) => (
                <a key={i} href={url} target="_blank" rel="noreferrer">
                  <img
                    src={url}
                    alt={`Inspection angle ${i + 1}`}
                    className="w-full h-28 object-cover rounded-xl border border-zinc-800"
                  />
                </a>
              ))}
            </div>
          )}

          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-zinc-300">Recorded AI Inspection Notes:</p>
            {certificate.scans.flags.map((flag, i) => (
              <div
                key={i}
                className="text-xs text-zinc-300 bg-zinc-950 border border-zinc-800 rounded-xl p-2.5"
              >
                • {flag}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
