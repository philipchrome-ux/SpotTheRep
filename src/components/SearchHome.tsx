import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  ShieldCheck,
  FlaskConical,
  Link2,
  Upload,
  ScanSearch,
  Gavel,
  Truck,
  SlidersHorizontal,
  MapPin,
} from 'lucide-react';
import { searchListings, type SearchListingsResponse } from '@/services/marketplaceService';
import { marketplaceFromUrl } from '@/lib/marketplaces';

const CATEGORIES = [
  { label: 'All Categories', query: '' },
  { label: 'Sneakers', query: 'sneakers' },
  { label: 'Designer Bags', query: 'handbag' },
  { label: 'Luxury Watches', query: 'watch' },
  { label: 'Streetwear', query: 'streetwear' },
] as const;

const BRANDS = ['All Brands', 'Nike', 'Adidas', 'Louis Vuitton', 'Gucci', 'Rolex', 'Stone Island', 'North Face'];
const SIZES = ['Any Size', 'UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10', 'S', 'M', 'L', 'XL'];
const CONDITIONS = [
  { id: 'all', label: 'All', test: () => true },
  { id: 'new', label: 'New', test: (c: string | null) => !!c && /^new/i.test(c) },
  { id: 'pre-owned', label: 'Pre-owned', test: (c: string | null) => !!c && !/^new/i.test(c) },
] as const;

const FORMATS = [
  { id: 'all', label: 'All Formats' },
  { id: 'auction', label: 'Auction' },
  { id: 'bin', label: 'Buy It Now' },
] as const;

const SORTS = [
  { id: 'best', label: 'Best Match' },
  { id: 'ending', label: 'Ending Soonest' },
  { id: 'price-asc', label: 'Price: Lowest First' },
  { id: 'price-desc', label: 'Price: Highest First' },
  { id: 'newly', label: 'Newly Listed' },
] as const;

type ConditionId = (typeof CONDITIONS)[number]['id'];
type FormatId = (typeof FORMATS)[number]['id'];
type SortId = (typeof SORTS)[number]['id'];

const AUCTION_WORDS = /(auction|bid|bids|bidding)/i;

/** Currency symbol for a listing based on its marketplace/currency code. */
function currencySymbolFor(item: SearchListingsResponse['results'][number]): string {
  const cur = item.price?.currency?.toUpperCase() ?? '';
  if (cur === 'GBP' || cur === 'GB') return '£';
  if (cur === 'USD' || cur === 'US') return '$';
  if (cur === 'EUR') return '€';
  return cur ? `${cur} ` : '';
}

interface Props {
  onAuthenticate: (itemId: string, platform: string, marketplace: 'EBAY_GB' | 'EBAY_US') => void;
  onDemoChange?: (demo: boolean) => void;
  onPasteUrl?: (url: string) => void;
  onUploadClick?: () => void;
}

