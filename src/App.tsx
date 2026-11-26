import React, { useState, useEffect } from 'react';
import {
  ShieldCheck, ScanSearch, Search, Bookmark, Wrench, KeyRound, Award, Sparkles,
} from 'lucide-react';
import { ScanTab } from './components/ScannerTab';
import { DecoderTab } from './components/DecoderTab';
import { VerifyTab } from './components/VerifyTab';
import { LegalModal } from './components/LegalModal';
import { createCertificate, supabase } from './lib/supabase';

const STRIPE_PAYMENT_LINK =
  (import.meta.env.VITE_STRIPE_PAYMENT_LINK as string) || 'https://stripe.com';

export type MainTab = 'search' | 'sites' | 'vault' | 'studio';

export function App() {
  const [activeTab, setActiveTab] = useState<MainTab>('search');
  const [legalOpen, setLegalOpen] = useState(false);
  const [verifiedCertCode, setVerifiedCertCode] = useState<string>('');
  const [issuingCert, setIssuingCert] = useState(false);
  const [scansLeft, setScansLeft] = useState<number>(() => {
    const saved = localStorage.getItem('str_free_scans');
    return saved !== null ? Number(saved) : 3;
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paymentSuccess = params.get('paid') === 'true' || params.get('payment') === 'success';
    const sessionId = params.get('session_id') || `stripe_${Date.now()}`;
    const pendingScanId = localStorage.getItem('spottherep_pending_scan_id');

    if (paymentSuccess && pendingScanId) {
      setIssuingCert(true);
      (async () => {
        try {
          await supabase.from('scans').update({ is_paid: true }).eq('id', pendingScanId);
          const cert = await createCertificate(pendingScanId, undefined, sessionId);
          localStorage.removeItem('spottherep_pending_scan_id');
          setVerifiedCertCode(cert.certificate_code);
          setActiveTab('vault');
          window.history.replaceState({}, document.title, window.location.pathname);
        } catch (err) {
          console.error('Certificate error:', err);
        } finally {
          setIssuingCert(false);
        }
      })();
    }
  }, []);

  const decrementFreeScan = () => {
    setScansLeft((prev) => {
      const next = Math.max(0, prev - 1);
      localStorage.setItem('str_free_scans', String(next));
      return next;
    });
  };
return (
    <div className="min-h-screen bg-[#F5F7FA] text-slate-900 flex flex-col justify-between font-sans pb-24">
      {/* Top White Sticky Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200/80 px-4 py-3">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('search')}
            className="flex items-center gap-2 text-left"
          >
            <div className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-blue-600" />
            </div>
            <span className="text-base font-extrabold tracking-tight text-slate-900">
              SpotThe<span className="text-red-500">Rep</span>
            </span>
          </button>

          {/* 3/3 Free Scans Left Pill */}
          <div className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-blue-600" />
            <span>{scansLeft}/3 FREE SCANS LEFT</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('vault')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700"
            >
              <Award className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline">Certificates</span>
            </button>
            <button
              type="button"
              onClick={() => setLegalOpen(true)}
              title="Terms & API Status"
              className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 hover:bg-emerald-100"
            >
              <KeyRound className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-lg mx-auto px-4 py-5 space-y-5">
        {issuingCert && (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 text-center font-bold">
            Payment confirmed! Minting your SpotTheRep Certificate ID...
          </div>
        )}

        {(activeTab === 'search' || activeTab === 'sites' || activeTab === 'studio') && (
          <ScanTab
            mode={activeTab}
            stripePaymentLink={STRIPE_PAYMENT_LINK}
            onScanComplete={decrementFreeScan}
            onOpenDecoder={() => setActiveTab('studio')}
          />
        )}

        {activeTab === 'vault' && <VerifyTab initialCode={verifiedCertCode} />}
      </main>

      {/* Fixed Bottom Mobile Tab Bar (Exact Bolt Layout) */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 px-2 py-2">
        <div className="max-w-lg mx-auto grid grid-cols-4 gap-1">
          {[
            { id: 'search', label: 'Search & Check', Icon: ScanSearch },
            { id: 'sites', label: 'Other Sites', Icon: Search },
            { id: 'vault', label: 'My Vault', Icon: Bookmark },
            { id: 'studio', label: 'Seller Studio', Icon: Wrench },
          ].map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id as MainTab)}
                className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[11px] font-bold transition ${
                  active ? 'text-blue-600' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className={`w-5 h-5 mb-0.5 ${active ? 'text-blue-600' : 'text-slate-400'}`} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <LegalModal isOpen={legalOpen} onClose={() => setLegalOpen(false)} />
    </div>
  );
}

export default App;
