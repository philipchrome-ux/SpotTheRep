import React, { useState, useEffect } from 'react';
import { ShieldCheck, Zap, Gauge, Award, Link2, Upload, Camera, UserCheck, KeyRound } from 'lucide-react';
import { analyzeItemWithGemini, AIAuthResponse } from '../lib/gemini';
import { supabase, uploadItemPhotos, ScanRecord } from '../lib/supabase';
import { DecoderTab } from './DecoderTab';
import { EngineAccordion, ForensicScannerProgress } from './ScanProgressCard';
import { ForensicReportCard } from './ForensicReportCard';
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
  const [previewUrl, setPreviewUrl] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<ScanRecord | null>(null);
  const [fullReport, setFullReport] = useState<AIAuthResponse | null>(null);

  const filledCount = slotFiles.filter(Boolean).length;

  useEffect(() => {
    const first = slotFiles.find((f): f is File => f !== null);
    if (!first) return setPreviewUrl(undefined);
    const url = URL.createObjectURL(first);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [slotFiles]);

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
    if (activeFiles.length === 0) return setError('Upload at least 1 photo or screenshot to run AI forensics.');

    setLoading(true);
    setError(null);
    setScanResult(null);
    setFullReport(null);

    try {
      const [aiAnalysis, imageUrls] = await Promise.all([
        analyzeItemWithGemini({
          category,
          itemTitle: itemTitle.trim() ? `${itemTitle.trim()} [${engine} • ${scanLevel}]` : undefined,
          listingUrl,
          files: activeFiles,
        }),
        uploadItemPhotos(activeFiles),
      ]);

      const finalTitle = itemTitle.trim() || aiAnalysis.detectedTitle || 'Photo Authenticity Check';

      const { data, error: dbError } = await supabase
        .from('scans')
        .insert({
          category,
          item_title: finalTitle,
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
      setFullReport({ ...aiAnalysis, detectedTitle: finalTitle });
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

  const handleReset = () => {
    setScanResult(null);
    setFullReport(null);
    setItemTitle('');
    setSlotFiles([null, null, null, null, null, null]);
  };

  if (loading) return <ForensicScannerProgress previewUrl={previewUrl} />;

  return (
    <div className="space-y-4 text-slate-900">
      {!fullReport && mode === 'search' && (
        <>
          <div className="text-center space-y-2 py-2">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center shadow-sm">
              <ShieldCheck className="w-6 h-6 text-blue-600" />
            </div>
            <h1 className="text-2xl font-black tracking-tight text-slate-900">
              SpotThe<span className="text-red-500">Rep</span>
            </h1>
            <p className="text-xs text-slate-600 max-w-xs mx-auto leading-relaxed">
              Upload photos or paste a listing — full Gemini forensic authenticity report cards in seconds.
            </p>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
            <div className="flex justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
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
                      ? 'bg-blue-50 border-blue-600 text-blue-800'
                      : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200'
                  }`}
                >
                  <Icon className="w-4 h-4 mx-auto mb-1" />
                  <div className="text-[11px] font-bold leading-tight">{title}</div>
                  <div className="text-[10px] font-semibold mt-0.5">{time}</div>
                </button>
              ))}
            </div>
            <EngineAccordion selected={engine} onSelect={setEngine} />
          </div>

          <form onSubmit={handleRunScan} className="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {(['sneakers', 'bags', 'watches'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold capitalize transition ${
                    category === cat ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-800'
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
              placeholder="Optional: Item name or eBay / Vinted link..."
              className="w-full bg-slate-100 border border-slate-300 rounded-2xl px-4 py-3 text-sm text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <label className="flex items-center justify-between px-4 py-3 rounded-2xl bg-slate-100 border border-dashed border-slate-400 cursor-pointer hover:border-blue-600">
              <span className="text-xs font-extrabold text-slate-900">Attach listing photos ({filledCount}/6)</span>
              <Upload className="w-4 h-4 text-blue-600" />
              <input type="file" accept="image/*" multiple onChange={handleBulkFiles} className="hidden" />
            </label>
            <button type="submit" className="w-full py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-sm shadow-sm">
              Run AI Authenticity Check
            </button>
          </form>
        </>
      )}

      {!fullReport && mode === 'sites' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm">
            <button type="button" onClick={() => setSiteInputMode('url')} className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${siteInputMode === 'url' ? 'bg-blue-600 text-white' : 'text-slate-800'}`}>
              <Link2 className="w-3.5 h-3.5" /><span>Paste eBay URL</span>
            </button>
            <button type="button" onClick={() => setSiteInputMode('upload')} className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${siteInputMode === 'upload' ? 'bg-blue-600 text-white' : 'text-slate-800'}`}>
              <Upload className="w-3.5 h-3.5" /><span>Upload Screenshots</span>
            </button>
          </div>
