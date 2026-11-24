import { useState } from 'react';
import {
  Eye,
  Plus,
  RefreshCw,
  Loader2,
  ScanSearch,
  Trash2,
  CircleAlert,
  ExternalLink,
  Star,
  Gavel,
  Package,
  Link2,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  listWatchItems,
  addWatchItem,
  deleteWatchItem,
  listImportedItems,
  addImportedItem,
  type WatchItem,
} from '@/lib/watchlist';
import { extractEbayItemId } from '@/lib/ebay';
import { searchListings, type SearchResultItem } from '@/services/marketplaceService';

type Marketplace = 'EBAY_GB' | 'EBAY_US';

interface Props {
  onScanItem: (itemId: string, marketplace: Marketplace) => void;
}

type SyncTab = 'watched' | 'bids' | 'history';

function priceOf(item: SearchResultItem): number | null {
  if (!item.price) return null;
  const n = parseFloat(item.price.value.replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) ? n : null;
}

export default function Watchlist({ onScanItem }: Props) {
  const [tab, setTab] = useState<SyncTab>('watched');
  const [items, setItems] = useState<WatchItem[]>(() => listWatchItems());
  const [imported, setImported] = useState(() => listImportedItems());
  const [query, setQuery] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [marketplace, setMarketplace] = useState<Marketplace>('EBAY_GB');
  const [importInput, setImportInput] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [oauthOpen, setOauthOpen] = useState(false);
  const [ebayConnected, setEbayConnected] = useState(
    () => localStorage.getItem('ror.ebayConnected') === '1'
  );
  const [checking, setChecking] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, SearchResultItem[]>>({});
  const [error, setError] = useState<string | null>(null);

  const refresh = () => setItems(listWatchItems());

  const handleAdd = () => {
    if (!query.trim()) return;
    addWatchItem({
      query: query.trim(),
      category: 'search',
      maxPrice: maxPrice ? parseFloat(maxPrice) : null,
      marketplace,
    });
    setQuery('');
    setMaxPrice('');
    refresh();
  };

  const handleQuickImport = () => {
    const raw = importInput.trim();
    if (!raw) return;
    const itemId = extractEbayItemId(raw);
    if (!itemId) {
      setImportError('Could not find an eBay item number — paste a listing URL or a 12-digit item ID.');
      return;
    }
    setImportError(null);
    const fromUk = /\.co\.uk/i.test(raw);
    const importMarketplace: Marketplace = fromUk ? 'EBAY_GB' : marketplace;
    addImportedItem({ itemId, marketplace: importMarketplace, source: raw.slice(0, 120) });
    setImported(listImportedItems());
    setImportInput('');
    onScanItem(itemId, importMarketplace);
  };

  const connectEbay = () => {
    setEbayConnected(true);
    try {
      localStorage.setItem('ror.ebayConnected', '1');
    } catch {
      // ignore
    }
    setOauthOpen(false);
  };

  const checkListings = async (item: WatchItem) => {
    setChecking(item.id);
    setError(null);
    try {
      const response = await searchListings(item.query, 'ebay', item.marketplace);
      let found = response.results;
      if (item.maxPrice !== null) {
        found = found.filter((r) => {
          const p = priceOf(r);
          return p !== null && p <= item.maxPrice!;
        });
      }
      setResults((prev) => ({ ...prev, [item.id]: found.slice(0, 6) }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not check new listings.');
    } finally {
      setChecking(null);
    }
  };

  return (
    <div className="animate-fade-up space-y-4">
      {/* My eBay Sync header */}
      <div className="rounded-3xl border border-ink-700 bg-ink-900 p-5 shadow-card">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <Package size={16} className="text-brand" />
            <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-slate-200">
              My eBay Sync
            </h3>
          </div>
          <span
            className={`flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider ${
              ebayConnected
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'bg-ink-850 text-slate-400'
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${ebayConnected ? 'bg-emerald-400' : 'bg-slate-600'}`} />
            {ebayConnected ? 'Connected' : 'Not connected'}
          </span>
        </div>

        <button
          onClick={() => setOauthOpen(true)}
          className={`mt-3 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 font-display text-sm font-semibold transition ${
            ebayConnected
              ? 'border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
              : 'bg-brand text-ink-950 hover:bg-brand-soft'
          }`}
        >
          <ShieldCheck size={15} />
          {ebayConnected ? 'eBay Account Connected' : 'Connect eBay Account (OAuth)'}
        </button>

        {/* Quick import bar */}
        <p className="mt-4 font-mono text-[10px] uppercase tracking-widest text-slate-500">
          Quick import — add &amp; scan any listing now
        </p>
        <div className="mt-2 flex items-center gap-2 rounded-2xl border border-ink-700 bg-ink-850 p-2 focus-within:border-brand">
          <Link2 size={16} className="ml-1.5 shrink-0 text-slate-500" />
          <input
            value={importInput}
            onChange={(e) => {
              setImportInput(e.target.value);
              setImportError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleQuickImport();
            }}
            placeholder="eBay item URL or item number…"
            aria-label="eBay item URL or item number"
            className="h-9 min-w-0 flex-1 bg-transparent text-sm text-slate-100 outline-none placeholder:text-slate-600"
          />
          <button
            onClick={handleQuickImport}
            disabled={!importInput.trim()}
            className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-brand px-3.5 font-display text-xs font-semibold text-ink-950 transition hover:bg-brand-soft disabled:opacity-40"
          >
            <ScanSearch size={14} />
            Import &amp; Scan
          </button>
        </div>
        {importError && (
          <p className="mt-2 rounded-xl border border-red-500/30 bg-red-500/10 p-2.5 text-xs leading-relaxed text-red-200">
            {importError}
          </p>
        )}

        {/* Sub-tabs */}
        <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-2xl border border-ink-700 bg-ink-850 p-1.5">
          {([
            ['watched', 'Watched Items', Eye],
            ['bids', 'Active Bids', Gavel],
            ['history', 'Purchase History', Package],
          ] as const).map(([key, label, Icon]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`flex min-w-0 items-center justify-center gap-1.5 rounded-xl px-1.5 py-2 font-display text-[11px] font-semibold transition ${
                tab === key ? 'bg-brand text-ink-950' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon size={13} className="shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Active Bids tab */}
      {tab === 'bids' && (
        <div className="rounded-2xl border border-ink-800 bg-ink-900/60 p-6 text-center">
          <Gavel size={24} className="mx-auto text-slate-600" />
          <p className="mt-2 font-display text-sm font-semibold text-slate-100">No active bids</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            {ebayConnected
              ? 'Bids you place on eBay will appear here once live eBay OAuth keys are connected.'
              : 'Connect your eBay account to see every auction you are bidding on, with time remaining and current bid.'}
          </p>
        </div>
      )}

      {/* Purchase History tab */}
      {tab === 'history' && (
        <div className="rounded-2xl border border-ink-800 bg-ink-900/60 p-6 text-center">
          <Package size={24} className="mx-auto text-slate-600" />
          <p className="mt-2 font-display text-sm font-semibold text-slate-100">No purchases yet</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            {ebayConnected
              ? 'Your eBay order history syncs here once live eBay OAuth keys are connected.'
              : 'Connect your eBay account to import your purchase history and re-scan anything you bought.'}
          </p>
        </div>
      )}

      {/* Watched Items tab */}
      {tab === 'watched' && (
        <>
          {/* Manual watch adder */}
          <div className="rounded-3xl border border-ink-700 bg-ink-900 p-5 shadow-card">
            <div className="flex items-center gap-2">
              <Eye size={16} className="text-brand" />
              <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-slate-200">
                Deal watchlist
              </h3>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              Save a search and a budget. One tap checks fresh listings under your target price.
            </p>
            <div className="mt-4 space-y-2">
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. Rolex Datejust, Stone Island, Jordan 4"
                className="w-full rounded-2xl border border-ink-700 bg-ink-850 px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-brand focus:outline-none"
              />
              <div className="flex gap-2">
                <input
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value.replace(/[^0-9.]/g, ''))}
                  placeholder="Max £"
                  inputMode="decimal"
                  className="w-28 rounded-2xl border border-ink-700 bg-ink-850 px-4 py-3 font-mono text-sm text-slate-100 placeholder:font-sans placeholder:text-slate-500 focus:border-brand focus:outline-none"
                />
                <div className="grid flex-1 grid-cols-2 gap-2 rounded-2xl border border-ink-700 bg-ink-850 p-1.5">
                  {(['EBAY_GB', 'EBAY_US'] as const).map((m) => (
                    <button
                      key={m}
                      onClick={() => setMarketplace(m)}
                      className={`rounded-xl px-2 py-1.5 font-display text-xs font-semibold transition ${
                        marketplace === m ? 'bg-brand text-ink-950' : 'text-slate-400'
                      }`}
                    >
                      {m === 'EBAY_GB' ? 'eBay UK' : 'eBay US'}
                    </button>
                  ))}
                </div>
              </div>
              <button
                onClick={handleAdd}
                disabled={!query.trim()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 font-display text-sm font-semibold text-ink-950 transition hover:bg-brand-soft disabled:opacity-40"
              >
                <Plus size={16} />
                Add to watchlist
              </button>
            </div>
          </div>

          {error && (
            <p className="rounded-2xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">
              {error}
            </p>
          )}

          {/* Watch items */}
          {items.length === 0 ? (
            <div className="rounded-2xl border border-ink-800 bg-ink-900/60 p-6 text-center">
              <Eye size={24} className="mx-auto text-slate-600" />
              <p className="mt-2 text-sm leading-relaxed text-slate-500">
                No watches yet. Add one above and SpotTheRep will surface fresh listings within budget
                whenever you ask.
              </p>
            </div>
          ) : (
            items.map((item) => {
              const found = results[item.id];
              return (
                <div key={item.id} className="rounded-3xl border border-ink-700 bg-ink-900 p-5 shadow-card">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-display text-sm font-bold text-slate-100">
                        {item.query}
                      </p>
                      <p className="mt-0.5 font-mono text-xs text-slate-500">
                        {item.marketplace === 'EBAY_GB' ? 'eBay UK' : 'eBay US'}
                        {item.maxPrice !== null && ` · under £${item.maxPrice}`}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button
                        onClick={() => checkListings(item)}
                        disabled={checking === item.id}
                        className="flex items-center gap-1.5 rounded-xl bg-brand/15 px-3 py-2 font-display text-xs font-semibold text-brand transition hover:bg-brand/25 disabled:opacity-40"
                      >
                        {checking === item.id ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : (
                          <RefreshCw size={13} />
                        )}
                        Check new listings
                      </button>
                      <button
                        onClick={() => {
                          deleteWatchItem(item.id);
                          refresh();
                        }}
                        aria-label="Delete watch"
                        className="rounded-xl p-2 text-slate-600 transition hover:bg-ink-800 hover:text-red-400"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  {found && (
                    <div className="mt-4 space-y-2">
                      {found.length === 0 ? (
                        <p className="flex items-center gap-2 rounded-2xl bg-ink-850 p-3 text-xs text-slate-400">
                          <CircleAlert size={13} className="shrink-0 text-amber-400" />
                          No listings within budget right now - try again later.
                        </p>
                      ) : (
                        found.map((r) => (
                          <div
                            key={r.itemId}
                            className="flex items-center gap-3 rounded-2xl bg-ink-850 p-2.5"
                          >
                            {r.imageUrl ? (
                              <img src={r.imageUrl} alt="" className="h-11 w-11 shrink-0 rounded-xl object-cover" />
                            ) : (
                              <div className="h-11 w-11 shrink-0 rounded-xl bg-ink-800" />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-medium text-slate-200">{r.title}</p>
                              <p className="font-mono text-xs text-slate-500">
                                {r.price ? `${r.price.value} ${r.price.currency}` : 'No price'}
                                {r.seller?.feedbackPercentage && ` · ${r.seller.feedbackPercentage}%`}
                              </p>
                            </div>
                            {r.itemWebUrl ? (
                              <a
                                href={r.itemWebUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label="Open listing"
                                className="shrink-0 p-1.5 text-slate-500 transition hover:text-brand"
                              >
                                <ExternalLink size={15} />
                              </a>
                            ) : null}
                            <button
                              onClick={() => onScanItem(r.itemId, item.marketplace)}
                              title="Scan with AI"
                              className="flex shrink-0 items-center gap-1.5 rounded-xl bg-brand px-3 py-2 font-display text-xs font-semibold text-ink-950 transition hover:bg-brand-soft"
                            >
                              <ScanSearch size={13} />
                              Scan
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}

          {/* Quick-imported items */}
          {imported.length > 0 && (
            <div className="rounded-3xl border border-ink-700 bg-ink-900 p-5 shadow-card">
              <p className="font-mono text-[10px] uppercase tracking-widest text-slate-500">
                Imported from eBay
              </p>
              <div className="mt-3 space-y-2">
                {imported.map((imp) => (
                  <div key={imp.itemId} className="flex items-center gap-3 rounded-2xl bg-ink-850 p-2.5">
                    <Link2 size={14} className="shrink-0 text-slate-500" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-mono text-xs text-slate-200">Item #{imp.itemId}</p>
                      <p className="font-mono text-[10px] text-slate-500">
                        {imp.marketplace === 'EBAY_GB' ? 'eBay UK' : 'eBay US'}
                        {imp.source && !imp.source.startsWith('http') ? ` · ${imp.source}` : ''}
                      </p>
                    </div>
                    <button
                      onClick={() => onScanItem(imp.itemId, imp.marketplace)}
                      className="flex shrink-0 items-center gap-1.5 rounded-xl bg-brand px-3 py-2 font-display text-xs font-semibold text-ink-950 transition hover:bg-brand-soft"
                    >
                      <ScanSearch size={13} />
                      Scan
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* eBay OAuth status modal */}
      {oauthOpen && (
        <div
          onClick={() => setOauthOpen(false)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/90 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md animate-fade-up rounded-t-3xl border border-ink-700 bg-ink-900 p-6 shadow-card sm:rounded-3xl"
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand/15 text-brand">
                  <ShieldCheck size={20} />
                </span>
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-50">Connect eBay Account</h2>
                  <p className="font-mono text-[10px] uppercase tracking-widest text-slate-500">
                    OAuth via eBay APIs
                  </p>
                </div>
              </div>
              <button
                onClick={() => setOauthOpen(false)}
                aria-label="Close"
                className="rounded-xl p-2 text-slate-500 transition hover:bg-ink-800 hover:text-slate-200"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 text-sm leading-relaxed text-slate-300">
              <p>
                Connecting your eBay account uses eBay's official OAuth sign-in. SpotTheRep reads
                (read-only) your <span className="font-semibold text-slate-100">watched items</span>,{' '}
                <span className="font-semibold text-slate-100">active bids</span> and{' '}
                <span className="font-semibold text-slate-100">purchase history</span> so you can scan
                everything in one place.
              </p>
              <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                Live OAuth requires eBay developer keys to be connected. Until then, use Quick Import
                above — it works right now with any eBay listing URL or item number.
              </p>
              <p className="text-xs text-slate-500">
                We never ask for your eBay password, and never post, bid or sell on your behalf.
              </p>
            </div>

            <button
              onClick={connectEbay}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3.5 font-display text-sm font-bold text-ink-950 transition hover:bg-brand-soft active:scale-[0.98]"
            >
              <ShieldCheck size={16} />
              {ebayConnected ? 'Close' : 'Enable eBay Sync (beta)'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
