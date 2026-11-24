import { useState } from 'react';
import { Camera, UserRound, QrCode, KeyRound, Waves, FileWarning } from 'lucide-react';
import { verifyCodeWithGemini } from '@/lib/gemini';
import { generateDisputePack } from '@/lib/disputePack';
import { usePassports, transferPassport } from '@/lib/passports';

interface Props {
  apiKey: string | null;
}

const PHOTO_SLOTS = [
  'Front full view',
  'Back full view',
  'Interior label / tag',
  'Serial / date code macro',
  'Hardware & zips close-up',
  'Proof-of-ownership (receipt, card)',
] as const;

export default function SellerStudioPage({ apiKey }: Props) {
  const [tool, setTool] = useState<'photos' | 'trust' | 'decoder' | 'watchbeat' | 'dispute'>('photos');
  const [photos, setPhotos] = useState<Record<string, File | null>>({});
  const [sellerHandle, setSellerHandle] = useState(() => localStorage.getItem('ror.sellerHandle') ?? '');
  const [decoderCode, setDecoderCode] = useState('');
  const [decoderType, setDecoderType] = useState('Louis Vuitton date code');
  const [itemContext, setItemContext] = useState('');
  const [decoderResult, setDecoderResult] = useState<string | null>(null);
  const [decoderBusy, setDecoderBusy] = useState(false);
  const [decoderError, setDecoderError] = useState<string | null>(null);
  const passports = usePassports();
  const [transferCaseId, setTransferCaseId] = useState<string | null>(null);
  const [transferHandle, setTransferHandle] = useState('');

  const filledPhotos = Object.values(photos).filter(Boolean).length;

  const runDecoder = async () => {
    if (!apiKey) {
      setDecoderError('Add your free Gemini API key first — tap the key icon at the top.');
      return;
    }
    setDecoderBusy(true);
    setDecoderError(null);
    try {
      const result = await verifyCodeWithGemini(decoderCode, decoderType, itemContext, apiKey);
      setDecoderResult(result);
    } catch (e) {
      setDecoderError(e instanceof Error ? e.message : 'Could not decode that code. Try again.');
    } finally {
      setDecoderBusy(false);
    }
  };

  const TOOLS = [
    { id: 'photos' as const, label: 'Photo Slots', icon: Camera },
    { id: 'trust' as const, label: 'Trust Profile', icon: UserRound },
    { id: 'decoder' as const, label: 'Code Decoder', icon: KeyRound },
    { id: 'watchbeat' as const, label: 'Watch Beat', icon: Waves },
    { id: 'dispute' as const, label: 'Dispute PDF', icon: FileWarning },
  ];

  return (
    <div className="animate-fade-up space-y-4">
      {/* Tool switcher */}
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {TOOLS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTool(id)}
            className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition ${
              tool === id
                ? 'border-brand bg-brand/10 text-brand'
                : 'border-ink-700 bg-ink-850 text-slate-300 hover:text-slate-100'
            }`}
          >
            <Icon size={13} />
            {label}
          </button>
        ))}
      </div>

      {/* Guided Photo Slots */}
      {tool === 'photos' && (
        <div className="ror-card p-5">
          <p className="font-mono text-[10px] uppercase tracking-widest text-slate-500">
            Guided Photo Slots
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Hit all six slots and buyers (and our scanner) get everything they need.
          </p>
          <div className="mt-4 space-y-2">
            {PHOTO_SLOTS.map((slot) => (
              <label
                key={slot}
                className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-3 transition ${
                  photos[slot]
                    ? 'border-brand/50 bg-brand/5'
                    : 'border-ink-700 bg-ink-850 hover:border-ink-600'
                }`}
              >
                <Camera size={15} className={photos[slot] ? 'text-brand' : 'text-slate-500'} />
                <span className="min-w-0 flex-1 text-xs font-medium text-slate-200">{slot}</span>
                <span className="font-mono text-[10px] uppercase tracking-widest text-slate-500">
                  {photos[slot] ? 'Added' : 'Empty'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0] ?? null;
                    setPhotos((p) => ({ ...p, [slot]: file }));
                  }}
                />
              </label>
            ))}
          </div>
          <p className="mt-3 text-center font-mono text-[10px] uppercase tracking-widest text-slate-500">
            {filledPhotos}/{PHOTO_SLOTS.length} slots complete
          </p>
        </div>
      )}

      {/* Public Seller Trust Profile */}
      {tool === 'trust' && (
        <div className="ror-card p-5">
          <p className="font-mono text-[10px] uppercase tracking-widest text-slate-500">
            Public Seller Trust Profile
          </p>
          <label className="mt-3 block">
            <span className="text-xs text-slate-400">Your seller handle</span>
            <input
              value={sellerHandle}
              onChange={(e) => setSellerHandle(e.target.value)}
              onBlur={() => localStorage.setItem('ror.sellerHandle', sellerHandle.trim())}
              placeholder="e.g. jadevintage"
              className="mt-1.5 w-full rounded-xl border border-ink-700 bg-ink-850 px-3.5 py-3 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-brand"
            />
          </label>
          {sellerHandle.trim() ? (
            <a
              href={`/seller/${encodeURIComponent(sellerHandle.trim())}`}
              className="mt-3 flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 font-display text-sm font-bold text-ink-950 transition hover:bg-brand-soft"
            >
              <UserRound size={15} />
              View public profile /seller/{sellerHandle.trim()}
            </a>
          ) : (
            <p className="mt-3 text-[11px] text-slate-500">
              Pick a handle to claim your public trust page — every QR certificate you issue links
              back to it.
            </p>
          )}
        </div>
      )}

      {/* Code & Serial Decoder */}
      {tool === 'decoder' && (
        <div className="ror-card p-5">
          <p className="font-mono text-[10px] uppercase tracking-widest text-slate-500">
            Code &amp; Serial Decoder
          </p>
          <input
            value={decoderCode}
            onChange={(e) => setDecoderCode(e.target.value)}
            placeholder="e.g. SD4196"
            className="mt-3 w-full rounded-xl border border-ink-700 bg-ink-850 px-3.5 py-3 font-mono text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-brand"
          />
          <input
            value={decoderType}
            onChange={(e) => setDecoderType(e.target.value)}
            placeholder="Code type (brand + code family)"
            className="mt-2 w-full rounded-xl border border-ink-700 bg-ink-850 px-3.5 py-3 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-brand"
          />
          <input
            value={itemContext}
            onChange={(e) => setItemContext(e.target.value)}
            placeholder="Optional item context (model, year, photos show…)"
            className="mt-2 w-full rounded-xl border border-ink-700 bg-ink-850 px-3.5 py-3 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-brand"
          />
          <button
            onClick={runDecoder}
            disabled={decoderBusy || !decoderCode.trim()}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 font-display text-sm font-bold text-ink-950 transition hover:bg-brand-soft disabled:opacity-40"
          >
            <KeyRound size={15} />
            {decoderBusy ? 'Decoding…' : 'Decode'}
          </button>
          {decoderError && (
            <p className="mt-2 break-all rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
              {decoderError}
            </p>
          )}
          {decoderResult && (
            <div className="mt-3 rounded-xl bg-ink-850 p-3.5">
              <p className="text-sm leading-relaxed text-slate-200">{decoderResult}</p>
            </div>
          )}
        </div>
      )}

      {/* Watch Beat Analyzer */}
      {tool === 'watchbeat' && (
        <div className="ror-card p-5 text-center">
          <Waves size={22} className="mx-auto text-brand" />
          <p className="mt-2 font-display text-sm font-semibold text-slate-100">
            Watch Beat Analyzer
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            Upload a 10-second video of the watch on a flat surface — a beat-error reading is taken from the sound signature. (Video upload coming soon.)
          </p>
        </div>
      )}

      {/* Dispute PDF generator */}
      {tool === 'dispute' && (
        <div className="ror-card p-5">
          <p className="font-mono text-[10px] uppercase tracking-widest text-slate-500">
            Dispute Evidence Pack
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            Generate a printable PDF from any saved scan with a High Risk verdict — ready to attach
            to an eBay Money Back Guarantee claim, PayPal case or Section 75 card dispute.
          </p>
          {passports.length === 0 ? (
            <p className="mt-3 rounded-xl bg-ink-850 p-3 text-xs text-slate-400">
              No saved scans yet — run a scan first, then generate the pack from the report card.
            </p>
          ) : (
            <button
              onClick={() =>
                generateDisputePack({
                  caseId: passports[0].caseId,
                  scannedAt: new Date().toISOString(),
                  report: {
                    verdict: passports[0].verdict as never,
                    itemIdentified: passports[0].itemIdentified,
                  } as never,
                  listingUrl: null,
                  imageUrl: null,
                })
              }
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 font-display text-sm font-semibold text-red-300 transition hover:bg-red-500/20"
            >
              <FileWarning size={15} />
              Generate for latest scan
            </button>
          )}
        </div>
      )}

      {/* Digital Item Passports (minted from scans) */}
      {passports.length > 0 && (
        <div className="ror-card p-5">
          <p className="font-mono text-[10px] uppercase tracking-widest text-slate-500">
            Digital Item Passports
          </p>
          <div className="mt-3 space-y-2">
            {passports.slice(0, 5).map((p) => (
              <div key={p.caseId} className="rounded-xl bg-ink-850 p-3">
                <div className="flex items-center gap-2">
                  <QrCode size={15} className="shrink-0 text-gold" />
                  <span className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-100">
                    {p.itemIdentified}
                  </span>
                  <a
                    href={`/passport/${p.caseId}`}
                    className="shrink-0 font-mono text-[10px] uppercase tracking-widest text-brand"
                  >
                    {p.caseId}
                  </a>
                </div>
                {transferCaseId === p.caseId ? (
                  <div className="mt-2 flex gap-2">
                    <input
                      value={transferHandle}
                      onChange={(e) => setTransferHandle(e.target.value)}
                      placeholder="New owner handle"
                      className="min-w-0 flex-1 rounded-lg border border-ink-700 bg-ink-900 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-brand"
                    />
                    <button
                      onClick={() => {
                        if (transferHandle.trim()) {
                          transferPassport(p.caseId, transferHandle.trim());
                          setTransferCaseId(null);
                          setTransferHandle('');
                        }
                      }}
                      className="shrink-0 rounded-lg bg-brand px-3 py-1.5 font-mono text-[10px] font-bold uppercase text-ink-950"
                    >
                      Transfer
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setTransferCaseId(p.caseId)}
                    className="mt-2 font-mono text-[10px] uppercase tracking-widest text-slate-500 hover:text-gold"
                  >
                    Transfer ownership →
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
