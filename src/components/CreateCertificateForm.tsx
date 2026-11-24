import { useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Camera,
  X,
  Loader2,
  ShieldCheck,
  Sparkles,
  Footprints,
  ShoppingBag,
  Watch,
  Shirt,
} from 'lucide-react';
import {
  SELLER_CATEGORIES,
  PHOTO_SLOTS,
  MIN_PHOTOS,
  MAX_PHOTOS,
  createSellerCertificate,
  type SellerCategory,
  type SellerPhase,
  type CheckpointScore,
} from '@/lib/sellerCerts';
import type { CertificateRecord } from '@/lib/certificateStore';
import SellerCertificateCard from './SellerCertificateCard';

interface Props {
  apiKey: string | null;
  onCreated?: () => void;
}

const CATEGORY_ICONS: Record<string, typeof Footprints> = {
  Sneakers: Footprints,
  'Designer Bags': ShoppingBag,
  'Luxury Watches': Watch,
  Streetwear: Shirt,
};

const STEPS = ['Item Details', 'Verification Photos', 'AI Verification'];

const PHASE_LABEL: Record<SellerPhase, string> = {
  analysing: 'Running AI verification on your photos…',
  uploading: 'Securing your verification photos…',
  saving: 'Issuing your certificate…',
};

export default function CreateCertificateForm({ apiKey, onCreated }: Props) {
  const [step, setStep] = useState(0);
  const [category, setCategory] = useState<SellerCategory | null>(null);
  const [itemName, setItemName] = useState('');
  const [brand, setBrand] = useState('');
  const [serialCode, setSerialCode] = useState('');
  const [photos, setPhotos] = useState<{ file: File; slot: string }[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [busyPhase, setBusyPhase] = useState<SellerPhase | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [issued, setIssued] = useState<{
    record: CertificateRecord;
    checkpoints: CheckpointScore[];
  } | null>(null);

  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);

  const detailsValid = Boolean(category && itemName.trim() && brand.trim());
  const photosValid = photos.length >= MIN_PHOTOS;

  const addFiles = (files: FileList | null) => {
    if (!files) return;
    setError(null);
    const incoming = Array.from(files).filter((f) => f.type.startsWith('image/'));
    setPhotos((prev) => {
      const next = [...prev];
      for (const file of incoming) {
        if (next.length >= MAX_PHOTOS) break;
        const usedSlots = new Set(next.map((p) => p.slot));
        const slot =
          PHOTO_SLOTS.find((s) => !usedSlots.has(s)) ?? `Extra Photo ${next.length + 1}`;
        next.push({ file, slot });
      }
      return next;
    });
  };

  const removePhoto = (index: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const submit = async () => {
    if (!category || !photosValid) return;
    setError(null);
    setBusyPhase('analysing');
    try {
      const { record, result } = await createSellerCertificate({
        category,
        itemName: itemName.trim(),
        brand: brand.trim(),
        serialCode: serialCode.trim(),
        photoFiles: photos.map((p) => p.file),
        apiKey,
        onPhase: setBusyPhase,
      });
      setIssued({ record, checkpoints: result.checkpoints });
      onCreated?.();
    } catch (e) {
      setError(
        e instanceof Error
          ? `Certificate creation failed: ${e.message}`
          : 'Certificate creation failed. Please try again.'
      );
    } finally {
      setBusyPhase(null);
    }
  };

  if (issued) {
    return (
      <SellerCertificateCard
        record={issued.record}
        checkpoints={issued.checkpoints}
        sellerMode
        onExit={() => {
          setIssued(null);
          setStep(0);
          setCategory(null);
          setItemName('');
          setBrand('');
          setSerialCode('');
          setPhotos([]);
        }}
      />
    );
  }

  return (
    <div className="animate-fade-up space-y-4">
      {/* Step indicator */}
      <div className="flex items-center gap-2">
        {STEPS.map((label, i) => (
          <div key={label} className="flex flex-1 items-center gap-2">
            <div
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-display text-xs font-bold transition ${
                i < step
                  ? 'bg-emerald-500 text-white'
                  : i === step
                    ? 'bg-brand text-white'
                    : 'bg-ink-800 text-slate-500'
              }`}
            >
              {i < step ? <ShieldCheck size={14} /> : i + 1}
            </div>
            <span
              className={`hidden truncate font-display text-xs font-semibold sm:block ${
                i === step ? 'text-slate-50' : 'text-slate-500'
              }`}
            >
              {label}
            </span>
            {i < STEPS.length - 1 && <div className="h-px flex-1 bg-ink-700" />}
          </div>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs leading-relaxed text-red-700">
          {error}
        </div>
      )}

      {/* Step 1: details */}
      {step === 0 && (
        <div className="ror-card space-y-4 p-5">
          <div>
            <label className="font-mono text-[10px] uppercase tracking-widest text-slate-500">
              Category
            </label>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {SELLER_CATEGORIES.map((c) => (
                <button
                  key={c}
                  onClick={() => setCategory(c)}
                  className={`rounded-xl border p-3 text-left transition ${
                    category === c
                      ? 'border-brand bg-brand/10'
                      : 'border-ink-700 bg-white hover:border-brand'
                  }`}
                >
                  {(() => {
                    const Icon = CATEGORY_ICONS[c] ?? Footprints;
                    return <Icon size={20} className={category === c ? 'text-brand' : 'text-slate-500'} />;
                  })()}
                  <p className="mt-1 font-display text-xs font-bold text-slate-50">{c}</p>
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="font-mono text-[10px] uppercase tracking-widest text-slate-500">
              Item Name
            </label>
            <input
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="e.g. Air Jordan 1 Retro High OG"
              className="mt-1.5 w-full rounded-xl border border-ink-700 bg-ink-850 px-3.5 py-2.5 text-sm text-slate-50 placeholder:text-slate-500 focus:border-brand focus:outline-none"
            />
          </div>
          <div>
            <label className="font-mono text-[10px] uppercase tracking-widest text-slate-500">
              Brand
            </label>
            <input
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="e.g. Nike"
              className="mt-1.5 w-full rounded-xl border border-ink-700 bg-ink-850 px-3.5 py-2.5 text-sm text-slate-50 placeholder:text-slate-500 focus:border-brand focus:outline-none"
            />
          </div>
          <div>
            <label className="font-mono text-[10px] uppercase tracking-widest text-slate-500">
              Serial / Style Code <span className="normal-case">(optional)</span>
            </label>
            <input
              value={serialCode}
              onChange={(e) => setSerialCode(e.target.value)}
              placeholder="e.g. 555088-134 / DU4125"
              className="mt-1.5 w-full rounded-xl border border-ink-700 bg-ink-850 px-3.5 py-2.5 text-sm text-slate-50 placeholder:text-slate-500 focus:border-brand focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* Step 2: photos */}
      {step === 1 && (
        <div className="ror-card space-y-4 p-5">
          <p className="text-xs leading-relaxed text-slate-500">
            Add {MIN_PHOTOS}–{MAX_PHOTOS} verification photos. Clear photos of the{' '}
            {PHOTO_SLOTS.slice(0, 4).join(', ').replace(/, ([^,]*)$/, ' and $1')} give the AI the
            most to work with.
          </p>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              addFiles(e.dataTransfer.files);
            }}
            className={`rounded-2xl border-2 border-dashed p-6 text-center transition ${
              dragOver ? 'border-brand bg-brand/5' : 'border-ink-600 bg-ink-850'
            }`}
          >
            <Camera size={28} className="mx-auto text-slate-400" />
            <p className="mt-2 font-display text-sm font-semibold text-slate-50">
              Drag &amp; drop photos here
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {photos.length}/{MAX_PHOTOS} photos added
            </p>
            <div className="mt-3 flex justify-center gap-2">
              <button
                onClick={() => cameraInput.current?.click()}
                className="rounded-lg bg-brand px-3.5 py-2 font-display text-xs font-semibold text-white transition hover:bg-brand-soft"
              >
                Take Photo
              </button>
              <button
                onClick={() => fileInput.current?.click()}
                className="rounded-lg border border-ink-700 bg-white px-3.5 py-2 font-display text-xs font-semibold text-slate-700 transition hover:border-brand"
              >
                Choose Files
              </button>
            </div>
          </div>

          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={cameraInput}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = '';
            }}
          />

          {photos.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {photos.map((p, i) => (
                <div key={`${p.file.name}-${i}`} className="group relative">
                  <img
                    src={URL.createObjectURL(p.file)}
                    alt={p.slot}
                    className="aspect-square w-full rounded-xl border border-ink-700 object-cover"
                  />
                  <button
                    onClick={() => removePhoto(i)}
                    className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-red-500 text-white shadow-md transition hover:bg-red-600"
                    aria-label={`Remove ${p.slot} photo`}
                  >
                    <X size={13} />
                  </button>
                  <p className="mt-1 truncate text-center font-mono text-[9px] uppercase tracking-wide text-slate-500">
                    {p.slot}
                  </p>
                </div>
              ))}
            </div>
          )}

          {!photosValid && photos.length > 0 && (
            <p className="text-xs text-amber-600">
              Add at least {MIN_PHOTOS} photos to continue ({MIN_PHOTOS - photos.length} more).
            </p>
          )}
        </div>
      )}

      {/* Step 3: review + submit */}
      {step === 2 && (
        <div className="ror-card space-y-4 p-5">
          <div className="flex items-center gap-2">
            <Sparkles size={16} className="text-brand" />
            <h3 className="font-display text-sm font-bold text-slate-50">Ready for AI verification</h3>
          </div>
          <div className="space-y-1.5 rounded-xl bg-ink-850 p-4 text-sm">
            <p className="text-slate-50">
              <span className="text-slate-500">Category:</span> {category}
            </p>
            <p className="text-slate-50">
              <span className="text-slate-500">Item:</span> {brand} {itemName}
            </p>
            {serialCode.trim() && (
              <p className="text-slate-50">
                <span className="text-slate-500">Serial:</span> {serialCode}
              </p>
            )}
            <p className="text-slate-50">
              <span className="text-slate-500">Photos:</span> {photos.length} verification photos
            </p>
          </div>
          {!apiKey && (
            <p className="text-xs leading-relaxed text-slate-500">
              No Gemini key connected — verification will use SpotTheRep's structured analysis
              engine. Connect a key in Settings for full photo-level AI verification.
            </p>
          )}
          {busyPhase ? (
            <div className="flex items-center justify-center gap-2 rounded-xl bg-brand/10 p-4 text-sm font-semibold text-brand">
              <Loader2 size={16} className="animate-spin" />
              {PHASE_LABEL[busyPhase]}
            </div>
          ) : (
            <button
              onClick={submit}
              className="w-full rounded-xl bg-brand px-4 py-3.5 font-display text-sm font-semibold text-white transition hover:bg-brand-soft active:scale-[0.98]"
            >
              Run AI Verification &amp; Issue Certificate
            </button>
          )}
        </div>
      )}

      {/* Navigation */}
      <div className="flex gap-2">
        {step > 0 && (
          <button
            onClick={() => setStep((s) => s - 1)}
            disabled={Boolean(busyPhase)}
            className="flex items-center justify-center gap-1 rounded-xl border border-ink-700 bg-white px-4 py-3 font-display text-sm font-semibold text-slate-700 transition hover:border-brand disabled:opacity-50"
          >
            <ChevronLeft size={16} /> Back
          </button>
        )}
        {step < 2 && (
          <button
            onClick={() => setStep((s) => s + 1)}
            disabled={step === 0 ? !detailsValid : !photosValid}
            className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-brand px-4 py-3 font-display text-sm font-semibold text-white transition hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-40"
          >
            Continue <ChevronRight size={16} />
          </button>
        )}
      </div>
    </div>
  );
}
