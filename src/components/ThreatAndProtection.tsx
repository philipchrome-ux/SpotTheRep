import { Skull, ImageOff, ShieldCheck, ShieldAlert, Landmark, CreditCard, BadgeCheck } from 'lucide-react';
import type { GeminiReport } from '@/lib/gemini';

type Threat = GeminiReport['counterfeitThreat'];
type Stock = GeminiReport['stolenOrStockPhotoRisk'];
type Prot = GeminiReport['buyerProtection'];

export function ThreatMeter({ threat }: { threat: Threat }) {
  const meta =
    threat.level === 'High'
      ? { cls: 'text-red-400', bar: 'bg-red-400', width: 90 }
      : threat.level === 'Medium'
        ? { cls: 'text-amber-400', bar: 'bg-amber-400', width: 55 }
        : { cls: 'text-emerald-400', bar: 'bg-emerald-400', width: 22 };

  return (
    <div className="ror-card p-5">
      <div className="flex items-center gap-2">
        <Skull size={15} className={meta.cls} />
        <p className="font-mono text-[10px] uppercase tracking-widest text-slate-500">
          Counterfeit Threat Meter
        </p>
        <span className={`ml-auto font-display text-xs font-bold uppercase ${meta.cls}`}>
          {threat.level}
        </span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-ink-800">
        <div className={`h-full rounded-full ${meta.bar} transition-all duration-[1200ms]`} style={{ width: `${meta.width}%` }} />
      </div>
      {threat.note && (
        <p className="mt-2.5 text-xs leading-relaxed text-slate-400">{threat.note}</p>
      )}
    </div>
  );
}

export function StockPhotoRiskCard({ stock }: { stock: Stock }) {
  const meta =
    stock.level === 'High'
      ? { cls: 'border-red-500/40 bg-red-500/15 text-red-300', label: 'Stolen / stock photo risk: High' }
      : stock.level === 'Medium'
        ? { cls: 'border-amber-500/40 bg-amber-500/15 text-amber-300', label: 'Stolen / stock photo risk: Medium' }
        : { cls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300', label: 'Stolen / stock photo check: Low' };

  return (
    <div>
      <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-display text-xs font-semibold ${meta.cls}`}>
        <ImageOff size={13} />
        {meta.label}
      </span>
      {stock.reason && <p className="mt-2 text-xs leading-relaxed text-slate-400">{stock.reason}</p>}
    </div>
  );
}

export function BuyerProtectionGuardrail({ prot }: { prot: Prot }) {
  const items = [
    { on: prot.ebayAuthenticityGuarantee, icon: BadgeCheck, label: 'eBay Authenticity Guarantee' },
    { on: prot.ebayMoneyBackGuarantee, icon: ShieldCheck, label: 'eBay Money Back Guarantee' },
    { on: prot.vintedVerification, icon: ShieldCheck, label: 'Vinted Verification' },
    { on: prot.cardSection75, icon: CreditCard, label: 'Section 75 (credit card £100+)' },
  ];

  return (
    <div className="ror-card p-5">
      <div className="flex items-center gap-2">
        <Landmark size={15} className="text-gold" />
        <p className="font-mono text-[10px] uppercase tracking-widest text-slate-500">
          Buyer Protection Guardrail
        </p>
      </div>
      <div className="mt-3 grid gap-1.5">
        {items.map(({ on, icon: Icon, label }) => (
          <div
            key={label}
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium ${
              on ? 'bg-emerald-500/10 text-emerald-300' : 'bg-ink-850 text-slate-500'
            }`}
          >
            {on ? <ShieldCheck size={13} className="shrink-0" /> : <ShieldAlert size={13} className="shrink-0" />}
            <span className="min-w-0 flex-1">{label}</span>
            <span className="shrink-0 font-mono text-[10px] uppercase">{on ? 'Applies' : 'N/A'}</span>
          </div>
        ))}
      </div>
      {prot.note && <p className="mt-2.5 text-xs leading-relaxed text-slate-400">{prot.note}</p>}
      <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
        Never pay by PayPal Friends & Family or bank transfer — you lose all protection.
      </p>
    </div>
  );
}
