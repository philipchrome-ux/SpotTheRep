import React, { useState, useEffect } from 'react';
import {
  Search, ShieldCheck, CheckCircle2, AlertTriangle, XCircle, Copy, Check, Award,
} from 'lucide-react';
import { supabase } from '../lib/supabase';

interface VerifyTabProps {
  initialCode?: string;
}

export const VerifyTab: React.FC<VerifyTabProps> = ({ initialCode = '' }) => {
  const [code, setCode] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [record, setRecord] = useState<any | null>(null);
  const [copied, setCopied] = useState(false);

  const lookupCode = async (targetCode: string) => {
    const clean = targetCode.trim().toUpperCase();
    if (!clean) return;
    setLoading(true);
    setError(null);
    setRecord(null);

    try {
      const { data, error: dbErr } = await supabase
        .from('certificates')
        .select('*, scans(*)')
        .eq('certificate_code', clean)
        .single();

      if (dbErr || !data) throw new Error('Certificate ID not found. Check format (e.g., STR-12345).');
      setRecord(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to verify certificate.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialCode) {
      setCode(initialCode);
      lookupCode(initialCode);
    }
  }, [initialCode]);

  const handleCopy = () => {
    if (!record?.certificate_code) return;
    navigator.clipboard.writeText(record.certificate_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-sm space-y-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600">
            <Award className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">My Vault & Certificate Check</h2>
            <p className="text-[11px] text-slate-500">Verify any SpotTheRep STR-XXXXX buyer proof ID</p>
          </div>
        </div>

        <form
          onSubmit={(e) => { e.preventDefault(); lookupCode(code); }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="STR-XXXXX"
            className="flex-1 bg-slate-100 rounded-2xl px-4 py-3 text-sm font-bold tracking-wider text-slate-900 placeholder-slate-400 uppercase focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5"
          >
            <Search className="w-4 h-4" />
            <span>{loading ? '...' : 'Verify'}</span>
          </button>
        </form>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {record && (
        <div className="bg-white rounded-3xl border border-emerald-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-extrabold">
              <ShieldCheck className="w-3.5 h-3.5" />
              OFFICIAL REGISTRY RECORD
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:text-blue-700"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : record.certificate_code}</span>
            </button>
          </div>

          <div>
            <h3 className="text-base font-black text-slate-900">
              {record.scans?.item_title || 'Verified Luxury Item'}
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Issued {new Date(record.created_at).toLocaleDateString('en-GB')} • ID: {record.certificate_code}
            </p>
          </div>

          {record.scans && (
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70 space-y-2">
              <div className="flex items-center justify-between text-xs font-extrabold">
                <span className="text-slate-600">AI Forensic Verdict</span>
                <span className="inline-flex items-center gap-1 text-emerald-700">
                  {record.scans.verdict === 'AUTHENTIC' ? <CheckCircle2 className="w-3.5 h-3.5" /> :
                   record.scans.verdict === 'REP' ? <XCircle className="w-3.5 h-3.5 text-red-600" /> :
                   <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />}
                  {record.scans.verdict} ({record.scans.confidence}%)
                </span>
              </div>
              {Array.isArray(record.scans.flags) && (
                <ul className="space-y-1 text-xs text-slate-600 pt-1 border-t border-slate-200/60">
                  {record.scans.flags.map((f: string, i: number) => <li key={i}>• {f}</li>)}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
