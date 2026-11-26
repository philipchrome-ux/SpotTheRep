import React, { useState } from 'react';
import {
  ShieldCheck, Zap, Gauge, Award, Link2, Upload, Camera,
  CheckCircle2, AlertTriangle, XCircle, ExternalLink, Loader2, UserCheck, KeyRound,
} from 'lucide-react';
import { analyzeItemWithGemini } from '../lib/gemini';
import { supabase, uploadItemPhotos, ScanRecord } from '../lib/supabase';
import { DecoderTab } from './DecoderTab';
import { EngineAccordion, ForensicScannerProgress } from './ScanProgressCard';
import type { MainTab } from '../App';

interface ScanTabProps {
  mode: MainTab;
  stripePaymentLink: string;
  onScanComplete: () => void;
  onOpenDecoder?: () => void;
}

const SLOTS = [
  'Front full view',
  'Back full view',
  'Interior label / tag',
  'Serial / date code macro',
  'Hardware & zips close-up',
  'Proof-of-ownership (receipt, card)',
];

export const ScanTab: React.FC<ScanTabProps> = ({ mode, stripePaymentLink, onScanComplete }) => {
  const [scanLevel, setScanLevel] = useState<'quick' | 'standard' | 'deep'>('quick');
  const [engine, setEngine] = useState('SpotTheRep Flash');
  const [siteInputMode, setSiteInputMode] = useState<'url' | 'upload'>('url');
  const [studioTab, setStudioTab] = useState<'slots' | 'trust' | 'decode'>('slots');
  const [category, setCategory] = useState<'sneakers' | 'bags' | 'watches'>('sneakers');
  const [itemTitle, setItemTitle] = useState('');
  const [listingUrl, setListingUrl] = useState('');
  const [slotFiles, setSlotFiles] = useState<(File | null)[]>([null, null, null, null, null, null]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<ScanRecord | null>(null);

  const filledCount = slotFiles.filter(Boolean).length;

  const handleSlotFile = (idx: number, file?: File) => {
    if (!file) return;
    setSlotFiles((prev) => prev.map((item, i) => (i === idx ? file : item)));
  };

  const handleBulkFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const incoming = Array.from(e.target.files).slice(0, 6);
    setSlotFiles((prev) => {
      const next = [...prev];
      incoming.forEach((f, i) => { next[i] = f; });
      return next;
    });
  };

  const handleRunScan = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const activeFiles = slotFiles.filter((f): f is File => f !== null);
    const titleToUse = itemTitle.trim() || (listingUrl.trim() ? 'Marketplace Listing Check' : '');
    if (!titleToUse) return setError('Enter an item name or paste a Vinted / eBay listing URL.');
    if (activeFiles.length === 0) return setError('Upload at least 1 photo or screenshot to run AI forensics.');

    setLoading(true);
    setError(null);
    setScanResult(null);

    try {
      const [aiAnalysis, imageUrls] = await Promise.all([
        analyzeItemWithGemini({ category, itemTitle: titleToUse, listingUrl, files: activeFiles }),
        uploadItemPhotos(activeFiles),
      ]);
      const { data, error: dbError } = await supabase
        .from('scans')
        .insert({
          category,
          item_title: titleToUse,
          listing_url: listingUrl.trim() || null,
          verdict: aiAnalysis.verdict,
          confidence: aiAnalysis.confidence,
          flags: aiAnalysis.flags,
          image_urls: imageUrls,
          is_paid: false,
        })
        .select()
        .single();

      if (dbError) throw new Error(dbError.message);
      setScanResult(data as ScanRecord);
      onScanComplete();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Scan failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };
  const handleUnlock = () => {
    if (!scanResult) return;
    localStorage.setItem('spottherep_pending_scan_id', scanResult.id);
    const sep = stripePaymentLink.includes('?') ? '&' : '?';
    window.location.href = `${stripePaymentLink}${sep}client_reference_id=${scanResult.id}`;
  };

  return (
    <div className="space-y-4">
      {mode === 'search' && (
        <>
          <div className="text-center space-y-2 py-2">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center shadow-sm">
              <ShieldCheck className="w-6 h-6 text-blue-600" />
            </div>
            <h1 className="text-2xl font-black tracking-tight text-slate-900">
              SpotThe<span className="text-red-500">Rep</span>
            </h1>
            <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
              Search eBay, spot the rep before you bid — Gemini-powered authenticity report cards on every listing.
            </p>
          </div>

          {/* Scan Level & Engine Card */}
          <div className="bg-white rounded-3xl border border-slate-200/80 p-4 shadow-sm space-y-3">
            <div className="flex justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              <span>SCAN LEVEL</span>
              <span>{scanLevel === 'quick' ? '~2s' : scanLevel === 'standard' ? '~5s' : '~10s'}</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'quick', title: 'Quick Triage', time: '~2s', Icon: Zap },
                { id: 'standard', title: 'Standard Forensic', time: '~5s', Icon: Gauge },
                { id: 'deep', title: 'Deep Master Audit', time: '~10s', Icon: Award },
              ].map(({ id, title, time, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setScanLevel(id as 'quick' | 'standard' | 'deep')}
                  className={`p-2.5 rounded-2xl border text-center transition ${
                    scanLevel === id
                      ? 'bg-blue-50/70 border-blue-500 text-blue-700'
                      : 'bg-slate-50 border-slate-200/70 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4 mx-auto mb-1" />
                  <div className="text-[11px] font-bold leading-tight">{title}</div>
                  <div className="text-[10px] opacity-70 mt-0.5">{time}</div>
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">ENGINE</span>
              <select
                value={engine}
                onChange={(e) => setEngine(e.target.value)}
                className="font-bold text-slate-800 bg-transparent focus:outline-none"
              >
                <option>SpotTheRep Flash</option>
                <option>SpotTheRep Forensic</option>
                <option>Dual-AI Consensus</option>
              </select>
            </div>
          </div>

          {/* Search & Quick Upload Card */}
          <form onSubmit={handleRunScan} className="bg-white rounded-3xl border border-slate-200/80 p-4 shadow-sm space-y-3">
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {(['sneakers', 'bags', 'watches'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold capitalize transition ${
                    category === cat ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={itemTitle}
              onChange={(e) => setItemTitle(e.target.value)}
              placeholder="Item name or paste eBay / Vinted link..."
              className="w-full bg-slate-100 rounded-2xl px-4 py-3 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <label className="flex items-center justify-between px-4 py-3 rounded-2xl bg-slate-50 border border-dashed border-slate-300 cursor-pointer hover:border-blue-500">
              <span className="text-xs font-bold text-slate-700">Attach listing photos ({filledCount}/6)</span>
              <Upload className="w-4 h-4 text-blue-600" />
              <input type="file" accept="image/*" multiple onChange={handleBulkFiles} className="hidden" />
            </label>
            <button type="submit" disabled={loading} className="w-full py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-sm">
              {loading ? 'Scanning Listing...' : 'Run AI Authenticity Check'}
            </button>
          </form>
        </>
      )}
      {mode === 'sites' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 bg-white p-1.5 rounded-2xl border border-slate-200/80 shadow-sm">
            <button
              type="button"
              onClick={() => setSiteInputMode('url')}
              className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${
                siteInputMode === 'url' ? 'bg-blue-600 text-white' : 'text-slate-600'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Paste eBay URL</span>
            </button>
            <button
              type="button"
              onClick={() => setSiteInputMode('upload')}
              className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${
                siteInputMode === 'upload' ? 'bg-blue-600 text-white' : 'text-slate-600'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Screenshots</span>
            </button>
          </div>

          <form onSubmit={handleRunScan} className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-sm text-center space-y-3">
            <div className="w-11 h-11 mx-auto rounded-2xl bg-slate-100 flex items-center justify-center text-blue-600">
              <Link2 className="w-5 h-5" />
            </div>
            <h2 className="text-base font-extrabold text-slate-900">Paste any listing link</h2>
            <p className="text-xs text-slate-500">eBay, Vinted, Depop, Vestiaire, StockX, Grailed & Chrono24.</p>
            <input
              type="url"
              value={listingUrl}
              onChange={(e) => setListingUrl(e.target.value)}
              placeholder="vinted.co.uk/items/... or ebay.co.uk/itm/..."
              className="w-full bg-slate-100 rounded-2xl px-4 py-3 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <label className="block py-2.5 px-4 rounded-2xl bg-slate-50 border border-dashed border-slate-300 text-xs font-bold text-slate-700 cursor-pointer">
              Upload listing screenshots ({filledCount}/6)
              <input type="file" accept="image/*" multiple onChange={handleBulkFiles} className="hidden" />
            </label>
            <button type="submit" disabled={loading} className="w-full py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm">
              {loading ? 'Scanning...' : 'Scan listing'}
            </button>
          </form>
        </div>
      )}

      {mode === 'studio' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { id: 'slots', label: 'Photo Slots', Icon: Camera },
              { id: 'trust', label: 'Trust Profile', Icon: UserCheck },
              { id: 'decode', label: 'Code Decode', Icon: KeyRound },
            ].map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setStudioTab(id as 'slots' | 'trust' | 'decode')}
                className={`py-2 px-2 rounded-full text-xs font-bold border flex items-center justify-center gap-1 ${
                  studioTab === id ? 'bg-blue-50 border-blue-500 text-blue-600' : 'bg-white border-slate-200 text-slate-600'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {studioTab === 'slots' && (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-sm space-y-3">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">GUIDED PHOTO SLOTS</p>
              <p className="text-xs text-slate-600">Hit all six slots and buyers (and our scanner) get everything they need.</p>
              <input
                type="text"
                value={itemTitle}
                onChange={(e) => setItemTitle(e.target.value)}
                placeholder="Item title (e.g., Jordan 1 Chicago)"
                className="w-full bg-slate-100 rounded-xl px-3.5 py-2.5 text-xs text-slate-900"
              />
              <div className="space-y-2">
                {SLOTS.map((slot, idx) => (
                  <label key={idx} className="flex items-center justify-between px-4 py-3 rounded-2xl bg-slate-100/80 hover:bg-slate-100 cursor-pointer">
                    <span className="flex items-center gap-2.5 text-xs font-bold text-slate-800">
                      <Camera className="w-4 h-4 text-slate-400" />
                      {slot}
                    </span>
                    <span className={`text-[10px] font-extrabold uppercase ${slotFiles[idx] ? 'text-emerald-600' : 'text-slate-400'}`}>
                      {slotFiles[idx] ? 'READY' : 'EMPTY'}
                    </span>
                    <input type="file" accept="image/*" onChange={(e) => handleSlotFile(idx, e.target.files?.[0])} className="hidden" />
                  </label>
                ))}
              </div>
              <p className="text-center text-[10px] font-extrabold uppercase tracking-widest text-slate-400 pt-1">
                {filledCount}/6 SLOTS COMPLETE
              </p>
              <button type="button" onClick={() => handleRunScan()} disabled={loading} className="w-full py-3 rounded-2xl bg-blue-600 text-white font-bold text-xs">
                {loading ? 'Analyzing...' : 'Verify & Mint Certificate'}
              </button>
            </div>
          )}

          {studioTab === 'trust' && (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-sm text-center space-y-2">
              <h3 className="text-sm font-extrabold text-slate-900">Verified Seller Trust Badge</h3>
              <p className="text-xs text-slate-500">Complete all 6 photo slots to issue a buyer-verifiable STR-XXXXX Certificate ID.</p>
            </div>
          )}

          {studioTab === 'decode' && <DecoderTab />}
        </div>
      )}

      {error && <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">{error}</div>}

      {scanResult && (
        <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-md space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900">{scanResult.item_title}</h3>
            <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold ${
              scanResult.verdict === 'AUTHENTIC' ? 'bg-emerald-50 text-emerald-700' :
              scanResult.verdict === 'REP' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'
            }`}>
              {scanResult.verdict === 'AUTHENTIC' ? <CheckCircle2 className="w-3.5 h-3.5" /> : scanResult.verdict === 'REP' ? <XCircle className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
              {scanResult.verdict} ({scanResult.confidence}%)
            </span>
          </div>
          <ul className="space-y-1.5 text-xs text-slate-600">
            {scanResult.flags?.map((f, i) => <li key={i}>• {f}</li>)}
          </ul>
          <button
            type="button"
            onClick={handleUnlock}
            className="w-full py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs flex items-center justify-center gap-1.5"
          >
            <span>Mint Official STR-XXXXX Certificate — £1.99</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
