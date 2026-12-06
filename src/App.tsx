import React, { useState, useEffect, useRef } from 'react';
import {
  ShieldCheck,
  Search,
  Archive,
  QrCode,
  Link2,
  CheckCircle2,
  AlertTriangle,
  Globe,
  LogOut,
  User,
  X,
  ExternalLink,
  Copy,
  Check,
  Trash2,
  Eye,
  Lock,
  RefreshCw,
} from 'lucide-react';
import { supabase } from './lib/supabase';
import {
  CurrencyCode,
  SUPPORTED_CURRENCIES,
  ForensicResult,
  formatMoney,
} from './lib/gemini';
import {
  fetchVaultAudits,
  saveAuditToVault,
  deleteAuditFromVault,
} from './lib/vaultSync';
import ScannerTab from './components/ScannerTab';
import ForensicReportCard from './components/ForensicReportCard';

type ActiveTab = 'scanner' | 'vault' | 'qr';

interface EbayConnection {
  ebay_username: string;
  marketplace: string;
  updated_at?: string;
}

interface VaultItem {
  id: string;
  created_at: string;
  item_title: string;
  item_url?: string;
  image_url?: string;
  listing_price_gbp?: number;
  report: ForensicResult;
}

const EBAY_MARKETPLACES = [
  { id: 'EBAY_GB', label: 'eBay United Kingdom (ebay.co.uk)', currency: 'GBP' as CurrencyCode },
  { id: 'EBAY_US', label: 'eBay United States (ebay.com)', currency: 'USD' as CurrencyCode },
  { id: 'EBAY_DE', label: 'eBay Germany (ebay.de)', currency: 'EUR' as CurrencyCode },
  { id: 'EBAY_AU', label: 'eBay Australia (ebay.com.au)', currency: 'AUD' as CurrencyCode },
  { id: 'EBAY_CA', label: 'eBay Canada (ebay.ca)', currency: 'CAD' as CurrencyCode },
  { id: 'EBAY_FR', label: 'eBay France (ebay.fr)', currency: 'EUR' as CurrencyCode },
  { id: 'EBAY_IT', label: 'eBay Italy (ebay.it)', currency: 'EUR' as CurrencyCode },
  { id: 'EBAY_ES', label: 'eBay Spain (ebay.es)', currency: 'EUR' as CurrencyCode },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('scanner');
  const [currency, setCurrency] = useState<CurrencyCode>('GBP');

  const [session, setSession] = useState<any>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [ebayConnection, setEbayConnection] = useState<EbayConnection | null>(null);
  const [ebayModalOpen, setEbayModalOpen] = useState(false);
  const [ebayUsernameInput, setEbayUsernameInput] = useState('');
  const [ebayMarketplaceInput, setEbayMarketplaceInput] = useState('EBAY_GB');
  const [ebayOauthRedirecting, setEbayOauthRedirecting] = useState(false);
  const [ebayLinking, setEbayLinking] = useState(false);
  const [ebayLinkStatus, setEbayLinkStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [vaultItems, setVaultItems] = useState<VaultItem[]>([]);
  const [selectedVaultItem, setSelectedVaultItem] = useState<VaultItem | null>(null);

  const [qrTitle, setQrTitle] = useState('');
  const [qrListingUrl, setQrListingUrl] = useState('');
  const [qrSerial, setQrSerial] = useState('');
  const [qrAuditId, setQrAuditId] = useState(
    () => `STR-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`
  );
  const [copiedQrLink, setCopiedQrLink] = useState(false);

  const [verifyParam, setVerifyParam] = useState<{ id: string; item?: string } | null>(null);
  const oauthHandledRef = useRef(false);

  const loadLocalVault = (): VaultItem[] => {
    const savedVault = localStorage.getItem('spottherep_vault_v2');
    if (savedVault) {
      try {
        const parsed = JSON.parse(savedVault);
        if (Array.isArray(parsed)) {
          setVaultItems(parsed);
          return parsed;
        }
      } catch {
        setVaultItems([]);
      }
    }
    return [];
  };

  const loadCloudVault = async () => {
    try {
      const rows = await fetchVaultAudits();
      if (Array.isArray(rows)) {
        const mapped: VaultItem[] = rows.map((row: any) => ({
          id: String(row.id),
          created_at: row.created_at || new Date().toISOString(),
          item_title: row.item_title || row.report?.identifiedItem || 'Audited Item',
          item_url: row.item_url || undefined,
          image_url: row.image_url || undefined,
          listing_price_gbp:
            typeof row.listing_price_gbp === 'number'
              ? row.listing_price_gbp
              : row.report?.priceAnalysis?.listingPriceGBP,
          report: row.report,
        }));
        setVaultItems(mapped);
        localStorage.setItem('spottherep_vault_v2', JSON.stringify(mapped));
      }
    } catch (err) {
      console.error('Vault sync load error:', err);
      loadLocalVault();
    }
  };

  const handleOAuthCallbackIfPresent = async (activeSession: any) => {
    if (oauthHandledRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    if (!code || !activeSession?.user) return;

    oauthHandledRef.current = true;
    const savedUsername = localStorage.getItem('spottherep_pending_ebay_user') || '';
    const savedMarketplace = localStorage.getItem('spottherep_pending_ebay_mp') || 'EBAY_GB';

    window.history.replaceState({}, document.title, window.location.pathname);
    setEbayModalOpen(true);
    setEbayLinking(true);
    setEbayLinkStatus({
      type: 'success',
      message: 'Completing eBay sign-in...',
    });

    try {
      const { data, error } = await supabase.functions.invoke('ebay-account-sync', {
        body: {
          action: 'exchange_code',
          code,
          ebayUsername: savedUsername || undefined,
          marketplace: savedMarketplace,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      localStorage.removeItem('spottherep_pending_ebay_user');
      localStorage.removeItem('spottherep_pending_ebay_mp');

      const linked: EbayConnection = {
        ebay_username: data?.connection?.ebay_username || savedUsername || 'eBay_Member',
        marketplace: data?.connection?.marketplace || savedMarketplace,
        updated_at: new Date().toISOString(),
      };

      setEbayConnection(linked);
      setEbayLinkStatus({
        type: 'success',
        message: `Connected to ${linked.ebay_username}!`,
      });

      setTimeout(() => {
        setEbayModalOpen(false);
        setEbayLinkStatus(null);
      }, 1200);
    } catch (err: any) {
      oauthHandledRef.current = false;
      setEbayLinkStatus({
        type: 'error',
        message: err?.message || 'Could not complete eBay login. Please try again.',
      });
    } finally {
      setEbayLinking(false);
    }
  };

  useEffect(() => {
    const initialItems = loadLocalVault();

    const params = new URLSearchParams(window.location.search);
    const verifyId = params.get('verify');
    const verifyItemName = params.get('item') || undefined;
    if (verifyId) {
      setVerifyParam({ id: verifyId, item: verifyItemName });
      const matching = initialItems.find(
        (v) => v.report?.caseId?.toLowerCase() === verifyId.toLowerCase()
      );
      if (matching) {
        setSelectedVaultItem(matching);
        setActiveTab('vault');
      }
    }

    supabase.auth.getSession().then(({ data: { session: currentSession } }) => {
      setSession(currentSession);
      if (currentSession?.user) {
        fetchEbayConnection(currentSession.user.id);
        loadCloudVault();
        handleOAuthCallbackIfPresent(currentSession);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      if (newSession?.user) {
        fetchEbayConnection(newSession.user.id);
        loadCloudVault();
        handleOAuthCallbackIfPresent(newSession);
      } else {
        setEbayConnection(null);
        loadLocalVault();
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const fetchEbayConnection = async (userId: string) => {
    const { data, error } = await supabase
      .from('ebay_connections')
      .select('ebay_username, marketplace, updated_at')
      .eq('user_id', userId)
      .maybeSingle();

    if (!error && data) {
      setEbayConnection(data);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);

    try {
      if (authMode === 'signup') {
        const { error } = await supabase.auth.signUp({
          email: authEmail.trim(),
          password: authPassword,
        });
        if (error) throw error;
        setAuthModalOpen(false);
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: authEmail.trim(),
          password: authPassword,
        });
        if (error) throw error;
        setAuthModalOpen(false);
      }
      setAuthEmail('');
      setAuthPassword('');
    } catch (err: any) {
      setAuthError(err?.message || 'Authentication failed. Check your credentials.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setEbayConnection(null);
  };

  const handleStartOneClickEbayOAuth = async () => {
    if (!session?.user) {
      setEbayModalOpen(false);
      setAuthModalOpen(true);
      return;
    }

    setEbayOauthRedirecting(true);
    setEbayLinkStatus(null);

    try {
      if (ebayUsernameInput.trim()) {
        localStorage.setItem('spottherep_pending_ebay_user', ebayUsernameInput.trim());
      }
      localStorage.setItem('spottherep_pending_ebay_mp', ebayMarketplaceInput);

      const { data, error } = await supabase.functions.invoke('ebay-account-sync', {
        body: { action: 'get_oauth_url' },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (!data?.url) throw new Error('Could not generate eBay login URL.');

      window.location.href = data.url;
    } catch (err: any) {
      setEbayOauthRedirecting(false);
      setEbayLinkStatus({
        type: 'error',
        message: err?.message || 'Failed to start eBay login.',
      });
    }
  };

  const handleDisconnectEbay = async () => {
    if (!session?.user) return;
    await supabase.from('ebay_connections').delete().eq('user_id', session.user.id);
    setEbayConnection(null);
    setEbayModalOpen(false);
  };

  const handleSaveToVault = async (
    report: ForensicResult,
    meta?: { title?: string; url?: string; image?: string }
  ) => {
    const tempId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const newEntry: VaultItem = {
      id: tempId,
      created_at: new Date().toISOString(),
      item_title: meta?.title || report.identifiedItem || 'Audited Item',
      item_url: meta?.url,
      image_url: meta?.image,
      listing_price_gbp: report.priceAnalysis?.listingPriceGBP,
      report,
    };

    const updated = [newEntry, ...vaultItems];
    setVaultItems(updated);
    localStorage.setItem('spottherep_vault_v2', JSON.stringify(updated));

    if (session?.user) {
      try {
        const savedRow = await saveAuditToVault({
          item_title: newEntry.item_title,
          item_url: newEntry.item_url,
          image_url: newEntry.image_url,
          listing_price_gbp: newEntry.listing_price_gbp,
          report,
        });
        if (savedRow?.id) {
          setVaultItems((prev) =>
            prev.map((item) => (item.id === tempId ? { ...item, id: String(savedRow.id) } : item))
          );
        }
      } catch (err) {
        console.error('Failed to sync save to Supabase:', err);
      }
    }
  };

  const handleDeleteVaultItem = async (id: string) => {
    const updated = vaultItems.filter((item) => item.id !== id);
    setVaultItems(updated);
    localStorage.setItem('spottherep_vault_v2', JSON.stringify(updated));

    if (selectedVaultItem?.id === id) {
      setSelectedVaultItem(null);
    }

    if (session?.user) {
      try {
        await deleteAuditFromVault(id);
      } catch (err) {
        console.error('Failed to delete from Supabase:', err);
      }
    }
  };

  const handleGenerateQrFromReport = (itemTitle: string, caseId: string, url?: string) => {
    setQrTitle(itemTitle);
    setQrAuditId(caseId);
    if (url) setQrListingUrl(url);
    setActiveTab('qr');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const verificationUrl = `${window.location.origin}/?verify=${encodeURIComponent(
    qrAuditId
  )}&item=${encodeURIComponent(qrTitle || 'Verified Listing')}`;
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=10&color=090d16&bgcolor=ffffff&data=${encodeURIComponent(
    verificationUrl
  )}`;

  const handleCopyQrUrl = () => {
    navigator.clipboard.writeText(verificationUrl);
    setCopiedQrLink(true);
    setTimeout(() => setCopiedQrLink(false), 2000);
  };

  const matchedVerifiedVaultItem = verifyParam
    ? vaultItems.find((v) => v.report?.caseId?.toLowerCase() === verifyParam.id.toLowerCase())
    : null;

  return (
    <div className="min-h-screen bg-[#f1f5f9] text-[#090d16] flex flex-col font-sans antialiased">
      <header className="sticky top-0 z-40 bg-[#ffffff] border-b-2 border-[#cbd5e1] shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#1d4ed8] flex items-center justify-center text-[#ffffff] shadow-sm">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-extrabold tracking-tight text-[#090d16]">
                  SpotTheRep
                </span>
                <span className="hidden sm:inline-block text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#eff6ff] text-[#1d4ed8] border border-[#bfdbfe]">
                  Global Forensics
                </span>
              </div>
              <p className="text-xs text-[#334155] hidden md:block">
                AI Counterfeit &amp; Authenticity Verification Across All Categories
              </p>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-1.5 bg-[#f1f5f9] p-1 rounded-xl border border-[#cbd5e1]">
            <button
              type="button"
              onClick={() => setActiveTab('scanner')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-colors ${
                activeTab === 'scanner'
                  ? 'bg-[#1d4ed8] text-[#ffffff] shadow-sm'
                  : 'text-[#090d16] hover:bg-[#e2e8f0]'
              }`}
            >
              <Search className="w-4 h-4" />
              Live Scanner
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('vault')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-colors ${
                activeTab === 'vault'
                  ? 'bg-[#1d4ed8] text-[#ffffff] shadow-sm'
                  : 'text-[#090d16] hover:bg-[#e2e8f0]'
              }`}
            >
              <Archive className="w-4 h-4" />
              My Vault
              {vaultItems.length > 0 && (
                <span
                  className={`text-xs px-1.5 py-0.5 rounded-full font-extrabold ${
                    activeTab === 'vault'
                      ? 'bg-[#ffffff] text-[#1d4ed8]'
                      : 'bg-[#090d16] text-[#ffffff]'
                  }`}
                >
                  {vaultItems.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('qr')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-colors ${
                activeTab === 'qr'
                  ? 'bg-[#1d4ed8] text-[#ffffff] shadow-sm'
                  : 'text-[#090d16] hover:bg-[#e2e8f0]'
              }`}
            >
              <QrCode className="w-4 h-4" />
              Seller QR Studio
            </button>
          </nav>

          <div className="flex items-center gap-2">
            <div className="relative flex items-center">
              <Globe className="w-4 h-4 text-[#334155] absolute left-2.5 pointer-events-none" />
              <select
                aria-label="Select display currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="pl-8 pr-3 py-2 text-xs sm:text-sm font-bold bg-[#ffffff] text-[#090d16] border-2 border-[#cbd5e1] rounded-lg hover:border-[#1d4ed8] focus:outline-none focus:border-[#1d4ed8]"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                if (!session) {
                  setAuthModalOpen(true);
                } else {
                  setEbayModalOpen(true);
                }
              }}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs sm:text-sm font-bold border-2 transition-colors ${
                ebayConnection
                  ? 'bg-[#ecfdf5] text-[#065f46] border-[#059669] hover:bg-[#d1fae5]'
                  : 'bg-[#ffffff] text-[#090d16] border-[#090d16] hover:bg-[#f1f5f9]'
              }`}
            >
              {ebayConnection ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
                  <span className="hidden sm:inline max-w-[110px] truncate">
                    {ebayConnection.ebay_username}
                  </span>
                  <span className="sm:hidden">Linked</span>
                </>
              ) : (
                <>
                  <Link2 className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline">Link eBay</span>
                  <span className="sm:hidden">eBay</span>
                </>
              )}
            </button>

            {session ? (
              <button
                type="button"
                onClick={handleSignOut}
                title={`Signed in as ${session.user?.email}`}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs sm:text-sm font-bold bg-[#f1f5f9] text-[#090d16] border-2 border-[#cbd5e1] hover:border-[#090d16]"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden lg:inline">Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold bg-[#1d4ed8] text-[#ffffff] hover:bg-[#1e40af] shadow-sm"
              >
                <User className="w-4 h-4" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>

        <div className="md:hidden border-t border-[#e2e8f0] bg-[#ffffff] px-3 py-2 grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('scanner')}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold ${
              activeTab === 'scanner'
                ? 'bg-[#1d4ed8] text-[#ffffff]'
                : 'bg-[#f1f5f9] text-[#090d16]'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            Scanner
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('vault')}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold ${
              activeTab === 'vault'
                ? 'bg-[#1d4ed8] text-[#ffffff]'
                : 'bg-[#f1f5f9] text-[#090d16]'
            }`}
          >
            <Archive className="w-3.5 h-3.5" />
            Vault ({vaultItems.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('qr')}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold ${
              activeTab === 'qr'
                ? 'bg-[#1d4ed8] text-[#ffffff]'
                : 'bg-[#f1f5f9] text-[#090d16]'
            }`}
          >
            <QrCode className="w-3.5 h-3.5" />
            QR Studio
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        {/* PUBLIC BUYER VERIFICATION BANNER (When opened via /?verify=STR-...) */}
        {verifyParam && (
          <div className="bg-[#ffffff] border-2 border-[#1d4ed8] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#eff6ff] text-[#1d4ed8] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[#1d4ed8]">
                    Security Seal Verification
                  </span>
                  <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-[#f1f5f9] border border-[#cbd5e1]">
                    {verifyParam.id}
                  </span>
                </div>
                <p className="text-sm font-bold text-[#090d16] mt-0.5">
                  {matchedVerifiedVaultItem
                    ? `Matched saved dossier for "${matchedVerifiedVaultItem.item_title}" (${matchedVerifiedVaultItem.report.authenticityScore}/1000).`
                    : `Reference ${verifyParam.id}${
                        verifyParam.item ? ` (${verifyParam.item})` : ''
                      }. Run a live SpotCheck below to independently verify listing photos.`}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 self-end sm:self-center">
              {matchedVerifiedVaultItem && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedVaultItem(matchedVerifiedVaultItem);
                    setActiveTab('vault');
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#1d4ed8] text-[#ffffff] text-xs font-extrabold hover:bg-[#1e40af]"
                >
                  View Certificate
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setVerifyParam(null);
                  window.history.replaceState({}, document.title, window.location.pathname);
                }}
                aria-label="Dismiss verification banner"
                className="p-2 rounded-lg text-[#475569] hover:bg-[#f1f5f9]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {activeTab === 'scanner' && (
          <ScannerTab
            currency={currency}
            ebayConnected={Boolean(ebayConnection)}
            ebayUsername={ebayConnection?.ebay_username}
            ebayMarketplace={ebayConnection?.marketplace}
            onOpenLinkEbay={() => {
              if (!session) setAuthModalOpen(true);
              else setEbayModalOpen(true);
            }}
            onSaveReportToVault={handleSaveToVault}
            onOpenVault={() => setActiveTab('vault')}
            onGenerateQr={handleGenerateQrFromReport}
          />
        )}

        {activeTab === 'vault' && (
          <div className="space-y-6">
            <div className="bg-[#ffffff] border-2 border-[#cbd5e1] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl font-extrabold text-[#090d16]">My Forensic Vault</h1>
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#eff6ff] text-[#1d4ed8] border border-[#bfdbfe]">
                    {session ? 'Cloud Synced' : 'Local Browser Storage'}
                  </span>
                </div>
                <p className="text-sm text-[#334155] mt-1">
                  Saved authenticity certificates, price intelligence benchmarks, and dispute evidence packs.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('scanner')}
                className="px-4 py-2.5 rounded-xl bg-[#1d4ed8] text-[#ffffff] font-bold text-sm hover:bg-[#1e40af] self-start sm:self-auto"
              >
                + Audit New Item
              </button>
            </div>

            {selectedVaultItem && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#090d16]">
                    Viewing Saved Forensic Dossier
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedVaultItem(null)}
                    className="text-sm font-bold text-[#1d4ed8] hover:underline"
                  >
                    Close Dossier
                  </button>
                </div>
                <ForensicReportCard
                  report={selectedVaultItem.report}
                  currency={currency}
                  listingUrl={selectedVaultItem.item_url}
                  scannedImages={
                    selectedVaultItem.image_url ? [selectedVaultItem.image_url] : undefined
                  }
                  onGenerateQr={(title, caseId) =>
                    handleGenerateQrFromReport(title, caseId, selectedVaultItem.item_url)
                  }
                />
              </div>
            )}

            {vaultItems.length === 0 ? (
              <div className="bg-[#ffffff] border-2 border-dashed border-[#94a3b8] rounded-2xl p-12 text-center">
                <Archive className="w-12 h-12 text-[#475569] mx-auto mb-3" />
                <h2 className="text-lg font-extrabold text-[#090d16]">Your Vault is Empty</h2>
                <p className="text-sm text-[#334155] max-w-md mx-auto mt-1 mb-5">
                  Run a forensic scan on any eBay listing, product URL, or uploaded photo and save the dossier here for buyer protection records.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('scanner')}
                  className="px-5 py-2.5 rounded-xl bg-[#1d4ed8] text-[#ffffff] font-bold text-sm hover:bg-[#1e40af]"
                >
                  Open Live Scanner
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {vaultItems.map((item) => {
                  const score = item.report.authenticityScore ?? 0;
                  const isAuthentic = score >= 750;
                  const isCaution = score >= 450 && score < 750;

                  return (
                    <div
                      key={item.id}
                      className="bg-[#ffffff] border-2 border-[#cbd5e1] rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-[#1d4ed8] transition-colors"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={`text-xs font-extrabold px-2.5 py-1 rounded-full border ${
                              isAuthentic
                                ? 'bg-[#ecfdf5] text-[#065f46] border-[#059669]'
                                : isCaution
                                ? 'bg-[#fffbeb] text-[#92400e] border-[#d97706]'
                                : 'bg-[#fef2f2] text-[#991b1b] border-[#dc2626]'
                            }`}
                          >
                            {item.report.verdict} • {score}/1000
                          </span>
                          <span className="text-xs font-semibold text-[#475569]">
                            {new Date(item.created_at).toLocaleDateString()}
                          </span>
                        </div>

                        <h3 className="font-extrabold text-base text-[#090d16] line-clamp-2">
                          {item.item_title}
                        </h3>

                        {typeof item.listing_price_gbp === 'number' && item.listing_price_gbp > 0 && (
                          <p className="text-sm font-bold text-[#334155]">
                            Audited Price: {formatMoney(item.listing_price_gbp, currency)}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 pt-3 border-t border-[#e2e8f0]">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedVaultItem(item);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#1d4ed8] text-[#ffffff] text-xs font-bold hover:bg-[#1e40af]"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Open Dossier
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleGenerateQrFromReport(
                              item.item_title,
                              item.report.caseId ||
                                `STR-${new Date().getFullYear()}-${Math.floor(
                                  1000 + Math.random() * 9000
                                )}`,
                              item.item_url
                            )
                          }
                          aria-label="Create Seller QR"
                          title="Create Seller QR"
                          className="p-2 rounded-lg border-2 border-[#cbd5e1] text-[#1d4ed8] hover:border-[#1d4ed8]"
                        >
                          <QrCode className="w-4 h-4" />
                        </button>
                        {item.item_url && (
                          <a
                            href={item.item_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="Open original listing"
                            className="p-2 rounded-lg border-2 border-[#cbd5e1] text-[#090d16] hover:border-[#090d16]"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteVaultItem(item.id)}
                          aria-label="Delete saved report"
                          className="p-2 rounded-lg border-2 border-[#cbd5e1] text-[#991b1b] hover:bg-[#fef2f2] hover:border-[#dc2626]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'qr' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-[#ffffff] border-2 border-[#cbd5e1] rounded-2xl p-6 space-y-5">
              <div>
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#1d4ed8]">
                  Seller Trust &amp; Anti-Switch Protection
                </span>
                <h1 className="text-2xl font-extrabold text-[#090d16] mt-1">
                  Seller Verification QR Studio
                </h1>
                <p className="text-sm text-[#334155] mt-1">
                  Generate a high-contrast tamper-evident QR badge to include in your listing photos or packing slip so buyers can verify your SpotTheRep audit ID before purchasing.
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-bold text-[#090d16] mb-1.5">
                    Item Title / Model Name
                  </label>
                  <input
                    type="text"
                    value={qrTitle}
                    onChange={(e) => setQrTitle(e.target.value)}
                    placeholder="e.g., Leica M6 TTL 0.72 Chrome Body or 1999 Charizard Holo"
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-[#090d16] font-medium focus:outline-none focus:border-[#1d4ed8]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-bold text-[#090d16] mb-1.5">
                      Serial / SKU / Cert Number (Optional)
                    </label>
                    <input
                      type="text"
                      value={qrSerial}
                      onChange={(e) => setQrSerial(e.target.value)}
                      placeholder="e.g., SN-2498104"
                      className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-[#090d16] font-medium focus:outline-none focus:border-[#1d4ed8]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-[#090d16] mb-1.5">
                      SpotTheRep Audit Reference ID
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={qrAuditId}
                        onChange={(e) => setQrAuditId(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#cbd5e1] bg-[#f8fafc] text-[#090d16] font-mono font-bold focus:outline-none focus:border-[#1d4ed8]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setQrAuditId(
                            `STR-${new Date().getFullYear()}-${Math.floor(
                              1000 + Math.random() * 9000
                            )}`
                          )
                        }
                        title="Generate new ID"
                        className="px-3 rounded-xl border-2 border-[#cbd5e1] hover:border-[#090d16] text-[#090d16]"
                      >
                        <RefreshCw className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-bold text-[#090d16] mb-1.5">
                    eBay Listing URL (Optional)
                  </label>
                  <input
                    type="url"
                    value={qrListingUrl}
                    onChange={(e) => setQrListingUrl(e.target.value)}
                    placeholder="https://www.ebay.co.uk/itm/..."
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-[#090d16] font-medium focus:outline-none focus:border-[#1d4ed8]"
                  />
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 bg-[#ffffff] border-2 border-[#090d16] rounded-2xl p-6 flex flex-col items-center justify-between text-center shadow-sm">
              <div className="w-full border-b-2 border-[#e2e8f0] pb-3">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1d4ed8] text-[#ffffff] text-xs font-extrabold uppercase tracking-wider">
                  <ShieldCheck className="w-4 h-4" />
                  SpotTheRep Verified Tag
                </div>
                <h2 className="text-lg font-extrabold text-[#090d16] mt-2 line-clamp-1">
                  {qrTitle || 'Unassigned Listing Item'}
                </h2>
                {qrSerial && (
                  <p className="text-xs font-mono font-bold text-[#334155] mt-0.5">
                    ID / Serial: {qrSerial}
                  </p>
                )}
              </div>

              <div className="my-5 p-4 bg-[#ffffff] border-2 border-[#090d16] rounded-2xl">
                <img
                  src={qrImageUrl}
                  alt="SpotTheRep Verification QR Code"
                  className="w-48 h-48 mx-auto"
                />
                <p className="mt-2 font-mono text-xs font-extrabold text-[#090d16]">{qrAuditId}</p>
              </div>

              <div className="w-full space-y-2">
                <button
                  type="button"
                  onClick={handleCopyQrUrl}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#1d4ed8] text-[#ffffff] font-bold text-sm hover:bg-[#1e40af]"
                >
                  {copiedQrLink ? (
                    <>
                      <Check className="w-4 h-4" />
                      Verification Link Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      Copy Buyer Verification Link
                    </>
                  )}
                </button>
                <p className="text-xs text-[#475569]">
                  Scan with any smartphone camera to inspect the linked forensic audit record.
                </p>
              </div>
            </div>
          </div>
        )}
      </main>

      {ebayModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#090d16]/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ebay-modal-title"
        >
          <div className="bg-[#ffffff] border-2 border-[#090d16] rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="ebay-modal-title" className="text-xl font-extrabold text-[#090d16]">
                  Link Your eBay Account
                </h2>
                <p className="text-sm text-[#334155] mt-1">
                  Enter your eBay username and sign in with eBay to sync your bids, watchlist, and 1-click forensic auditing.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEbayModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-[#090d16] hover:bg-[#f1f5f9]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {ebayConnection && (
              <div className="p-3.5 rounded-xl bg-[#ecfdf5] border-2 border-[#059669] flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-extrabold uppercase text-[#065f46]">Currently Linked</p>
                  <p className="text-sm font-extrabold text-[#090d16]">
                    {ebayConnection.ebay_username} ({ebayConnection.marketplace})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDisconnectEbay}
                  className="px-3 py-1.5 rounded-lg bg-[#ffffff] border border-[#dc2626] text-[#991b1b] text-xs font-bold hover:bg-[#fef2f2]"
                >
                  Disconnect
                </button>
              </div>
            )}

            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-extrabold uppercase text-[#090d16] mb-1">
                    eBay Username (Optional)
                  </label>
                  <input
                    type="text"
                    value={ebayUsernameInput}
                    onChange={(e) => setEbayUsernameInput(e.target.value)}
                    placeholder="your_ebay_id"
                    className="w-full px-3 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm font-medium text-[#090d16] focus:outline-none focus:border-[#1d4ed8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase text-[#090d16] mb-1">
                    Primary Marketplace
                  </label>
                  <select
                    value={ebayMarketplaceInput}
                    onChange={(e) => setEbayMarketplaceInput(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm font-bold text-[#090d16] bg-[#ffffff] focus:outline-none focus:border-[#1d4ed8]"
                  >
                    {EBAY_MARKETPLACES.map((mp) => (
                      <option key={mp.id} value={mp.id}>
                        {mp.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="button"
                disabled={ebayOauthRedirecting || ebayLinking}
                onClick={handleStartOneClickEbayOAuth}
                className="w-full py-3.5 px-4 rounded-xl bg-[#1d4ed8] text-[#ffffff] font-extrabold text-sm hover:bg-[#1e40af] shadow-sm flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <ExternalLink className="w-4 h-4" />
                {ebayOauthRedirecting
                  ? 'Redirecting to eBay...'
                  : 'Continue with eBay (1-Click Sign In)'}
              </button>

              <p className="text-xs text-[#475569] text-center">
                You will be redirected to eBay&apos;s official login page to authorize access—no developer tokens needed.
              </p>

              {ebayLinkStatus && (
                <div
                  className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 border ${
                    ebayLinkStatus.type === 'success'
                      ? 'bg-[#ecfdf5] text-[#065f46] border-[#059669]'
                      : 'bg-[#fef2f2] text-[#991b1b] border-[#dc2626]'
                  }`}
                >
                  {ebayLinkStatus.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{ebayLinkStatus.message}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {authModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#090d16]/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
        >
          <div className="bg-[#ffffff] border-2 border-[#090d16] rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase text-[#1d4ed8]">
                  <Lock className="w-3.5 h-3.5" />
                  SpotTheRep Account
                </div>
                <h2 id="auth-modal-title" className="text-xl font-extrabold text-[#090d16] mt-1">
                  {authMode === 'signin' ? 'Sign In to Your Account' : 'Create a Free Account'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                aria-label="Close authentication modal"
                className="p-1.5 rounded-lg text-[#090d16] hover:bg-[#f1f5f9]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-extrabold uppercase text-[#090d16] mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="buyer@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm font-medium text-[#090d16] focus:outline-none focus:border-[#1d4ed8]"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase text-[#090d16] mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#cbd5e1] text-sm font-medium text-[#090d16] focus:outline-none focus:border-[#1d4ed8]"
                />
              </div>

              {authError && (
                <div className="p-3 rounded-xl bg-[#fef2f2] border border-[#dc2626] text-xs font-bold text-[#991b1b]">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-2.5 rounded-xl bg-[#1d4ed8] text-[#ffffff] font-bold text-sm hover:bg-[#1e40af] disabled:opacity-60"
              >
                {authLoading
                  ? 'Please wait...'
                  : authMode === 'signin'
                  ? 'Sign In'
                  : 'Create Account'}
              </button>
            </form>

            <div className="text-center pt-2 border-t border-[#e2e8f0]">
              <button
                type="button"
                onClick={() => {
                  setAuthMode(authMode === 'signin' ? 'signup' : 'signin');
                  setAuthError(null);
                }}
                className="text-xs font-bold text-[#1d4ed8] hover:underline"
              >
                {authMode === 'signin'
                  ? "Don't have an account? Sign up"
                  : 'Already have an account? Sign in'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
