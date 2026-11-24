import { useCallback, useEffect, useState } from 'react';
import { ScanLine, Fingerprint, KeyRound, FlaskConical, ScanSearch, Search, BookmarkCheck, Wrench } from 'lucide-react';
import Logo from '@/components/Logo';
import Uploader from '@/components/Uploader';
import LinkImporter, { type EbayListing } from '@/components/LinkImporter';
import SearchHome from '@/components/SearchHome';
import ScannerTab from '@/components/ScannerTab';
import ReportCard from '@/components/ReportCard';
import SavedChecks from '@/components/SavedChecks';
import ProTools from '@/components/ProTools';
import Watchlist from '@/components/Watchlist';
import OtherSitesTab from '@/components/OtherSitesTab';
import VerifyPage, { readCaseIdFromPath } from '@/components/VerifyPage';
import ExpertReviewDrawer from '@/components/ExpertReviewDrawer';
import QueuePill from '@/components/QueuePill';
import ScanOptions from '@/components/ScanOptions';
import VaultPage from '@/components/VaultPage';
import SellerStudioPage from '@/components/SellerStudioPage';
import LegalFooter from '@/components/LegalFooter';
import ApiKeyButton from '@/components/ApiKeyButton';
import { useGeminiKey } from '@/hooks/useGeminiKey';
import { fetchItemById, fetchListingByUrl, extractEbayItemId, marketplaceFromText } from '@/services/marketplaceService';
import { marketplaceFromUrl } from '@/lib/marketplaces';
import { saveCheck, trackEpnClick } from '@/lib/savedChecks';
import { presetById, type CategoryKey } from '@/lib/presets';
import { cacheKeyForListing, getCachedScan, putCachedScan } from '@/lib/scanCache';
import { enqueueScan, subscribeQueue } from '@/lib/scanQueue';
import type { ScanLevelId, EngineId } from '@/lib/scanLevels';
import {
  runScan,
  stageForPhase,
  type ScanPhase,
  type ScanOutput,
} from '@/lib/scan';

const STAGES = [
  'Inspecting logo typography…',
  'Analyzing stitch symmetry…',
  'Checking serial & tag formatting…',
  'Calculating fair market valuation…',
] as const;

const HIGH_TRAFFIC_STAGE_TEXT = 'High traffic on primary model, retrying…';
const FALLING_BACK_STAGE_TEXT = 'High traffic on primary model, switching to fast backup AI…';

