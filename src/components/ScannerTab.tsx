import React, { useState, useEffect } from 'react';
import {
  ShieldCheck, Zap, Gauge, Award, Link2, Upload, Camera, Search, UserCheck, KeyRound,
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

const MODEL_PRESETS = [
  'Nike Dunk / Jordan',
  'Louis Vuitton Canvas',
  'Rolex / Omega',
  'Stone Island Compass Badge',
  "Arc'teryx Shell",
  'Chanel Flap Bag',
];

const DEMO_LISTINGS = [
  {
    title: 'Nike Air Jordan 1 Retro High OG — Chicago',
    price: '£315.25',
    badge: 'NEW WITH BOX',
    category: 'sneakers' as const,
    img: 'https://unsplash.com',
  },
  {
    title: 'Jordan 4 Retro — Bred Reimagined — UK 10',
    price: '£306.34',
    badge: 'PRE-OWNED · EXCELLENT',
    category: 'sneakers' as const,
    img: 'https://unsplash.com',
  },
];

export const ScanTab: React.FC<ScanTabProps> = ({ mode, stripePaymentLink, onScanComplete }) => {
  const [scanLevel, setScanLevel] = useState<'quick' | 'standard' | 'deep'>('quick');
  const [engine, setEngine] = useState('SpotTheRep Flash');
  const [siteInputMode, setSiteInputMode] = useState<'url' | 'upload'>('url');
  const [studioTab, setStudioTab] = useState<'slots' | 'trust' | 'decode'>('slots');
  const [category, setCategory] = useState<'sneakers' | 'bags' | 'watches'>('sneakers');
  const [brandFilter, setBrandFilter] = useState('All Brands');
  const [sizeFilter, setSizeFilter] = useState('Any Size');
  const [itemTitle, setItemTitle] = useState('');
  const [listingUrl, setListingUrl] = useState('');
  const [activePreset, setActivePreset] = useState<string | null>(null);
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
    if (activeFiles.length === 0) {
      return setError('Attach at least 1 photo or listing screenshot to run AI forensics.');
    }

    const hintTitle = [itemTitle.trim(), activePreset].filter(Boolean).join(' · ') || 'Photo Authenticity Check';

    setLoading(true);
    setError(null);
    setScanResult(null);
    setFullReport(null);

    try {
      const [aiAnalysis, imageUrls] = await Promise.all([
        analyzeItemWithGemini({
          category,
          itemTitle: `${hintTitle} [${engine} • ${scanLevel}]`,
          listingUrl,
          files: activeFiles,
        }),
        uploadItemPhotos(activeFiles),
      ]);

      const finalTitle = itemTitle.trim() || aiAnalysis.detectedTitle || hintTitle;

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
    setError(null);
  };

  if (loading) {
    return <ForensicScannerProgress previewUrl={previewUrl} />;
  }

  return (
    <div className="space-y-4">
      {mode === 'search' && (
        <>
          <div className="text-center space-y-2 py-1">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center shadow-sm">
              <ShieldCheck className="w-6 h-6 text-blue-600" />
            </div>
            <h1 className="text-2xl font-black tracking-tight text-slate-900">
              SpotThe<span className="text-red-500">Rep</span>
            </h1>
            <p className="text-xs text-slate-600 max-w-xs mx-auto leading-relaxed">
              Search eBay, spot the rep before you bid — Gemini-powered authenticity report cards on every listing.
            </p>
          </div>

          <div className="rounded-2xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 text-[11px] font-semibold text-amber-900 leading-snug">
            ⚠ Live Photo Forensics Active: Upload listing photos or screenshots below for an instant end-to-end AI report card.
          </div>

          {/* Scan Level + Engine */}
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
                <button key={id} type="button" onClick={() => setScanLevel(id as 'quick' | 'standard' | 'deep')}
                  className={`p-2.5 rounded-2xl border text-center transition ${
                    scanLevel === id
                      ? 'bg-blue-50 border-blue-600 text-blue-800'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}>
                  <Icon className="w-4 h-4 mx-auto mb-1" />
                  <div className="text-[11px] font-bold leading-tight">{title}</div>
                  <div className="text-[10px] opacity-80 mt-0.5">{time}</div>
                </button>
              ))}
            </div>
            <EngineAccordion selected={engine} onSelect={setEngine} />
          </div>

          {/* Search eBay / Photo Check Form (Name Optional) */}
          <form onSubmit={handleRunScan} className="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
            <div className="text-center space-y-0.5">
              <h2 className="text-base font-black text-slate-900">Search eBay & Photo Forensics</h2>
              <p className="text-[11px] text-slate-600">Upload photos directly — item name is optional</p>
            </div>

            <div className="flex items-center gap-2 bg-slate-100 border border-slate-200 rounded-2xl px-3 py-2">
              <Search className="w-4 h-4 text-slate-500 shrink-0" />
              <input
                type="text"
                value={itemTitle}
                onChange={(e) => setItemTitle(e.target.value)}
                placeholder="Optional: item name or eBay link..."
                className="w-full bg-transparent text-xs font-medium text-slate-900 placeholder-slate-500 focus:outline-none"
              />
              <label className="p-2 rounded-xl bg-white border border-slate-200 text-blue-600 cursor-pointer shrink-0">
                <Upload className="w-4 h-4" />
                <input type="file" accept="image/*" multiple onChange={handleBulkFiles} className="hidden" />
              </label>
            </div>

            {/* Category, Brand & Size Filter Pills */}
            <div className="space-y-1.5">
              <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                {(['sneakers', 'bags', 'watches'] as const).map((cat) => (
