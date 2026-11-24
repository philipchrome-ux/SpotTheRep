import { useState } from 'react';
import { Link2, Upload, Globe } from 'lucide-react';
import Uploader from '@/components/Uploader';
import LinkImporter from '@/components/LinkImporter';
import type { CategoryKey } from '@/lib/presets';
import type { EbayListing } from '@/components/LinkImporter';

interface Props {
  onFiles: (files: File[], listing?: EbayListing, category?: CategoryKey | null) => void;
}

const OTHER_SITES = ['Vinted', 'Depop', 'Grailed', 'Vestiaire', 'StockX', 'Chrono24'];

export default function OtherSitesTab({ onFiles }: Props) {
  const [manualTab, setManualTab] = useState<'link' | 'upload'>('link');

  return (
    <div className="space-y-4">
      {/* Explainer */}
      <div className="ror-card flex items-start gap-3 p-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
          <Globe size={18} />
        </span>
        <div className="min-w-0">
          <p className="font-display text-sm font-semibold text-slate-50">
            Other marketplaces
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
            {OTHER_SITES.join(' · ')} — paste a listing link or upload screenshots and run the
            same authenticity check.
          </p>
        </div>
      </div>

      {/* Manual input toggles */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-ink-700 bg-ink-850 p-1.5">
        {([['link', 'Paste Link'], ['upload', 'Upload Screenshots']] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setManualTab(key)}
            className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 font-display text-sm font-semibold transition ${
              manualTab === key ? 'bg-brand text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {key === 'link' ? <Link2 size={15} /> : <Upload size={15} />}
            {label}
          </button>
        ))}
      </div>

      {manualTab === 'link' ? (
        <LinkImporter
          onListingFetched={(listing) => onFiles([], listing)}
        />
      ) : (
        <Uploader
          onFiles={(files, category) => onFiles(files, undefined, category)}
        />
      )}
    </div>
  );
}
