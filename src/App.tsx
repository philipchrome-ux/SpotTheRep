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
