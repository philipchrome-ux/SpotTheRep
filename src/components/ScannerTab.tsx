import React, { useState, useEffect } from 'react';
import {
  ShieldCheck, Zap, Gauge, Award, Link2, Upload, Camera,
  Search, ExternalLink, Loader2, Sparkles,
} from 'lucide-react';
import { analyzeItemWithGemini, AIAuthResponse } from '../lib/gemini';
import { supabase, uploadItemPhotos } from '../lib/supabase';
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

const SLOTS = [
  'Front full view',
  'Back full view',
  'Interior label / tag',
  'Serial / date code macro',
  'Hardware & zips close-up',
  'Proof-of-ownership (receipt, card)',
];

const QUICK_FILTERS = ['Jordan 4 Bred', 'Prada Polo', 'Louis Vuitton Neverfull', 'Rolex Submariner', 'Stone Island Badge'];

export const ScanTab: React.FC<ScanTabProps> = ({ mode, stripePaymentLink, onScanComplete }) => {
  const [scanLevel, setScanLevel] = useState<'quick' | 'standard' | 'deep'>('quick');
  const [engine, setEngine] = useState('SpotTheRep Flash');
  const [siteInputMode, setSiteInputMode] = useState<'url' | 'upload'>('upload');
  const [studioTab, setStudioTab] = useState<'slots' | 'trust' | 'decode'>('slots');
  const [category, setCategory] = useState<'sneakers' | 'bags' | 'watches'>('sneakers');
  const [itemTitle, setItemTitle] = useState('');
  const [listingUrl, setListingUrl] = useState('');
  const [slotFiles, setSlotFiles] = useState<(File | null)[]>([null, null, null, null, null, null]);
  const [previewUrl, setPreviewUrl] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<AIAuthResponse | null>(null);
  const [uploadedUrls, setUploadedUrls] = useState<string[]>([]);
  const [caseCode, setCaseCode] = useState<string>('STR-2026-8492');
  const [pendingScanId, setPendingScanId] = useState<string | null>(null);

  const [ebayQuery, setEbayQuery] = useState('');
  const [ebayResults, setEbayResults] = useState<EbayItem[]>([]);
  const [ebayLoading, setEbayLoading] = useState(false);
  const [ebayError, setEbayError] = useState<string | null>(null);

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

  const handleEbaySearch = async (customQuery?: string) => {
    const q = (customQuery ?? ebayQuery).trim();
    if (!q) return;
    if (customQuery) setEbayQuery(customQuery);
    setEbayLoading(true);
    setEbayError(null);

    try {
      const { data, error: fnErr } = await supabase.functions.invoke('ebay-search', {
        body: { query: q, limit: 6 },
      });
      if (fnErr) throw new Error(fnErr.message);
      if (data?.error) throw new Error(data.error);
      setEbayResults(Array.isArray(data?.items) ? data.items : []);
    } catch (err: unknown) {
      setEbayError(err instanceof Error ? err.message : 'Live eBay search unavailable');
      setEbayResults([]);
    } finally {
      setEbayLoading(false);
    }
  };

  const handleRunScan = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const activeFiles = slotFiles.filter((f): f is File => f !== null);
    if (activeFiles.length === 0) {
      return setError('Attach at least 1 photo or screenshot to run AI forensics.');
    }

    setLoading(true);
    setError(null);
    setReport(null);

    try {
      const [aiAnalysis, imageUrls] = await Promise.all([
        analyzeItemWithGemini({
          category,
          itemTitle: itemTitle.trim() || undefined,
          listingUrl: listingUrl.trim() || undefined,
          files: activeFiles,
        }),
        uploadItemPhotos(activeFiles),
      ]);

      const generatedCode = `STR-2026-${Math.floor(1000 + Math.random() * 9000)}`;
      setCaseCode(generatedCode);
      setUploadedUrls(imageUrls);
      setReport(aiAnalysis);

      const { data } = await supabase
        .from('scans')
        .insert({
          category,
          item_title: aiAnalysis.detectedTitle || itemTitle.trim() || 'Photo Authenticity Check',
          listing_url: listingUrl.trim() || null,
          verdict: aiAnalysis.verdict,
          confidence: aiAnalysis.confidence,
          flags: aiAnalysis.flags,
          image_urls: imageUrls,
          is_paid: false,
        })
        .select()
        .single();

      if (data?.id) setPendingScanId(data.id);
      onScanComplete();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Scan failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleUnlock = () => {
    if (pendingScanId) {
      localStorage.setItem('spottherep_pending_scan_id', pendingScanId);
    }
    const sep = stripePaymentLink.includes('?') ? '&' : '?';
    window.location.href = `${stripePaymentLink}${sep}client_reference_id=${pendingScanId || caseCode}`;
  };

  const handleReset = () => {
    setReport(null);
    setSlotFiles([null, null, null, null, null, null]);
    setItemTitle('');
    setListingUrl('');
    setError(null);
  };

  if (loading) {
    return <ForensicScannerProgress previewUrl={previewUrl} />;
  }

  if (report) {
    return (
      <ForensicReportCard
        report={report}
        imageUrls={uploadedUrls}
        caseCode={caseCode}
        onUnlock={handleUnlock}
        onReset={handleReset}
      />
    );
  }

  return (
    <div className="space-y-4">
      {mode === 'search' && (
        <>
          <div className="text-center space-y-2 py-2">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center shadow-sm">
              <ShieldCheck className="w-6 h-6 text-blue-600" />
            </div>
            <h1 className="text-2xl font-black tracking-tight text-slate-950">
              SpotThe<span className="text-red-600">Rep</span>
            </h1>
            <p className="text-xs font-medium text-slate-800 max-w-xs mx-auto leading-relaxed">
              Search live eBay UK or upload photos — AI-powered authenticity report cards in seconds.
            </p>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-1">
                <Search className="w-3.5 h-3.5 text-blue-600" /> LIVE EBAY UK SEARCH
              </span>
              <span className="text-[10px] font-extrabold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                API CONNECTED
              </span>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={ebayQuery}
                onChange={(e) => setEbayQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleEbaySearch()}
                placeholder="Search eBay UK (e.g. Jordan 4 Bred)..."
                className="flex-1 bg-slate-100 border border-slate-300 rounded-2xl px-3.5 py-2.5 text-xs font-semibold text-slate-950 placeholder-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="button"
                onClick={() => handleEbaySearch()}
                disabled={ebayLoading}
                className="px-4 py-2.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold flex items-center gap-1 shrink-0"
              >
                {ebayLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Search'}
              </button>
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {QUICK_FILTERS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => handleEbaySearch(tag)}
                  className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-300 text-[11px] font-bold text-slate-900 whitespace-nowrap hover:bg-blue-50 hover:border-blue-400"
                >
                  {tag}
                </button>
              ))}
            </div>

            {ebayError && (
              <div className="p-3 rounded-2xl bg-amber-100 border border-amber-300 text-xs font-semibold text-amber-950 flex items-center justify-between gap-2">
                <span>{ebayError}</span>
                <a
                  href={`https://www.ebay.co.uk/sch/i.html?_nkw=${encodeURIComponent(ebayQuery || 'sneakers')}`}
                  target="_blank"
                  rel="noreferrer"
                  className="underline font-extrabold text-blue-800 shrink-0"
                >
                  Open eBay UK
                </a>
              </div>
            )}

            {ebayResults.length > 0 && (
              <div className="space-y-2 pt-1">
                {ebayResults.map((item) => (
                  <div
                    key={item.itemId}
                    className="flex items-center gap-3 p-2.5 rounded-2xl bg-slate-50 border border-slate-200"
                  >
                    {item.image ? (
                      <img src={item.image} alt={item.title} className="w-14 h-14 rounded-xl object-cover border border-slate-200 shrink-0" />
                    ) : (
                      <div className="w-14 h-14 rounded-xl bg-slate-200 shrink-0" />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-extrabold text-slate-950 line-clamp-2">{item.title}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-xs font-black text-emerald-800">{item.price}</span>
                        <span className="text-[10px] font-bold text-slate-800">{item.condition}</span>
                      </div>
                    </div>
                    <div className="flex flex-col gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setItemTitle(item.title);
                          setListingUrl(item.itemWebUrl);
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-blue-600 text-white text-[10px] font-extrabold"
                      >
                        Select
                      </button>
                      <a
                        href={item.itemWebUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1 rounded-xl bg-white border border-slate-300 text-slate-900 text-[10px] font-bold flex items-center justify-center gap-0.5"
                      >
                        eBay <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
            <div className="flex justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-800">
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
                    category === cat ? 'bg-blue-600 text-white' : 'bg-slate-100 border border-slate-300 text-slate-900'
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
              placeholder="Optional: Item name (AI auto-detects from photos)..."
              className="w-full bg-slate-100 border border-slate-300 rounded-2xl px-4 py-3 text-sm font-semibold text-slate-950 placeholder-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />

            <label className="flex items-center justify-between px-4 py-3 rounded-2xl bg-slate-50 border-2 border-dashed border-slate-400 cursor-pointer hover:border-blue-600">
              <span className="text-xs font-extrabold text-slate-950 flex items-center gap-2">
                <Camera className="w-4 h-4 text-blue-600" />
                Attach listing photos ({filledCount}/6)
              </span>
              <span className="px-2.5 py-1 rounded-xl bg-blue-600 text-white text-[11px] font-extrabold">
                Add Photos
              </span>
              <input type="file" accept="image/*" multiple onChange={handleBulkFiles} className="hidden" />
            </label>

            {error && (
              <div className="p-3 rounded-2xl bg-red-100 border border-red-300 text-xs font-bold text-red-900">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm"
            >
              <Sparkles className="w-4 h-4" /> Run AI Authenticity Check
            </button>
          </form>
        </>
      )}

      {mode === 'sites' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setSiteInputMode('upload')}
              className={`flex-1 py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 ${
                siteInputMode === 'upload' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-900'
              }`}
            >
              <Upload className="w-3.5 h-3.5" /> Screenshot Upload
            </button>
            <button
              type="button"
              onClick={() => setSiteInputMode('url')}
              className={`flex-1 py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 ${
                siteInputMode === 'url' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-900'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" /> Listing Link
            </button>
          </div>

          <input
            type="text"
            value={listingUrl}
            onChange={(e) => setListingUrl(e.target.value)}
            placeholder="Paste Vinted, Depop, StockX, or eBay URL (optional)..."
            className="w-full bg-slate-100 border border-slate-300 rounded-2xl px-4 py-3 text-xs font-semibold text-slate-950 placeholder-slate-700"
          />

          <label className="flex items-center justify-between px-4 py-3 rounded-2xl bg-slate-50 border-2 border-dashed border-slate-400 cursor-pointer">
            <span className="text-xs font-extrabold text-slate-950">Upload listing screenshots ({filledCount}/6)</span>
            <span className="px-2.5 py-1 rounded-xl bg-blue-600 text-white text-[11px] font-extrabold">Browse</span>
            <input type="file" accept="image/*" multiple onChange={handleBulkFiles} className="hidden" />
          </label>

          {error && (
            <div className="p-3 rounded-2xl bg-red-100 border border-red-300 text-xs font-bold text-red-900">{error}</div>
          )}

          <button
            type="button"
            onClick={() => handleRunScan()}
            className="w-full py-3.5 rounded-2xl bg-blue-600 text-white font-extrabold text-sm"
          >
            Run Cross-Site Authenticity Check
          </button>
        </div>
      )}

      {mode === 'studio' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { id: 'slots', label: '6-Angle Studio' },
              { id: 'trust', label: 'Seller Pack' },
              { id: 'decode', label: 'Code Decoder' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setStudioTab(t.id as 'slots' | 'trust' | 'decode')}
                className={`py-2 rounded-xl text-xs font-extrabold ${
                  studioTab === t.id ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {studioTab === 'decode' ? (
            <DecoderTab />
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {SLOTS.map((label, idx) => (
                  <label
                    key={label}
                    className={`p-3 rounded-2xl border text-xs font-extrabold cursor-pointer ${
                      slotFiles[idx]
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                        : 'bg-slate-50 border-slate-300 text-slate-900'
                    }`}
                  >
                    <div className="truncate">{label}</div>
                    <div className="text-[10px] font-bold mt-1 text-blue-700">
                      {slotFiles[idx] ? '✓ Photo Added' : '+ Tap to add'}
                    </div>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleSlotFile(idx, e.target.files?.[0])}
                      className="hidden"
                    />
                  </label>
                ))}
              </div>

              {error && (
                <div className="p-3 rounded-2xl bg-red-100 border border-red-300 text-xs font-bold text-red-900">{error}</div>
              )}

              <button
                type="button"
                onClick={() => handleRunScan()}
                className="w-full py-3.5 rounded-2xl bg-blue-600 text-white font-extrabold text-sm"
              >
                Generate Seller Verification Report
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
