import React, { useState } from 'react';
import { analyzeItemWithGemini } from '../lib/gemini';
import { supabase, uploadItemPhotos, ScanRecord } from '../lib/supabase';

interface ScanTabProps {
  stripePaymentLink: string;
}

const ANGLE_GUIDES: Record<'sneakers' | 'bags' | 'watches', string[]> = {
  sneakers: ['Outer side profile', 'Inner size tag', 'Box label & SKU', 'Heel & stitching detail'],
  bags: ['Front silhouette & logo', 'Interior brand heat stamp', 'Date code / serial plaque', 'Zipper & hardware engraving'],
  watches: ['Full dial & hands', '6 o’clock rehaut / serial', 'Caseback & bracelet clasp', 'Box & warranty card'],
};

export const ScanTab: React.FC<ScanTabProps> = ({ stripePaymentLink }) => {
  const [category, setCategory] = useState<'sneakers' | 'bags' | 'watches'>('sneakers');
  const [itemTitle, setItemTitle] = useState('');
  const [serialOrSku, setSerialOrSku] = useState('');
  const [listingUrl, setListingUrl] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<ScanRecord | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    setFiles(Array.from(e.target.files).slice(0, 6));
  };

  const handleRunScan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemTitle.trim()) {
      setError('Please enter the item name (e.g., Jordan 1 Chicago or LV Neverfull MM).');
      return;
    }
    if (files.length === 0) {
      setError('Please upload at least 1 clear photo (4 angles recommended).');
      return;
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
      setError(err instanceof Error ? err.message : 'Something went wrong running the scan.');
    } finally {
      setLoading(false);
    }
  };

  const handleUpgradeToCertificate = () => {
    if (!scanResult) return;
    localStorage.setItem('spottherep_pending_scan_id', scanResult.id);
    const separator = stripePaymentLink.includes('?') ? '&' : '?';
    window.location.href = `${stripePaymentLink}${separator}client_reference_id=${scanResult.id}`;
  };

  const verdictBadge = (verdict: ScanRecord['verdict']) => {
    if (verdict === 'AUTHENTIC') {
      return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40';
    }
    if (verdict === 'REP') {
      return 'bg-red-500/15 text-red-400 border-red-500/40';
    }
    return 'bg-amber-500/15 text-amber-400 border-amber-500/40';
  };

  return (
    <div className="space-y-5">
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
        <h2 className="text-lg font-bold text-white mb-1">Instant AI Authenticity Scan</h2>
        <p className="text-xs text-zinc-400 mb-4">
          Upload photos before buying on Vinted, Depop, or eBay—or generate a buyer-verifiable Certificate ID.
        </p>

        {/* Category Selector */}
        <div className="grid grid-cols-3 gap-2 mb-4">
          {(['sneakers', 'bags', 'watches'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`py-2.5 px-3 rounded-xl text-xs font-semibold capitalize border transition ${
                category === cat
                  ? 'bg-red-500 text-white border-red-500'
                  : 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:border-zinc-700'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Guided Photo Angles */}
        <div className="bg-zinc-950 border border-zinc-800/80 rounded-xl p-3 mb-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-2">
            Recommended Photo Angles ({category})
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {ANGLE_GUIDES[category].map((angle, idx) => (
              <div key={idx} className="text-xs text-zinc-300 flex items-center gap-1.5">
                <span className="w-4 h-4 rounded-full bg-zinc-800 text-[10px] flex items-center justify-center text-zinc-400">
                  {idx + 1}
                </span>
                <span>{angle}</span>
              </div>
            ))}
          </div>
        </div>

        <form onSubmit={handleRunScan} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">Item Name & Model *</label>
            <input
              type="text"
              value={itemTitle}
              onChange={(e) => setItemTitle(e.target.value)}
              placeholder="e.g., Nike Dunk Low Panda or LV Neverfull MM"
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-red-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">SKU / Serial / Date Code</label>
              <input
                type="text"
                value={serialOrSku}
                onChange={(e) => setSerialOrSku(e.target.value)}
                placeholder="Optional (e.g., DD1391-100)"
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-red-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">eBay / Vinted Listing URL</label>
              <input
                type="url"
                value={listingUrl}
                onChange={(e) => setListingUrl(e.target.value)}
                placeholder="Optional link"
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-red-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Upload Item Photos (Up to 6) *
            </label>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={handleFileChange}
              className="w-full text-xs text-zinc-300 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-zinc-800 file:text-white hover:file:bg-zinc-700 bg-zinc-950 border border-zinc-800 rounded-xl p-1.5"
            />
            {files.length > 0 && (
              <p className="text-[11px] text-emerald-400 mt-1">{files.length} photo(s) selected</p>
            )}
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white font-bold text-sm transition"
          >
            {loading ? 'Analyzing Stitching, Tags & Serials...' : 'Run Free AI Scan'}
          </button>
        </form>
      </div>

      {/* Scan Result Card */}
      {scanResult && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs text-zinc-400">{scanResult.item_title}</p>
              <h3 className="text-base font-bold text-white">AI Screening Verdict</h3>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-xs font-extrabold border ${verdictBadge(
                scanResult.verdict
              )}`}
            >
              {scanResult.verdict === 'AUTHENTIC'
                ? `LIKELY AUTHENTIC (${scanResult.confidence}%)`
                : scanResult.verdict === 'REP'
                ? `LIKELY REP (${scanResult.confidence}%)`
                : `INCONCLUSIVE (${scanResult.confidence}%)`}
            </span>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-zinc-300">Visual Inspection Flags:</p>
            <ul className="space-y-1.5">
              {scanResult.flags.map((flag, i) => (
                <li
                  key={i}
                  className="text-xs text-zinc-300 bg-zinc-950 border border-zinc-800 rounded-xl p-2.5 flex gap-2"
                >
                  <span className="text-red-400 font-bold">•</span>
                  <span>{flag}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Seller-to-Buyer Certificate Upgrade Box */}
          <div className="bg-gradient-to-br from-zinc-950 to-zinc-900 border border-emerald-500/30 rounded-xl p-4 space-y-2.5">
