import React, { useState, useEffect } from 'react';
import { ShieldCheck, ScanLine, Hash, BadgeCheck, Sparkles, Lock } from 'lucide-react';
import { ScanTab } from './components/ScannerTab';
import { DecoderTab } from './components/DecoderTab';
import { VerifyTab } from './components/VerifyTab';
import { LegalModal } from './components/LegalModal';
import { createCertificate, supabase } from './lib/supabase';

const STRIPE_PAYMENT_LINK =
  (import.meta.env.VITE_STRIPE_PAYMENT_LINK as string) || 'https://stripe.com';

export function App() {
  const [activeTab, setActiveTab] = useState<'scan' | 'decoder' | 'verify'>('scan');
  const [legalOpen, setLegalOpen] = useState(false);
  const [verifiedCertCode, setVerifiedCertCode] = useState<string>('');
  const [issuingCert, setIssuingCert] = useState(false);

  // Automatically issue STR-XXXXX Certificate ID when redirected back from Stripe Checkout
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paymentSuccess =
      params.get('paid') === 'true' || params.get('payment') === 'success';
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
          setActiveTab('verify');
          window.history.replaceState({}, document.title, window.location.pathname);
        } catch (err) {
          console.error('Certificate generation error:', err);
        } finally {
          setIssuingCert(false);
        }
      })();
    }
  }, []);

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 flex flex-col justify-between font-sans selection:bg-red-500/30">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-[#09090b]/85 backdrop-blur-md border-b border-zinc-800/80 px-4 py-3.5">
        <div className="max-w-xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-red-500 to-red-700 flex items-center justify-center shadow-lg shadow-red-500/20">
              <ShieldCheck className="w-4 h-4 text-white" />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-black tracking-tight text-white">
                SpotThe<span className="text-red-500">Rep</span>
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-zinc-900 border border-zinc-700/80 text-zinc-300">
                UK Beta
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setLegalOpen(true)}
            className="text-xs font-medium text-zinc-400 hover:text-white transition"
          >
            Terms & Disclaimer
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-xl mx-auto px-4 py-6 space-y-5">
        {/* Compact Hero Banner */}
        <div className="rounded-2xl bg-gradient-to-b from-zinc-900/90 to-zinc-950 border border-zinc-800/80 p-4 text-center space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-500/10 border border-red-500/20 text-red-400 text-[11px] font-semibold">
            <Sparkles className="w-3 h-3" />
            <span>AI Luxury, Sneaker & Watch Screening</span>
          </div>
          <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
            Buy & Sell with Confidence on Vinted, Depop & eBay
          </h1>
          <p className="text-xs text-zinc-400 max-w-md mx-auto">
            Run a free instant AI visual check or unlock a verifiable{' '}
            <span className="text-zinc-200 font-semibold">STR-XXXXX Certificate</span> for £1.99.
          </p>
        </div>

        {/* Navigation Tabs */}
        <nav className="grid grid-cols-3 gap-1.5 bg-zinc-900/90 p-1.5 rounded-2xl border border-zinc-800 shadow-inner">
          <button
            type="button"
            onClick={() => setActiveTab('scan')}
            className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'scan'
                ? 'bg-red-600 text-white shadow-md shadow-red-600/25'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50'
            }`}
          >
            <ScanLine className="w-3.5 h-3.5" />
            <span>AI Scan</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('decoder')}
            className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'decoder'
                ? 'bg-red-600 text-white shadow-md shadow-red-600/25'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50'
            }`}
          >
            <Hash className="w-3.5 h-3.5" />
            <span>Code Decoder</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('verify')}
            className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'verify'
                ? 'bg-red-600 text-white shadow-md shadow-red-600/25'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50'
            }`}
          >
            <BadgeCheck className="w-3.5 h-3.5" />
            <span>Verify ID</span>
          </button>
        </nav>

        {/* Payment Confirmation Banner */}
        {issuingCert && (
          <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-xs text-emerald-300 text-center font-semibold animate-pulse">
            Payment confirmed! Generating your SpotTheRep Certificate ID...
          </div>
        )}

        {/* Active Tab View */}
        <div className="transition-all">
          {activeTab === 'scan' && <ScanTab stripePaymentLink={STRIPE_PAYMENT_LINK} />}
          {activeTab === 'decoder' && <DecoderTab />}
          {activeTab === 'verify' && <VerifyTab initialCode={verifiedCertCode} />}
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-zinc-900 bg-zinc-950/60 py-5 px-4 text-center text-[11px] text-zinc-500 space-y-1.5">
        <div className="flex items-center justify-center gap-1.5 text-zinc-400 font-medium">
          <Lock className="w-3 h-3 text-emerald-500" />
          <span>SpotTheRep UK — Powered by Gemini Vision & Supabase</span>
        </div>
        <p>
          AI-assisted visual guidance only.{' '}
          <button
            type="button"
            onClick={() => setLegalOpen(true)}
            className="underline text-zinc-400 hover:text-white transition"
          >
            Read Terms & AI Disclaimer
          </button>
        </p>
      </footer>

      <LegalModal isOpen={legalOpen} onClose={() => setLegalOpen(false)} />
    </div>
  );
}

export default App;