import { HighDemandError } from '@/lib/gemini';
export default function App() {  const { apiKey, setApiKey } = useGeminiKey();
  const [phase, setPhase] = useState<ScanPhase | null>(null);
  const [scan, setScan] = useState<ScanOutput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [highTraffic, setHighTraffic] = useState(false);
  const [inputTab, setInputTab] = useState<'scanner' | 'other' | 'vault' | 'seller'>('scanner');
  const [verifyCaseId, setVerifyCaseId] = useState<string | null>(() => readCaseIdFromPath());
  const [expertDrawerOpen, setExpertDrawerOpen] = useState(false);
  const [manualTab, setManualTab] = useState<'link' | 'upload'>('link');
  const [lastListing, setLastListing] = useState<EbayListing | null>(null);
  const [sharedNotice, setSharedNotice] = useState<string | null>(null);
  const [searchDemo, setSearchDemo] = useState<boolean | null>(null);
  const [savedVersion, setSavedVersion] = useState(0);
  const [presetId, setPresetId] = useState<string | null>(null);
  const [scanLevel, setScanLevel] = useState<ScanLevelId>('quick');
  const [engine, setEngine] = useState<EngineId>('ror-flash');
  const [cacheHit, setCacheHit] = useState(false);

  const saveCompletedScan = useCallback(
    (output: ScanOutput, listing: EbayListing | null) => {
      saveCheck({
        listingTitle: listing?.title || output.report.itemIdentified || 'Untitled listing',
        listingUrl:
          listing?.itemAffiliateWebUrl ??
          listing?.itemWebUrl ??
          (listing
            ? `https://www.${listing.marketplace === 'EBAY_GB' ? 'ebay.co.uk' : 'ebay.com'}/itm/${listing.itemId}`
            : null),
        imageUrl:
          listing?.images?.[0] ?? output.localPreviews[0] ?? output.imageUrls[0] ?? null,
        report: output.report,
      });
      setSavedVersion((v) => v + 1);
    },
    []
  );

  const handleFiles = useCallback(
    async (
      files: File[],
      listing?: EbayListing,
      category?: CategoryKey | null,
      options?: { levelId?: ScanLevelId; background?: boolean }
    ) => {
      if (!apiKey) {
        setError('Add your free Google Gemini API key first — tap the key icon in the top corner.');
        return;
      }
      const levelId = options?.levelId ?? scanLevel;
      const cacheKey = cacheKeyForListing(listing ?? null, levelId);
      if (cacheKey) {
        const cached = getCachedScan(cacheKey);
        if (cached) {
          setCacheHit(true);
          setScan(cached);
          setLastListing(listing ?? null);
          setError(null);
          return;
        }
      }
      setCacheHit(false);

      const execute = async (): Promise<ScanOutput> => {
        setError(null);
        setHighTraffic(false);
        setScan(null);
        setLastListing(listing ?? null);
        setPhase('reading-screenshots');
        try {
          const output = await runScan(files, apiKey, setPhase, listing, {
            category: category ?? null,
            presetRules: presetById(presetId)?.rules,
            levelId,
          });
          if (cacheKey) putCachedScan(cacheKey, output);
          setScan(output);
          saveCompletedScan(output, listing ?? null);
          return output;
        } finally {
          setPhase(null);
        }
      };

      if (options?.background) {
        // Non-blocking queue scan — up to 3 run in parallel via the queue.
        enqueueScan(listing?.title ?? 'Uploaded screenshots', levelId, execute);
      } else {
        try {
          await execute();
        } catch (e) {
          if (e instanceof HighDemandError) {
            setHighTraffic(true);
          } else {
            setError(
              e instanceof Error
                ? e.message
                : 'Something went wrong while scanning. Please try again.'
            );
          }
        }
      }
    },
    [apiKey, saveCompletedScan, presetId, scanLevel]
  );

  const handleLinkFetched = useCallback(
    (listing: EbayListing) => {
      handleFiles([], listing);
    },
    [handleFiles]
  );

  const handleAuthenticateItem = useCallback(
    async (itemId: string, platform = 'ebay', marketplace: 'EBAY_GB' | 'EBAY_US' = 'EBAY_GB') => {
      if (!apiKey) {
        setError('Add your free Google Gemini API key first — tap the key icon in the top corner.');
        return;
      }
      setError(null);
      setSharedNotice(null);
      setScan(null);
      setPhase('reading-screenshots');
      try {
        const listing = await fetchItemById(itemId, platform, marketplace);
        setLastListing(listing);
        const output = await runScan([], apiKey, setPhase, listing, {
          presetRules: presetById(presetId)?.rules,
          levelId: scanLevel,
        });
        const cacheKey = cacheKeyForListing(listing, scanLevel);
        if (cacheKey) putCachedScan(cacheKey, output);
        setScan(output);
        saveCompletedScan(output, listing);
      } catch (e) {
        if (e instanceof HighDemandError) {
          setHighTraffic(true);
        } else {
          setError(
            e instanceof Error
              ? e.message
              : 'Could not load that listing for scanning. Please try again.'
          );
        }
      } finally {
        setPhase(null);
      }
    },
    [apiKey, saveCompletedScan, presetId, scanLevel]
  );

  // PWA share-target: ?url=… / ?text=… / ?title=… from the installed app.
  // Accepts any supported marketplace URL; eBay item IDs are resolved directly,
  // other marketplaces are fetched through the universal extractor.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shared = params.get('url') ?? params.get('text') ?? params.get('title') ?? '';
    if (!params.toString()) return;
    window.history.replaceState({}, '', window.location.pathname);

    const itemId = extractEbayItemId(shared);
    if (itemId) {
      const marketplace = marketplaceFromText(shared);
      setSharedNotice('Listing shared from eBay — scanning now…');
      handleAuthenticateItem(itemId, 'ebay', marketplace);
      return;
    }

    const urlMatch = shared.match(/https?:\/\/[^\s]+/i);
    if (urlMatch && marketplaceFromUrl(urlMatch[0])) {
      setSharedNotice('Listing shared — scanning now…');
      void (async () => {
        try {
          const listing = await fetchListingByUrl(urlMatch[0]);
          await handleFiles([], listing);
        } catch (e) {
          setError(e instanceof Error ? e.message : 'Could not load that shared listing.');
        }
      })();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const outboundUrl =
    lastListing?.itemAffiliateWebUrl ??
    lastListing?.itemWebUrl ??
    (lastListing
      ? `https://www.${lastListing.marketplace === 'EBAY_GB' ? 'ebay.co.uk' : 'ebay.com'}/itm/${lastListing.itemId}`
      : null);

  const scanPlatform = lastListing?.platform ?? 'ebay';

  const busy = phase !== null;
  const stage = phase ? stageForPhase(phase) : 0;
  const demoScan = lastListing?.demo === true || searchDemo === true;

  const demoBanner = demoScan ? (
    <p className="mb-4 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm leading-relaxed text-amber-200">
      <FlaskConical size={16} className="mt-0.5 shrink-0" />
      <span>
        <span className="font-semibold">Preview Mode:</span> showing simulated eBay data until live
        eBay API keys are added. The full authenticity analysis still runs end-to-end.
      </span>
    </p>
  ) : null;

  // Public certificate verification route (/verify/:caseId from a QR scan)
  if (verifyCaseId) {
    return <VerifyPage caseId={verifyCaseId} onExit={() => setVerifyCaseId(null)} />;
  }

  // Public Digital Item Passport route (/passport/:caseId)
  const passportMatch = window.location.pathname.match(/^\/passport\/([\w-]+)$/);
  if (passportMatch) {
    return <VerifyPage caseId={passportMatch[1]} onExit={() => setVerifyCaseId(null)} />;
  }

  // Public Seller Trust Profile route (/seller/:handle)
  const sellerMatch = window.location.pathname.match(/^\/seller\/([\w.-]+)$/);
  if (sellerMatch) {
    return <VerifyPage caseId={sellerMatch[1]} onExit={() => setVerifyCaseId(null)} />;
  }

  return (
    <div className="min-h-screen bg-ink-950">
      {/* Sticky glass header */}
      <header className="fixed inset-x-0 top-0 z-40 border-b border-ink-800/70 bg-ink-950/80 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-md items-center gap-3 px-4">
          <button
            onClick={() => setInputTab('scanner')}
            className="flex min-w-0 items-center"
            aria-label="SpotTheRep home"
          >
            <Logo className="h-8 w-auto" />
          </button>
          <div className="ml-auto flex items-center gap-1">
            <div
              className="flex items-center gap-1.5 rounded-full bg-ink-800 px-2.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-300"
              title="Free scans left today"
            >
              <ScanSearch size={12} />
              3/3 Free Scans Left
            </div>
            <button
              onClick={() => setInputTab('vault')}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 font-display text-[11px] font-semibold transition ${
                inputTab === 'vault' ? 'bg-brand/15 text-brand' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <BookmarkCheck size={14} />
              <span>Certificates</span>
            </button>
            <ApiKeyButton apiKey={apiKey} onSave={(k) => { setApiKey(k); setError(null); }} compact />
          </div>
        </div>
      </header>

      <div className="relative mx-auto max-w-md px-4 pb-28 pt-20">
        {/* Header */}
        <header className="text-center">
          <Logo markOnly className="mx-auto h-16 w-auto" />
          <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-50">
            <span>SpotThe</span><span className="text-red-500">Rep</span>
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            Search eBay, spot the rep before you bid — Gemini-powered authenticity report cards on every listing.
          </p>
        </header>

        <main className="mt-8">
          {error && (
            <div className="mb-4 break-all rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm leading-relaxed text-red-200">
              {error}
            </div>
          )}

          {demoBanner}
          {sharedNotice && !error && (
            <p className="mb-4 flex items-start gap-2 rounded-xl border border-brand/30 bg-brand/5 p-3 text-sm leading-relaxed text-slate-700">
              <FlaskConical size={16} className="mt-0.5 shrink-0 text-brand" />
              <span>{sharedNotice}</span>
            </p>
          )}

          {!apiKey && !busy && !scan && (
            <div className="mb-4 flex w-full items-center gap-3 rounded-2xl border border-brand/30 bg-brand/5 p-4 text-left">
              <KeyRound size={18} className="shrink-0 text-brand" />
              <span className="text-sm leading-relaxed text-slate-700">
                <span className="font-semibold text-slate-50">One-time setup:</span> add your free Gemini API key to start scanning.
              </span>
            </div>
          )}

          {busy && (
            <div className="view-enter ror-card p-6">
              {/* Forensic Scanner Viewfinder */}
              <div className="relative mx-auto aspect-square w-full max-w-[240px] overflow-hidden rounded-2xl border border-ink-700 bg-ink-850">
                {/* Corner brackets */}
                <span className="absolute left-2 top-2 h-6 w-6 border-l-2 border-t-2 border-brand" />
                <span className="absolute right-2 top-2 h-6 w-6 border-r-2 border-t-2 border-brand" />
                <span className="absolute bottom-2 left-2 h-6 w-6 border-b-2 border-l-2 border-brand" />
                <span className="absolute bottom-2 right-2 h-6 w-6 border-b-2 border-r-2 border-brand" />
                {/* Laser scanline */}
                <span className="absolute left-0 right-0 h-0.5 animate-scan-line bg-emerald-400 shadow-[0_0_18px_2px_rgba(16,185,129,0.6)]" />
              </div>
              <p className="mt-5 text-center font-display text-sm font-semibold text-slate-100">
                {phase === 'high-traffic'
                  ? HIGH_TRAFFIC_STAGE_TEXT
                  : phase === 'falling-back'
                    ? FALLING_BACK_STAGE_TEXT
                    : STAGES[Math.min(stage, STAGES.length - 1)]}
              </p>
              <p className="mt-1 text-center font-mono text-[11px] uppercase tracking-widest text-slate-500">
                {Math.min(stage + 1, 4)} / 4 forensic pass
              </p>
              <div className="mx-auto mt-4 flex max-w-[220px] gap-1.5">
                {STAGES.map((_, i) => (
                  <div
                    key={i}
                    className={`h-1 flex-1 rounded-full transition-colors duration-500 ${
                      i < stage ? 'bg-emerald-400' : i === stage ? 'bg-emerald-400/60 animate-pulse-soft' : 'bg-ink-800'
                    }`}
                  />
                ))}
              </div>
            </div>
          )}

          {!busy && (!scan || highTraffic) && (
            <div key={inputTab} className={highTraffic ? 'hidden' : 'view-enter'}>
              {inputTab === 'scanner' ? (
                <ScannerTab
                  apiKey={apiKey}
                  presetId={presetId}
                  setPresetId={setPresetId}
                  scanLevel={scanLevel}
                  setScanLevel={setScanLevel}
                  engine={engine}
                  setEngine={setEngine}
                  onAuthenticate={handleAuthenticateItem}
                  onFiles={handleFiles}
                  setSearchDemo={setSearchDemo}
                  setError={setError}
                />
              ) : inputTab === 'other' ? (
                <OtherSitesTab
                  onFiles={handleFiles}
                />
              ) : inputTab === 'vault' ? (
                <VaultPage
                  apiKey={apiKey}
                  savedVersion={savedVersion}
                  onSavedChanged={() => setSavedVersion((v) => v + 1)}
                  onScanItem={handleAuthenticateItem}
                />
              ) : (
                <SellerStudioPage
                  apiKey={apiKey}
                />
              )}
            </div>
          )}

          {!busy && scan && (
            <ReportCard
              report={scan.report}
              imageUrls={scan.imageUrls.some((u) => u.startsWith('blob:')) ? scan.localPreviews : scan.imageUrls}
              listingUrl={outboundUrl}
              caseId={scan.caseId}
              scannedAt={scan.scannedAt}
              platform={scanPlatform}
              askingPrice={lastListing?.price ? Number(lastListing.price.value) : null}
              presetId={presetId}
              onPresetChange={setPresetId}
              onBuyClick={() => {
                if (outboundUrl) {
                  trackEpnClick(
                    lastListing?.title || scan.report.itemIdentified || 'Untitled listing'
                  );
                  setSavedVersion((v) => v + 1);
                }
              }}
              onExpertReview={() => setExpertDrawerOpen(true)}
              onReset={() => setScan(null)}
            />
          )}
        </main>

        <footer className="mt-12 flex items-center justify-center gap-2 text-center">
          <ScanLine size={13} className="text-slate-600" />
          <p className="text-xs leading-relaxed text-slate-600">
            AI-assisted first check. Always verify labels, receipts and seller feedback yourself.
          </p>
        </footer>
      </div>

      <LegalFooter />

      {/* Floating parallel-scan progress pill */}
      <QueuePill />

      {/* Bottom navigation (native app feel on mobile) */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-ink-700 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="mx-auto grid max-w-md grid-cols-4">
          {([
            ['scanner', 'Search & Check', ScanSearch],
            ['other', 'Other Sites', Search],
            ['vault', 'My Vault', BookmarkCheck],
            ['seller', 'Seller Studio', Wrench],
          ] as const).map(([key, label, Icon]) => (
            <button
              key={key}
              onClick={() => setInputTab(key)}
              className={`flex flex-col items-center gap-1 py-2.5 font-display text-[11px] font-semibold transition ${
                inputTab === key ? 'text-brand' : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              <Icon size={20} />
              {label}
            </button>
          ))}
        </div>
      </nav>

      {expertDrawerOpen && scan && (
        <ExpertReviewDrawer
          caseId={scan.caseId}
          itemIdentified={scan.report.itemIdentified}
          aiVerdict={scan.report.verdict}
          aiConfidence={scan.report.confidenceScore}
          imageUrls={scan.imageUrls.some((u) => u.startsWith('blob:')) ? scan.localPreviews : scan.imageUrls}
          onClose={() => setExpertDrawerOpen(false)}
        />
      )}
    </div>
  );
}
