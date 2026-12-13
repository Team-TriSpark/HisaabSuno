/** A meeting started with no network (meeting 0) syncs into the server's meeting for today. */
import { afterEach, describe, expect, it, vi } from 'vitest';

const F = { savings: 0, instalment: 0, interest: 0, fine: 0, loanRequest: 0, absent: false };

describe('offline-started meeting sync', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('asks the server for the meeting once, then sends every queued entry into it', async () => {
    vi.stubGlobal('window', new EventTarget());
    const calls: string[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? 'GET'} ${url}`);
      if (url === '/api/meetings') return Response.json({ meeting: { id: 42 } }, { status: 201 });
      return Response.json({ ok: true }, { status: 201 });
    });
    const sync = await import('@/lib/offline/sync');
    await sync.queueSave({ meetingId: 0, memberId: 1, fields: { ...F, savings: 100 }, history: [] }, 'c1');
    await sync.queueSave({ meetingId: 0, memberId: 2, fields: { ...F, savings: 100, instalment: 500 }, history: [] }, 'c2');
    const report = await sync.flushNow();
    expect(calls).toEqual(['POST /api/meetings', 'POST /api/meetings/42/entries', 'POST /api/meetings/42/entries']);
    expect(report).toMatchObject({ sent: 2 });
    expect(await sync.queuedFor(0)).toEqual([]);
  });

  it('server still unreachable: the entries stay on the phone', async () => {
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('offline');
    });
    const sync = await import('@/lib/offline/sync');
    await sync.queueSave({ meetingId: 0, memberId: 3, fields: { ...F, savings: 50 }, history: [] }, 'c3');
    await sync.flushNow();
    expect((await sync.queuedFor(0)).map((q) => q.clientId)).toContain('c3');
  });
});