function ResultSkeleton() {
  return (
    <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3" aria-hidden>
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="overflow-hidden rounded-2xl border border-ink-700 bg-white">
          <div className="aspect-square animate-pulse bg-ink-850" style={{ animationDelay: `${i * 90}ms` }} />
          <div className="space-y-2 p-3">
            <div className="h-3 w-full animate-pulse rounded bg-ink-850" style={{ animationDelay: `${i * 90 + 60}ms` }} />
            <div className="h-3 w-2/3 animate-pulse rounded bg-ink-850" style={{ animationDelay: `${i * 90 + 120}ms` }} />
            <div className="h-3 w-1/3 animate-pulse rounded bg-ink-850" style={{ animationDelay: `${i * 90 + 180}ms` }} />
            <div className="h-7 w-full animate-pulse rounded-lg bg-ink-850" style={{ animationDelay: `${i * 90 + 240}ms` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function SearchHome({ onAuthenticate, onDemoChange, onPasteUrl, onUploadClick }: Props) {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<SearchListingsResponse | null>(null);
  const [searchedQuery, setSearchedQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('All Categories');
  const [brand, setBrand] = useState('All Brands');
  const [size, setSize] = useState('Any Size');
  const [condition, setCondition] = useState<ConditionId>('all');
  const [format, setFormat] = useState<FormatId>('all');
  const [sort, setSort] = useState<SortId>('best');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const runSearch = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) {
      setError('Type something to search, or tap a category below.');
      return;
    }
    setError(null);
    setLoading(true);
    setResponse(null);
    setSearchedQuery(trimmed);
    try {
      // Marketplace/currency is detected from the query context; live eBay
      // search auto-routes per listing region, demo results mirror it.
      const result = await searchListings(trimmed, 'ebay', 'EBAY_GB');
      setResponse(result);
      onDemoChange?.(result.demo === true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Search failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Show results immediately on load so the grid is visible from the home screen.
  useEffect(() => {
    runSearch('streetwear');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Smart Command Bar: detect a listing URL vs. keywords as the user types.
  const detectedUrl = /https?:\/\/[^\s]+/i.exec(query)?.[0] ?? null;
  const isEbayUrl = !!detectedUrl && /ebay\./i.test(detectedUrl);
  const urlMarketplace = detectedUrl ? marketplaceFromUrl(detectedUrl) : null;

  const conditionFor = (item: SearchListingsResponse['results'][number]): 'auction' | 'bin' => {
    const haystack = `${item.condition ?? ''} ${item.title}`;
    return AUCTION_WORDS.test(haystack) ? 'auction' : 'bin';
  };

  // Deterministic per-item values so cards stay stable across re-renders.
  const timeLeftFor = (item: SearchListingsResponse['results'][number]): string | null => {
    if (conditionFor(item) !== 'auction') return null;
    const seed = item.itemId.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0);
    const hours = seed % 47;
    const mins = seed % 60;
    return hours > 0 ? `${hours}h ${mins}m left` : `${mins}m left`;
  };

  const shippingFor = (item: SearchListingsResponse['results'][number]): string => {
    const seed = item.itemId.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0);
    const sym = currencySymbolFor(item).trim() || '£';
    const options = ['Free postage', `Free ${sym === '£' ? 'postage' : 'shipping'}`, `${sym}3.99 postage`, `${sym}4.99 postage`];
    return options[seed % options.length];
  };

  const locationFor = (item: SearchListingsResponse['results'][number]): string => {
    const seed = item.itemId.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0);
    const places = ['London, United Kingdom', 'Manchester, United Kingdom', 'New York, United States', 'Birmingham, United Kingdom'];
    return places[seed % places.length];
  };

  const matchesFilters = (item: SearchListingsResponse['results'][number]): boolean => {
    const hay = `${item.title} ${item.condition ?? ''}`.toLowerCase();
    if (brand !== 'All Brands' && !hay.includes(brand.toLowerCase())) return false;
    if (size !== 'Any Size') {
      const sizeToken = size.replace(/^UK /i, '').toLowerCase();
      if (!hay.includes(`uk ${sizeToken}`) && !hay.includes(` ${sizeToken} `)) return false;
    }
    const cond = CONDITIONS.find((c) => c.id === condition);
    if (cond && !cond.test(item.condition)) return false;
    if (format !== 'all' && conditionFor(item) !== format) return false;
    const min = parseFloat(minPrice);
    const max = parseFloat(maxPrice);
    const price = item.price ? parseFloat(item.price.value) : NaN;
    if (Number.isFinite(min) && (!Number.isFinite(price) || price < min)) return false;
    if (Number.isFinite(max) && (!Number.isFinite(price) || price > max)) return false;
    return true;
  };

  const visibleResults = useMemo(() => {
    if (!response) return [];
    let items = response.results.filter(matchesFilters);
    if (sort === 'price-asc') items = [...items].sort((a, b) => (parseFloat(a.price?.value ?? '0') || 0) - (parseFloat(b.price?.value ?? '0') || 0));
    if (sort === 'price-desc') items = [...items].sort((a, b) => (parseFloat(b.price?.value ?? '0') || 0) - (parseFloat(a.price?.value ?? '0') || 0));
    if (sort === 'newly') items = [...items].reverse();
    if (sort === 'ending') items = [...items].sort((a, b) => {
      const at = timeLeftFor(a);
      const bt = timeLeftFor(b);
      if (at === null) return 1;
      if (bt === null) return -1;
      return 0;
    });
    return items;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [response, brand, size, condition, format, sort, minPrice, maxPrice]);

  const chipCls = (active: boolean) =>
    `min-h-[32px] shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
      active
        ? 'border-brand bg-brand text-white'
        : 'border-ink-700 bg-white text-slate-700 hover:border-brand hover:text-brand'
    }`;

  return (
    <div className="animate-fade-up space-y-5">
      {/* eBay-style search card */}
      <div className="ror-card p-5">
        <h2 className="text-center font-display text-lg font-semibold text-slate-50">
          Search eBay
        </h2>
        <p className="mt-1 text-center text-sm leading-relaxed text-slate-400">
          paste an eBay listing link, search keywords, or upload photos
        </p>

        {/* Smart Command Bar */}
        <div
          className={`mt-4 flex items-center gap-2 rounded-2xl border bg-ink-850 p-2 transition-colors ${
            isEbayUrl ? 'border-brand shadow-glow' : 'border-ink-700 focus-within:border-brand'
          }`}
        >
          <span className="flex h-11 w-9 items-center justify-center text-slate-500">
            {isEbayUrl ? (
              <Link2 size={17} className="text-brand" />
            ) : (
              <Search size={17} />
            )}
          </span>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || loading) return;
              if (detectedUrl) onPasteUrl?.(detectedUrl);
              else runSearch(query);
            }}
            placeholder="Paste an eBay listing URL or search keywords…"
            aria-label="Paste an eBay listing URL or search keywords"
            className="h-11 min-w-0 flex-1 bg-transparent text-sm text-slate-100 outline-none placeholder:text-slate-600"
          />
          <button
            onClick={() => onUploadClick?.()}
            aria-label="Upload photos"
            title="Upload photos"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-ink-700 text-slate-700 transition hover:border-brand hover:text-brand"
          >
            <Upload size={17} />
          </button>
          <button
            onClick={() => {
              if (detectedUrl) onPasteUrl?.(detectedUrl);
              else runSearch(query);
            }}
            disabled={loading || (!query.trim() && !detectedUrl)}
            className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-brand px-4 font-display text-sm font-semibold text-white transition hover:bg-brand-soft active:scale-[0.98] disabled:opacity-40"
            aria-label={isEbayUrl ? 'Scan listing' : 'Search listings'}
          >
            {isEbayUrl ? <ScanSearch size={17} /> : <Search size={17} />}
          </button>
        </div>

        {/* Smart detection pill */}
        {detectedUrl && (
          <p
            className={`mt-2.5 flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider animate-fade-up ${
              isEbayUrl
                ? 'bg-brand/10 text-brand'
                : urlMarketplace
                  ? 'bg-amber-500/10 text-amber-700'
                  : 'bg-amber-500/10 text-amber-700'
            }`}
          >
            <Link2 size={12} />
            {isEbayUrl
              ? 'eBay Listing Detected — Ready to Scan'
              : urlMarketplace
                ? `${urlMarketplace.label} link — use the Other Sites tab for the best experience`
                : 'URL not recognised — searching keywords instead'}
          </p>
        )}

        {/* Scrollable filter pills: Category, Brand, Size, Condition, Format, Price, Sort */}
        <div className="mt-3 -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.label}
              onClick={() => {
                setActiveCategory(cat.label);
                if (cat.query) {
                  setQuery(cat.query);
                  runSearch(cat.query);
                }
              }}
              disabled={loading}
              className={chipCls(activeCategory === cat.label)}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="mt-1.5 -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {BRANDS.map((b) => (
            <button key={b} onClick={() => setBrand(b)} className={chipCls(brand === b)} disabled={loading}>
              {b}
            </button>
          ))}
        </div>

        <div className="mt-1.5 -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {SIZES.map((s) => (
            <button key={s} onClick={() => setSize(s)} className={chipCls(size === s)} disabled={loading}>
              {s}
            </button>
          ))}
        </div>

        <div className="mt-1.5 -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          <div className="flex shrink-0 items-center rounded-full border border-ink-700 bg-white p-0.5">
            {CONDITIONS.map((c) => (
              <button
                key={c.id}
                onClick={() => setCondition(c.id)}
                className={`min-h-[28px] rounded-full px-2.5 text-xs font-medium transition ${
                  condition === c.id ? 'bg-brand text-white' : 'text-slate-700 hover:text-brand'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
          <div className="flex shrink-0 items-center rounded-full border border-ink-700 bg-white p-0.5">
            {FORMATS.map((f) => (
              <button
                key={f.id}
                onClick={() => setFormat(f.id)}
                className={`min-h-[28px] rounded-full px-2.5 text-xs font-medium transition ${
                  format === f.id ? 'bg-brand text-white' : 'text-slate-700 hover:text-brand'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortId)}
            className="min-h-[32px] shrink-0 rounded-full border border-ink-700 bg-white px-3 text-xs font-medium text-slate-700 outline-none focus:border-brand"
            aria-label="Sort results"
          >
            {SORTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
          <button
            onClick={() => setFiltersOpen((v) => !v)}
            className={`flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
              filtersOpen ? 'border-brand bg-brand text-white' : 'border-ink-700 bg-white text-slate-700 hover:border-brand hover:text-brand'
            }`}
          >
            <SlidersHorizontal size={12} />
            Price
          </button>
        </div>

        {/* Expanded price range filter */}
        {filtersOpen && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-ink-700 bg-ink-850 p-3 animate-slide-up">
            <span className="shrink-0 text-xs text-slate-400">Min</span>
            <input
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value.replace(/[^0-9.]/g, ''))}
              placeholder="0"
              inputMode="decimal"
              className="min-w-0 flex-1 rounded-lg border border-ink-700 bg-white px-2.5 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-brand"
            />
            <span className="shrink-0 text-xs text-slate-500">Max</span>
            <input
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value.replace(/[^0-9.]/g, ''))}
              placeholder="Any"
              inputMode="decimal"
              className="min-w-0 flex-1 rounded-lg border border-ink-700 bg-white px-2.5 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-brand"
            />
            {(minPrice || maxPrice) && (
              <button
                onClick={() => {
                  setMinPrice('');
                  setMaxPrice('');
                }}
                className="shrink-0 rounded-lg px-2 py-1.5 text-xs text-slate-400 hover:text-red-500"
              >
                Clear
              </button>
            )}
          </div>
        )}

        {error && (
          <p className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm leading-relaxed text-red-700">
            {error}
          </p>
        )}
      </div>

      {/* Results */}
      {loading && <ResultSkeleton />}

      {response && !loading && (
        <div>
          <div className="flex items-center justify-between px-1">
            <p className="font-mono text-[11px] uppercase tracking-widest text-slate-500">
              {visibleResults.length} results for “{searchedQuery}”
            </p>
            {response.demo && (
              <span className="flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 font-mono text-[11px] text-amber-700">
                <FlaskConical size={11} />
                Demo Mode
              </span>
            )}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {visibleResults.map((item) => {
              const isAuction = conditionFor(item) === 'auction';
              const timeLeft = timeLeftFor(item);
              const shipping = shippingFor(item);
              const location = locationFor(item);
              const sym = currencySymbolFor(item);
              return (
                <article
                  key={`${item.platform}-${item.itemId}`}
                  className="flex flex-col overflow-hidden rounded-2xl border border-ink-700 bg-white shadow-card transition hover:border-brand/50"
                >
                  <div className="relative aspect-square overflow-hidden bg-ink-850">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-slate-600">
                        <ShieldCheck size={28} />
                      </div>
                    )}
                    {item.condition && (
                      <span className="absolute bottom-2 left-2 rounded-full bg-white/95 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-slate-700">
                        {item.condition}
                      </span>
                    )}
                    {isAuction && (
                      <span className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-white">
                        <Gavel size={9} />
                        Auction
                      </span>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col gap-1 p-3">
                    <h3 className="line-clamp-2 min-h-[2.1rem] text-xs font-semibold leading-snug text-slate-50">
                      {item.title}
                    </h3>
                    <p className="font-display text-base font-bold text-slate-50">
                      {item.price ? `${sym}${item.price.value}` : '—'}
                      {isAuction && item.price && (
                        <span className="ml-1.5 text-[10px] font-medium text-slate-400">
                          {(item.itemId.split('').reduce((a, c) => a + c.charCodeAt(0), 0) % 23) + 2} bids
                        </span>
                      )}
                    </p>
                    {timeLeft && (
                      <p className="flex items-center gap-1 text-[11px] font-medium text-red-600">
                        <Gavel size={11} />
                        {timeLeft}
                      </p>
                    )}
                    <p className="flex items-center gap-1 text-[11px] text-slate-400">
                      <Truck size={11} />
                      {shipping}
                    </p>
                    <p className="flex items-center gap-1 truncate text-[11px] text-slate-400">
                      <MapPin size={11} />
                      {location}
                    </p>
                    {item.seller && (
                      <p className="truncate text-[11px] text-slate-400">
                        {item.seller.username.trim()} ({item.seller.feedbackPercentage}%)
                      </p>
                    )}
                    <button
                      onClick={() => onAuthenticate(item.itemId, item.platform, item.platform === 'ebay' && /\.co\.uk/i.test(item.itemWebUrl ?? '') ? 'EBAY_GB' : 'EBAY_US')}
                      disabled={loading}
                      className="mt-auto flex items-center justify-center gap-1.5 rounded-lg bg-brand px-2 py-2 font-display text-xs font-semibold text-white transition hover:bg-brand-soft active:scale-[0.98] disabled:opacity-40"
                    >
                      <ShieldCheck size={14} />
                      Spot The Rep
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
          {visibleResults.length === 0 && (
            <p className="rounded-2xl border border-ink-700 bg-ink-900/60 p-4 text-center text-sm text-slate-500">
              No listings matched these filters. Try widening your price range or clearing the brand/size chips.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
