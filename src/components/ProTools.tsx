import { useState } from 'react';
import { ScanSearch, Sparkles, Loader2, CircleAlert, ExternalLink } from 'lucide-react';
import { DECODERS, type DecoderId } from '@/lib/serialDecoders';
import { verifyCodeWithGemini, type GeminiPhase } from '@/lib/gemini';
import { useGeminiKey } from '@/hooks/useGeminiKey';

const PHASE_TEXT: Record<GeminiPhase, string> = {
  'high-traffic': 'High traffic - retrying…',
  'falling-back': 'Switching to backup model…',
  authenticating: 'Verifying code…',
};

export default function ProTools() {
  const { apiKey } = useGeminiKey();
  const [decoderId, setDecoderId] = useState<DecoderId>('lv');
  const [code, setCode] = useState('');
  const [context, setContext] = useState('');
  const [aiResult, setAiResult] = useState<string | null>(null);
  const [aiPhase, setAiPhase] = useState<GeminiPhase | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const decoder = DECODERS.find((d) => d.id === decoderId)!;
  const result = code.trim() ? decoder.decode(code) : null;
  const nikeSearch = decoderId === 'nike' && result?.valid ? code.trim().toUpperCase() : null;

  const runAiVerify = async () => {
    if (!code.trim()) return;
    setAiResult(null);
    setAiError(null);
    setAiPhase('authenticating');
    try {
      const text = await verifyCodeWithGemini(code.trim(), decoder.label, context, apiKey ?? '', setAiPhase);
      setAiResult(text);
    } catch (e) {
      setAiError(e instanceof Error ? e.message : 'Could not verify the code. Try again.');
    } finally {
      setAiPhase(null);
    }
  };

  return (
    <div className="animate-fade-up space-y-4">
      <div className="rounded-3xl border border-ink-700 bg-ink-900 p-5 shadow-card">
        <div className="flex items-center gap-2">
          <ScanSearch size={16} className="text-brand" />
          <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-slate-200">
            Code &amp; serial decoder
          </h3>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">
          Decode date codes, serials and style codes offline, then cross-check with AI.
        </p>

        {/* Decoder picker */}
        <div className="mt-4 grid grid-cols-2 gap-2">
          {DECODERS.map((d) => (
            <button
              key={d.id}
              onClick={() => {
                setDecoderId(d.id);
                setCode('');
                setAiResult(null);
                setAiError(null);
              }}
              className={`rounded-2xl px-3 py-2.5 text-left font-display text-xs font-semibold transition ${
                decoderId === d.id
                  ? 'bg-brand text-ink-950'
                  : 'bg-ink-850 text-slate-300 hover:text-slate-100'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>

        {/* Code input */}
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder={decoder.placeholder}
          className="mt-4 w-full rounded-2xl border border-ink-700 bg-ink-850 px-4 py-3.5 font-mono text-base tracking-wider text-slate-100 placeholder:font-sans placeholder:tracking-normal placeholder:text-slate-500 focus:border-brand focus:outline-none"
        />
        <input
          value={context}
          onChange={(e) => setContext(e.target.value)}
          placeholder="Optional: item name / where the code was found"
          className="mt-2 w-full rounded-2xl border border-ink-700 bg-ink-850 px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-brand focus:outline-none"
        />
        <p className="mt-2 text-xs leading-relaxed text-slate-500">{decoder.hint}</p>

        {/* Local decode result */}
        {result && (
          <div className="mt-4 rounded-2xl bg-ink-850 p-4">
            {result.lines.map((l, i) => (
              <div key={i} className={i > 0 ? 'mt-3 border-t border-ink-700 pt-3' : ''}>
                <p className="font-mono text-[11px] uppercase tracking-widest text-slate-500">
                  {l.label}
                </p>
                <p className="mt-0.5 text-sm leading-relaxed text-slate-200">{l.value}</p>
              </div>
            ))}
            {result.warning && (
              <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-200">
                <CircleAlert size={14} className="mt-0.5 shrink-0" />
                {result.warning}
              </p>
            )}
          </div>
        )}

        {/* Nike visual comparison search */}
        {nikeSearch && (
          <a
            href={`https://www.google.com/search?tbm=isch&q=${encodeURIComponent(`"${nikeSearch}" sneaker retail vs fake`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 flex items-center justify-center gap-2 rounded-xl border border-ink-700 px-4 py-3 text-sm font-semibold text-slate-200 transition hover:border-brand hover:text-brand"
          >
            <ExternalLink size={15} />
            Visual comparison search for {nikeSearch}
          </a>
        )}

        {/* Verify with AI */}
        <button
          onClick={runAiVerify}
          disabled={!code.trim() || !!aiPhase}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 font-display text-sm font-semibold text-ink-950 transition hover:bg-brand-soft active:scale-[0.98] disabled:opacity-40"
        >
          {aiPhase ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
          {aiPhase ? PHASE_TEXT[aiPhase] : 'Verify Code with AI'}
        </button>
        {!apiKey && (
          <p className="mt-2 text-center text-xs text-slate-500">
            Add your Gemini API key (top corner) to use AI verification.
          </p>
        )}
        {aiError && (
          <p className="mt-2 break-all rounded-xl bg-red-500/10 p-3 text-xs leading-relaxed text-red-300">
            {aiError}
          </p>
        )}
        {aiResult && (
          <div className="mt-3 rounded-2xl border border-brand/30 bg-brand/5 p-4">
            <p className="font-mono text-[11px] uppercase tracking-widest text-brand">
              AI verification
            </p>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-200">
              {aiResult}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
