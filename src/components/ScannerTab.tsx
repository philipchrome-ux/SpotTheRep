import React, { useState, useEffect } from 'react';
import {
  Camera, CheckCircle2, AlertTriangle, XCircle, ShieldCheck,
  Sparkles, X, ExternalLink, Loader2, Footprints, ShoppingBag, Watch, UploadCloud,
} from 'lucide-react';
import { analyzeItemWithGemini } from '../lib/gemini';
import { supabase, uploadItemPhotos, ScanRecord } from '../lib/supabase';

const GUIDES = {
  sneakers: ['Outer side profile', 'Inner size tag', 'Box label & SKU', 'Heel & stitching'],
  bags: ['Front logo silhouette', 'Interior heat stamp', 'Date code / plaque', 'Zipper & hardware'],
  watches: ['Full dial & hands', '6 o’clock serial', 'Caseback & clasp', 'Box & warranty card'],
};

export const ScanTab: React.FC<{ stripePaymentLink: string }> = ({ stripePaymentLink }) => {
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
    const urls = files.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [files]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) setFiles((prev) => [...prev, ...Array.from(e.target.files!)].slice(0, 6));
  };

  const handleRunScan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemTitle.trim()) return setError('Please enter the item name and model.');
    if (files.length === 0) return setError('Please upload at least 1 clear photo.');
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
    <div className="space-y-6">
      <div className="rounded-3xl bg-white/[0.03] backdrop-blur-xl border border-white/10 border-t-white/20 p-5 shadow-2xl space-y-5">
        <div className="grid grid-cols-3 gap-2">
          {[
            { id: 'sneakers', label: 'Sneakers', Icon: Footprints },
            { id: 'bags', label: 'Bags', Icon: ShoppingBag },
            { id: 'watches', label: 'Watches', Icon: Watch },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setCategory(id as 'sneakers' | 'bags' | 'watches')}
              className={`flex flex-col items-center gap-1.5 py-3 rounded-2xl text-xs font-bold border transition ${
                category === id
                  ? 'bg-rose-500/20 text-white border-rose-500/60 shadow-lg shadow-rose-600/15'
                  : 'bg-black/40 text-zinc-400 border-white/[0.08] hover:text-white'
              }`}
            >
              <Icon className={`w-4 h-4 ${category === id ? 'text-rose-400' : 'text-zinc-500'}`} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="rounded-2xl bg-black/50 border border-white/[0.08] p-3.5">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-zinc-400 mb-2.5">
            <Camera className="w-3.5 h-3.5 text-rose-400" />
            <span>Recommended Shots ({category})</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {GUIDES[category].map((angle, i) => (
              <div key={i} className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white/[0.02] border border-white/[0.05] text-xs text-zinc-300">
                <span className="w-4 h-4 rounded-md bg-rose-500/20 text-[10px] font-bold flex items-center justify-center text-rose-300">{i + 1}</span>
                <span className="truncate">{angle}</span>
              </div>
            ))}
          </div>
        </div>

        <form onSubmit={handleRunScan} className="space-y-4">
          <input
            type="text"
            value={itemTitle}
            onChange={(e) => setItemTitle(e.target.value)}
            placeholder="Item Name & Model * (e.g., Zegna Triple Stitch)"
            className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-rose-500"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={serialOrSku}
              onChange={(e) => setSerialOrSku(e.target.value)}
              placeholder="SKU / Serial (Optional)"
              className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-rose-500"
            />
            <input
              type="url"
              value={listingUrl}
              onChange={(e) => setListingUrl(e.target.value)}
              placeholder="Vinted / eBay URL (Optional)"
              className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-rose-500"
            />
          </div>

          <label className="flex flex-col items-center justify-center py-5 px-4 rounded-2xl bg-white/[0.02] border border-dashed border-white/20 hover:border-rose-500/60 cursor-pointer transition">
            <UploadCloud className="w-6 h-6 text-rose-400 mb-1.5" />
            <span className="text-xs font-bold text-white">Tap to upload photos ({files.length}/6)</span>
            <span className="text-[11px] text-zinc-500 mt-0.5">Clear macro shots of stitching, tags & serials</span>
            <input type="file" accept="image/*" multiple onChange={handleFileChange} className="hidden" />
          </label>

          {previews.length > 0 && (
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {previews.map((src, i) => (
                <div key={i} className="relative aspect-square rounded-xl overflow-hidden border border-white/15">
                  <img src={src} alt="" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setFiles((p) => p.filter((_, idx) => idx !== i))}
                    className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/80 text-white flex items-center justify-center"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {error && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">{error}</div>}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-rose-600 to-red-500 hover:from-rose-500 hover:to-red-400 disabled:opacity-50 text-white font-extrabold text-sm shadow-xl shadow-rose-600/25 flex items-center justify-center gap-2"
          >
            {loading ? <><Loader2 className="w-4 h-4 animate-spin" /><span>Analyzing Photos...</span></> : <><Sparkles className="w-4 h-4" /><span>Run Free AI Forensic Check</span></>}
          </button>
        </form>
      </div>

      {scanResult && (
        <div className="rounded-3xl bg-white/[0.04] backdrop-blur-xl border border-white/15 p-5 space-y-4 shadow-2xl">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">Forensic Verdict</p>
              <h3 className="text-base font-black text-white">{scanResult.item_title}</h3>
            </div>
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold border ${
              scanResult.verdict === 'AUTHENTIC' ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' :
              scanResult.verdict === 'REP' ? 'bg-rose-500/15 text-rose-300 border-rose-500/40' :
              'bg-amber-500/15 text-amber-300 border-amber-500/40'
            }`}>
              {scanResult.verdict === 'AUTHENTIC' ? <CheckCircle2 className="w-4 h-4" /> : scanResult.verdict === 'REP' ? <XCircle className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
              {scanResult.verdict} ({scanResult.confidence}%)
            </span>
          </div>

          <div className="w-full h-2 bg-black/70 rounded-full overflow-hidden border border-white/10">
            <div
  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-white/[0.03] backdrop-blur-xl border border-white/10 border-t-white/20 p-5 shadow-2xl space-y-5">
        <div className="grid grid-cols-3 gap-2">
          {[
            { id: 'sneakers', label: 'Sneakers', Icon: Footprints },
            { id: 'bags', label: 'Bags', Icon: ShoppingBag },
            { id: 'watches', label: 'Watches', Icon: Watch },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setCategory(id as 'sneakers' | 'bags' | 'watches')}
              className={`flex flex-col items-center gap-1.5 py-3 rounded-2xl text-xs font-bold border transition ${
                category === id
                  ? 'bg-rose-500/20 text-white border-rose-500/60 shadow-lg shadow-rose-600/15'
                  : 'bg-black/40 text-zinc-400 border-white/[0.08] hover:text-white'
              }`}
            >
              <Icon className={`w-4 h-4 ${category === id ? 'text-rose-400' : 'text-zinc-500'}`} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="rounded-2xl bg-black/50 border border-white/[0.08] p-3.5">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-zinc-400 mb-2.5">
            <Camera className="w-3.5 h-3.5 text-rose-400" />
            <span>Recommended Shots ({category})</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {GUIDES[category].map((angle, i) => (
              <div key={i} className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white/[0.02] border border-white/[0.05] text-xs text-zinc-300">
                <span className="w-4 h-4 rounded-md bg-rose-500/20 text-[10px] font-bold flex items-center justify-center text-rose-300">{i + 1}</span>
                <span className="truncate">{angle}</span>
              </div>
            ))}
          </div>
        </div>

        <form onSubmit={handleRunScan} className="space-y-4">
          <input
            type="text"
            value={itemTitle}
            onChange={(e) => setItemTitle(e.target.value)}
            placeholder="Item Name & Model * (e.g., Zegna Triple Stitch)"
            className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-rose-500"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={serialOrSku}
              onChange={(e) => setSerialOrSku(e.target.value)}
              placeholder="SKU / Serial (Optional)"
              className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-rose-500"
            />
            <input
              type="url"
              value={listingUrl}
              onChange={(e) => setListingUrl(e.target.value)}
              placeholder="Vinted / eBay URL (Optional)"
              className="w-full bg-black/60 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-rose-500"
            />
          </div>

          <label className="flex flex-col items-center justify-center py-5 px-4 rounded-2xl bg-white/[0.02] border border-dashed border-white/20 hover:border-rose-500/60 cursor-pointer transition">
            <UploadCloud className="w-6 h-6 text-rose-400 mb-1.5" />
            <span className="text-xs font-bold text-white">Tap to upload photos ({files.length}/6)</span>
            <span className="text-[11px] text-zinc-500 mt-0.5">Clear macro shots of stitching, tags & serials</span>
            <input type="file" accept="image/*" multiple onChange={handleFileChange} className="hidden" />
          </label>

          {previews.length > 0 && (
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {previews.map((src, i) => (
                <div key={i} className="relative aspect-square rounded-xl overflow-hidden border border-white/15">
                  <img src={src} alt="" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setFiles((p) => p.filter((_, idx) => idx !== i))}
                    className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/80 text-white flex items-center justify-center"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {error && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">{error}</div>}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-rose-600 to-red-500 hover:from-rose-500 hover:to-red-400 disabled:opacity-50 text-white font-extrabold text-sm shadow-xl shadow-rose-600/25 flex items-center justify-center gap-2"
          >
            {loading ? <><Loader2 className="w-4 h-4 animate-spin" /><span>Analyzing Photos...</span></> : <><Sparkles className="w-4 h-4" /><span>Run Free AI Forensic Check</span></>}
          </button>
        </form>
      </div>

      {scanResult && (
        <div className="rounded-3xl bg-white/[0.04] backdrop-blur-xl border border-white/15 p-5 space-y-4 shadow-2xl">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">Forensic Verdict</p>
              <h3 className="text-base font-black text-white">{scanResult.item_title}</h3>
            </div>
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold border ${
              scanResult.verdict === 'AUTHENTIC' ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' :
              scanResult.verdict === 'REP' ? 'bg-rose-500/15 text-rose-300 border-rose-500/40' :
              'bg-amber-500/15 text-amber-300 border-amber-500/40'
            }`}>
              {scanResult.verdict === 'AUTHENTIC' ? <CheckCircle2 className="w-4 h-4" /> : scanResult.verdict === 'REP' ? <XCircle className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
              {scanResult.verdict} ({scanResult.confidence}%)
            </span>
          </div>

          <div className="w-full h-2 bg-black/70 rounded-full overflow-hidden border border-white/10">
            <div
              className={`h-full rounded-full ${scanResult.verdict === 'AUTHENTIC' ? 'bg-emerald-500' : scanResult.verdict === 'REP' ? 'bg-rose-500' : 'bg-amber-500'}`}
              style={{ width: `${scanResult.confidence}%` }}
            />
          </div>

          {scanResult.flags?.length > 0 && (
            <ul className="rounded-2xl bg-black/50 border border-white/[0.08] p-4 space-y-2">
              {scanResult.flags.map((flag, i) => (
                <li key={i} className="text-xs text-zinc-200 flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500 mt-1.5 shrink-0" />
                  <span>{flag}</span>
                </li>
              ))}
            </ul>
          )}

          <div className="rounded-2xl bg-gradient-to-br from-rose-500/15 via-black/70 to-indigo-500/10 border border-rose-500/30 p-4 space-y-3">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-6 h-6 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-extrabold text-white">Mint Official Certificate (STR-XXXXX)</h4>
                <p className="text-xs text-zinc-300 mt-0.5">Public verification ID for Vinted, Depop, eBay & buyer disputes.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleUnlock}
              className="w-full py-3 rounded-xl bg-white hover:bg-zinc-100 text-zinc-950 font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg"
            >
              <span>Unlock Certificate — £1.99</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
