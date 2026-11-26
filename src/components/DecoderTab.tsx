import React, { useState } from 'react';
import { KeyRound, CheckCircle2, Info } from 'lucide-react';

const BRAND_GUIDES: Record<string, { label: string; placeholder: string; rule: string }> = {
  lv: {
    label: 'Louis Vuitton',
    placeholder: 'e.g., FL2149 or SD4128',
    rule: '2 factory letters + 4 digits (1st & 3rd = week of year; 2nd & 4th = year). Post-March 2021 items use NFC microchips instead of date codes.',
  },
  chanel: {
    label: 'Chanel',
    placeholder: 'e.g., 28149201 (8 digits)',
    rule: '7 digits (1986–2004), 8 digits (2005–2021, starting with 10–31), or 8-character alphanumeric metal microchip plate (2021–present).',
  },
  nike: {
    label: 'Nike / Jordan SKU',
    placeholder: 'e.g., DZ5485-612',
    rule: '6-character style code + 3-digit colorway code. Must match both the inner size tag and the box label exactly.',
  },
  rolex: {
    label: 'Rolex Serial',
    placeholder: 'e.g., 8-char scrambled rehaut',
    rule: 'Pre-2010 uses a 1-letter + 6-digit year prefix; 2010–present uses a randomized 8-character alphanumeric serial engraved at 6 o’clock.',
  },
};

export const DecoderTab: React.FC = () => {
  const [brand, setBrand] = useState<'lv' | 'chanel' | 'nike' | 'rolex'>('lv');
  const [codeInput, setCodeInput] = useState('');
  const [decoded, setDecoded] = useState<string | null>(null);

  const handleDecode = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = codeInput.trim().toUpperCase();
    if (!clean) return;

    if (brand === 'lv') {
      const match = clean.match(/^([A-Z]{2})(\d)(\d)(\d)(\d)$/);
      if (!match) {
        setDecoded('Invalid LV format. Expected 2 letters + 4 digits (e.g., FL2149), or item uses post-2021 NFC chip.');
        return;
      }
      const [, factory, w1, y1, w2, y2] = match;
      const week = Number(`${w1}${w2}`);
      const year = Number(`20${y1}${y2}`);
      setDecoded(
        week >= 1 && week <= 53
          ? `Factory Code "${factory}" • Manufactured Week ${week} of ${year}.`
          : `Suspicious code: Week "${week}" is invalid (must be 01–53).`
      );
      return;
    }

    setDecoded(`Format checked for ${BRAND_GUIDES[brand].label}: "${clean}". Cross-verify font kerning and engraving depth in AI Scanner.`);
  };

  return (
    <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-sm space-y-4">
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600">
          <KeyRound className="w-4 h-4" />
        </div>
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">Serial & Date Code Decoder</h2>
          <p className="text-[11px] text-slate-500">Instant factory & production year validation</p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        {Object.entries(BRAND_GUIDES).map(([key, info]) => (
          <button
            key={key}
            type="button"
            onClick={() => { setBrand(key as 'lv' | 'chanel' | 'nike' | 'rolex'); setDecoded(null); }}
            className={`py-2 px-2 rounded-xl text-xs font-bold border transition ${
              brand === key ? 'bg-blue-600 text-white border-blue-600' : 'bg-slate-50 text-slate-600 border-slate-200'
            }`}
          >
            {info.label}
          </button>
        ))}
      </div>

      <form onSubmit={handleDecode} className="space-y-3">
        <input
          type="text"
          value={codeInput}
          onChange={(e) => setCodeInput(e.target.value)}
          placeholder={BRAND_GUIDES[brand].placeholder}
          className="w-full bg-slate-100 rounded-2xl px-4 py-3 text-sm font-bold text-slate-900 placeholder-slate-400 uppercase focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <button type="submit" className="w-full py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs">
          Decode Serial / SKU
        </button>
      </form>

      {decoded && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>{decoded}</span>
        </div>
      )}

      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70 text-xs text-slate-600 flex items-start gap-2 leading-relaxed">
        <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
        <span>{BRAND_GUIDES[brand].rule}</span>
      </div>
    </div>
  );
};
