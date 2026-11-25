import React, { useState } from 'react';
import { decodeItemCode, DecoderResult } from '../lib/decoders';

export const DecoderTab: React.FC = () => {
  const [brand, setBrand] = useState<'nike' | 'lv' | 'chanel' | 'rolex'>('nike');
  const [codeInput, setCodeInput] = useState('');
  const [result, setResult] = useState<DecoderResult | null>(null);

  const placeholders: Record<'nike' | 'lv' | 'chanel' | 'rolex', string> = {
    nike: 'e.g., DZ5485-612',
    lv: 'e.g., FL2149',
    chanel: 'e.g., 28491032 or A1B2C3D4',
    rolex: 'e.g., M482910 or 74K9281A',
  };

  const handleDecode = (e: React.FormEvent) => {
    e.preventDefault();
    setResult(decodeItemCode(brand, codeInput));
  };

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-4">
      <div>
        <span className="inline-block px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 text-[10px] font-bold uppercase mb-1">
          100% Free Tool
        </span>
        <h2 className="text-lg font-bold text-white">Serial & Date Code Decoder</h2>
        <p className="text-xs text-zinc-400">
          Instantly check factory origin codes, production dates, and known replica serial red flags.
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          { id: 'nike', label: 'Nike / Jordan' },
          { id: 'lv', label: 'Louis Vuitton' },
          { id: 'chanel', label: 'Chanel' },
          { id: 'rolex', label: 'Rolex' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setBrand(item.id as 'nike' | 'lv' | 'chanel' | 'rolex');
              setResult(null);
            }}
            className={`py-2 px-2.5 rounded-xl text-xs font-semibold border transition ${
              brand === item.id
                ? 'bg-red-500 text-white border-red-500'
                : 'bg-zinc-950 text-zinc-300 border-zinc-800'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <form onSubmit={handleDecode} className="space-y-3">
        <input
          type="text"
          value={codeInput}
          onChange={(e) => setCodeInput(e.target.value)}
          placeholder={placeholders[brand]}
          className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white uppercase placeholder-zinc-500 focus:outline-none focus:border-red-500"
        />
        <button
          type="submit"
          className="w-full py-2.5 rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 font-bold text-sm transition"
        >
          Decode Now
        </button>
      </form>

      {result && (
        <div
          className={`rounded-xl p-3.5 border space-y-2 ${
            result.validFormat
              ? 'bg-emerald-500/10 border-emerald-500/30'
              : 'bg-red-500/10 border-red-500/30'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white">{result.brand}</span>
            <span
              className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full ${
                result.validFormat ? 'bg-emerald-500 text-zinc-950' : 'bg-red-500 text-white'
              }`}
            >
              {result.validFormat ? 'VALID STRUCTURE' : 'FORMAT RED FLAG'}
            </span>
          </div>
          <p className="text-sm font-semibold text-white">{result.summary}</p>
          <ul className="space-y-1">
            {result.details.map((d, idx) => (
              <li key={idx} className="text-xs text-zinc-300">
                • {d}
              </li>
            ))}
          </ul>
          {result.warning && (
            <p className="text-[11px] text-amber-300 bg-zinc-950/80 p-2 rounded-lg border border-amber-500/30">
              ⚠️ {result.warning}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
