import { useState } from 'react';
import { Link2, ScanLine, FlaskConical, Camera } from 'lucide-react';
import { marketplaceFromUrl } from '@/lib/marketplaces';

export interface EbayListing {
  itemId: string;
  platform?: string;
  marketplace: string;
  title: string;
  price: { value: string; currency: string } | null;
  condition: string | null;
  description: string;
  aspects: Record<string, string>;
  seller: { username: string; feedbackPercentage: string; feedbackScore: string } | null;
  images: string[];
  itemWebUrl?: string | null;
  itemAffiliateWebUrl?: string | null;
  provider?: 'ebay' | 'rapidapi' | 'opengraph' | 'jsonld' | 'demo';
  demo?: boolean;
  partialImages?: boolean;
}

interface Props {
  onListingFetched: (listing: EbayListing) => void;
  onAddCloseUps?: (listing: EbayListing) => void;
  disabled?: boolean;
}

export default function LinkImporter({ onListingFetched, onAddCloseUps, disabled }: Props) {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demoNotice, setDemoNotice] = useState(false);
  const [partialNotice, setPartialNotice] = useState<string | null>(null);

  const scan = async () => {
    setError(null);
    setPartialNotice(null);
    if (!url.trim()) {
      setError('Paste a listing link first — eBay, Vinted, Depop, StockX, Grailed, Chrono24 and more.');
      return;
    }
    setLoading(true);
    try {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
      const response = await fetch(`${supabaseUrl}/functions/v1/fetch-listing`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${anonKey}`,
        },
        body: JSON.stringify({ url: url.trim() }),
      });

      const body = (await response.json().catch(() => null)) as
        | (EbayListing & { error?: string })
        | null;
      if (!response.ok) {
        throw new Error(body?.error ?? `Could not fetch that listing (${response.status}).`);
      }
      if (!body?.images || !Array.isArray(body.images) || body.images.length === 0) {
        throw new Error(
          'That listing has no images we can analyse. Try uploading screenshots instead.'
        );
      }
      setDemoNotice(Boolean(body?.demo));

      if (body.partialImages) {
        const mp = marketplaceFromUrl(url.trim());
        setPartialNotice(
          `${mp?.label ?? 'This marketplace'} only exposes a cover image publicly. For a sharper verdict, upload close-ups of the tags and labels afterwards.`
        );
        onAddCloseUps?.(body);
      }

      onListingFetched(body as EbayListing);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not fetch that listing.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="animate-fade-up rounded-3xl border border-ink-700 bg-ink-900 p-6 shadow-card">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-ink-800 text-brand">
        <Link2 size={26} />
      </div>
      <h2 className="mt-4 text-center font-display text-lg font-semibold text-slate-100">
        Paste any listing link
      </h2>
      <p className="mt-1 text-center text-sm leading-relaxed text-slate-400">
        eBay, Vinted, Depop, Vestiaire, StockX, Grailed, Chrono24 &amp; auction houses.
      </p>

      <input
        type="url"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && !disabled && !loading && scan()}
        placeholder="vinted.co.uk/items/… or ebay.co.uk/itm/…"
        className="mt-5 w-full rounded-xl border border-ink-700 bg-ink-850 px-4 py-3 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-brand"
      />
      <button
        onClick={scan}
        disabled={disabled || loading}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 font-display text-sm font-semibold text-ink-950 transition hover:bg-brand-soft active:scale-[0.98] disabled:opacity-40"
      >
        {loading ? (
          <>
            <ScanLine size={16} className="animate-pulse" /> Fetching listing…
          </>
        ) : (
          <>
            <ScanLine size={16} /> Scan listing
          </>
        )}
      </button>

      {error && (
        <p className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm leading-relaxed text-red-200">
          {error}
        </p>
      )}

      {partialNotice && (
        <p className="mt-3 flex items-start gap-2 rounded-xl border border-brand/30 bg-brand/5 p-3 text-sm leading-relaxed text-slate-200">
          <Camera size={16} className="mt-0.5 shrink-0 text-brand" />
          <span>{partialNotice}</span>
        </p>
      )}

      {demoNotice && (
        <p className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm leading-relaxed text-amber-200">
          <FlaskConical size={16} className="mt-0.5 shrink-0" />
          <span>
            <span className="font-semibold">Demo Mode:</span> using sample listing data so you can
            try the full report card flow before marketplace API keys are connected.
          </span>
        </p>
      )}
    </div>
  );
}
