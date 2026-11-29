import React, { useState, useEffect } from 'react';
import {
  ShieldCheck, Zap, Gauge, Award, Link2, Upload, Camera,
  ExternalLink, UserCheck, KeyRound, Search,
} from 'lucide-react';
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

const EBAY_QUICK_FILTERS = [
  'Nike Air Jordan 1',
  'Louis Vuitton Bag',
  'Rolex Submariner',
  'Stone Island Jacket',
  'Prada Polo',
];

export const ScanTab: React.FC<ScanTabProps> = ({ mode, stripePaymentLink, onScanComplete }) => {
  const [scanLevel, setScanLevel] = useState<'quick' | 'standard' | 'deep'>('quick');
  const [engine, setEngine] = useState('SpotTheRep Flash');
  const [siteInputMode, setSiteInputMode] = useState<'url' | 'upload'>('url');
  const [studioTab, setStudioTab] = useState<'slots' | 'trust' | 'decode'>('slots');
  const [category, setCategory] = useState<'sneakers' | 'bags' | 'watches'>('sneakers');
  const [itemTitle, setItemTitle] = useState('');
  const [ebayQuery, setEbayQuery] = useState('');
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

  const openEbayLiveSearch = (queryText?: string) => {
    const q = (queryText || ebayQuery || itemTitle || 'luxury authentic').trim();
    window.open(`https://www.ebay.co.uk/sch/i.html?_nkw=${encodeURIComponent(q)}&_sop=12`, '_blank', 'noopener,noreferrer');
  };

  const handleRunScan = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const activeFiles = slotFiles.filter((f): f is File => f !== null);
    if (activeFiles.length === 0) return setError('Upload at least 1 photo or screenshot to run AI forensics.');

    const optionalTitle = itemTitle.trim() || (listingUrl.trim() ? 'Marketplace Listing Check' : '');

    setLoading(true);
    setError(null);
    setScanResult(null);
    setFullReport(null);

    try {
      const [aiAnalysis, imageUrls] = await Promise.all([
        analyzeItemWithGemini({
          category,
          itemTitle: optionalTitle ? `${optionalTitle} [${engine} • ${scanLevel}]` : undefined,
          listingUrl,
          files: activeFiles,
        }),
        uploadItemPhotos(activeFiles),
      ]);

      const finalTitle = optionalTitle || aiAnalysis.detectedTitle || 'Photo Authenticity Check';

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
    setSlotFiles([null, null, null, null, null, null]);
    setItemTitle('');
    setListingUrl('');
  };

  if (loading) {
    return <ForensicScannerProgress previewUrl={previewUrl} />;
  }

  return (
    <div className="space-y-4 text-slate-950">
      {mode === 'search' && (
        <>
          <div className="text-center space-y-2 py-2">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center shadow-sm">
              <ShieldCheck className="w-6 h-6 text-blue-600" />
            </div>
            <h1 className="text-2xl font-black tracking-tight text-slate-950">
              SpotThe<span className="text-red-600">Rep</span>
            </h1>
            <p className="text-xs font-semibold text-slate-900 max-w-xs mx-auto leading-relaxed">
              Search live eBay, spot the rep before you bid — Gemini-powered authenticity report cards on every listing.
            </p>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-2.5">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-900">LIVE EBAY UK SEARCH</p>
            <div className="flex gap-2">
              <input
                type="text"
                value={ebayQuery}
                onChange={(e) => setEbayQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && openEbayLiveSearch()}
                placeholder="Search live eBay listings (e.g. Jordan 4 Bred)..."
                className="flex-1 bg-slate-100 rounded-2xl px-3.5 py-2.5 text-xs font-semibold text-slate-950 placeholder:text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="button"
                onClick={() => openEbayLiveSearch()}
                className="px-4 py-2.5 rounded-2xl bg-slate-900 text-white text-xs font-extrabold flex items-center gap-1 shrink-0"
              >
                <Search className="w-3.5 h-3.5" /> eBay <ExternalLink className="w-3 h-3" />
              </button>
            </div>
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {EBAY_QUICK_FILTERS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => { setEbayQuery(tag); openEbayLiveSearch(tag); }}
                  className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-300 text-[11px] font-bold text-slate-950 shrink-0 hover:bg-blue-50"
                >
                  {tag} ↗
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
            <div className="flex justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-900">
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
                      ? 'bg-blue-50 border-blue-600 text-blue-900'
                      : 'bg-slate-50 border-slate-300 text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4 mx-auto mb-1" />
                  <div className="text-[11px] font-extrabold leading-tight">{title}</div>
                  <div className="text-[10px] font-bold mt-0.5">{time}</div>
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
                  className={`px-3 py-1.5 rounded-full text-xs font-extrabold capitalize transition ${
                    category === cat ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-900 border border-slate-300'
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
              className="w-full bg-slate-100 rounded-2xl px-4 py-3 text-sm font-medium text-slate-950 placeholder:text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <label className="flex items-center justify-between px-4 py-3 rounded-2xl bg-slate-50 border border-dashed border-slate-400 cursor-pointer hover:border-blue-600">
              <span className="text-xs font-extrabold text-slate-950">Attach listing photos ({filledCount}/6)</span>
              <Upload className="w-4 h-4 text-blue-700" />
              <input type="file" accept="image/*" multiple onChange={handleBulkFiles} className="hidden" />
            </label>
            <button type="submit" className="w-full py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-sm shadow-sm">
              Run AI Authenticity Check
            </button>
          </form>
        </>
      )}

      {mode === 'sites' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm">
            <button type="button" onClick={() => setSiteInputMode('url')} className={`py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 ${siteInputMode === 'url' ? 'bg-blue-600 text-white' : 'text-slate-900'}`}>
              <Link2 className="w-3.5 h-3.5" /><span>Paste eBay URL</span>
            </button>
            <button type="button" onClick={() => setSiteInputMode('upload')} className={`py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 ${siteInputMode === 'upload' ? 'bg-blue-600 text-white' : 'text-slate-900'}`}>
              <Upload className="w-3.5 h-3.5" /><span>Upload Screenshots</span>
            </button>
          </div>
          <form onSubmit={handleRunScan} className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm text-center space-y-3">
            <h2 className="text-base font-black text-slate-950">Paste any listing link</h2>
            <p className="text-xs font-semibold text-slate-900">eBay, Vinted, Depop, Vestiaire, StockX, Grailed & Chrono24.</p>
            <input type="url" value={listingUrl} onChange={(e) => setListingUrl(e.target.value)} placeholder="Optional: vinted.co.uk/items/... or ebay.co.uk/itm/..." className="w-full bg-slate-100 rounded-2xl px-4 py-3 text-xs font-semibold text-slate-950 placeholder:text-slate-700" />
            <label className="block py-2.5 px-4 rounded-2xl bg-slate-50 border border-dashed border-slate-400 text-xs font-extrabold text-slate-950 cursor-pointer">
              Upload listing screenshots ({filledCount}/6)
              <input type="file" accept="image/*" multiple onChange={handleBulkFiles} className="hidden" />
            </label>
            <button type="submit" className="w-full py-3.5 rounded-2xl bg-blue-600 text-white font-extrabold text-sm">Scan listing</button>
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
              <button key={id} type="button" onClick={() => setStudioTab(id as 'slots' | 'trust' | 'decode')} className={`py-2 px-2 rounded-full text-xs font-extrabold border flex items-center justify-center gap-1 ${studioTab === id ? 'bg-blue-50 border-blue-600 text-blue-900' : 'bg-white border-slate-300 text-slate-900'}`}>
                <Icon className="w-3.5 h-3.5" /><span>{label}</span>
              </button>
            ))}
          </div>
          {studioTab === 'slots' && (
            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-3">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-900">GUIDED PHOTO SLOTS</p>
              <input type="text" value={itemTitle} onChange={(e) => setItemTitle(e.target.value)} placeholder="Optional item title (auto-detected from photos)" className="w-full bg-slate-100 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-950 placeholder:text-slate-700" />
              <div className="space-y-2">
                {SLOTS.map((slot, idx) => (
                  <label key={idx} className="flex items-center justify-between px-4 py-3 rounded-2xl bg-slate-100 cursor-pointer">
                    <span className="flex items-center gap-2.5 text-xs font-extrabold text-slate-950"><Camera className="w-4 h-4 text-slate-800" />{slot}</span>
                    <span className={`text-[10px] font-extrabold uppercase ${slotFiles[idx] ? 'text-emerald-800' : 'text-slate-800'}`}>{slotFiles[idx] ? 'READY' : 'EMPTY'}</span>
                    <input type="file" accept="image/*" onChange={(e) => handleSlotFile(idx, e.target.files?.[0])} className="hidden" />
                  </label>
                ))}
              </div>
              <p className="text-center text-[10px] font-extrabold uppercase tracking-widest text-slate-900">{filledCount}/6 SLOTS COMPLETE</p>
              <button type="button" onClick={() => handleRunScan()} className="w-full py-3 rounded-2xl bg-blue-600 text-white font-extrabold text-xs">Verify & Mint Certificate</button>
            </div>
          )}
          {studioTab === 'trust' && (
            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm text-center space-y-2">
              <h3 className="text-sm font-black text-slate-950">Verified Seller Trust Badge</h3>
              <p className="text-xs font-semibold text-slate-900">Complete all 6 photo slots to issue a buyer-verifiable STR-XXXXX Certificate ID.</p>
            </div>
          )}
          {studioTab === 'decode' && <DecoderTab />}
        </div>
      )}

      {error && <div className="p-3.5 rounded-2xl bg-red-50 border border-red-300 text-xs font-extrabold text-red-900">{error}</div>}

      {scanResult && fullReport && (
        <ForensicReportCard
          report={fullReport}
          imageUrls={scanResult.image_urls || []}
          caseCode={`STR-2026-${scanResult.id.slice(0, 4).toUpperCase()}`}
          onUnlock={handleUnlock}
          onReset={handleReset}
        />
      )}
    </div>
  );
};
