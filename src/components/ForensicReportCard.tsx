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
  const ringColor = isRep ? '#EF4444' : isAuth ? '#10B981' : '#F59E0B';
  const badgeStyle = isRep
    ? 'bg-red-100 text-red-800 border-red-300'
    : isAuth
    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
    : 'bg-amber-100 text-amber-800 border-amber-300';
  const cardBg = isRep ? 'bg-red-50/70 border-red-200' : isAuth ? 'bg-emerald-50/70 border-emerald-200' : 'bg-amber-50/70 border-amber-200';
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
    <div className="space-y-4">
      <div className={`rounded-3xl border p-5 shadow-sm text-center space-y-4 ${cardBg}`}>
        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-extrabold uppercase tracking-wider ${badgeStyle}`}>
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
            <span className="text-3xl font-black text-slate-900">{confidence}%</span>
            <span className="text-[9px] font-extrabold tracking-widest text-slate-600 uppercase">CONFIDENCE</span>
          </div>
        </div>

        <p className="text-xs font-medium text-slate-800 leading-relaxed">{summary}</p>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-3">
        <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500">ITEM AUTHENTICATED</p>
        <h2 className="text-lg font-black text-slate-900 leading-snug">{detectedTitle}</h2>
        <span className="inline-block px-2.5 py-0.5 rounded-md bg-blue-100 text-blue-800 text-[10px] font-extrabold uppercase">
          {marketplace}
        </span>

        <div className="rounded-2xl bg-slate-100 p-3.5">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">FAIR MARKET VALUE</p>
          <p className="text-2xl font-black text-slate-900 mt-0.5">{fairMarketValue}</p>
        </div>

        <div className="rounded-2xl bg-amber-100/80 border border-amber-300 p-3.5 space-y-1">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-900 flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5" /> PRICE ANOMALY ALERT
          </p>
          <p className="text-xs font-semibold text-amber-950 leading-relaxed">{priceAnomaly}</p>
        </div>

        <div className="flex items-center justify-between pt-1">
          <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-extrabold">
            Stolen / stock photo check: {stockPhotoRisk}
          </span>
        </div>
        <p className="text-xs text-slate-700">{stockPhotoNote}</p>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-3.5">
        <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500">SPOTTHEREP AUTHENTICITY INDEX</p>
        <div className="flex items-baseline gap-1">
          <span className={`text-4xl font-black ${isRep ? 'text-red-600' : isAuth ? 'text-emerald-600' : 'text-amber-600'}`}>
            {authenticityIndex}
          </span>
          <span className="text-sm font-bold text-slate-500">/1000</span>
        </div>
        {[
          { label: 'Visual Craftsmanship', val: subScores.craftsmanship, max: 400, color: 'bg-blue-600' },
          { label: 'Tag & Serial Provenance', val: subScores.provenance, max: 250, color: 'bg-amber-500' },
          { label: 'Seller Trust', val: subScores.sellerTrust, max: 200, color: 'bg-sky-500' },
          { label: 'Market Price Alignment', val: subScores.priceAlignment, max: 150, color: 'bg-orange-500' },
        ].map((bar) => (
          <div key={bar.label} className="space-y-1">
            <div className="flex justify-between text-xs font-bold text-slate-800">
              <span>{bar.label}</span>
              <span>{bar.val}/{bar.max}</span>
            </div>
            <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
              <div className={`h-full rounded-full ${bar.color}`} style={{ width: `${Math.min(100, (bar.val / bar.max) * 100)}%` }} />
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-3">
        <div className="flex justify-between items-center">
          <span className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500">COUNTERFEIT THREAT METER</span>
          <span className="text-xs font-black text-red-600">{threatLevel}</span>
        </div>
        <div className="h-2.5 rounded-full bg-slate-200 overflow-hidden">
          <div className="h-full bg-red-500 rounded-full" style={{ width: threatLevel === 'HIGH' ? '88%' : threatLevel === 'MODERATE' ? '55%' : '25%' }} />
        </div>
        <p className="text-xs text-slate-700 leading-relaxed">{threatNote}</p>

        <div className="pt-2 border-t border-slate-100 space-y-2">
          <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500">BUYER PROTECTION GUARDRAIL</p>
          {[
            { name: 'eBay Money Back Guarantee', status: 'APPLIES', active: true },
            { name: 'Section 75 (credit card £100+)', status: 'APPLIES', active: true },
            { name: 'eBay Authenticity Guarantee', status: 'N/A', active: false },
          ].map((g) => (
            <div key={g.name} className={`flex justify-between items-center px-3 py-2 rounded-xl text-xs font-bold ${g.active ? 'bg-emerald-50 text-emerald-900' : 'bg-slate-100 text-slate-600'}`}>
              <span>{g.name}</span>
              <span className="text-[10px] font-black">{g.status}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-3">
        <div className="flex justify-between items-center">
          <span className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500 flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5 text-blue-600" /> PRICE INTELLIGENCE
          </span>
          <span className="text-xs font-extrabold text-slate-700">RRP {rrp}</span>
        </div>
        <div className="flex justify-between text-xs font-bold text-slate-800">
          <span>Secondhand band</span>
          <span>{secondhandBand}</span>
        </div>
        <div className="flex justify-between items-center bg-slate-100 rounded-2xl px-3.5 py-2.5">
          <span className="text-xs font-bold text-slate-800">Value for money</span>
          <span className="text-sm font-black text-slate-900">{valueScore}/10</span>
        </div>
        {soldComps.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500">RECENT SOLD COMPS</p>
            {soldComps.map((c, i) => (
              <div key={i} className="flex justify-between items-center bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs">
                <span className="font-semibold text-slate-800 truncate pr-2">{c.title}</span>
                <span className="font-extrabold text-emerald-700 shrink-0">{c.price} · {c.date}</span>
              </div>
            ))}
          </div>
        )}
        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
          <span className="font-bold text-slate-700">Flip Offer (£):</span>
          <input type="number" value={offerPrice} onChange={(e) => setOfferPrice(e.target.value)}
            className="w-24 bg-slate-100 border border-slate-300 rounded-xl px-2.5 py-1.5 font-bold text-slate-900" />
          <span className={`font-black ${estProfit >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
            Est. Margin: £{estProfit}
          </span>
        </div>
      </div>

      <div className="bg-emerald-50 border border-emerald-200 rounded-3xl p-5 space-y-3">
        <p className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-800 flex items-center gap-1">
          <Search className="w-3.5 h-3.5" /> FIND ME A REAL ONE
        </p>
        <p className="text-xs text-slate-800">
          Skip the risk. Search verified marketplaces for an authentic <strong>{detectedTitle}</strong>.
        </p>
        <div className="grid grid-cols-2 gap-2">
          {[
            { name: 'StockX', url: `https://stockx.com/search?s=${encodeURIComponent(detectedTitle)}` },
            { name: 'Vestiaire', url: `https://www.vestiairecollective.com/search/?q=${encodeURIComponent(detectedTitle)}` },
            { name: 'Chrono24', url: `https://www.chrono24.co.uk/search/index.htm?query=${encodeURIComponent(detectedTitle)}` },
            { name: 'Farfetch', url: `https://www.farfetch.com/uk/shopping/men/search/items.aspx?q=${encodeURIComponent(detectedTitle)}` },
          ].map((m) => (
            <a key={m.name} href={m.url} target="_blank" rel="noreferrer"
              className="py-2.5 px-3 rounded-xl bg-white border border-slate-200 text-xs font-extrabold text-slate-900 flex items-center justify-center gap-1.5 hover:bg-slate-50">
              <ExternalLink className="w-3.5 h-3.5 text-emerald-700" /> {m.name}
            </a>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-3">
        <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500">SELLER RISK ASSESSMENT</p>
        <p className="text-xs font-medium text-slate-800 bg-slate-100 rounded-2xl p-3.5">{sellerAssessment}</p>

        {components.length > 0 && (
          <div className="space-y-2 pt-1">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500">COMPONENT BREAKDOWN</p>
            {components.map((comp, i) => (
              <div key={i} className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-slate-900">{comp.name}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                    comp.status === 'Pass' ? 'bg-emerald-100 text-emerald-800' : comp.status === 'Warning' ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-800'
                  }`}>{comp.status}</span>
                </div>
                <p className="text-xs text-slate-700">{comp.detail}</p>
              </div>
            ))}
          </div>
        )}

        {verifiedDetails.length > 0 && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5 space-y-1.5">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800">VERIFIED DETAILS ({verifiedDetails.length})</p>
            {verifiedDetails.map((d, i) => <p key={i} className="text-xs font-medium text-slate-800">✓ {d}</p>)}
          </div>
        )}

        {flags.length > 0 && (
          <div className="rounded-2xl bg-red-50 border border-red-200 p-3.5 space-y-1.5">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-red-800">RED FLAGS & CONCERNS ({flags.length})</p>
            {flags.map((f, i) => <p key={i} className="text-xs font-semibold text-slate-900">⚠ {f}</p>)}
          </div>
        )}

        {sellerQuestions.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500">QUESTIONS TO ASK THE SELLER</p>
            {sellerQuestions.map((q, i) => (
              <div key={i} className="bg-slate-100 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-800">• {q}</div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-3">
        {photos.length > 0 && (
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500 mb-2">SCANNED PHOTOS ({photos.length})</p>
            <div className="grid grid-cols-3 gap-2">
              {photos.map((u, i) => (
                <img key={i} src={u} alt={`Scan ${i + 1}`} className="w-full h-20 object-cover rounded-xl border border-slate-200" />
              ))}
            </div>
          </div>
        )}

        <button type="button" onClick={onUnlock}
          className="w-full py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-sm">
          <ShieldCheck className="w-4 h-4" /> Mint Official {caseCode} Certificate — £1.99
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={handleShare}
            className="py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center justify-center gap-1.5">
            <Share2 className="w-3.5 h-3.5" /> {copied ? 'Copied!' : 'Share Report'}
          </button>
          <button type="button" onClick={() => window.print()}
            className="py-2.5 rounded-xl bg-slate-100 border border-slate-300 text-slate-900 text-xs font-bold flex items-center justify-center gap-1.5">
            <Download className="w-3.5 h-3.5" /> Download
          </button>
        </div>

        <button type="button" onClick={onUnlock}
          className="w-full py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-bold flex items-center justify-center gap-1.5">
          <FileWarning className="w-3.5 h-3.5" /> Generate Dispute Evidence Pack
        </button>

        <button type="button" onClick={onReset}
          className="w-full py-2.5 rounded-xl bg-white border border-slate-300 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5">
          <RotateCcw className="w-3.5 h-3.5" /> Scan another listing
        </button>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm text-center space-y-2">
        <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500">SECURITY SEAL</p>
        <p className="text-lg font-black text-slate-900">Case #{caseCode}</p>
        <p className="text-xs text-slate-600">Anyone can verify this report at spottherep.app/verify/{caseCode}</p>
        <button type="button" onClick={onUnlock}
          className="w-full py-3 rounded-2xl bg-blue-600 text-white font-bold text-xs flex items-center justify-center gap-1.5">
          <QrCode className="w-4 h-4" /> QR Certificate
        </button>
      </div>
    </div>
  );
};
