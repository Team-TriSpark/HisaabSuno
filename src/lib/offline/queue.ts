/**
 * Offline queue of confirmed entry saves. The money was already read back and confirmed ("हाँ"); only the
 * network was missing. Each item carries a clientId (uuid), and POST /api/meetings/[id]/entries treats a repeated
 * clientId as a no-op, so retrying after a lost reply can never save twice.
 *
 * This file is the pure layer: it works on any QueueStore (IndexedDB in the browser, see idb.ts; a Map in tests).
 */
import type { EntryFields } from '../types';
import type { HistoryItem } from '../service';

export interface QueuedSave {
  clientId: string;
  meetingId: number;
  memberId: number;
  fields: EntryFields;
  history: HistoryItem[];
  /** ms since epoch, for ordering */
  createdAt: number;
  status: 'waiting' | 'failed';
  attempts: number;
  /** the member's name, for the chip ("सुनीता: not saved") */
  label?: string;
  /** the same name in English, for the English screen */
  labelEn?: string;
  /** set when the server refused it (4xx): the bookkeeper must re-enter that member */
  error?: string;
}

export interface QueueStore {
  all(): Promise<QueuedSave[]>;
  put(item: QueuedSave): Promise<void>;
  remove(clientId: string): Promise<void>;
}

/** What one send attempt came back with. `status` 0 = no network (fetch threw). */
export interface SendResult {
  status: number;
  error?: string;
}

export type Sender = (item: QueuedSave) => Promise<SendResult>;

export interface FlushReport {
  sent: number;
  failed: number;
  waiting: number;
  /** stopped early because the network is still down */
  offline: boolean;
}

export function newSave(
  input: Pick<QueuedSave, 'meetingId' | 'memberId' | 'fields' | 'history' | 'label' | 'labelEn'>,
  clientId: string,
  now: number,
): QueuedSave {
  return { ...input, clientId, createdAt: now, status: 'waiting', attempts: 0 };
}

/**
 * A later save for the same member in the same meeting replaces the earlier waiting one (the server would
 * overwrite it anyway: one entry per member per meeting), so the queue never replays stale fields.
 */
export async function enqueue(store: QueueStore, item: QueuedSave): Promise<void> {
  for (const q of await store.all()) {
    if (q.meetingId === item.meetingId && q.memberId === item.memberId && q.clientId !== item.clientId) {
      await store.remove(q.clientId);
    }
  }
  await store.put(item);
}

/** Retry-worthy: no network, timeout, rate limit, or a server error. Any other 4xx is a real refusal. */
export function isRetryable(status: number): boolean {
  return status === 0 || status === 408 || status === 429 || status >= 500;
}

/** Oldest first. A network failure stops the run (everything after it would fail too). */
export async function flush(store: QueueStore, send: Sender): Promise<FlushReport> {
  const items = (await store.all()).filter((q) => q.status === 'waiting').sort((a, b) => a.createdAt - b.createdAt);
  let sent = 0;
  let failed = 0;
  let offline = false;
  for (const item of items) {
    let r: SendResult;
    try {
      r = await send(item);
    } catch {
      r = { status: 0 };
    }
    if (r.status >= 200 && r.status < 300) {
      await store.remove(item.clientId);
      sent++;
      continue;
    }
    if (isRetryable(r.status)) {
      await store.put({ ...item, attempts: item.attempts + 1 });
      if (r.status === 0) {
        offline = true;
        break;
      }
      continue;
    }
    await store.put({ ...item, status: 'failed', attempts: item.attempts + 1, error: r.error ?? `HTTP ${r.status}` });
    failed++;
  }
  const after = await store.all();
  return { sent, failed, waiting: after.filter((q) => q.status === 'waiting').length, offline };
}

export interface QueueCounts {
  waiting: number;
  failed: number;
}

export function counts(items: QueuedSave[]): QueueCounts {
  return {
    waiting: items.filter((q) => q.status === 'waiting').length,
    failed: items.filter((q) => q.status === 'failed').length,
  };
}

/** Saved entries plus this meeting's waiting saves, so the roll shows them as done while offline. */
export function mergeQueued<T extends EntryFields & { memberId: number }>(saved: T[], queued: QueuedSave[], meetingId: number): Array<T | (EntryFields & { memberId: number; pending: true })> {
  const mine = queued.filter((q) => q.meetingId === meetingId && q.status === 'waiting');
  const byMember = new Map<number, T | (EntryFields & { memberId: number; pending: true })>(saved.map((e) => [e.memberId, e]));
  for (const q of mine.sort((a, b) => a.createdAt - b.createdAt)) byMember.set(q.memberId, { ...q.fields, memberId: q.memberId, pending: true });
  return [...byMember.values()];
}

/** In-memory store for tests and for browsers without IndexedDB (private mode on some phones). */
export function memoryStore(): QueueStore {
  const m = new Map<string, QueuedSave>();
  return {
    async all() {
      return [...m.values()].map((v) => ({ ...v }));
    },
    async put(item) {
      m.set(item.clientId, { ...item });
    },
    async remove(id) {
      m.delete(id);
    },
  };
}
