import { useCallback, useRef, useState } from 'react';
import { Upload, ImageIcon, X, Layers, Crosshair } from 'lucide-react';
import { CATEGORIES, type CategoryKey } from '@/lib/presets';

const MAX_FILES = 5;

interface Props {
  onFiles: (files: File[], category: CategoryKey | null) => void;
  disabled?: boolean;
}

interface SlotItem {
  file: File;
  url: string;
  /** Guided slot label (e.g. "Size Tag") or null for a general screenshot. */
  slot: string | null;
}

export default function Uploader({ onFiles, disabled }: Props) {
  const [dragOver, setDragOver] = useState(false);
  const [items, setItems] = useState<SlotItem[]>([]);
  const [category, setCategory] = useState<CategoryKey | null>(null);
  const [pendingSlot, setPendingSlot] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemsRef = useRef<SlotItem[]>([]);

  const activeCategory = CATEGORIES.find((c) => c.key === category) ?? null;

  const addFiles = useCallback(
    (incoming: FileList | File[] | null) => {
      if (!incoming) return;
      const images = Array.from(incoming).filter((f) => f.type.startsWith('image/'));
      setItems((prev) => {
        const room = MAX_FILES - prev.length;
        if (room <= 0) return prev;
        const next = images.slice(0, room).map((file) => ({
          file,
          url: URL.createObjectURL(file),
          slot: pendingSlot,
        }));
        itemsRef.current = [...prev, ...next];
        return itemsRef.current;
      });
      setPendingSlot(null);
    },
    [pendingSlot]
  );

  const removeItem = useCallback((index: number) => {
    setItems((prev) => {
      const next = prev.filter((_, i) => i !== index);
      itemsRef.current = next;
      return next;
    });
  }, []);

  const confirm = useCallback(() => {
    if (itemsRef.current.length > 0) {
      onFiles(
        itemsRef.current.map((i) => i.file),
        category
      );
    }
  }, [onFiles, category]);

  const clear = useCallback(() => {
    itemsRef.current = [];
    setItems([]);
    setPendingSlot(null);
    if (inputRef.current) inputRef.current.value = '';
  }, []);

  const filledSlots = new Set(items.map((i) => i.slot).filter(Boolean));

  if (items.length > 0) {
    return (
      <div className="animate-fade-up rounded-3xl border border-ink-700 bg-ink-900 p-3 shadow-card">
        <div className="flex items-center justify-between px-1 pb-2">
          <span className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-widest text-slate-500">
            <Layers size={12} />
            {items.length} / {MAX_FILES} photos
          </span>
          {items.length < MAX_FILES && (
            <button
              onClick={() => inputRef.current?.click()}
              className="text-xs font-medium text-brand hover:text-brand-soft"
            >
              + Add more
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2">
          {items.map((item, i) => (
            <div key={item.url} className="group relative aspect-square overflow-hidden rounded-xl bg-ink-850">
              <img src={item.url} alt={item.slot ?? `Screenshot ${i + 1}`} className="h-full w-full object-cover" />
              {item.slot && (
                <span className="absolute left-1 top-1 rounded-md bg-ink-950/85 px-1.5 py-0.5 text-[10px] font-semibold text-brand">
                  {item.slot}
                </span>
              )}
              <button
                onClick={() => removeItem(i)}
                aria-label={`Remove ${item.slot ?? 'screenshot'}`}
                className="absolute right-1 top-1 rounded-lg bg-ink-950/80 p-1 text-slate-300 opacity-0 transition group-hover:opacity-100"
              >
                <X size={13} />
              </button>
            </div>
          ))}
          {items.length < MAX_FILES && (
            <button
              onClick={() => inputRef.current?.click()}
              className="flex aspect-square items-center justify-center rounded-xl border-2 border-dashed border-ink-700 text-slate-600 transition hover:border-brand hover:text-brand"
              aria-label="Add screenshot"
            >
              <ImageIcon size={20} />
            </button>
          )}
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => addFiles(e.target.files)}
        />

        <div className="mt-3 flex gap-2">
          <button
            onClick={confirm}
            disabled={disabled}
            className="flex-1 rounded-xl bg-brand px-4 py-3 font-display text-sm font-semibold text-ink-950 transition hover:bg-brand-soft active:scale-[0.98] disabled:opacity-40"
          >
            Scan {items.length} photo{items.length === 1 ? '' : 's'}
          </button>
          <button
            onClick={clear}
            disabled={disabled}
            aria-label="Start over"
            className="rounded-xl border border-ink-700 px-4 py-3 text-slate-400 transition hover:border-ink-600 hover:text-slate-200 disabled:opacity-40"
          >
            <X size={18} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Guided category picker */}
      <div className="rounded-3xl border border-ink-700 bg-ink-900 p-4 shadow-card">
        <p className="font-mono text-[11px] uppercase tracking-widest text-slate-500">
          Guided photo checklist
        </p>
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          {CATEGORIES.map((c) => (
            <button
              key={c.key}
              onClick={() => setCategory(category === c.key ? null : c.key)}
              className={`rounded-xl px-3 py-2.5 font-display text-xs font-semibold transition ${
                category === c.key
                  ? 'bg-brand text-ink-950'
                  : 'bg-ink-850 text-slate-300 hover:text-slate-100'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        {activeCategory && (
          <div className="mt-3 animate-fade-up space-y-2 border-t border-ink-700 pt-3">
            <p className="text-[11px] leading-relaxed text-slate-500">
              Tap a slot, then add the photo for that angle. Higher scan accuracy.
            </p>
            {activeCategory.slots.map((slot) => {
              const filled = filledSlots.has(slot);
              return (
                <button
                  key={slot}
                  onClick={() => {
                    setPendingSlot(slot);
                    inputRef.current?.click();
                  }}
                  disabled={items.length >= MAX_FILES}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm transition disabled:opacity-40 ${
                    filled
                      ? 'bg-emerald-500/10 text-emerald-300'
                      : 'bg-brand/5 text-slate-200 hover:bg-brand/10'
                  }`}
                >
                  <Crosshair size={14} className={filled ? 'text-emerald-400' : 'text-brand'} />
                  <span className="font-medium">{slot}</span>
                  {!filled && <span className="ml-auto text-[11px] text-slate-500">+ add</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* General dropzone */}
      <div
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          setPendingSlot(null);
          addFiles(e.dataTransfer.files);
        }}
        className={`group cursor-pointer rounded-3xl border-2 border-dashed p-8 text-center transition-all ${
          dragOver
            ? 'border-brand bg-brand/5 scale-[1.01]'
            : 'border-ink-700 bg-ink-900/60 hover:border-ink-600 hover:bg-ink-900'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => addFiles(e.target.files)}
        />
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-ink-800 text-brand transition group-hover:shadow-glow">
          {dragOver ? <ImageIcon size={28} /> : <Upload size={28} />}
        </div>
        <h2 className="mt-4 font-display text-lg font-semibold text-slate-100">
          Upload listing screenshots
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-slate-400">
          Tap to choose, or drag in up to {MAX_FILES} images.
          <br />
          Pick a category above for guided angles, or upload any screenshots.
        </p>
      </div>
    </div>
  );
}
