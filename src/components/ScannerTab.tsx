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
        badge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40',
        bar: 'bg-emerald-500',
        icon: <CheckCircle2 className="w-5 h-5 text-emerald-400" />,
        label: 'LIKELY AUTHENTIC',
      };
    }
    if (verdict === 'REP') {
      return {
        badge: 'bg-red-500/15 text-red-400 border-red-500/40',
        bar: 'bg-red-500',
        icon: <XCircle className="w-5 h-5 text-red-400" />,
        label: 'HIGH REPLICA RISK',
      };
    }
    return {
      badge: 'bg-amber-500/15 text-amber-400 border-amber-500/40',
      bar: 'bg-amber-500',
      icon: <AlertTriangle className="w-5 h-5 text-amber-400" />,
      label: 'INCONCLUSIVE — MORE ANGLES NEEDED',
    };
  };

  return (
    <div className="space-y-5">
      {/* Main Scanner Card */}
      <div className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 sm:p-5 shadow-xl">
        <div className="mb-4">
          <h2 className="text-base sm:text-lg font-bold text-white">Instant AI Forensic Scan</h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Upload photos before buying on Vinted, Depop, or eBay—or generate a verifiable Certificate ID.
          </p>
        </div>

        {/* Category Selector */}
        <div className="grid grid-cols-3 gap-2 mb-4">
          {[
            { id: 'sneakers', label: 'Sneakers', Icon: Footprints },
            { id: 'bags', label: 'Luxury Bags', Icon: ShoppingBag },
            { id: 'watches', label: 'Watches', Icon: Watch },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setCategory(id as 'sneakers' | 'bags' | 'watches')}
              className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-bold border transition-all ${
                category === id
                  ? 'bg-red-600 text-white border-red-500 shadow-md shadow-red-600/20'
                  : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:border-zinc-700 hover:text-zinc-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Photo Angle Guide */}
        <div className="bg-zinc-950/90 border border-zinc-800/80 rounded-xl p-3.5 mb-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-2.5">
            Recommended Photo Angles ({category})
          </p>
          <div className="grid grid-cols-2 gap-2">
            {ANGLE_GUIDES[category].map((angle, idx) => (
              <div key={idx} className="text-xs text-zinc-300 flex items-center gap-2">
                <span className="w-4 h-4 rounded-full bg-zinc-800 border border-zinc-700 text-[10px] font-bold flex items-center justify-center text-zinc-300 shrink-0">
                  {idx + 1}
                </span>
                <span className="truncate">{angle}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleRunScan} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
              Item Name & Model <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={itemTitle}
              onChange={(e) => setItemTitle(e.target.value)}
              placeholder="e.g., Zegna Triple Stitch, Jordan 1 Chicago, LV Neverfull"
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-red-500 transition"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                SKU / Serial / Date Code
              </label>
              <input
                type="text"
                value={serialOrSku}
                onChange={(e) => setSerialOrSku(e.target.value)}
                placeholder="Optional (e.g., DD1391-100)"
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-red-500 transition"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Vinted / Depop / eBay URL
              </label>
              <input
                type="url"
                value={listingUrl}
                onChange={(e) => setListingUrl(e.target.value)}
                placeholder="Optional listing link"
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-red-500 transition"
              />
            </div>
          </div>

          {/* Photo Upload Dropzone + Previews */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-zinc-300">
                Upload Item Photos (Up to 6) <span className="text-red-500">*</span>
              </label>
              <span className="text-[11px] text-zinc-500">{files.length}/6 uploaded</span>
            </div>

            <label className="flex flex-col items-center justify-center w-full py-4 px-4 rounded-xl bg-zinc-950 border-2 border-dashed border-zinc-800 hover:border-red-500/60 cursor-pointer transition group">
              <Camera className="w-5 h-5 text-zinc-400 group-hover:text-red-400 mb-1.5 transition" />
              <span className="text-xs font-semibold text-zinc-200">
                Tap to select or take photos
