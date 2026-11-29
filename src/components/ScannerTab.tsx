import React, { useState, useEffect } from 'react';
import {
  Zap, Gauge, Award, Upload, Search, ExternalLink, Sparkles,
} from 'lucide-react';
import { analyzeItemWithGemini, AIAuthResponse } from '../lib/gemini';
import { supabase, uploadItemPhotos, ScanRecord } from '../lib/supabase';
import { ForensicReportCard } from './ForensicReportCard';
import { DecoderTab } from './DecoderTab';
import { EngineAccordion, ForensicScannerProgress } from './ScanProgressCard';
import type { MainTab } from '../App';

interface ScanTabProps {
  mode: MainTab;
  stripePaymentLink: string;
  onScanComplete: () => void;
  onOpenDecoder?: () => void;
}

interface EbayItem {
  itemId: string;
  title: string;
  price: string;
  condition: string;
  image: string;
  itemWebUrl: string;
  seller: string;
  sellerFeedback: string;
}

export const ScanTab: React.FC<ScanTabProps> = ({ mode, stripePaymentLink, onScanComplete }) => {
  const [scanLevel, setScanLevel] = useState<'quick' | 'standard' | 'deep'>('quick');
  const [engine, setEngine] = useState('SpotTheRep Flash');
  const [category, setCategory] = useState<'sneakers' | 'bags' | 'watches' | 'apparel'>('apparel');
  const [ebayQuery, setEbayQuery] = useState('');
  const [ebayItems, setEbayItems] = useState<EbayItem[]>([]);
  const [ebayLoading, setEbayLoading] = useState(false);
  const [ebayNote, setEbayNote] = useState<string | null>(null);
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

  const handleBulkFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const incoming = Array.from(e.target.files).slice(0, 6);
    setSlotFiles(() => {
      const next: (File | null)[] = [null, null, null, null, null, null];
      incoming.forEach((f, i) => { next[i] = f; });
      return next;
    });
  };

  const handleEbaySearch = async (overrideQuery?: string) => {
    const q = (overrideQuery ?? ebayQuery).trim();
    if (!q) return;
    if (overrideQuery) setEbayQuery(overrideQuery);
    setEbayLoading(true);
    setEbayNote(null);
    try {
      const { data, error: fnErr } = await supabase.functions.invoke('ebay-search', {
        body: { query: q, limit: 6 },
      });
      if (fnErr) throw new Error(fnErr.message);
      if (data?.error) setEbayNote(data.error);
      setEbayItems(Array.isArray(data?.items) ? data.items : []);
    } catch (err) {
      setEbayNote(err instanceof Error ? err.message : 'Live eBay search unavailable');
      setEbayItems([]);
    } finally {
      setEbayLoading(false);
    }
  };

  const handleRunScan = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const activeFiles = slotFiles.filter((f): f is File => f !== null);
    if (activeFiles.length === 0) {
      return setError('Attach at least 1 listing photo or screenshot to run AI forensics.');
    }

    setLoading(true);
    setError(null);
    setScanResult(null);
    setFullReport(null);

    try {
      const [aiAnalysis, imageUrls] = await Promise.all([
        analyzeItemWithGemini({
          category: `${category} [${engine} • ${scanLevel}]`,
          files: activeFiles,
        }),
        uploadItemPhotos(activeFiles),
      ]);

      const detectedName = aiAnalysis.detectedTitle || 'AI Photo Authenticity Check';
      const dbCategory = category === 'apparel' ? 'sneakers' : category;

      const { data, error: dbError } = await supabase
        .from('scans')
        .insert({
          category: dbCategory,
          item_title: detectedName,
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
      setFullReport(aiAnalysis);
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

  if (loading) {
    return <ForensicScannerProgress previewUrl={previewUrl} />;
  }

  if (fullReport && scanResult) {
    return (
      <ForensicReportCard
        report={fullReport}
        imageUrls={scanResult.image_urls}
        caseCode={`STR-2026-${scanResult.id.slice(0, 4).toUpperCase()}`}
        onUnlock={handleUnlock}
        onReset={() => {
          setFullReport(null);
          setScanResult(null);
          setSlotFiles([null, null, null, null, null, null]);
        }}
      />
    );
  }

  if (mode === 'studio') {
    return <DecoderTab />;
  }

  return (
    <div className="space-y-4 text-slate-950">
      <div className="text-center space-y-1.5 py-1">
        <h1 className="text-2xl font-black tracking-tight text-slate-950">
          SpotThe<span className="text-red-600">Rep</span>
        </h1>
        <p className="text-xs font-semibold text-slate-800 max-w-xs mx-auto leading-relaxed">
          Upload photos or search live eBay UK — get an instant AI authenticity report card without typing a thing.
        </p>
      </div>

      <form onSubmit={handleRunScan} className="bg-white rounded-3xl border border-slate-300 p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-black uppercase tracking-wider text-slate-900">
            1. UPLOAD PHOTOS (AUTO-DETECTS ITEM)
          </span>
          <span className="text-[11px] font-extrabold text-blue-700">{filledCount}/6 ATTACHED</span>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {(['apparel', 'sneakers', 'bags', 'watches'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded-full text-xs font-extrabold capitalize transition ${
                category === cat
                  ? 'bg-blue-700 text-white'
                  : 'bg-slate-200 text-slate-900 hover:bg-slate-300'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <label className="flex items-center justify-between px-4 py-3.5 rounded-2xl bg-blue-50 border-2 border-dashed border-blue-400 cursor-pointer hover:bg-blue-100">
          <div className="flex items-center gap-2.5">
            <Upload className="w-5 h-5 text-blue-700 shrink-0" />
            <div>
              <p className="text-xs font-black text-slate-950">
                {filledCount > 0 ? `${filledCount} photo(s) ready for forensics` : 'Tap to attach listing photos (1–6)'}
              </p>
              <p className="text-[11px] font-semibold text-slate-800">
                Front, back, neck/wash tags, serial code, hardware
              </p>
            </div>
          </div>
          <input type="file" accept="image/*" multiple onChange={handleBulkFiles} className="hidden" />
        </label>

        {error && (
          <div className="p-3 rounded-2xl bg-red-100 border border-red-300 text-xs font-extrabold text-red-950">
            {error}
          </div>
        )}

        <button
          type="submit"
          className="w-full py-3.5 rounded-2xl bg-blue-700 hover:bg-blue-800 text-white font-black text-sm flex items-center justify-center gap-2 shadow-sm"
        >
          <Sparkles className="w-4 h-4" /> Run AI Authenticity Check
        </button>
      </form>

      <div className="bg-white rounded-3xl border border-slate-300 p-4 shadow-sm space-y-3">
        <div className="flex justify-between text-[11px] font-black uppercase tracking-wider text-slate-900">
          <span>2. SCAN DEPTH & ENGINE</span>
          <span className="text-blue-700">{scanLevel === 'quick' ? '~2s' : scanLevel === 'standard' ? '~5s' : '~10s'}</span>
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
                  ? 'bg-blue-100 border-blue-600 text-slate-950'
                  : 'bg-slate-100 border-slate-300 text-slate-900 hover:bg-slate-200'
              }`}
            >
              <Icon className="w-4 h-4 mx-auto mb-1 text-blue-700" />
              <div className="text-[11px] font-black leading-tight text-slate-950">{title}</div>
              <div className="text-[10px] font-bold text-slate-800 mt-0.5">{time}</div>
            </button>
          ))}
        </div>

        <EngineAccordion selected={engine} onSelect={setEngine} />
      </div>

      <div className="bg-white rounded-3xl border border-slate-300 p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-black uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
            <Search className="w-3.5 h-3.5 text-blue-700" /> LIVE EBAY UK SEARCH
          </span>
          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-[10px] font-black">
            API CONNECTED
          </span>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={ebayQuery}
            onChange={(e) => setEbayQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleEbaySearch())}
            placeholder="Search live eBay UK listings..."
            className="flex-1 bg-slate-100 border border-slate-300 rounded-2xl px-3.5 py-2.5 text-xs font-bold text-slate-950 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <button
            type="button"
            onClick={() => handleEbaySearch()}
            disabled={ebayLoading}
            className="px-4 py-2.5 rounded-2xl bg-blue-700 text-white text-xs font-black hover:bg-blue-800 disabled:opacity-60"
          >
            {ebayLoading ? '...' : 'Search'}
          </button>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {['Jordan 4 Bred', 'Prada Polo', 'Louis Vuitton Neverfull'].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => handleEbaySearch(preset)}
              className="px-3 py-1 rounded-full bg-slate-900 text-white text-[11px] font-extrabold shrink-0 hover:bg-slate-800"
            >
              {preset}
            </button>
          ))}
        </div>

        {ebayNote && (
          <div className="p-3 rounded-2xl bg-amber-100 border border-amber-300 flex items-center justify-between gap-2 text-xs font-bold text-slate-950">
            <span className="break-words">{ebayNote}</span>
            <a
              href={`https://www.ebay.co.uk/sch/i.html?_nkw=${encodeURIComponent(ebayQuery || 'luxury')}`}
              target="_blank"
              rel="noreferrer"
              className="shrink-0 underline font-black text-blue-800"
            >
              Open eBay UK
            </a>
          </div>
        )}

        {ebayItems.length > 0 && (
          <div className="space-y-2 pt-1">
            {ebayItems.map((item) => (
              <a
                key={item.itemId}
                href={item.itemWebUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-3 p-2.5 rounded-2xl bg-slate-100 border border-slate-300 hover:bg-slate-200"
              >
                {item.image && (
                  <img src={item.image} alt={item.title} className="w-14 h-14 rounded-xl object-cover bg-white shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-black text-slate-950 line-clamp-2">{item.title}</p>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-xs font-black text-emerald-800">{item.price}</span>
                    <span className="text-[10px] font-extrabold text-slate-800">{item.condition}</span>
                  </div>
                </div>
                <ExternalLink className="w-4 h-4 text-blue-700 shrink-0" />
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
