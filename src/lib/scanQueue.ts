import type { ScanOutput } from '@/lib/scan';
import type { ScanLevelId } from '@/lib/scanLevels';

export type QueueStatus = 'queued' | 'running' | 'done' | 'failed';

export interface QueueItem {
  id: string;
  label: string;
  level: ScanLevelId;
  status: QueueStatus;
  /** 0..1 estimated progress. */
  progress: number;
  output?: ScanOutput;
  error?: string;
}

type Listener = (items: QueueItem[]) => void;

const MAX_CONCURRENT = 3;
const APPROX_DURATION_MS: Record<ScanLevelId, number> = {
  quick: 2500,
  standard: 6000,
  deep: 12000,
};

let items: QueueItem[] = [];
const listeners = new Set<Listener>();
const running = new Set<string>();
function emit() {
  for (const l of listeners) l([...items]);
}

export function subscribeQueue(listener: Listener): () => void {
  listeners.add(listener);
  listener([...items]);
  return () => listeners.delete(listener);
}

function update(id: string, patch: Partial<QueueItem>) {
  items = items.map((it) => (it.id === id ? { ...it, ...patch } : it));
  emit();
}

function pump(start: (item: QueueItem) => Promise<ScanOutput>) {
  const queued = items.filter((it) => it.status === 'queued');
  for (const item of queued) {
    if (running.size >= MAX_CONCURRENT) break;
    running.add(item.id);
    update(item.id, { status: 'running' });
    start(item)
      .then((output) => update(item.id, { status: 'done', progress: 1, output }))
      .catch((e: unknown) =>
        update(item.id, {
          status: 'failed',
          error: e instanceof Error ? e.message : 'Scan failed. Try again.',
        })
      )
      .finally(() => {
        running.delete(item.id);
        pump(start);
        // Trim finished items beyond the newest 8 so the pill stays light.
        const done = items.filter((it) => it.status === 'done' || it.status === 'failed');
        if (done.length > 8) {
          const dropIds = new Set(done.slice(0, done.length - 8).map((d) => d.id));
          items = items.filter((it) => !dropIds.has(it.id) || running.has(it.id));
          emit();
        }
      });
  }
}

export function enqueueScan(
  label: string,
  level: ScanLevelId,
  work: () => Promise<ScanOutput>
): string {
  const id = `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  items = [
    { id, label, level, status: 'queued' as const, progress: 0 },
    ...items,
  ].slice(0, 12);
  emit();

  const start = async (item: QueueItem) => {
    // Simulated smooth progress while the real work runs.
    const duration = APPROX_DURATION_MS[item.level] ?? 6000;
    const timer = setInterval(() => {
      const cur = items.find((it) => it.id === item.id);
      if (!cur) return;
      update(item.id, { progress: Math.min(0.92, cur.progress + duration / 40000) });
    }, duration / 20);
    try {
      return await work();
    } finally {
      clearInterval(timer);
    }
  };

  pump(start);
  return id;
}

export function dismissQueueItem(id: string) {
  items = items.filter((it) => it.id !== id);
  emit();
}

export function clearFinishedQueueItems() {
  items = items.filter((it) => it.status === 'queued' || it.status === 'running');
  emit();
}
