import React, { useState, useEffect } from 'react';
import {
  Camera,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ShieldCheck,
  Sparkles,
  X,
  ExternalLink,
  Loader2,
  Footprints,
  ShoppingBag,
  Watch,
  UploadCloud,
  FileSearch,
} from 'lucide-react';
import { analyzeItemWithGemini } from '../lib/gemini';
import { supabase, uploadItemPhotos, ScanRecord } from '../lib/supabase';

interface ScanTabProps {
  stripePaymentLink: string;
}

const ANGLE_GUIDES: Record<'sneakers' | 'bags' | 'watches', string[]> = {
  sneakers: [
    'Outer side profile',
    'Inner size tag',
    'Box label & SKU',
    'Heel & stitching detail',
  ],
  bags: [
    'Front silhouette & logo',
    'Interior brand heat stamp',
    'Date code / serial plaque',
    'Zipper & hardware engraving',
  ],
  watches: [
    'Full dial & hands',
    '6 o’clock rehaut / serial',
    'Caseback & bracelet clasp',
    'Box & warranty card',
  ],
};

export const ScanTab: React.FC<ScanTabProps> = ({ stripePaymentLink }) => {
  const [category, setCategory] = useState<'sneakers' | 'bags' | 'watches'>('sneakers');
  const [itemTitle, setItemTitle] = useState('');
  const [serialOrSku, setSerialOrSku] = useState('');
  const [listingUrl, setListingUrl] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<ScanRecord | null>(null);

  useEffect(() => {
    const urls = files.map((file) => URL.createObjectURL(file));
    setPreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [files]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const selected = Array.from(e.target.files);
    setFiles((prev) => [...prev, ...selected].slice(0, 6));
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleRunScan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemTitle.trim()) {
      return setError('Please enter the item name (e.g., Jordan 1 Chicago or LV Neverfull MM).');
    }
    if (files.length === 0) {
      return setError('Please upload at least 1 clear photo (4 angles recommended).');
    }

    setLoading(true);
    setError(null);
    setScanResult(null);

    try {
      const [aiAnalysis, imageUrls] = await Promise.all([
        analyzeItemWithGemini({ category, itemTitle, serialOrSku, listingUrl, files }),
        uploadItemPhotos(files),
      ]);

      const { data, error: dbError } = await supabase
        .from('scans')
        .insert({
          category,
          item_title: itemTitle.trim(),
          listing_url: listingUrl.trim() || null,
          serial_or_sku: serialOrSku.trim() || null,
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
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Something went wrong running the scan.';
      if (msg.includes('503') || msg.includes('UNAVAILABLE')) {
        setError('AI servers are experiencing high demand right now. Please tap "Run Free AI Check" again in a few seconds.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleUpgradeToCertificate = () => {
    if (!scanResult) return;
    localStorage.setItem('spottherep_pending_scan_id', scanResult.id);
    const sep = stripePaymentLink.includes('?') ? '&' : '?';
    window.location.href = `${stripePaymentLink}${sep}client_reference_id=${scanResult.id}`;
  };

  const getVerdictStyle = (verdict: ScanRecord['verdict']) => {
    if (verdict === 'AUTHENTIC') {
      return {
        badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 shadow-emerald-500/10',
        bar: 'bg-gradient-to-r from-emerald-500 to-teal-400',
        glow: 'border-emerald-500/30',
        icon: <CheckCircle2 className="w-4 h-4 text-emerald-400" />,
        label: 'LIKELY AUTHENTIC',
      };
    }
    if (verdict === 'REP') {
      return {
        badge: 'bg-rose-500/15 text-rose-300 border-rose-500/40 shadow-rose-500/10',
        bar: 'bg-gradient-to-r from-rose-600 to-red-400',
        glow: 'border-rose-500/30',
        icon: <XCircle className="w-4 h-4 text-rose-400" />,
        label: 'HIGH REPLICA RISK',
      };
    }
    return {
      badge: 'bg-amber-500/15 text-amber-300 border-amber-500/40 shadow-amber-500/10',
      bar: 'bg-gradient-to-r from-amber-500 to-yellow-400',
      glow: 'border-amber-500/30',
      icon: <AlertTriangle className="w-4 h-4 text-amber-400" />,
      label: 'INCONCLUSIVE — ADD ANGLES',
    };
  };

  return (
    <div className="space-y-6">
      {/* Main Glass Studio Card */}
      <div className="rounded-3xl bg-white/[0.03] backdrop-blur-xl border border-white/10 border-t-white/20 p-5 sm:p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-white tracking-tight">
              1. Select Category & Angles
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Tailors forensic inspection points to your item type
            </p>
          </div>
          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-white/[0.05] border border-white/10 text-zinc-300">
            Step 1 of 2
          </span>
        </div>

        {/* Category Tiles */}
        <div className="grid grid-cols-3 gap-2.5">
          {[
            { id: 'sneakers', label: 'Sneakers', Icon: Footprints },
            { id: 'bags', label: 'Luxury Bags', Icon: ShoppingBag },
            { id: 'watches', label: 'Watches', Icon: Watch },
          ].map(({ id, label, Icon }) => {
            const active = category === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setCategory(id as 'sneakers' | 'bags' | 'watches')}
                className={`flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-2xl text-xs font-bold border transition-all duration-200 ${
                  active
                    ? 'bg-gradient-to-b from-rose-500/20 to-rose-600/10 text-white border-rose-500/60 shadow-lg shadow-rose-600/15 ring-1 ring-rose-500/30'
                    : 'bg-black/40 text-zinc-400 border-white/[0.08] hover:border-white/20 hover:text-zinc-200'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-rose-400' : 'text-zinc-500'}`} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Shot Checklist */}
        <div className="rounded-2xl bg-black/50 border border-white/[0.08] p-4">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-zinc-400 mb-3">
            <Camera className="w-3.5 h-3.5 text-rose-400" />
            <span>Recommended Shot Checklist ({category})</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {ANGLE_GUIDES[category].map((angle, idx) => (
              <div
                key={idx}
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white/[0.02] border border-white/[0.05] text-xs text-zinc-300"
              >
                <span className="w-5 h-5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-[10px] font-extrabold flex items-center justify-center text-rose-300 shrink-0">
                  {idx + 1}
                </span>
                <span className="truncate font-medium">{angle}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleRunScan} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-zinc-200 mb-1.5">
              Item Name & Model <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={itemTitle}
              onChange={(e) => setItemTitle(e.target.value)}
              placeholder="e.g., Zegna Triple Stitch, Jordan 1 Chicago, LV Neverfull"
              className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20 transition"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-zinc-200 mb-1.5">
                SKU / Serial / Date Code
              </label>
              <input
                type="text"
                value={serialOrSku}
                onChange={(e) => setSerialOrSku(e.target.value)}
                placeholder="Optional (e.g., DD1391-100)"
                className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20 transition"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-zinc-200 mb-1.5">
                Vinted / Depop / eBay URL
              </label>
              <input
                type="url"
                value={listingUrl}
                onChange={(e) => setListingUrl(e.target.value)}
                placeholder="Optional listing link"
