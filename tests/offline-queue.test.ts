import { describe, expect, it } from 'vitest';
import { counts, enqueue, flush, isRetryable, memoryStore, mergeQueued, newSave, type QueuedSave } from '@/lib/offline/queue';
import { EMPTY_FIELDS } from '@/lib/types';

const save = (memberId: number, id: string, at: number, meetingId = 1): QueuedSave =>
  newSave({ meetingId, memberId, fields: { ...EMPTY_FIELDS, savings: 100 * memberId }, history: [] }, id, at);

describe('offline queue', () => {
  it('enqueues and counts', async () => {
    const s = memoryStore();
    await enqueue(s, save(1, 'a', 1));
    await enqueue(s, save(2, 'b', 2));
    expect(counts(await s.all())).toEqual({ waiting: 2, failed: 0 });
  });

  it('a later save for the same member replaces the waiting one', async () => {
    const s = memoryStore();
    await enqueue(s, save(1, 'a', 1));
    await enqueue(s, { ...save(1, 'b', 2), fields: { ...EMPTY_FIELDS, savings: 999 } });
    const all = await s.all();
    expect(all).toHaveLength(1);
    expect(all[0].clientId).toBe('b');
    expect(all[0].fields.savings).toBe(999);
  });

  it('same member in another meeting is kept', async () => {
    const s = memoryStore();
    await enqueue(s, save(1, 'a', 1, 1));
    await enqueue(s, save(1, 'b', 2, 2));
    expect(await s.all()).toHaveLength(2);
  });

  it('flush sends oldest first and removes on 2xx', async () => {
    const s = memoryStore();
    await enqueue(s, save(2, 'late', 20));
    await enqueue(s, save(1, 'early', 10));
    const order: string[] = [];
    const r = await flush(s, async (q) => {
      order.push(q.clientId);
      return { status: 200 };
    });
    expect(order).toEqual(['early', 'late']);
    expect(r).toEqual({ sent: 2, failed: 0, waiting: 0, offline: false });
    expect(await s.all()).toHaveLength(0);
  });

  it('a network failure stops the run and keeps everything waiting', async () => {
    const s = memoryStore();
    await enqueue(s, save(1, 'a', 1));
    await enqueue(s, save(2, 'b', 2));
    let calls = 0;
    const r = await flush(s, async () => {
      calls++;
      return { status: 0 };
    });
    expect(calls).toBe(1);
    expect(r.offline).toBe(true);
    expect(r.waiting).toBe(2);
    const a = (await s.all()).find((q) => q.clientId === 'a')!;
    expect(a.attempts).toBe(1);
  });

  it('a thrown sender counts as offline', async () => {
    const s = memoryStore();
    await enqueue(s, save(1, 'a', 1));
    const r = await flush(s, async () => {
      throw new Error('boom');
    });
    expect(r.offline).toBe(true);
    expect(r.waiting).toBe(1);
  });

  it('a 4xx refusal marks the item failed with the reason and carries on', async () => {
    const s = memoryStore();
    await enqueue(s, save(1, 'a', 1));
    await enqueue(s, save(2, 'b', 2));
    const r = await flush(s, async (q) => (q.clientId === 'a' ? { status: 400, error: 'instalment 900 is more than the loan left 500' } : { status: 200 }));
    expect(r).toEqual({ sent: 1, failed: 1, waiting: 0, offline: false });
    const [a] = await s.all();
    expect(a.status).toBe('failed');
    expect(a.error).toMatch(/instalment/);
  });

  it('5xx keeps the item waiting but tries the next', async () => {
    const s = memoryStore();
    await enqueue(s, save(1, 'a', 1));
    await enqueue(s, save(2, 'b', 2));
    const r = await flush(s, async (q) => (q.clientId === 'a' ? { status: 503 } : { status: 201 }));
    expect(r).toEqual({ sent: 1, failed: 0, waiting: 1, offline: false });
  });

  it('failed items are not retried', async () => {
    const s = memoryStore();
    await s.put({ ...save(1, 'a', 1), status: 'failed', error: 'x' });
    let calls = 0;
    await flush(s, async () => {
      calls++;
      return { status: 200 };
    });
    expect(calls).toBe(0);
  });

  it('retryable statuses', () => {
    expect([0, 408, 429, 500, 503].every(isRetryable)).toBe(true);
    expect([400, 401, 404, 409, 422].some(isRetryable)).toBe(false);
  });

  it('mergeQueued overlays waiting saves for this meeting only', () => {
    const saved = [{ ...EMPTY_FIELDS, memberId: 1, savings: 100 }];
    const merged = mergeQueued(saved, [save(1, 'a', 1), save(3, 'c', 2), save(4, 'd', 3, 9), { ...save(5, 'e', 4), status: 'failed' }], 1);
    expect(merged.map((e) => e.memberId).sort()).toEqual([1, 3]);
    expect(merged.find((e) => e.memberId === 1)).toMatchObject({ pending: true });
  });
});
