import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  ScanLine,
  Hash,
  BadgeCheck,
  Sparkles,
  Lock,
  CheckCircle2,
  ArrowUpRight,
} from 'lucide-react';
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
    <div className="relative min-h-screen bg-[#060608] text-zinc-100 flex flex-col justify-between font-sans overflow-x-hidden selection:bg-rose-500/30">
      {/* Ambient Radial Studio Glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[650px] h-[360px] rounded-full bg-rose-600/15 blur-[120px]" />
        <div className="absolute top-1/3 -right-32 w-[320px] h-[320px] rounded-full bg-indigo-500/10 blur-[110px]" />
      </div>

      {/* Frosted Studio Header */}
      <header className="sticky top-0 z-30 bg-[#060608]/75 backdrop-blur-xl border-b border-white/[0.08] px-4 py-3.5">
        <div className="max-w-xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="relative w-9 h-9 rounded-xl bg-gradient-to-br from-rose-500 via-red-600 to-rose-800 flex items-center justify-center shadow-lg shadow-rose-600/30 ring-1 ring-white/20">
              <ShieldCheck className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-black tracking-tight text-white">
                  SpotThe<span className="text-rose-500">Rep</span>
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  UK Live
                </span>
              </div>
              <p className="text-[10px] text-zinc-500 font-medium tracking-wide">
                Forensic Luxury & Sneaker Verification
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setLegalOpen(true)}
            className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400 hover:text-white px-2.5 py-1.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.07] transition"
          >
            <span>Disclaimer</span>
            <ArrowUpRight className="w-3 h-3 opacity-70" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 w-full max-w-xl mx-auto px-4 py-6 space-y-6">
        {/* Hero Glass Card */}
        <div className="relative rounded-3xl bg-gradient-to-b from-white/[0.06] to-white/[0.02] border border-white/10 border-t-white/20 p-5 sm:p-6 shadow-2xl backdrop-blur-xl overflow-hidden">
          <div className="flex flex-col items-center text-center space-y-2.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/25 text-rose-300 text-[11px] font-semibold tracking-wide">
              <Sparkles className="w-3.5 h-3.5 text-rose-400" />
              <span>AI Visual Forensics • Sneakers, Bags & Watches</span>
            </div>

            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white leading-snug">
              Authenticate Before You Buy or Sell
            </h1>

            <p className="text-xs sm:text-sm text-zinc-400 max-w-md leading-relaxed">
              Screen Vinted, Depop & eBay listings in seconds—or mint a permanent{' '}
              <span className="text-white font-semibold">STR-XXXXX Certificate</span> for £1.99.
            </p>

            {/* Trust Micro-Pills */}
            <div className="pt-1 flex flex-wrap items-center justify-center gap-2 text-[11px] text-zinc-400">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/40 border border-white/[0.07]">
                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                Free Instant Check
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/40 border border-white/[0.07]">
                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                Up to 6 Macro Angles
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/40 border border-white/[0.07]">
                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                Public Buyer Proof
              </span>
            </div>
          </div>
        </div>

        {/* Segmented Floating Navigation */}
        <nav className="grid grid-cols-3 gap-1.5 bg-white/[0.03] backdrop-blur-xl p-1.5 rounded-2xl border border-white/10 shadow-xl">
          {[
            { id: 'scan', label: 'AI Scanner', Icon: ScanLine },
            { id: 'decoder', label: 'Code Decoder', Icon: Hash },
            { id: 'verify', label: 'Verify ID', Icon: BadgeCheck },
          ].map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id as 'scan' | 'decoder' | 'verify')}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-all duration-200 ${
                  active
                    ? 'bg-gradient-to-b from-rose-500 to-red-600 text-white shadow-lg shadow-rose-600/30 ring-1 ring-white/25'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-white' : 'text-zinc-500'}`} />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Payment Confirmation Toast */}
        {issuingCert && (
          <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-xs text-emerald-300 text-center font-semibold shadow-lg shadow-emerald-950/50 animate-pulse">
            Payment confirmed! Minting your SpotTheRep Certificate ID...
          </div>
        )}

        {/* Active View */}
        <div>
          {activeTab === 'scan' && <ScanTab stripePaymentLink={STRIPE_PAYMENT_LINK} />}
          {activeTab === 'decoder' && <DecoderTab />}
          {activeTab === 'verify' && <VerifyTab initialCode={verifiedCertCode} />}
        </div>
      </main>

      {/* Studio Footer */}
      <footer className="relative z-10 border-t border-white/[0.07] bg-black/50 backdrop-blur-md py-6 px-4 text-center text-[11px] text-zinc-500 space-y-1.5">
        <div className="flex items-center justify-center gap-1.5 text-zinc-400 font-semibold">
          <Lock className="w-3 h-3 text-emerald-400" />
          <span>SpotTheRep UK • Protected Forensic Registry</span>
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
