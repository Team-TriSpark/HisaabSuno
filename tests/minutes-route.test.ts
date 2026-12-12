/** Minutes route: real handlers on a temp SQLite file, a past (closed) demo meeting and a fresh one. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hisaab-min-'));
process.env.DATABASE_PATH = path.join(tmp, 'm.db');

/* eslint-disable @typescript-eslint/no-explicit-any */
let minutes: any;
let group: any;
let getDb: () => import('@/lib/db').DB;
const ctx = (id: number) => ({ params: Promise.resolve({ id: String(id) }) });
const req = (id: number, lang?: string) => new Request(`http://t/api/meetings/${id}/minutes${lang ? `?lang=${lang}` : ''}`);

beforeAll(async () => {
  minutes = await import('@/app/api/meetings/[id]/minutes/route');
  group = await import('@/app/api/group/route');
  getDb = (await import('@/lib/db')).getDb;
});
afterAll(() => {
  getDb().close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe('GET /api/meetings/[id]/minutes', () => {
  it('builds Hindi minutes for a past meeting, with the group name and totals', async () => {
    const g = await (await group.GET()).json();
    const past = g.pastMeetings[0];
    const r = await minutes.GET(req(past.id), ctx(past.id));
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body.text).toContain(g.group.name);
    expect(body.lines.length).toBeGreaterThan(3);
    expect(typeof body.speech).toBe('string');
  });
  it('English when asked, and names in English', async () => {
    const g = await (await group.GET()).json();
    const past = g.pastMeetings[0];
    const body = await (await minutes.GET(req(past.id, 'en'), ctx(past.id))).json();
    expect(body.text).toMatch(/[A-Za-z]/);
    expect(body.text).not.toMatch(/सुनीता/);
  });
  it('404 for a meeting that does not exist', async () => {
    const r = await minutes.GET(req(999999), ctx(999999));
    expect(r.status).toBe(404);
  });
});
