import { useState } from 'react';
import { KeyRound, X, ExternalLink, Check } from 'lucide-react';

interface Props {
  apiKey: string;
  onSave: (key: string) => void;
  /** When true the button is placed inline (sticky header) instead of absolutely. */
  compact?: boolean;
}

export default function ApiKeyButton({ apiKey, onSave, compact }: Props) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(apiKey);
  const [saved, setSaved] = useState(false);

  const save = () => {
    onSave(draft);
    setSaved(true);
    setTimeout(() => {
      setSaved(false);
      if (draft.trim()) setOpen(false);
    }, 900);
  };

  return (
    <div className={compact ? 'relative z-10' : 'absolute right-4 top-4 z-10'}>
      <button
        onClick={() => {
          setDraft(apiKey);
          setOpen((o) => !o);
        }}
        aria-label="Gemini API key settings"
        className={`flex h-10 w-10 items-center justify-center rounded-xl border transition ${
          apiKey
            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
            : 'border-ink-700 bg-ink-900 text-slate-400 hover:text-slate-200'
        }`}
      >
        <KeyRound size={17} />
      </button>

      {open && (
        <div className="animate-fade-up absolute right-0 mt-2 w-[calc(100vw-2rem)] max-w-xs rounded-2xl border border-ink-700 bg-ink-900 p-4 shadow-card">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-slate-100">Gemini API key</h3>
            <button
              onClick={() => setOpen(false)}
              aria-label="Close"
              className="rounded-lg p-1 text-slate-500 hover:text-slate-200"
            >
              <X size={15} />
            </button>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            Saved in this browser only. Get a free key from Google AI Studio.
          </p>
          <input
            type="password"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="AIza…"
            className="mt-3 w-full rounded-xl border border-ink-700 bg-ink-850 px-3 py-2.5 font-mono text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-brand"
          />
          <button
            onClick={save}
            className={`mt-3 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 font-display text-sm font-semibold transition active:scale-[0.98] ${
              saved
                ? 'bg-emerald-500 text-ink-950'
                : 'bg-brand text-ink-950 hover:bg-brand-soft'
            }`}
          >
            {saved ? (
              <>
                <Check size={15} /> Saved
              </>
            ) : (
              'Save key'
            )}
          </button>
          {apiKey && (
            <button
              onClick={() => {
                onSave('');
                setDraft('');
              }}
              className="mt-2 w-full rounded-xl px-4 py-2 text-xs text-slate-500 transition hover:text-red-400"
            >
              Remove saved key
            </button>
          )}
          <a
            href="https://aistudio.google.com/app/apikey"
            target="_blank"
            rel="noreferrer"
            className="mt-3 flex items-center justify-center gap-1 text-xs text-brand hover:text-brand-soft"
          >
            Get a free key at Google AI Studio <ExternalLink size={11} />
          </a>
        </div>
      )}
    </div>
  );
}
