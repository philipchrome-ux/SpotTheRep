import { useState } from 'react';
import { UserCheck, Loader2, X, CheckCircle2 } from 'lucide-react';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

interface Props {
  caseId: string;
  itemIdentified: string;
  aiVerdict: string;
  aiConfidence: number;
  imageUrls: string[];
  onClose: () => void;
}

export default function ExpertReviewDrawer({
  caseId,
  itemIdentified,
  aiVerdict,
  aiConfidence,
  imageUrls,
  onClose,
}: Props) {
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/expert-review`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ANON_KEY}`,
        },
        body: JSON.stringify({
          caseId,
          email,
          notes,
          itemIdentified,
          aiVerdict,
          aiConfidence,
          imageUrls: imageUrls.filter((u) => !u.startsWith('blob:')),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error ?? 'Submission failed.');
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Submission failed. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/90 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md animate-fade-up rounded-t-3xl border border-ink-700 bg-ink-900 p-6 shadow-card"
      >
        {done ? (
          <div className="py-4 text-center">
            <CheckCircle2 size={32} className="mx-auto text-emerald-400" />
            <h3 className="mt-3 font-display text-lg font-bold text-slate-50">
              Review request received
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              A human master authenticator will review Case #{caseId} and email{' '}
              <span className="font-semibold text-slate-100">{email}</span> with a second opinion,
              usually within 48 hours.
            </p>
            <button
              onClick={onClose}
              className="mt-5 w-full rounded-xl bg-brand px-4 py-3 font-display text-sm font-semibold text-ink-950 transition hover:bg-brand-soft"
            >
              Done
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
                  <UserCheck size={20} />
                </span>
                <div>
                  <h3 className="font-display text-base font-bold text-slate-50">
                    Human Master Review
                  </h3>
                  <p className="font-mono text-[10px] uppercase tracking-widest text-slate-500">
                    £12 · second opinion · ~48 hours
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                aria-label="Close"
                className="rounded-xl p-2 text-slate-500 transition hover:bg-ink-800 hover:text-slate-200"
              >
                <X size={18} />
              </button>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-slate-300">
              Your photos, Case #{caseId} and the AI pre-scan ({aiVerdict}, {aiConfidence}%
              confidence) will be packaged for a specialist human authenticator. Payment of £12 is
              arranged with you by email after intake.
            </p>

            <div className="mt-4 space-y-2">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Your email"
                className="w-full rounded-2xl border border-ink-700 bg-ink-850 px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-brand focus:outline-none"
              />
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                placeholder="Anything the expert should focus on? (optional)"
                className="w-full resize-none rounded-2xl border border-ink-700 bg-ink-850 px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-brand focus:outline-none"
              />
            </div>

            {error && <p className="mt-2 text-xs text-red-400">{error}</p>}

            <button
              onClick={submit}
              disabled={submitting || !email.trim()}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3.5 font-display text-sm font-bold text-emerald-950 transition hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-40"
            >
              {submitting ? <Loader2 size={16} className="animate-spin" /> : <UserCheck size={16} />}
              Request Human Master Review (£12)
            </button>
          </>
        )}
      </div>
    </div>
  );
}
