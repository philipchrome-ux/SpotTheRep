import { useState } from 'react';
import { Link2, Upload, ScanSearch } from 'lucide-react';
import SearchHome from '@/components/SearchHome';
import Uploader from '@/components/Uploader';
import LinkImporter, { type EbayListing } from '@/components/LinkImporter';
import ScanOptions from '@/components/ScanOptions';
import type { ScanLevelId, EngineId } from '@/lib/scanLevels';
import type { CategoryKey } from '@/lib/presets';

interface Props {
  apiKey: string | null;
  presetId: string | null;
  setPresetId: (id: string | null) => void;
  scanLevel: ScanLevelId;
  setScanLevel: (id: ScanLevelId) => void;
  engine: EngineId;
  setEngine: (id: EngineId) => void;
  onAuthenticate: (itemId: string, platform: string, marketplace: 'EBAY_GB' | 'EBAY_US') => void;
  onFiles: (files: File[], listing?: EbayListing, category?: CategoryKey | null) => void;
  setSearchDemo: (demo: boolean) => void;
  setError: (msg: string | null) => void;
}

export default function ScannerTab({
  scanLevel,
  setScanLevel,
  engine,
  setEngine,
  onAuthenticate,
  onFiles,
  setSearchDemo,
  setError,
}: Props) {
  const [manualTab, setManualTab] = useState<'link' | 'upload'>('link');

  return (
    <div className="space-y-4">
      {/* Scan level + AI engine selectors */}
      <div className="ror-card p-4">
        <ScanOptions
          level={scanLevel}
          onLevelChange={setScanLevel}
          engine={engine}
          onEngineChange={setEngine}
        />
      </div>

      {/* eBay-first search experience */}
      <SearchHome
        onAuthenticate={onAuthenticate}
        onDemoChange={setSearchDemo}
        onPasteUrl={(url) => {
          void (async () => {
            try {
              const { fetchListingByUrl } = await import('@/services/marketplaceService');
              const listing = await fetchListingByUrl(url);
              onFiles([], listing);
            } catch (e) {
              setError(e instanceof Error ? e.message : 'Could not load that listing.');
            }
          })();
        }}
        onUploadClick={() => setManualTab('upload')}
      />

      {/* Manual input toggles */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-ink-700 bg-ink-850 p-1.5">
        {([['link', 'Paste eBay URL'], ['upload', 'Upload Screenshots']] as const).map(([key, label]) => (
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
