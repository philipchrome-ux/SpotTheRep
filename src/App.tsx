import React, { useState, useEffect } from 'react';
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
    const paymentSuccess = params.get('payment') === 'success';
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
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col justify-between font-sans">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-zinc-950/90 backdrop-blur border-b border-zinc-800/80 px-4 py-3.5">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xl font-black tracking-tight text-white">
              SpotThe<span className="text-red-500">Rep</span>
            </span>
            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-400">
              UK Beta
            </span>
          </div>

          <button
            type="button"
            onClick={() => setLegalOpen(true)}
            className="text-xs text-zinc-400 hover:text-white underline"
          >
            Terms & AI Disclaimer
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-lg mx-auto px-4 py-5 space-y-4">
        {/* Navigation Tabs */}
        <nav className="grid grid-cols-3 gap-1.5 bg-zinc-900 p-1.5 rounded-2xl border border-zinc-800">
          <button
            type="button"
            onClick={() => setActiveTab('scan')}
            className={`py-2.5 rounded-xl text-xs font-bold transition ${
              activeTab === 'scan'
                ? 'bg-red-500 text-white shadow'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            AI Scan
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('decoder')}
            className={`py-2.5 rounded-xl text-xs font-bold transition ${
              activeTab === 'decoder'
                ? 'bg-red-500 text-white shadow'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Code Decoder
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('verify')}
            className={`py-2.5 rounded-xl text-xs font-bold transition ${
              activeTab === 'verify'
                ? 'bg-red-500 text-white shadow'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Verify ID
          </button>
        </nav>

        {issuingCert && (
          <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-xs text-emerald-300 text-center font-semibold">
            Payment confirmed! Generating your SpotTheRep Certificate ID...
          </div>
        )}

        {activeTab === 'scan' && <ScanTab stripePaymentLink={STRIPE_PAYMENT_LINK} />}
        {activeTab === 'decoder' && <DecoderTab />}
        {activeTab === 'verify' && <VerifyTab initialCode={verifiedCertCode} />}
      </main>

      {/* Footer */}
      <footer className="border-t border-zinc-900 py-4 px-4 text-center text-[11px] text-zinc-500 space-y-1">
        <p>
          <strong className="text-zinc-300">SpotTheRep</strong> — Instant Screening for Vinted, Depop & eBay
        </p>
        <p>
          AI-assisted visual guidance only.{' '}
          <button
            type="button"
            onClick={() => setLegalOpen(true)}
            className="underline text-zinc-400 hover:text-white"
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
