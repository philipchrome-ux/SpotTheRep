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
