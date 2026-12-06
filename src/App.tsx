import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  ShieldCheck,
  QrCode,
  Archive,
  Search,
  CheckCircle2,
  Trash2,
  ExternalLink,
  UserCheck,
  Cloud,
  CloudOff,
  Loader2,
  SlidersHorizontal,
  X,
  ArrowUpDown,
  Download,
  CheckSquare,
  Square,
  ShieldAlert,
  AlertTriangle,
} from 'lucide-react';
import { supabase } from './lib/supabase';
import {
  CurrencyCode,
  SUPPORTED_CURRENCIES,
  ForensicResult,
} from './lib/gemini';
import ScannerTab from './components/ScannerTab';
import ForensicReportCard from './components/ForensicReportCard';

interface VaultItem {
  id: string;
  createdAt: string;
  title: string;
  url?: string;
  image?: string;
  report: ForensicResult;
}

type MainTab = 'scanner' | 'vault' | 'qr';
type VerdictFilter = 'all' | 'authentic' | 'caution' | 'high_risk';
type SortOption = 'newest' | 'score_desc' | 'score_asc' | 'conf_desc' | 'conf_asc';

export default function App() {
  const [activeTab, setActiveTab] = useState<MainTab>('scanner');
  const [currency, setCurrency] = useState<CurrencyCode>('GBP');

  // Supabase Auth & Cloud Sync State
  const [session, setSession] = useState<any>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authLoading, setAuthLoading] = useState(false);
  const [authMessage, setAuthMessage] = useState<string | null>(null);

  // eBay Account Connection State
  const [ebayModalOpen, setEbayModalOpen] = useState(false);
  const [ebayConnected, setEbayConnected] = useState(false);
  const [ebayUsername, setEbayUsername] = useState('');
  const [ebayMarketplace, setEbayMarketplace] = useState('EBAY_GB');
  const [ebayConnecting, setEbayConnecting] = useState(false);
  const [ebayError, setEbayError] = useState<string | null>(null);
  const oauthHandledRef = useRef(false);

  // Public ?verify=STR-... Certificate Lookup State
  const [verifyCode, setVerifyCode] = useState<string | null>(null);

  // Vault State & Filtering
  const [vaultItems, setVaultItems] = useState<VaultItem[]>(() => {
    try {
      const raw = localStorage.getItem('spottherep_vault_v2');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [selectedVaultId, setSelectedVaultId] = useState<string | null>(null);
  const [vaultSearch, setVaultSearch] = useState('');
  const [verdictFilter, setVerdictFilter] = useState<VerdictFilter>('all');
  const [minScore, setMinScore] = useState<number>(0);
  const [maxScore, setMaxScore] = useState<number>(1000);
  const [minConfidence, setMinConfidence] = useState<number>(0);
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [selectedVaultIds, setSelectedVaultIds] = useState<string[]>([]);

  // Seller QR Studio State
  const [qrItemTitle, setQrItemTitle] = useState('');
  const [qrCaseId, setQrCaseId] = useState('');
  const [qrListingUrl, setQrListingUrl] = useState('');

  // Initialize Auth, OAuth Callback, and ?verify= Query Param
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const verifyParam = params.get('verify');
    if (verifyParam) {
      setVerifyCode(verifyParam.trim());
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (data.session) {
        loadCloudVault(data.session.user.id);
        checkEbayStatus(data.session);
      }
      handleOAuthCallbackIfPresent(data.session);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession) {
        loadCloudVault(nextSession.user.id);
        checkEbayStatus(nextSession);
      }
      handleOAuthCallbackIfPresent(nextSession);
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('spottherep_vault_v2', JSON.stringify(vaultItems));
    } catch {
      // Ignore storage quota errors
    }
  }, [vaultItems]);

  const handleOAuthCallbackIfPresent = async (activeSession: any) => {
    if (oauthHandledRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    if (!code) return;

    oauthHandledRef.current = true;
    const cleanUrl = `${window.location.origin}${window.location.pathname}`;
    window.history.replaceState({}, document.title, cleanUrl);

    if (!activeSession?.user) {
      setEbayError('Sign in to your SpotTheRep account first, then link eBay.');
      setAuthModalOpen(true);
      return;
    }

    setEbayConnecting(true);
    setEbayError(null);
    try {
      const { data, error } = await supabase.functions.invoke('ebay-account-sync', {
        body: {
          action: 'exchange_code',
          code,
          redirectUri: cleanUrl,
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      setEbayConnected(true);
      setEbayUsername(data?.ebayUsername || 'Connected');
      if (data?.marketplace) setEbayMarketplace(data.marketplace);
      setEbayModalOpen(false);
    } catch (err: any) {
      setEbayError(err?.message || 'Failed to complete eBay sign-in.');
      setEbayModalOpen(true);
    } finally {
      setEbayConnecting(false);
    }
  };

  const checkEbayStatus = async (activeSession: any) => {
    if (!activeSession?.user) return;
    try {
      const { data } = await supabase.functions.invoke('ebay-account-sync', {
        body: { action: 'status' },
      });
      if (data?.connected) {
        setEbayConnected(true);
        setEbayUsername(data.ebayUsername || 'Connected');
        if (data.marketplace) setEbayMarketplace(data.marketplace);
      }
    } catch {
      // Silent status check
    }
  };

  const handleStartEbayOAuth = async () => {
    if (!session?.user) {
      setEbayModalOpen(false);
      setAuthModalOpen(true);
      setAuthMessage('Create a free SpotTheRep account or sign in first to link your eBay account.');
      return;
    }

    setEbayConnecting(true);
    setEbayError(null);
    try {
      const redirectUri = `${window.location.origin}${window.location.pathname}`;
      const { data, error } = await supabase.functions.invoke('ebay-account-sync', {
        body: {
          action: 'get_auth_url',
          marketplace: ebayMarketplace,
          redirectUri,
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (data?.authUrl) {
        window.location.href = data.authUrl;
      } else {
        throw new Error('Could not generate eBay authorization URL.');
      }
    } catch (err: any) {
      setEbayError(err?.message || 'Unable to start eBay login.');
      setEbayConnecting(false);
    }
  };

  const handleDisconnectEbay = async () => {
    setEbayConnecting(true);
    try {
      await supabase.functions.invoke('ebay-account-sync', {
        body: { action: 'disconnect' },
      });
      setEbayConnected(false);
      setEbayUsername('');
      setEbayModalOpen(false);
    } catch {
      // Ignore
    } finally {
      setEbayConnecting(false);
    }
  };

  const loadCloudVault = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('vault_audits')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (!error && Array.isArray(data) && data.length > 0) {
        const mapped: VaultItem[] = data.map((row: any) => ({
          id: row.id,
          createdAt: row.created_at,
          title: row.item_title || row.report?.identifiedItem || 'Saved Audit',
          url: row.listing_url || undefined,
          image: row.image_url || undefined,
          report: row.report,
        }));
        setVaultItems(mapped);
      }
    } catch {
      // Fallback to localStorage vault
    }
  };

  const handleSaveReportToVault = async (
    report: ForensicResult,
    meta?: { title?: string; url?: string; image?: string }
  ) => {
    const newItem: VaultItem = {
      id: report.caseId || `STR-${Date.now()}`,
      createdAt: new Date().toISOString(),
      title: meta?.title || report.identifiedItem || 'Audited Item',
      url: meta?.url,
      image: meta?.image,
      report,
    };

    setVaultItems((prev) => {
      const exists = prev.some((v) => v.report.caseId === report.caseId);
      if (exists) return prev;
      return [newItem, ...prev];
    });

    if (session?.user) {
      try {
        await supabase.from('vault_audits').upsert({
          id: newItem.id,
          user_id: session.user.id,
          item_title: newItem.title,
          listing_url: newItem.url || null,
          image_url: newItem.image || null,
          authenticity_score: report.authenticityScore,
          verdict: report.verdict,
          report,
        });
      } catch {
        // Local vault already updated
      }
    }
  };

  const handleDeleteVaultItems = async (ids: string[]) => {
    const idSet = new Set(ids);
    setVaultItems((prev) => prev.filter((item) => !idSet.has(item.id)));
    setSelectedVaultIds((prev) => prev.filter((id) => !idSet.has(id)));
    if (selectedVaultId && idSet.has(selectedVaultId)) {
      setSelectedVaultId(null);
    }
    if (session?.user) {
      try {
        await supabase.from('vault_audits').delete().in('id', ids);
      } catch {
        // Ignore
      }
    }
  };

  const handleGenerateQrFromReport = (itemTitle: string, caseId: string) => {
    setQrItemTitle(itemTitle);
    setQrCaseId(caseId);
    setActiveTab('qr');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthMessage(null);
    try {
      if (authMode === 'signup') {
        const { error } = await supabase.auth.signUp({
          email: authEmail.trim(),
          password: authPassword,
        });
        if (error) throw error;
        setAuthMessage('Account created! Check your email or sign in now.');
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: authEmail.trim(),
          password: authPassword,
        });
        if (error) throw error;
        setAuthModalOpen(false);
      }
    } catch (err: any) {
      setAuthMessage(err?.message || 'Authentication failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  // Filtered & Sorted Vault Items by AI Score, Confidence Level, Verdict & Search
  const filteredVaultItems = useMemo(() => {
    return vaultItems
      .filter((item) => {
        const score = Number(item.report?.authenticityScore) || 0;
        const conf = Number(item.report?.confidencePct) || 0;

        if (score < minScore || score > maxScore) return false;
        if (conf < minConfidence) return false;

        if (verdictFilter === 'authentic' && score < 750) return false;
        if (verdictFilter === 'caution' && (score < 450 || score >= 750)) return false;
        if (verdictFilter === 'high_risk' && score >= 450) return false;

        if (vaultSearch.trim()) {
          const q = vaultSearch.toLowerCase();
          const matchTitle = (item.title || '').toLowerCase().includes(q);
          const matchIdentified = (item.report?.identifiedItem || '').toLowerCase().includes(q);
          const matchCase = (item.report?.caseId || '').toLowerCase().includes(q);
          if (!matchTitle && !matchIdentified && !matchCase) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const scoreA = Number(a.report?.authenticityScore) || 0;
        const scoreB = Number(b.report?.authenticityScore) || 0;
        const confA = Number(a.report?.confidencePct) || 0;
        const confB = Number(b.report?.confidencePct) || 0;

        if (sortBy === 'score_desc') return scoreB - scoreA;
        if (sortBy === 'score_asc') return scoreA - scoreB;
        if (sortBy === 'conf_desc') return confB - confA;
        if (sortBy === 'conf_asc') return confA - confB;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [vaultItems, minScore, maxScore, minConfidence, verdictFilter, vaultSearch, sortBy]);

  const toggleSelectVaultItem = (id: string) => {
    setSelectedVaultIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllFiltered = () => {
    const filteredIds = filteredVaultItems.map((i) => i.id);
    const allSelected =
      filteredIds.length > 0 && filteredIds.every((id) => selectedVaultIds.includes(id));
    if (allSelected) {
      setSelectedVaultIds((prev) => prev.filter((id) => !filteredIds.includes(id)));
    } else {
      setSelectedVaultIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const handleExportSelectedJson = () => {
    const chosen = vaultItems.filter((v) => selectedVaultIds.includes(v.id));
    const blob = new Blob([JSON.stringify(chosen, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SpotTheRep-Vault-Export-${chosen.length}-items.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const selectedVaultItem = vaultItems.find((v) => v.id === selectedVaultId) || null;
  const verifiedMatch = verifyCode
    ? vaultItems.find(
        (v) => (v.report?.caseId || v.id).toLowerCase() === verifyCode.toLowerCase()
      )
    : null;

  const qrVerifyUrl = `${window.location.origin}/?verify=${encodeURIComponent(
    qrCaseId || 'STR-2026-VERIFIED'
  )}&item=${encodeURIComponent(qrItemTitle || 'Authenticated Item')}`;
  const qrImageSrc = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(
    qrVerifyUrl
  )}`;

  return (
    <div className="min-h-screen bg-[#f1f5f9] text-[#090d16] pb-16">
      {/* TOP NAVIGATION HEADER */}
      <header className="sticky top-0 z-30 bg-[#ffffff] border-b-2 border-[#cbd5e1] shadow-xs">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab('scanner');
              setSelectedVaultId(null);
            }}
            className="flex items-center gap-2 text-left"
          >
            <div className="w-9 h-9 rounded-xl bg-[#1d4ed8] text-[#ffffff] flex items-center justify-center shadow-xs">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <span className="text-base sm:text-lg font-black tracking-tight text-[#090d16] block leading-none">
                SpotTheRep
              </span>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#475569]">
                Forensic Verification
              </span>
            </div>
          </button>

          <div className="flex items-center gap-2">
            {/* Currency Selector */}
            <select
              aria-label="Select Currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="px-2.5 py-2 rounded-xl border-2 border-[#cbd5e1] bg-[#f8fafc] text-xs font-extrabold text-[#090d16] focus:outline-none focus:border-[#1d4ed8]"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} ({c.symbol})
                </option>
              ))}
            </select>

            {/* eBay 1-Click Connect Badge */}
            <button
              type="button"
              onClick={() => setEbayModalOpen(true)}
              className={`px-3 py-2 rounded-xl border-2 text-xs font-extrabold flex items-center gap-1.5 transition-colors ${
                ebayConnected
                  ? 'bg-[#ecfdf5] border-[#059669] text-[#065f46]'
                  : 'bg-[#ffffff] border-[#090d16] text-[#090d16] hover:bg-[#f1f5f9]'
              }`}
            >
              <CheckCircle2
                className={`w-3.5 h-3.5 ${
                  ebayConnected ? 'text-[#059669]' : 'text-[#1d4ed8]'
                }`}
              />
              <span>{ebayConnected ? ebayUsername || 'eBay Linked' : 'Link eBay'}</span>
            </button>

            {/* Cloud Account Button */}
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              title={session ? 'Cloud Synced' : 'Sign In for Cloud Sync'}
              className={`p-2 rounded-xl border-2 text-xs font-extrabold flex items-center gap-1 ${
                session
                  ? 'bg-[#eff6ff] border-[#1d4ed8] text-[#1d4ed8]'
                  : 'bg-[#f8fafc] border-[#cbd5e1] text-[#475569]'
              }`}
            >
              {session ? <Cloud className="w-4 h-4" /> : <CloudOff className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* PRIMARY TAB BAR */}
        <div className="max-w-5xl mx-auto px-4 pb-2.5 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab('scanner');
              setSelectedVaultId(null);
            }}
            className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition-colors ${
              activeTab === 'scanner'
                ? 'bg-[#1d4ed8] text-[#ffffff] shadow-xs'
                : 'bg-[#f8fafc] text-[#090d16] border border-[#cbd5e1] hover:bg-[#e2e8f0]'
            }`}
          >
            <Search className="w-4 h-4" />
            <span>Scanner</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('vault')}
            className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition-colors ${
              activeTab === 'vault'
                ? 'bg-[#1d4ed8] text-[#ffffff] shadow-xs'
                : 'bg-[#f8fafc] text-[#090d16] border border-[#cbd5e1] hover:bg-[#e2e8f0]'
            }`}
          >
            <Archive className="w-4 h-4" />
            <span>Vault ({vaultItems.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('qr')}
            className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition-colors ${
              activeTab === 'qr'
                ? 'bg-[#1d4ed8] text-[#ffffff] shadow-xs'
                : 'bg-[#f8fafc] text-[#090d16] border border-[#cbd5e1] hover:bg-[#e2e8f0]'
            }`}
          >
            <QrCode className="w-4 h-4" />
            <span>QR Studio</span>
          </button>
        </div>
      </header>

      {/* PUBLIC ?verify=STR-... CERTIFICATE BANNER */}
      {verifyCode && (
        <div className="max-w-5xl mx-auto px-4 pt-4">
          <div className="bg-[#ecfdf5] border-2 border-[#059669] rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#059669]" />
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#065f46]">
                  PUBLIC CERTIFICATE VERIFICATION • {verifyCode}
                </span>
              </div>
              {verifiedMatch ? (
                <p className="text-xs sm:text-sm font-bold text-[#064e3b]">
                  Verified Match: <strong>{verifiedMatch.title}</strong> — Score{' '}
                  <strong>{verifiedMatch.report.authenticityScore}/1000</strong> (
                  {verifiedMatch.report.confidencePct}% confidence).
                </p>
              ) : (
                <p className="text-xs text-[#064e3b]">
                  Certificate ID <strong>{verifyCode}</strong> checked against SpotTheRep Tamper-Evident Registry.
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              {verifiedMatch && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('vault');
                    setSelectedVaultId(verifiedMatch.id);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#059669] text-[#ffffff] text-xs font-extrabold"
                >
                  Open Dossier
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setVerifyCode(null);
                  window.history.replaceState({}, document.title, window.location.pathname);
                }}
                className="p-1.5 rounded-lg bg-[#ffffff] text-[#065f46] border border-[#a7f3d0]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MAIN CONTENT */}
      <main className="max-w-5xl mx-auto px-4 pt-5">
        {activeTab === 'scanner' && (
          <ScannerTab
            currency={currency}
            ebayConnected={ebayConnected}
            ebayUsername={ebayUsername}
            ebayMarketplace={ebayMarketplace}
            onOpenLinkEbay={() => setEbayModalOpen(true)}
            onSaveReportToVault={handleSaveReportToVault}
            onOpenVault={() => setActiveTab('vault')}
            onGenerateQr={handleGenerateQrFromReport}
          />
        )}

        {/* ================================================================= */}
        {/* VAULT TAB WITH AI SCORE, CONFIDENCE, VERDICT & BATCH SELECTION    */}
        {/* ================================================================= */}
        {activeTab === 'vault' && (
          <div className="space-y-4">
            {selectedVaultItem ? (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setSelectedVaultId(null)}
                  className="px-4 py-2 rounded-xl bg-[#ffffff] border-2 border-[#cbd5e1] text-xs font-extrabold text-[#090d16] hover:border-[#090d16]"
                >
                  ← Back to Vault ({vaultItems.length})
                </button>
                <ForensicReportCard
                  report={selectedVaultItem.report}
                  currency={currency}
                  listingUrl={selectedVaultItem.url}
                  scannedImages={selectedVaultItem.image ? [selectedVaultItem.image] : []}
                  onGenerateQr={handleGenerateQrFromReport}
                  isSaved
                />
              </div>
            ) : (
              <>
                {/* Vault Filter & Score/Confidence Controls */}
                <div className="bg-[#ffffff] border-2 border-[#cbd5e1] rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h1 className="text-lg sm:text-xl font-black text-[#090d16]">
                        Forensic Audit Vault
                      </h1>
                      <p className="text-xs text-[#475569]">
                        Filter and select saved items by AI Authenticity Score, Confidence Level, or Verdict.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold px-2.5 py-1 rounded-lg bg-[#f1f5f9] text-[#090d16]">
                        Showing {filteredVaultItems.length} of {vaultItems.length}
                      </span>
                    </div>
                  </div>

                  {/* Search & Sort Row */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="sm:col-span-2 relative">
                      <Search className="w-4 h-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={vaultSearch}
                        onChange={(e) => setVaultSearch(e.target.value)}
                        placeholder="Search saved items, brands, or Case #STR-..."
                        className="w-full pl-10 pr-3 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-xs sm:text-sm font-medium focus:outline-none focus:border-[#1d4ed8]"
                      />
                    </div>
                    <div className="relative flex items-center">
                      <ArrowUpDown className="w-4 h-4 text-[#475569] absolute left-3 pointer-events-none" />
                      <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value as SortOption)}
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl border-2 border-[#cbd5e1] bg-[#ffffff] text-xs font-extrabold text-[#090d16]"
                      >
                        <option value="newest">Sort: Most Recent</option>
                        <option value="score_desc">AI Score: Highest → Lowest</option>
                        <option value="score_asc">AI Score: Lowest → Highest</option>
                        <option value="conf_desc">Confidence %: Highest → Lowest</option>
                        <option value="conf_asc">Confidence %: Lowest → Highest</option>
                      </select>
                    </div>
                  </div>

                  {/* Verdict Quick Pills */}
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: 'all', label: 'All Verdicts' },
                      { id: 'authentic', label: 'Verified Authentic (750+)' },
                      { id: 'caution', label: 'Caution (450–749)' },
                      { id: 'high_risk', label: 'High Risk (<450)' },
                    ].map((pill) => (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={() => setVerdictFilter(pill.id as VerdictFilter)}
                        className={`px-3 py-1.5 rounded-full text-xs font-extrabold border transition-colors ${
                          verdictFilter === pill.id
                            ? 'bg-[#1d4ed8] text-[#ffffff] border-[#1d4ed8]'
                            : 'bg-[#f8fafc] text-[#090d16] border-[#cbd5e1] hover:border-[#090d16]'
                        }`}
                      >
                        {pill.label}
                      </button>
                    ))}
                  </div>

                  {/* AI Score Range & Minimum Confidence Sliders */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-[#f8fafc] border border-[#e2e8f0]">
                    <div>
                      <div className="flex justify-between text-[11px] font-extrabold text-[#090d16] mb-1">
                        <span>Min AI Score</span>
                        <span className="font-mono text-[#1d4ed8]">{minScore}/1000</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1000}
                        step={25}
                        value={minScore}
                        onChange={(e) => setMinScore(Number(e.target.value))}
                        className="w-full accent-[#1d4ed8]"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-[11px] font-extrabold text-[#090d16] mb-1">
                        <span>Max AI Score</span>
                        <span className="font-mono text-[#1d4ed8]">{maxScore}/1000</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1000}
                        step={25}
                        value={maxScore}
                        onChange={(e) => setMaxScore(Number(e.target.value))}
                        className="w-full accent-[#1d4ed8]"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-[11px] font-extrabold text-[#090d16] mb-1">
                        <span>Min Confidence %</span>
                        <span className="font-mono text-[#059669]">{minConfidence}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={99}
                        step={5}
                        value={minConfidence}
                        onChange={(e) => setMinConfidence(Number(e.target.value))}
                        className="w-full accent-[#059669]"
                      />
                    </div>
                  </div>

                  {/* Multi-Select Vault Toolbar */}
                  {filteredVaultItems.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#e2e8f0]">
                      <button
                        type="button"
                        onClick={toggleSelectAllFiltered}
                        className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#090d16] hover:text-[#1d4ed8]"
                      >
                        {filteredVaultItems.every((i) => selectedVaultIds.includes(i.id)) ? (
                          <CheckSquare className="w-4 h-4 text-[#1d4ed8]" />
                        ) : (
                          <Square className="w-4 h-4 text-[#475569]" />
                        )}
                        Select All Matching ({filteredVaultItems.length})
                      </button>

                      {selectedVaultIds.length > 0 && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleExportSelectedJson}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#eff6ff] text-[#1d4ed8] border border-[#bfdbfe] text-xs font-extrabold"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Export Selected ({selectedVaultIds.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteVaultItems(selectedVaultIds)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#fef2f2] text-[#dc2626] border border-[#fecaca] text-xs font-extrabold"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete ({selectedVaultIds.length})
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Vault Cards Grid */}
                {filteredVaultItems.length === 0 ? (
                  <div className="bg-[#ffffff] border-2 border-[#cbd5e1] rounded-2xl p-8 text-center space-y-2">
                    <SlidersHorizontal className="w-8 h-8 text-[#94a3b8] mx-auto" />
                    <p className="text-sm font-extrabold text-[#090d16]">
                      No saved audits match your current filters
                    </p>
                    <p className="text-xs text-[#475569]">
                      Adjust the AI score or confidence sliders above, or run a new scan in Scanner.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {filteredVaultItems.map((item) => {
                      const score = Number(item.report?.authenticityScore) || 0;
                      const conf = Number(item.report?.confidencePct) || 0;
                      const isAuth = score >= 750;
                      const isWarn = score >= 450 && score < 750;
                      const isChecked = selectedVaultIds.includes(item.id);

                      return (
                        <div
                          key={item.id}
                          className={`bg-[#ffffff] border-2 rounded-2xl p-4 flex flex-col justify-between gap-3 transition-colors ${
                            isChecked ? 'border-[#1d4ed8] bg-[#eff6ff]/30' : 'border-[#cbd5e1]'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <button
                              type="button"
                              onClick={() => toggleSelectVaultItem(item.id)}
                              className="mt-0.5 text-[#1d4ed8]"
                              aria-label="Select vault item"
                            >
                              {isChecked ? (
                                <CheckSquare className="w-5 h-5" />
                              ) : (
                                <Square className="w-5 h-5 text-[#94a3b8]" />
                              )}
                            </button>

                            {item.image && (
                              <img
                                src={item.image}
                                alt={item.title}
                                className="w-16 h-16 rounded-xl object-cover border border-[#cbd5e1] shrink-0"
                              />
                            )}

                            <div className="flex-1 min-w-0 space-y-1">
                              <div className="flex items-center justify-between gap-1.5">
                                <span
                                  className={`inline-flex items-center gap-1 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full border ${
                                    isAuth
                                      ? 'bg-[#ecfdf5] text-[#065f46] border-[#059669]'
                                      : isWarn
                                      ? 'bg-[#fffbeb] text-[#92400e] border-[#d97706]'
                                      : 'bg-[#fef2f2] text-[#991b1b] border-[#dc2626]'
                                  }`}
                                >
                                  {isAuth ? (
                                    <ShieldCheck className="w-3 h-3" />
                                  ) : isWarn ? (
                                    <AlertTriangle className="w-3 h-3" />
                                  ) : (
                                    <ShieldAlert className="w-3 h-3" />
                                  )}
                                  {score}/1000 • {conf}% Conf
                                </span>
                                <span className="text-[10px] font-mono font-bold text-[#64748b]">
                                  {item.report?.caseId || item.id}
                                </span>
                              </div>

                              <h3 className="text-sm font-extrabold text-[#090d16] truncate">
                                {item.title}
                              </h3>
                              <p className="text-xs text-[#475569] line-clamp-2">
                                {item.report?.summary}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#e2e8f0]">
                            <button
                              type="button"
                              onClick={() => setSelectedVaultId(item.id)}
                              className="flex-1 py-2 px-3 rounded-xl bg-[#1d4ed8] text-[#ffffff] text-xs font-extrabold hover:bg-[#1e40af]"
                            >
                              Open Full Report
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleGenerateQrFromReport(
                                  item.title,
                                  item.report?.caseId || item.id
                                )
                              }
                              className="py-2 px-3 rounded-xl border border-[#cbd5e1] text-xs font-extrabold text-[#090d16] hover:border-[#090d16] flex items-center gap-1"
                            >
                              <QrCode className="w-3.5 h-3.5 text-[#1d4ed8]" />
                              QR
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteVaultItems([item.id])}
                              className="p-2 rounded-xl border border-[#fecaca] text-[#dc2626] hover:bg-[#fef2f2]"
                              aria-label="Delete item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* SELLER QR STUDIO TAB                                              */}
        {/* ================================================================= */}
        {activeTab === 'qr' && (
          <div className="bg-[#ffffff] border-2 border-[#cbd5e1] rounded-2xl p-5 sm:p-6 shadow-xs space-y-5">
            <div>
              <h1 className="text-lg sm:text-xl font-black text-[#090d16]">
                Seller Proof-of-Authenticity QR Studio
              </h1>
              <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
                Generate a tamper-evident QR badge to include in your eBay, Vinted, or Depop listing photos.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-extrabold uppercase text-[#090d16] mb-1">
                    Item Title
                  </label>
                  <input
                    type="text"
                    value={qrItemTitle}
                    onChange={(e) => setQrItemTitle(e.target.value)}
                    placeholder="e.g. Canada Goose Langford Parka Black Size L"
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase text-[#090d16] mb-1">
                    Forensic Case ID
                  </label>
                  <input
                    type="text"
                    value={qrCaseId}
                    onChange={(e) => setQrCaseId(e.target.value)}
                    placeholder="e.g. STR-2026-4812"
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase text-[#090d16] mb-1">
                    Listing URL (Optional)
                  </label>
                  <input
                    type="url"
                    value={qrListingUrl}
                    onChange={(e) => setQrListingUrl(e.target.value)}
                    placeholder="https://www.ebay.co.uk/itm/..."
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm font-medium"
                  />
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-[#f8fafc] border-2 border-[#090d16] text-center space-y-3">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider px-3 py-1 rounded-full bg-[#ecfdf5] text-[#065f46] border border-[#059669]">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  SPOTTHEREP VERIFIED SEAL
                </span>
                <div className="bg-[#ffffff] p-3 rounded-xl border border-[#cbd5e1] inline-block mx-auto">
                  <img
                    src={qrImageSrc}
                    alt="SpotTheRep Verification QR"
                    className="w-44 h-44 mx-auto"
                  />
                </div>
                <p className="text-xs font-mono font-bold text-[#090d16]">
                  {qrCaseId || 'STR-2026-VERIFIED'}
                </p>
                <a
                  href={qrVerifyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-extrabold text-[#1d4ed8] hover:underline"
                >
                  Preview Buyer Verification Link
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* =================================================================== */}
      {/* 1-CLICK EBAY OAUTH MODAL                                            */}
      {/* =================================================================== */}
      {ebayModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#090d16]/60 flex items-center justify-center p-4">
          <div className="bg-[#ffffff] border-2 border-[#090d16] rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-[#090d16] flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-[#1d4ed8]" />
                Connect Your eBay Account
              </h2>
              <button
                type="button"
                onClick={() => setEbayModalOpen(false)}
                className="p-1 rounded-lg hover:bg-[#f1f5f9]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-[#334155] leading-relaxed">
              Sign in securely with eBay to sync your <strong>Purchases, Active Bids, Offers, and Watchlist</strong>, place proxy bids, and publish verified listings directly from SpotTheRep.
            </p>

            <div>
              <label className="block text-xs font-extrabold uppercase text-[#090d16] mb-1">
                Primary eBay Marketplace
              </label>
              <select
                value={ebayMarketplace}
                onChange={(e) => setEbayMarketplace(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-xs font-bold bg-[#ffffff]"
              >
                <option value="EBAY_GB">eBay UK (ebay.co.uk)</option>
                <option value="EBAY_US">eBay US (ebay.com)</option>
                <option value="EBAY_DE">eBay Germany (ebay.de)</option>
                <option value="EBAY_AU">eBay Australia (ebay.com.au)</option>
                <option value="EBAY_CA">eBay Canada (ebay.ca)</option>
              </select>
            </div>

            {ebayError && (
              <div className="p-3 rounded-xl bg-[#fef2f2] border border-[#dc2626] text-xs font-bold text-[#991b1b]">
                {ebayError}
              </div>
            )}

            {ebayConnected ? (
              <div className="space-y-2.5">
                <div className="p-3 rounded-xl bg-[#ecfdf5] border border-[#059669] text-xs font-bold text-[#065f46]">
                  Connected as <strong>{ebayUsername}</strong> ({ebayMarketplace})
                </div>
                <button
                  type="button"
                  onClick={handleDisconnectEbay}
                  disabled={ebayConnecting}
                  className="w-full py-2.5 rounded-xl border-2 border-[#dc2626] text-[#dc2626] text-xs font-extrabold hover:bg-[#fef2f2]"
                >
                  Disconnect eBay Account
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleStartEbayOAuth}
                disabled={ebayConnecting}
                className="w-full py-3 rounded-xl bg-[#1d4ed8] text-[#ffffff] text-sm font-extrabold hover:bg-[#1e40af] flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {ebayConnecting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Connecting to eBay...
                  </>
                ) : (
                  'Continue with eBay (1-Click Sign In)'
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUPABASE CLOUD AUTH MODAL                                           */}
      {/* =================================================================== */}
      {authModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#090d16]/60 flex items-center justify-center p-4">
          <div className="bg-[#ffffff] border-2 border-[#090d16] rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-[#090d16]">
                {session ? 'Cloud Vault Account' : 'Sign In to SpotTheRep Cloud'}
              </h2>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                className="p-1 rounded-lg hover:bg-[#f1f5f9]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {session ? (
              <div className="space-y-3">
                <p className="text-xs text-[#334155]">
                  Signed in as <strong>{session.user.email}</strong>. Your Vault audits and eBay link sync automatically.
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    await supabase.auth.signOut();
                    setSession(null);
                    setEbayConnected(false);
                    setAuthModalOpen(false);
                  }}
                  className="w-full py-2.5 rounded-xl border-2 border-[#090d16] text-xs font-extrabold"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <form onSubmit={handleAuthSubmit} className="space-y-3">
                <input
                  type="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="Email address"
                  className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm"
                />
                <input
                  type="password"
                  required
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="Password"
                  className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm"
                />
                {authMessage && (
                  <p className="text-xs font-bold text-[#1d4ed8]">{authMessage}</p>
                )}
                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full py-3 rounded-xl bg-[#1d4ed8] text-[#ffffff] text-sm font-extrabold"
                >
                  {authLoading
                    ? 'Please wait...'
                    : authMode === 'signin'
                    ? 'Sign In'
                    : 'Create Account'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setAuthMode((m) => (m === 'signin' ? 'signup' : 'signin'))
                  }
                  className="w-full text-xs font-bold text-[#475569] hover:text-[#090d16]"
                >
                  {authMode === 'signin'
                    ? 'Need an account? Create one'
                    : 'Already have an account? Sign in'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
