/**
 * Browser side of the offline queue: an IndexedDB store (falls back to memory), a flush that POSTs each saved
 * entry with its clientId, and a tiny subscribe() so the "3 entries waiting to sync" chip can follow along.
 * Flushes on the `online` event and once at app start (see components/NetworkStatus.tsx).
 */
import { counts, enqueue, flush, memoryStore, newSave, type FlushReport, type QueueCounts, type QueuedSave, type QueueStore } from './queue';

const DB_NAME = 'hisaabsuno';
const STORE = 'saves';

function idbStore(): QueueStore | null {
  if (typeof indexedDB === 'undefined') return null;
  let opening: Promise<IDBDatabase> | null = null;
  const open = () =>
    (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'clientId' });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }));
  const run = <T,>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) =>
    open().then(
      (db) =>
        new Promise<T>((resolve, reject) => {
          const req = fn(db.transaction(STORE, mode).objectStore(STORE));
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        }),
    );
  return {
    all: () => run<QueuedSave[]>('readonly', (s) => s.getAll() as IDBRequest<QueuedSave[]>),
    put: (item) => run('readwrite', (s) => s.put(item)).then(() => undefined),
    remove: (id) => run('readwrite', (s) => s.delete(id)).then(() => undefined),
  };
}

let store: QueueStore | null = null;
function getStore(): QueueStore {
  if (store) return store;
  const idb = idbStore();
  const mem = memoryStore();
  if (!idb) return (store = mem);
  // if IndexedDB is blocked (some private modes), fall back to memory for this tab
  const safe = <A extends unknown[], R>(f: (...a: A) => Promise<R>, g: (...a: A) => Promise<R>) => async (...a: A) => {
    try {
      return await f(...a);
    } catch {
      return g(...a);
    }
  };
  return (store = { all: safe(idb.all, mem.all), put: safe(idb.put, mem.put), remove: safe(idb.remove, mem.remove) });
}

type Listener = (c: QueueCounts, items: QueuedSave[]) => void;
const listeners = new Set<Listener>();

async function notify() {
  const items = await getStore().all();
  const c = counts(items);
  listeners.forEach((l) => l(c, items));
}

export function subscribe(l: Listener): () => void {
  listeners.add(l);
  void notify();
  return () => listeners.delete(l);
}

export function newClientId(): string {
  const c = globalThis.crypto as Crypto & { randomUUID?: () => string };
  if (typeof c.randomUUID === 'function') return c.randomUUID();
  // older Android WebViews and plain-http pages: a v4-shaped id from getRandomValues
  const b = c.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export async function queueSave(input: Pick<QueuedSave, 'meetingId' | 'memberId' | 'fields' | 'history' | 'label' | 'labelEn'>, clientId: string): Promise<void> {
  await enqueue(getStore(), newSave(input, clientId, Date.now()));
  await notify();
}

export async function queuedFor(meetingId: number): Promise<QueuedSave[]> {
  return (await getStore().all()).filter((q) => q.meetingId === meetingId);
}

export async function dismiss(clientId: string): Promise<void> {
  await getStore().remove(clientId);
  await notify();
}

let flushing: Promise<FlushReport> | null = null;

/** Send everything waiting. Concurrent calls share one run. */
export function flushNow(): Promise<FlushReport> {
  // entries from a meeting started offline (meeting 0) go into today's meeting: the server resumes the open one or
  // opens a new one, once per flush
  let realId: number | null = null;
  const meetingFor = async (id: number): Promise<number | null> => {
    if (id > 0) return id;
    if (realId) return realId;
    const r = await fetch('/api/meetings', { method: 'POST' });
    if (!r.ok) return null;
    const j = (await r.json()) as { meeting?: { id?: number } };
    return (realId = j.meeting?.id ?? null);
  };
  flushing ??= flush(getStore(), async (item) => {
    try {
      const id = await meetingFor(item.meetingId);
      if (!id) return { status: 0 }; // try again later
      const r = await fetch(`/api/meetings/${id}/entries`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ memberId: item.memberId, fields: item.fields, history: item.history, clientId: item.clientId }),
      });
      if (r.ok) return { status: r.status };
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      return { status: r.status, error: j.error };
    } catch {
      return { status: 0 };
    }
  }).finally(() => {
    flushing = null;
    void notify();
    window.dispatchEvent(new CustomEvent('hs:synced'));
  });
  return flushing;
}

/** Demo reset: drop every save still waiting on this phone, so it cannot sync into the reseeded demo. */
export async function clearQueue(): Promise<void> {
  const store = getStore();
  for (const q of await store.all()) await store.remove(q.clientId);
  await notify();
}
