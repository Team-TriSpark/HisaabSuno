/**
 * Two stores (after the Round 3 hosted deploy froze on start-up): demo copies and the CRP demo groups live in the local
 * file; real groups (code and PIN) live in the real store (Turso in production). Here a second SQLite file opened with
 * the schema only stands in for Turso, so every test checks which file a row landed in.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const jar = vi.hoisted(() => ({ sb: undefined as string | undefined, rg: undefined as string | undefined }));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => {
      const v = name === 'hs_sb' ? jar.sb : name === 'hs_rg' ? jar.rg : undefined;
      return v ? { value: v } : undefined;
    },
  }),
}));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hisaab-split-'));
process.env.DATABASE_PATH = path.join(tmp, 'local.db');
process.env.TURSO_DATABASE_URL = 'libsql://unused.invalid';
process.env.TURSO_AUTH_TOKEN = 'unused';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = any;
type DB = import('@/lib/db').DB;
const R: Record<string, any> = {};
let local: DB;
let real: DB;

beforeAll(async () => {
  const dbm = await import('@/lib/db');
  local = dbm.getDb();
  real = dbm.openSchemaOnly(path.join(tmp, 'real.db'));
  // stand-in for the Turso replica: getRealDb() returns this connection
  (globalThis as any).__hisaabReal = { file: dbm.dbPath(), db: real, kind: 'turso' };
  for (const [k, p] of Object.entries({
    group: '@/app/api/group/route', groups: '@/app/api/groups/route', join: '@/app/api/groups/join/route',
    members: '@/app/api/members/route', share: '@/app/api/members/[id]/share/route', pub: '@/app/api/p/[token]/route',
    cluster: '@/app/api/cluster/route', reset: '@/app/api/reset/route', health: '@/app/api/health/route',
    meetings: '@/app/api/meetings/route',
  })) R[k] = await import(p);
});

afterAll(() => {
  real.close();
  local.close();
  delete (globalThis as any).__hisaabReal;
  delete process.env.TURSO_DATABASE_URL;
  delete process.env.TURSO_AUTH_TOKEN;
  fs.rmSync(tmp, { recursive: true, force: true });
});

beforeEach(() => {
  jar.sb = undefined;
  jar.rg = undefined;
});

const post = (body: unknown) => new Request('http://test/api', { method: 'POST', body: JSON.stringify(body) });
const ctx = (id: number) => ({ params: Promise.resolve({ id: String(id) }) });
async function j(res: Response): Promise<{ status: number; body: Json; res: Response }> {
  return { status: res.status, body: await res.json(), res };
}
const count = (db: DB, where: string) => (db.prepare(`SELECT COUNT(*) AS n FROM groups WHERE ${where}`).get() as { n: number }).n;
const SB = 'a'.repeat(32);

describe('the real store starts light', () => {
  it('has the schema and no demo or cluster groups', () => {
    expect(count(real, '1')).toBe(0);
    expect(count(local, "kind = 'cluster'")).toBeGreaterThan(0);
  });
  it('health reports the real store kind without opening anything new', async () => {
    const r = await j(await R.health.GET());
    expect(r.body).toMatchObject({ ok: true, store: 'turso' });
  });
});

describe('demo visitors stay in the local file', () => {
  it('a new browser gets its demo copy in the local file only', async () => {
    jar.sb = SB;
    const r = await j(await R.group.GET());
    expect(r.status).toBe(200);
    expect(count(local, `sandbox_token = '${SB}'`)).toBe(1);
    expect(count(real, '1')).toBe(0);
  });
});

describe('real groups live in the real store', () => {
  let token: string;
  let groupId: number;
  let memberId: number;

  it('create writes to the real store and sets hs_rg, not hs_sb', async () => {
    jar.sb = SB;
    const r = await j(await R.groups.POST(post({ name: 'Sangam SHG', weeklySaving: 50, pin: '4821', members: [{ nameHi: 'पूजा' }, { nameHi: 'लता' }] })));
    expect(r.status).toBe(201);
    const cookie = r.res.headers.get('set-cookie') ?? '';
    expect(cookie).toMatch(/^hs_rg=[a-f0-9]{32};/);
    expect(cookie).not.toMatch(/hs_sb=/);
    token = /hs_rg=([a-f0-9]{32})/.exec(cookie)![1];
    groupId = r.body.groupId;
    expect(count(real, `kind = 'real' AND id = ${groupId}`)).toBe(1);
    expect(count(local, "kind = 'real'")).toBe(0);
  });

  it('with hs_rg the browser reads its real group; without it, its demo copy again', async () => {
    jar.sb = SB;
    jar.rg = token;
    const g = (await j(await R.group.GET())).body;
    expect(g.group.name).toBe('Sangam SHG');
    expect(g.group.code).toMatch(/^[A-Z2-9]{6}$/);
    memberId = g.members[0].id;
    jar.rg = undefined;
    expect((await j(await R.group.GET())).body.group.name).not.toBe('Sangam SHG');
  });

  it('a meeting started in a real group is written to the real store', async () => {
    jar.rg = token;
    const r = await j(await R.meetings.POST(post({})));
    expect(r.status).toBeLessThan(300);
    expect((real.prepare('SELECT COUNT(*) AS n FROM meetings WHERE group_id = ?').get(groupId) as { n: number }).n).toBe(1);
  });

  it('a hs_rg token that is a demo copy token is ignored (falls back to the demo copy)', async () => {
    jar.rg = SB;
    jar.sb = SB;
    expect((await j(await R.group.GET())).body.group.name).not.toBe('Sangam SHG');
    expect(count(real, '1')).toBe(1);
  });

  it('reset never wipes a real group', async () => {
    jar.rg = token;
    const r = await j(await R.reset.POST());
    expect(r.status).toBe(403);
    expect((await j(await R.group.GET())).body.group.name).toBe('Sangam SHG');
  });

  it('share links carry the store: a real member opens from the real store', async () => {
    jar.rg = token;
    const s = (await j(await R.share.GET(new Request('http://test/api'), ctx(memberId)))).body;
    const t = s.url.split('/p/')[1];
    jar.rg = undefined;
    const p = await j(await R.pub.GET(new Request('http://test'), { params: Promise.resolve({ token: t }) }));
    expect(p.status).toBe(200);
    expect(p.body.group.name).toBe('Sangam SHG');
  });

  it('a demo member link still opens from the local store', async () => {
    jar.sb = SB;
    const g = (await j(await R.group.GET())).body;
    const s = (await j(await R.share.GET(new Request('http://test/api'), ctx(g.members[0].id)))).body;
    const p = await j(await R.pub.GET(new Request('http://test'), { params: Promise.resolve({ token: s.url.split('/p/')[1] }) }));
    expect(p.status).toBe(200);
    expect(p.body.group.name).toBe(g.group.name);
  });

  it('the CRP view shows the real group with the shared cluster groups from the local file', async () => {
    jar.rg = token;
    const rows = (await j(await R.cluster.GET())).body.groups as Json[];
    expect(rows.filter((r) => r.own)).toHaveLength(1);
    expect(rows.find((r) => r.own).name).toBe('Sangam SHG');
    expect(rows.filter((r) => !r.own).length).toBe(count(local, "kind = 'cluster'"));
  });

  it('join opens the real group from the real store', async () => {
    jar.rg = undefined;
    const code = (real.prepare('SELECT code FROM groups WHERE id = ?').get(groupId) as { code: string }).code;
    const r = await j(await R.join.POST(post({ code, pin: '4821' })));
    expect(r.status).toBe(200);
    expect(r.res.headers.get('set-cookie')).toContain(`hs_rg=${token}`);
  });

  it('leave clears hs_rg only', async () => {
    const r = await R.join.DELETE(new Request('http://test/api', { method: 'DELETE' }));
    expect(r.status).toBe(200);
    expect(r.headers.get('set-cookie')).toMatch(/^hs_rg=; .*Max-Age=0/);
  });
});

describe('a real group saved before the book was sealed (Round 2 data in Turso)', () => {
  it('is sealed the first time it is opened, and verifies', async () => {
    const tok = 'b'.repeat(32);
    const gid = Number(real.prepare("INSERT INTO groups (name, weekly_saving, kind, sandbox_token, code) VALUES ('Old SHG', 20, 'real', ?, 'OLDSHG')").run(tok).lastInsertRowid);
    const mid = Number(real.prepare("INSERT INTO members (group_id, roll_no, name_hi, name_en) VALUES (?, 1, 'राधा', 'Radha')").run(gid).lastInsertRowid);
    const meet = Number(real.prepare("INSERT INTO meetings (group_id, date, status, created_at) VALUES (?, '2026-11-01', 'open', '2026-11-01T10:00:00Z')").run(gid).lastInsertRowid);
    real.prepare("INSERT INTO entries (meeting_id, member_id, savings, updated_at) VALUES (?, ?, 20, '2026-11-01T10:00:00Z')").run(meet, mid);
    expect((real.prepare('SELECT COUNT(*) AS n FROM chain WHERE group_id = ?').get(gid) as { n: number }).n).toBe(0);
    jar.rg = tok;
    const verify = await import('@/app/api/group/verify/route');
    const v = await j(await verify.GET());
    expect(v.body).toMatchObject({ ok: true });
    expect((real.prepare('SELECT COUNT(*) AS n FROM chain WHERE group_id = ?').get(gid) as { n: number }).n).toBe(1);
  });
});
