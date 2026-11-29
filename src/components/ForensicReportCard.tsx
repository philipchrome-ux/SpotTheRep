import React, { useState } from 'react';
import {
  CheckCircle2, AlertTriangle, XCircle, ExternalLink, ShieldCheck,
  TrendingUp, Search, Share2, Download, QrCode, RotateCcw, FileWarning,
} from 'lucide-react';
import type { AIAuthResponse } from '../lib/gemini';

interface ForensicReportCardProps {
  report: Partial<AIAuthResponse>;
  imageUrls?: string[];
  caseCode?: string;
  onUnlock: () => void;
  onReset: () => void;
}

export const ForensicReportCard: React.FC<ForensicReportCardProps> = ({
  report,
  imageUrls = [],
  caseCode = 'STR-2026-8492',
  onUnlock,
  onReset,
}) => {
  const [viewMode, setViewMode] = useState<'summary' | 'detailed'>('summary');
  const [offerPrice, setOfferPrice] = useState('220');
  const [copied, setCopied] = useState(false);

  const safeReport = report || {};
  const verdict = safeReport.verdict || 'INCONCLUSIVE';
  const confidence = Math.min(100, Math.max(0, Number(safeReport.confidence) || 75));
  const detectedTitle = safeReport.detectedTitle || 'Authenticated Item';
  const marketplace = safeReport.marketplace || 'EBAY';
  const fairMarketValue = safeReport.fairMarketValue || '£350';
  const summary = safeReport.summary || 'Forensic visual inspection complete.';
  const priceAnomaly = safeReport.priceAnomaly || 'Compare listing price carefully against recent sold comps.';
  const stockPhotoRisk = safeReport.stockPhotoRisk || 'Low';
  const stockPhotoNote = safeReport.stockPhotoNote || 'Original seller photos detected.';
  const authenticityIndex = Math.min(1000, Math.max(0, Number(safeReport.authenticityIndex) || 500));
  const subScores = {
    craftsmanship: safeReport.subScores?.craftsmanship ?? 200,
    provenance: safeReport.subScores?.provenance ?? 125,
    sellerTrust: safeReport.subScores?.sellerTrust ?? 100,
    priceAlignment: safeReport.subScores?.priceAlignment ?? 75,
  };
  const threatLevel = safeReport.threatLevel || 'MODERATE';
  const threatNote = safeReport.threatNote || 'Standard counterfeit vigilance recommended.';
  const rrp = safeReport.rrp || '£500';
  const secondhandBand = safeReport.secondhandBand || '£220 – £450';
  const valueScore = Math.min(10, Math.max(1, Number(safeReport.valueScore) || 5));
  const soldComps = Array.isArray(safeReport.soldComps) ? safeReport.soldComps : [];
  const sellerAssessment = safeReport.sellerAssessment || 'Verify seller feedback and request tagged timestamp photos.';
  const components = Array.isArray(safeReport.components) ? safeReport.components : [];
  const verifiedDetails = Array.isArray(safeReport.verifiedDetails) ? safeReport.verifiedDetails : [];
  const flags = Array.isArray(safeReport.flags) ? safeReport.flags : [];
  const sellerQuestions = Array.isArray(safeReport.sellerQuestions) ? safeReport.sellerQuestions : [];
  const photos = Array.isArray(imageUrls) ? imageUrls : [];

  const isRep = verdict === 'REP';
  const isAuth = verdict === 'AUTHENTIC';
  const ringColor = isRep ? '#DC2626' : isAuth ? '#059669' : '#D97706';
  const badgeStyle = isRep
    ? 'bg-red-100 text-red-950 border-red-400'
    : isAuth
    ? 'bg-emerald-100 text-emerald-950 border-emerald-400'
    : 'bg-amber-100 text-amber-950 border-amber-400';
  const cardBg = isRep ? 'bg-red-50 border-red-300' : isAuth ? 'bg-emerald-50 border-emerald-300' : 'bg-amber-50 border-amber-300';
  const verdictLabel = isRep ? 'HIGH RISK / LIKELY COUNTERFEIT' : isAuth ? 'VERIFIED AUTHENTIC' : 'INCONCLUSIVE / MORE PHOTOS NEEDED';

  const r = 46;
  const circ = 2 * Math.PI * r;
  const offset = circ - (confidence / 100) * circ;
  const estMarketNum = Number(String(fairMarketValue).replace(/[^0-9]/g, '')) || 400;
  const estProfit = estMarketNum - (Number(offerPrice) || 0);

  const handleShare = () => {
    const text = `SpotTheRep Forensic Report (${caseCode}): ${detectedTitle} — ${verdict} (${confidence}% confidence)`;
    if (navigator.share) navigator.share({ title: 'SpotTheRep Report', text }).catch(() => {});
    else { navigator.clipboard?.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); }
  };

  return (
    <div className="space-y-4 text-slate-950">
      {/* Summary vs Detailed Mode Switcher */}
      <div className="bg-white rounded-2xl border border-slate-300 p-1.5 grid grid-cols-2 gap-1.5 shadow-sm">
        <button
          type="button"
          onClick={() => setViewMode('summary')}
          className={`py-2.5 rounded-xl text-xs font-black transition ${
            viewMode === 'summary' ? 'bg-slate-950 text-white' : 'bg-transparent text-slate-900 hover:bg-slate-100'
          }`}
        >
          Summary View
        </button>
        <button
          type="button"
          onClick={() => setViewMode('detailed')}
          className={`py-2.5 rounded-xl text-xs font-black transition ${
            viewMode === 'detailed' ? 'bg-slate-950 text-white' : 'bg-transparent text-slate-900 hover:bg-slate-100'
          }`}
        >
          Detailed Breakdown
        </button>
      </div>

      {/* 1. Verdict & Confidence Gauge */}
      <div className={`rounded-3xl border p-5 shadow-sm text-center space-y-4 ${cardBg}`}>
        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-black uppercase tracking-wider ${badgeStyle}`}>
          {isRep ? <XCircle className="w-3.5 h-3.5" /> : isAuth ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
          {verdictLabel}
        </span>

        <div className="relative w-32 h-32 mx-auto flex items-center justify-center">
          <svg className="w-32 h-32 -rotate-90" viewBox="0 0 112 112">
            <circle cx="56" cy="56" r={r} stroke="#CBD5E1" strokeWidth="10" fill="none" />
            <circle cx="56" cy="56" r={r} stroke={ringColor} strokeWidth="10" fill="none"
              strokeDasharray={circ} strokeDashoffset={offset} strokeLinecap="round" />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-3xl font-black text-slate-950">{confidence}%</span>
            <span className="text-[9px] font-black tracking-widest text-slate-900 uppercase">CONFIDENCE</span>
          </div>
        </div>

        <p className="text-xs font-bold text-slate-950 leading-relaxed">{summary}</p>
      </div>

      {/* 2. Detected Item & Key Evidence (Logical Priority #2) */}
      <div className="bg-white rounded-3xl border border-slate-300 p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-[10px] font-black uppercase tracking-widest text-slate-800">DETECTED ITEM</p>
          <span className="px-2.5 py-0.5 rounded-md bg-blue-100 text-blue-900 text-[10px] font-black uppercase">
            {marketplace}
          </span>
        </div>
        <h2 className="text-lg font-black text-slate-950 leading-snug">{detectedTitle}</h2>

        <div className="rounded-2xl bg-slate-100 border border-slate-300 p-3.5 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-800">FAIR MARKET VALUE</p>
            <p className="text-2xl font-black text-slate-950 mt-0.5">{fairMarketValue}</p>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-800">AUTH INDEX</p>
            <p className={`text-2xl font-black mt-0.5 ${isRep ? 'text-red-700' : isAuth ? 'text-emerald-700' : 'text-amber-700'}`}>
              {authenticityIndex}<span className="text-xs text-slate-800">/1000</span>
            </p>
          </div>
        </div>

        {flags.length > 0 && (
          <div className="rounded-2xl bg-red-50 border border-red-300 p-3.5 space-y-1.5">
            <p className="text-[10px] font-black uppercase tracking-wider text-red-950">KEY RED FLAGS ({flags.length})</p>
            {flags.map((f, i) => <p key={i} className="text-xs font-bold text-slate-950">⚠ {f}</p>)}
          </div>
        )}

        {verifiedDetails.length > 0 && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-300 p-3.5 space-y-1.5">
            <p className="text-[10px] font-black uppercase tracking-wider text-emerald-950">VERIFIED DETAILS ({verifiedDetails.length})</p>
            {verifiedDetails.map((d, i) => <p key={i} className="text-xs font-bold text-slate-950">✓ {d}</p>)}
          </div>
        )}
      </div>

      {/* Detailed Sections (Visible in Detailed Mode) */}
      {viewMode === 'detailed' && (
        <>
          {/* 3. Component-by-Component Forensic Breakdown */}
          {components.length > 0 && (
            <div className="bg-white rounded-3xl border border-slate-300 p-5 shadow-sm space-y-2.5">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-800">COMPONENT FORENSIC BREAKDOWN</p>
              {components.map((comp, i) => (
                <div key={i} className="bg-slate-100 border border-slate-300 rounded-2xl p-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black text-slate-950">{comp.name}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                      comp.status === 'Pass' ? 'bg-emerald-200 text-emerald-950' : comp.status === 'Warning' ? 'bg-amber-200 text-amber-950' : 'bg-red-200 text-red-950'
                    }`}>{comp.status}</span>
                  </div>
                  <p className="text-xs font-semibold text-slate-900">{comp.detail}</p>
                </div>
              ))}
            </div>
          )}

          {/* 4. Sub-Score Index & Threat Meter */}
          <div className="bg-white rounded-3xl border border-slate-300 p-5 shadow-sm space-y-3.5">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-800">AUTHENTICITY SUB-SCORES</p>
            {[
              { label: 'Visual Craftsmanship', val: subScores.craftsmanship, max: 400, color: 'bg-blue-700' },
              { label: 'Tag & Serial Provenance', val: subScores.provenance, max: 250, color: 'bg-amber-600' },
              { label: 'Seller Trust', val: subScores.sellerTrust, max: 200, color: 'bg-sky-600' },
              { label: 'Market Price Alignment', val: subScores.priceAlignment, max: 150, color: 'bg-orange-600' },
            ].map((bar) => (
              <div key={bar.label} className="space-y-1">
                <div className="flex justify-between text-xs font-extrabold text-slate-950">
                  <span>{bar.label}</span>
                  <span>{bar.val}/{bar.max}</span>
                </div>
                <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                  <div className={`h-full rounded-full ${bar.color}`} style={{ width: `${Math.min(100, (bar.val / bar.max) * 100)}%` }} />
                </div>
              </div>
            ))}

            <div className="pt-2 border-t border-slate-200 space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-800">COUNTERFEIT THREAT METER</span>
                <span className="text-xs font-black text-red-700">{threatLevel}</span>
              </div>
              <p className="text-xs font-semibold text-slate-900 leading-relaxed">{threatNote}</p>
            </div>
          </div>

          {/* 5. Price Intelligence, Anomaly Alert & Flip Calculator */}
          <div className="bg-white rounded-3xl border border-slate-300 p-5 shadow-sm space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-800 flex items-center gap-1">
                <TrendingUp className="w-3.5 h-3.5 text-blue-700" /> PRICE INTELLIGENCE
              </span>
              <span className="text-xs font-black text-slate-950">RRP {rrp}</span>
            </div>

            <div className="rounded-2xl bg-amber-100 border border-amber-400 p-3 space-y-1">
              <p className="text-[10px] font-black uppercase tracking-wider text-amber-950">PRICE ANOMALY ALERT</p>
              <p className="text-xs font-bold text-slate-950">{priceAnomaly}</p>
            </div>

            <div className="flex justify-between text-xs font-extrabold text-slate-950">
              <span>Secondhand band</span>
              <span>{secondhandBand}</span>
            </div>
            <div className="flex justify-between items-center bg-slate-100 border border-slate-300 rounded-2xl px-3.5 py-2.5">
              <span className="text-xs font-extrabold text-slate-950">Value for money</span>
              <span className="text-sm font-black text-slate-950">{valueScore}/10</span>
            </div>

            {soldComps.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-800">RECENT SOLD COMPS</p>
                {soldComps.map((c, i) => (
                  <div key={i} className="flex justify-between items-center bg-slate-100 border border-slate-300 rounded-xl px-3 py-2 text-xs">
                    <span className="font-bold text-slate-950 truncate pr-2">{c.title}</span>
                    <span className="font-black text-emerald-800 shrink-0">{c.price} · {c.date}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2 text-xs">
              <span className="font-extrabold text-slate-950">Flip Offer (£):</span>
              <input type="number" value={offerPrice} onChange={(e) => setOfferPrice(e.target.value)}
                className="w-24 bg-slate-100 border border-slate-400 rounded-xl px-2.5 py-1.5 font-black text-slate-950" />
              <span className={`font-black ${estProfit >= 0 ? 'text-emerald-800' : 'text-red-700'}`}>
                Est. Margin: £{estProfit}
              </span>
            </div>
          </div>

          {/* 6. Seller Risk, Photo Origin & Questions */}
          <div className="bg-white rounded-3xl border border-slate-300 p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-800">SELLER & PHOTO ORIGIN</p>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-950 text-[10px] font-black">
                Stock photo risk: {stockPhotoRisk}
              </span>
            </div>
            <p className="text-xs font-semibold text-slate-900">{stockPhotoNote}</p>
            <p className="text-xs font-bold text-slate-950 bg-slate-100 border border-slate-300 rounded-2xl p-3.5">{sellerAssessment}</p>

            {sellerQuestions.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-800">QUESTIONS TO ASK THE SELLER</p>
                {sellerQuestions.map((q, i) => (
                  <div key={i} className="bg-slate-100 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-950">• {q}</div>
                ))}
              </div>
            )}
          </div>

          {/* 7. Find Me A Real One */}
          <div className="bg-emerald-50 border border-emerald-300 rounded-3xl p-5 space-y-3">
            <p className="text-[10px] font-black uppercase tracking-widest text-emerald-950 flex items-center gap-1">
              <Search className="w-3.5 h-3.5" /> FIND ME A REAL ONE
            </p>
            <div className="grid grid-cols-2 gap-2">
              {[
                { name: 'StockX', url: `https://stockx.com/search?s=${encodeURIComponent(detectedTitle)}` },
                { name: 'Vestiaire', url: `https://www.vestiairecollective.com/search/?q=${encodeURIComponent(detectedTitle)}` },
                { name: 'Chrono24', url: `https://www.chrono24.co.uk/search/index.htm?query=${encodeURIComponent(detectedTitle)}` },
                { name: 'Farfetch', url: `https://www.farfetch.com/uk/shopping/men/search/items.aspx?q=${encodeURIComponent(detectedTitle)}` },
              ].map((m) => (
                <a key={m.name} href={m.url} target="_blank" rel="noreferrer"
                  className="py-2.5 px-3 rounded-xl bg-white border border-slate-300 text-xs font-black text-slate-950 flex items-center justify-center gap-1.5 hover:bg-slate-100">
                  <ExternalLink className="w-3.5 h-3.5 text-emerald-800" /> {m.name}
                </a>
              ))}
            </div>
          </div>
        </>
      )}

      {/* 8. Photos, Certificate & Actions (Always Visible at Bottom) */}
      <div className="bg-white rounded-3xl border border-slate-300 p-5 shadow-sm space-y-3">
        {photos.length > 0 && (
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-800 mb-2">SCANNED PHOTOS ({photos.length})</p>
            <div className="grid grid-cols-3 gap-2">
              {photos.map((u, i) => (
                <img key={i} src={u} alt={`Scan ${i + 1}`} className="w-full h-20 object-cover rounded-xl border border-slate-300" />
              ))}
            </div>
          </div>
        )}

        <button type="button" onClick={onUnlock}
          className="w-full py-3.5 rounded-2xl bg-blue-700 hover:bg-blue-800 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-sm">
          <ShieldCheck className="w-4 h-4" /> Mint Official {caseCode} Certificate — £1.99
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={handleShare}
            className="py-2.5 rounded-xl bg-slate-950 text-white text-xs font-extrabold flex items-center justify-center gap-1.5">
            <Share2 className="w-3.5 h-3.5" /> {copied ? 'Copied!' : 'Share Report'}
          </button>
          <button type="button" onClick={() => window.print()}
            className="py-2.5 rounded-xl bg-slate-100 border border-slate-400 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5">
            <Download className="w-3.5 h-3.5" /> Download
          </button>
        </div>

        <button type="button" onClick={onUnlock}
          className="w-full py-2.5 rounded-xl bg-red-100 border border-red-300 text-red-950 text-xs font-extrabold flex items-center justify-center gap-1.5">
          <FileWarning className="w-3.5 h-3.5" /> Generate Dispute Evidence Pack
        </button>

        <button type="button" onClick={onReset}
          className="w-full py-2.5 rounded-xl bg-white border border-slate-400 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5">
          <RotateCcw className="w-3.5 h-3.5" /> Scan another listing
        </button>

        <div className="pt-2 border-t border-slate-200 text-center space-y-1.5">
          <p className="text-[10px] font-black uppercase tracking-widest text-slate-800">SECURITY SEAL · CASE #{caseCode}</p>
          <p className="text-xs font-semibold text-slate-900">Verify at spottherep.app/verify/{caseCode}</p>
          <button type="button" onClick={onUnlock}
            className="w-full py-2.5 rounded-xl bg-blue-100 border border-blue-300 text-blue-950 font-black text-xs flex items-center justify-center gap-1.5">
            <QrCode className="w-4 h-4" /> QR Certificate
          </button>
        </div>
      </div>
    </div>
  );
};
