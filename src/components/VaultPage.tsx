import { useEffect, useMemo, useState } from 'react';
import { BookmarkCheck, Eye, Landmark, FileBadge, QrCode, ScrollText } from 'lucide-react';
import SavedChecks from '@/components/SavedChecks';
import Watchlist from '@/components/Watchlist';
import CertificatesTab from '@/components/CertificatesTab';
import { listPassports, type ItemPassport } from '@/lib/passports';

interface Props {
  apiKey: string | null;
  savedVersion: number;
  onSavedChanged: () => void;
  onScanItem: (itemId: string, platform: string, marketplace: 'EBAY_GB' | 'EBAY_US') => void;
}

const HMRC_ALLOWANCE_PENCE = 100000;

export default function VaultPage({
  apiKey,
  savedVersion,
  onSavedChanged,
  onScanItem,
}: Props) {
  const [tab, setTab] = useState<'saved' | 'watchlist' | 'passports' | 'certificates'>('certificates');
  const [passports, setPassports] = useState<ItemPassport[]>([]);
  const [taxYearEarningsPence, setTaxYearEarningsPence] = useState(0);

  useEffect(() => {
    if (tab === 'passports') {
      listPassports().then(setPassports).catch(() => setPassports([]));
    }
  }, [tab, savedVersion]);

  const allowanceRemaining = Math.max(0, HMRC_ALLOWANCE_PENCE - taxYearEarningsPence);
  const allowanceUsedPct = Math.min(100, Math.round((taxYearEarningsPence / HMRC_ALLOWANCE_PENCE) * 100));

  const sectionClass = 'ror-card p-6';

  const savings = useMemo(() => [
    { label: 'Certificates', icon: ScrollText, key: 'certificates' as const, count: null },
    { label: 'Saved Checks', icon: BookmarkCheck, key: 'saved' as const, count: null },
    { label: 'Watchlist', icon: Eye, key: 'watchlist' as const, count: null },
    { label: 'Passports', icon: FileBadge, key: 'passports' as const, count: passports.length },
  ], [passports.length]);

  return (
    <div className="animate-fade-up space-y-4">
      {/* HMRC £1,000 Trading Allowance tracker */}
      <div className={sectionClass}>
        <div className="flex items-center gap-2">
          <Landmark size={16} className="text-gold" />
          <p className="font-mono text-[10px] uppercase tracking-widest text-slate-500">
            UK HMRC £1,000 Trading Allowance
          </p>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <span className="font-display text-2xl font-bold text-slate-50">
            £{(allowanceRemaining / 100).toFixed(2)}
          </span>
          <span className="font-mono text-xs text-slate-500">allowance left</span>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-ink-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-gold to-amber-400 transition-all duration-700"
            style={{ width: `${allowanceUsedPct}%` }}
          />
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
          First £1,000 of resale income is tax-free each tax year. Log your sales below to stay on
          the right side of HMRC. (Demo tracker — record profits in Seller Studio.)
        </p>
        <div className="mt-3 flex gap-2">
          <button
            onClick={() => setTaxYearEarningsPence((p) => Math.min(HMRC_ALLOWANCE_PENCE, p + 25000))}
            className="flex-1 rounded-lg border border-ink-700 py-2 font-mono text-[10px] uppercase tracking-widest text-slate-300 hover:border-gold hover:text-gold"
          >
            Log £250 profit
          </button>
          <button
            onClick={() => setTaxYearEarningsPence(0)}
            className="flex-1 rounded-lg border border-ink-700 py-2 font-mono text-[10px] uppercase tracking-widest text-slate-300 hover:border-gold hover:text-gold"
          >
            Reset year
          </button>
        </div>
      </div>

      {/* Vault sub-tabs */}
      <div className="grid grid-cols-4 gap-1.5 rounded-2xl border border-ink-700 bg-ink-900 p-1.5">
        {savings.map(({ label, icon: Icon, key, count }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`flex flex-col items-center gap-1 rounded-xl px-2 py-2.5 font-display text-[11px] font-semibold transition ${
              tab === key ? 'bg-brand text-ink-950' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Icon size={15} />
            {label}
            {count != null && <span className="font-mono text-[9px] opacity-70">{count}</span>}
          </button>
        ))}
      </div>

      {tab === 'certificates' && (
        <CertificatesTab
          apiKey={apiKey}
          savedVersion={savedVersion}
          onSavedChanged={onSavedChanged}
        />
      )}
      {tab === 'saved' && (
        <SavedChecks savedVersion={savedVersion} onDelete={onSavedChanged} />
      )}
      {tab === 'watchlist' && (
        <Watchlist
          onScanItem={(itemId, marketplace) => onScanItem(itemId, 'ebay', marketplace)}
        />
      )}
      {tab === 'passports' && (
        <div className="space-y-3">
          {passports.length === 0 ? (
            <div className="ror-card p-6 text-center">
              <FileBadge size={22} className="mx-auto text-slate-600" />
              <p className="mt-2 font-display text-sm font-semibold text-slate-100">
                No Item Passports yet
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Scan an item you own in Seller Studio to mint its first Digital Item Passport — a
                signed record of authenticity you can transfer when you sell.
              </p>
            </div>
          ) : (
            passports.map((p) => (
              <div key={p.caseId} className="ror-card p-4">
                <div className="flex items-center gap-3">
                  <QrCode size={18} className="shrink-0 text-gold" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-sm font-semibold text-slate-100">
                      {p.itemIdentified}
                    </p>
                    <p className="font-mono text-[10px] text-slate-500">
                      Case #{p.caseId} · {p.verdict}
                    </p>
                  </div>
                  <a
                    href={`/passport/${p.caseId}`}
                    className="shrink-0 rounded-lg border border-ink-700 px-3 py-1.5 font-mono text-[10px] uppercase tracking-widest text-slate-300 hover:border-gold hover:text-gold"
                  >
                    Open
                  </a>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
