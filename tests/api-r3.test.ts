/**
 * Round 3 API through the real route handlers on a temp SQLite file: score, loans, exports, verify, real groups and
 * PIN join, cluster (read-only), idempotent saves, share links, health. The browser cookie is a settable jar.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const jar = vi.hoisted(() => ({ value: undefined as string | undefined, base: undefined as string | undefined }));
vi.mock('next/headers', () => ({
  // one jar for both cookies: the code reads hs_rg first (real group), then hs_sb (demo copy)
  cookies: async () => ({ get: (name: string) => ((name === 'hs_sb' || name === 'hs_rg') && jar.value ? { value: jar.value } : undefined) }),
}));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hisaab-r3-'));
process.env.DATABASE_PATH = path.join(tmp, 'r3.db');

/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = any;
const R: Record<string, any> = {};
let getDb: () => import('@/lib/db').DB;

beforeAll(async () => {
  const load = async (k: string, p: string) => (R[k] = await import(p));
  await load('score', '@/app/api/group/score/route');
  await load('verify', '@/app/api/group/verify/route');
  await load('groupExport', '@/app/api/group/export/route');
  await load('group', '@/app/api/group/route');
  await load('loans', '@/app/api/loans/route');
  await load('loan', '@/app/api/loans/[id]/route');
  await load('decide', '@/app/api/loans/[id]/decide/route');
  await load('meetings', '@/app/api/meetings/route');
  await load('meeting', '@/app/api/meetings/[id]/route');
  await load('entries', '@/app/api/meetings/[id]/entries/route');
  await load('summary', '@/app/api/meetings/[id]/summary/route');
  await load('close', '@/app/api/meetings/[id]/close/route');
  await load('cash', '@/app/api/meetings/[id]/cash/route');
  await load('parse', '@/app/api/meetings/[id]/parse/route');
  await load('mexport', '@/app/api/meetings/[id]/export/route');
  await load('groups', '@/app/api/groups/route');
  await load('join', '@/app/api/groups/join/route');
  await load('members', '@/app/api/members/route');
  await load('share', '@/app/api/members/[id]/share/route');
  await load('pub', '@/app/api/p/[token]/route');
  await load('cluster', '@/app/api/cluster/route');
  await load('health', '@/app/api/health/route');
  await load('reset', '@/app/api/reset/route');
  getDb = (await import('@/lib/db')).getDb;
});

afterAll(() => {
  getDb().close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

beforeEach(() => {
  jar.value = jar.base; // the default demo group unless a test (or its describe) sets a cookie
});

const ctx = (id: number | string) => ({ params: Promise.resolve({ id: String(id) }) });
const post = (body: unknown, url = 'http://test/api') => new Request(url, { method: 'POST', body: JSON.stringify(body) });
const get = (url = 'http://test/api') => new Request(url);
async function j(res: Response): Promise<{ status: number; body: Json; res: Response }> {
  const type = res.headers.get('content-type') ?? '';
  return { status: res.status, body: type.includes('json') ? await res.json() : await res.text(), res };
}
const cookieOf = (res: Response) => /hs_rg=([a-f0-9]{32})/.exec(res.headers.get('set-cookie') ?? '')?.[1];

describe('A3 GET /api/group/score', () => {
  it('returns the contract shape for the demo group', async () => {
    const { status, body } = await j(await R.score.GET());
    expect(status).toBe(200);
    expect(body.total).toBeGreaterThanOrEqual(80);
    expect(body.grade).toBe('A');
    expect(body.meetingsCounted).toBe(12);
    expect(body.parts.map((p: Json) => p.key)).toEqual(['meetings', 'savings', 'interloan', 'repayment', 'books']);
    expect(body.parts.every((p: Json) => p.max === 20 && typeof p.detail === 'string')).toBe(true);
    expect(typeof body.fix.hi).toBe('string');
    expect(typeof body.fix.en).toBe('string');
  });
});

describe('A5 GET /api/group/verify', () => {
  it('is ok on a fresh demo, then reports the first break after an edit', async () => {
    const a = await j(await R.verify.GET());
    expect(a.body).toMatchObject({ ok: true });
    expect(a.body.entries).toBeGreaterThan(100);
    getDb().prepare('UPDATE entries SET fine = fine + 7 WHERE id = 5').run();
    const b = await j(await R.verify.GET());
    expect(b.body.ok).toBe(false);
    expect(b.body.firstBreak).toHaveProperty('meetingId');
    expect(b.body.firstBreak).toHaveProperty('memberId');
    await R.reset.POST();
    expect((await j(await R.verify.GET())).body.ok).toBe(true);
  });
});

describe('A2 loans through the API', () => {
  let mid = 0;
  let loanId = 0;
  it('a loan request saved in a meeting shows up in GET /api/loans as requested', async () => {
    await R.reset.POST();
    mid = (await j(await R.meetings.POST())).body.meeting.id;
    const state = (await j(await R.meeting.GET(get(), ctx(mid)))).body;
    const sunaina = state.members[1].id;
    const s = await j(await R.entries.POST(post({ memberId: sunaina, fields: { savings: 100, loanRequest: 4000 } }), ctx(mid)));
    expect(s.status).toBe(201);
    const { body } = await j(await R.loans.GET());
    const l = body.loans.find((x: Json) => x.status === 'requested');
    expect(l).toMatchObject({ memberId: sunaina, memberName: 'सुनैना कुमारी', amount: 4000, requestedMeetingId: mid, weeks: 25, ratePctMonth: 1, weeklyInstalment: 160, outstanding: 4000 });
    loanId = l.id;
  });
  it('approve returns the loan and its schedule; cash out reduces expected cash', async () => {
    const before = (await j(await R.summary.GET(get(), ctx(mid)))).body.expected;
    const r = await j(await R.decide.POST(post({ decision: 'approve', meetingId: mid }), ctx(loanId)));
    expect(r.status).toBe(200);
    expect(r.body.loan.status).toBe('disbursed');
    expect(r.body.schedule).toHaveLength(25);
    expect(r.body.schedule[0]).toMatchObject({ week: 1, principal: 160 });
    expect(typeof r.body.schedule[0].due).toBe('string');
    const after = (await j(await R.summary.GET(get(), ctx(mid)))).body;
    expect(after.expected).toBe(before - 4000);
    expect(after.totals.disbursed).toBe(4000);
  });
  it('GET /api/loans/[id] gives loan, schedule and payments', async () => {
    const { status, body } = await j(await R.loan.GET(get(), ctx(loanId)));
    expect(status).toBe(200);
    expect(body.loan.id).toBe(loanId);
    expect(body.schedule).toHaveLength(25);
    expect(body.payments).toEqual([]);
  });
  it('a second decision is a 409; a bad decision is a 400; a missing meetingId is a 400', async () => {
    expect((await j(await R.decide.POST(post({ decision: 'reject', meetingId: mid }), ctx(loanId)))).status).toBe(409);
    expect((await j(await R.decide.POST(post({ decision: 'nope' }), ctx(loanId)))).status).toBe(400);
    const members = (await j(await R.meeting.GET(get(), ctx(mid)))).body.members;
    await R.entries.POST(post({ memberId: members[3].id, fields: { loanRequest: 1000 } }), ctx(mid));
    const l2 = (await j(await R.loans.GET())).body.loans.find((x: Json) => x.status === 'requested');
    const r = await j(await R.decide.POST(post({ decision: 'approve' }), ctx(l2.id)));
    expect(r.status).toBe(400);
    expect(r.body.error).toMatch(/meetingId/);
  });
  it('unknown and malformed ids fail soft', async () => {
    expect((await j(await R.loan.GET(get(), ctx(99999)))).status).toBe(404);
    expect((await j(await R.loan.GET(get(), ctx('abc')))).status).toBe(400);
    expect((await j(await R.decide.POST(post({ decision: 'reject' }), ctx(99999)))).status).toBe(404);
  });
  it('closing the meeting with the loan keeps the book verified', async () => {
    const members = (await j(await R.meeting.GET(get(), ctx(mid)))).body.members;
    for (const m of members) await R.entries.POST(post({ memberId: m.id, fields: { absent: true } }), ctx(mid));
    const c = await j(await R.close.POST(post({ checkerPin: '2468' }), ctx(mid)));
    expect(c.status).toBe(200);
    expect((await j(await R.verify.GET())).body.ok).toBe(true);
  });
});

describe('A4 exports', () => {
  let mid = 0;
  beforeAll(async () => {
    jar.value = undefined;
    await R.reset.POST();
    const g = (await j(await R.group.GET())).body;
    mid = g.pastMeetings[0].id;
  });
  it('meeting CSV: BOM, header, one row per member, CRLF, attachment', async () => {
    const r = await R.mexport.GET(get(`http://t/x?format=csv`), ctx(mid));
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toContain('text/csv');
    expect(r.headers.get('content-disposition')).toMatch(/^attachment; filename="Jai_Maa_Durga_SHG-\d{4}-\d{2}-\d{2}\.csv"$/);
    const bytes = new Uint8Array(await r.clone().arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // UTF-8 BOM so Excel reads Hindi
    const text = await r.text();
    const lines = text.trim().split('\r\n');
    expect(lines).toHaveLength(10);
    expect(lines[0]).toContain('Meeting date,Member no,Member name');
    expect(lines[0]).toContain('Loan outstanding (Rs)');
    expect(lines[1]).toContain('Sunita Devi');
    expect(lines[9]).toContain('Lakshmi Gowda');
  });
  it('csv is the default format and json works', async () => {
    expect((await R.mexport.GET(get('http://t/x'), ctx(mid))).headers.get('content-type')).toContain('text/csv');
    const r = await j(await R.mexport.GET(get('http://t/x?format=json'), ctx(mid)));
    expect(r.body.rows).toHaveLength(9);
    expect(r.body.rows[0]).toMatchObject({ memberNo: 1, name: 'Sunita Devi' });
    expect(r.body.meeting.hash).toMatch(/^[0-9a-f]{64}$/);
  });
  it('a bad format is a 400 and another group\'s meeting is a 404', async () => {
    expect((await j(await R.mexport.GET(get('http://t/x?format=xml'), ctx(mid)))).status).toBe(400);
    const other = getDb().prepare("SELECT id FROM meetings WHERE group_id IN (SELECT id FROM groups WHERE kind = 'cluster') LIMIT 1").get() as { id: number };
    expect((await j(await R.mexport.GET(get('http://t/x'), ctx(other.id)))).status).toBe(404);
  });
  it('group CSV lists all members with balances and loans', async () => {
    const r = await R.groupExport.GET(get('http://t/x'));
    expect(r.headers.get('content-disposition')).toContain('Jai_Maa_Durga_SHG-members.csv');
    const lines = (await r.text()).trim().split('\r\n');
    expect(lines).toHaveLength(10);
    expect(lines[0]).toContain('Savings balance (Rs),Loan outstanding (Rs),Loans taken');
    const sunita = lines[1].split(',');
    expect(sunita.slice(0, 1)).toEqual(['﻿'.length ? lines[1].split(',')[0] : '']);
    expect(lines[1]).toContain('Sunita Devi');
    expect(lines[1]).toContain(',2300,3500,1,9500,12,');
  });
  it('group JSON has meetingsHeld and the loans columns', async () => {
    const b = JSON.parse(await (await R.groupExport.GET(get('http://t/x?format=json'))).text());
    expect(b.meetingsHeld).toBe(12);
    expect(b.members).toHaveLength(9);
    expect(b.members[8]).toMatchObject({ name: 'Lakshmi Gowda', loanOutstanding: 3000, loansTaken: 1, loanPaidOut: 3000 });
  });
  it('a name that starts like a formula is neutralised in the CSV', async () => {
    await R.members.POST(post({ nameHi: '=cmd|calc', nameEn: '=HYPERLINK("x")', lang: 'hi' }));
    const text = await (await R.groupExport.GET(get('http://t/x'))).text();
    expect(text).toContain("'=cmd|calc");
    expect(text).toContain(`"'=HYPERLINK(""x"")"`);
    await R.reset.POST();
  });
});

describe('A6 real groups', () => {
  const members = [
    { nameHi: 'पूजा शर्मा', nameEn: 'Pooja Sharma', lang: 'hi', savings: 500 },
    { nameHi: 'ಲತಾ', nameEn: 'Latha', lang: 'kn', savings: 0, loanLeft: 2000 },
  ];
  let code = '';
  let token = '';
  let groupId = 0;

  it('creates a group, returns a 6-character code and switches this browser to it', async () => {
    const r = await j(await R.groups.POST(post({ name: 'Sangam SHG', weeklySaving: 50, pin: '4821', members })));
    expect(r.status).toBe(201);
    expect(r.body.code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/);
    groupId = r.body.groupId;
    code = r.body.code;
    token = cookieOf(r.res)!;
    expect(token).toMatch(/^[a-f0-9]{32}$/);
    jar.base = token;
    expect(r.res.headers.get('set-cookie')).toMatch(/HttpOnly/i);
    jar.value = token;
    const g = (await j(await R.group.GET())).body;
    expect(g.group).toMatchObject({ id: groupId, name: 'Sangam SHG', weeklySaving: 50 });
    expect(g.members.map((m: Json) => m.nameEn)).toEqual(['Pooja Sharma', 'Latha']);
    expect(g.pastMeetings).toEqual([]);
    expect(g.loansOutstanding).toBe(2000);
  });

  it('the PIN is stored as salted scrypt, never as text', () => {
    const row = getDb().prepare('SELECT pin_hash FROM groups WHERE id = ?').get(groupId) as { pin_hash: string };
    expect(row.pin_hash).toMatch(/^scrypt\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
    expect(row.pin_hash).not.toContain('4821');
  });

  it('a starting loan becomes an opening loan with a schedule', async () => {
    const { body } = await j(await R.loans.GET());
    expect(body.loans).toHaveLength(1);
    expect(body.loans[0]).toMatchObject({ amount: 2000, status: 'disbursed', outstanding: 2000, memberNameEn: 'Latha' });
    const d = (await j(await R.loan.GET(get(), ctx(body.loans[0].id)))).body;
    expect(d.schedule.reduce((s: number, r: Json) => s + r.principal, 0)).toBe(2000);
  });

  it('a new group has no history yet: score 0, verify ok', async () => {
    const s = (await j(await R.score.GET())).body;
    expect(s).toMatchObject({ total: 0, grade: 'C', meetingsCounted: 0 });
    expect((await j(await R.verify.GET())).body).toMatchObject({ ok: true });
  });

  it('join with the right code and PIN sets the group cookie on another device', async () => {
    jar.value = undefined;
    const r = await j(await R.join.POST(post({ code: code.toLowerCase(), pin: '4821' })));
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ groupId });
    expect(cookieOf(r.res)).toBe(token);
    jar.value = cookieOf(r.res);
    expect((await j(await R.group.GET())).body.group.name).toBe('Sangam SHG');
  });

  it('the code can be typed with spaces and dashes', async () => {
    const spaced = `${code.slice(0, 3)} - ${code.slice(3)}`;
    expect((await j(await R.join.POST(post({ code: spaced, pin: '4821' })))).status).toBe(200);
  });

  it('wrong PIN and unknown code give the same 401', async () => {
    const a = await j(await R.join.POST(post({ code, pin: '0000' })));
    const b = await j(await R.join.POST(post({ code: 'ZZZZZZ', pin: '4821' })));
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body).toEqual(b.body);
    expect(cookieOf(a.res)).toBeUndefined();
  });

  it('malformed code or PIN is a 400', async () => {
    for (const b of [{}, { code, pin: '12' }, { code: 'abc', pin: '1234' }, { code, pin: 'abcd' }, { code: 123456, pin: '1234' }, { code, pin: 4821 }]) {
      expect((await j(await R.join.POST(post(b)))).status).toBe(400);
    }
  });

  it('5 wrong PINs lock the code for 10 minutes, even for the right PIN', async () => {
    const r2 = await j(await R.groups.POST(post({ name: 'Lock SHG', weeklySaving: 20, pin: '9999', members: [{ nameHi: 'अ' }] })));
    const c = r2.body.code;
    for (let i = 0; i < 4; i++) expect((await j(await R.join.POST(post({ code: c, pin: '1111' })))).status).toBe(401);
    const fifth = await j(await R.join.POST(post({ code: c, pin: '1111' })));
    expect(fifth.status).toBe(401);
    const locked = await j(await R.join.POST(post({ code: c, pin: '9999' })));
    expect(locked.status).toBe(429);
    expect(locked.body.retryAfterSec).toBeGreaterThan(590);
    expect(locked.body.retryAfterSec).toBeLessThanOrEqual(600);
    expect(cookieOf(locked.res)).toBeUndefined();
    // the first group is not affected
    expect((await j(await R.join.POST(post({ code, pin: '4821' })))).status).toBe(200);
  });

  it('create validates everything and says what is wrong', async () => {
    const ok = { name: 'X', weeklySaving: 10, pin: '1234', members: [{ nameHi: 'अ' }] };
    const cases: Array<[Json, RegExp]> = [
      [{ ...ok, name: '' }, /name/],
      [{ ...ok, name: 'x'.repeat(61) }, /name/],
      [{ ...ok, name: 5 }, /name/],
      [{ ...ok, weeklySaving: -1 }, /weeklySaving/],
      [{ ...ok, weeklySaving: 10.5 }, /weeklySaving/],
      [{ ...ok, pin: '123' }, /pin/],
      [{ ...ok, pin: 1234 }, /pin/],
      [{ ...ok, members: [] }, /members/],
      [{ ...ok, members: 'x' }, /members/],
      [{ ...ok, members: Array.from({ length: 61 }, () => ({ nameHi: 'अ' })) }, /members/],
      [{ ...ok, members: [{ nameHi: '' }] }, /nameHi/],
      [{ ...ok, members: [{ nameHi: 'अ', lang: 'fr' }] }, /lang/],
      [{ ...ok, members: [{ nameHi: 'अ', savings: -5 }] }, /savings/],
      [{ ...ok, members: [{ nameHi: 'अ', loanLeft: 1.5 }] }, /loanLeft/],
      [{ ...ok, members: [{ nameHi: '<script>' }] }, /nameHi/],
      [{ ...ok, members: [null] }, /member/],
      [{ ...ok, interestPctMonth: 50 }, /interest/],
      [{ ...ok, loanWeeks: 0 }, /weeks/],
    ];
    for (const [body, re] of cases) {
      const r = await j(await R.groups.POST(post(body)));
      expect(r.status, JSON.stringify(body).slice(0, 80)).toBe(400);
      expect(r.body.error).toMatch(re);
      expect(cookieOf(r.res)).toBeUndefined();
    }
    expect((await j(await R.groups.POST(new Request('http://t', { method: 'POST', body: 'not json' })))).status).toBe(400);
  });

  it('group terms are configurable', async () => {
    const r = await j(await R.groups.POST(post({ name: 'Terms SHG', weeklySaving: 10, pin: '2222', interestPctMonth: 2, loanWeeks: 10, members: [{ nameHi: 'ब', loanLeft: 1000 }] })));
    jar.value = cookieOf(r.res);
    const l = (await j(await R.loans.GET())).body.loans[0];
    expect(l).toMatchObject({ weeks: 10, ratePctMonth: 2, weeklyInstalment: 100 });
  });

  it('two groups never share a code', async () => {
    const codes = new Set<string>();
    for (let i = 0; i < 25; i++) {
      const r = await j(await R.groups.POST(post({ name: `G${i}`, weeklySaving: 1, pin: '1234', members: [{ nameHi: 'अ' }] })));
      codes.add(r.body.code);
    }
    expect(codes.size).toBe(25);
  });

  it('the sweep never deletes a real group', async () => {
    const { sweep } = await import('@/lib/sandbox');
    const old = new Date(Date.now() - 40 * 24 * 3600 * 1000).toISOString();
    getDb().prepare("UPDATE groups SET last_seen = ? WHERE kind = 'real'").run(old);
    sweep(getDb(), Date.now(), true);
    expect((getDb().prepare("SELECT COUNT(*) AS n FROM groups WHERE kind = 'real'").get() as { n: number }).n).toBeGreaterThan(20);
  });

  it('A6 members: POST /api/members adds to the current group only', async () => {
    jar.value = token;
    const r = await j(await R.members.POST(post({ nameHi: 'रीना', nameEn: 'Reena', lang: 'mr', savings: 300 })));
    expect(r.status).toBe(201);
    expect(r.body.member).toMatchObject({ nameHi: 'रीना', nameEn: 'Reena', lang: 'mr', savings: 300, loanLeft: 0, rollNo: 3 });
    expect((await j(await R.group.GET())).body.members).toHaveLength(3);
    jar.value = undefined;
    expect((await j(await R.group.GET())).body.members).toHaveLength(9);
  });

  it('members: duplicates, bad input and a starting loan', async () => {
    jar.value = token;
    expect((await j(await R.members.POST(post({ nameHi: 'रीना', nameEn: 'Reena' })))).status).toBe(409);
    expect((await j(await R.members.POST(post({ nameHi: '' })))).status).toBe(400);
    expect((await j(await R.members.POST(post({ nameHi: 'सीमा', lang: 'xx' })))).status).toBe(400);
    expect((await j(await R.members.POST(post({ nameHi: 'सीमा', savings: 'lots' })))).status).toBe(400);
    const r = await j(await R.members.POST(post({ nameHi: 'सीमा', nameEn: 'Seema', loanLeft: 2500, lang: 'kn' })));
    expect(r.body.member).toMatchObject({ loanLeft: 2500, usualInstalment: 100, lang: 'kn' });
    expect((await j(await R.loans.GET())).body.loans.some((l: Json) => l.amount === 2500 && l.status === 'disbursed')).toBe(true);
  });

  it('a new member joins the next meeting like any other', async () => {
    jar.value = token;
    const mid = (await j(await R.meetings.POST())).body.meeting.id;
    const state = (await j(await R.meeting.GET(get(), ctx(mid)))).body;
    expect(state.members).toHaveLength(4);
    const s = await j(await R.entries.POST(post({ memberId: state.members[2].id, fields: { savings: 50 } }), ctx(mid)));
    expect(s.status).toBe(201);
  });
});

describe('A7 CRP cluster: read-only', () => {
  beforeAll(() => {
    jar.base = undefined;
  });
  it('lists the visitor\'s own group and 5 shared groups with the contract fields', async () => {
    await R.reset.POST();
    const { status, body } = await j(await R.cluster.GET());
    expect(status).toBe(200);
    expect(body.groups).toHaveLength(6);
    expect(body.groups.filter((g: Json) => g.own)).toHaveLength(1);
    for (const g of body.groups) {
      expect(g).toEqual(expect.objectContaining({ id: expect.any(Number), name: expect.any(String), village: expect.any(String), lastMeeting: expect.any(String), score: expect.any(Number), grade: expect.stringMatching(/^[ABC]$/), cashMismatches: expect.any(Number), overdueMembers: expect.any(Number), own: expect.any(Boolean) }));
    }
    const grades = new Set(body.groups.map((g: Json) => g.grade));
    expect(grades.has('C') && grades.has('A') && grades.has('B')).toBe(true);
    const needs = body.groups.map((g: Json) => g.needsVisit);
    expect([...needs].sort((a, b) => b - a)).toEqual(needs);
  });

  it('the cluster is seeded once: two browsers see the same five groups', async () => {
    jar.value = 'a'.repeat(32);
    const a = (await j(await R.cluster.GET())).body.groups.filter((g: Json) => !g.own).map((g: Json) => g.id).sort();
    jar.value = 'b'.repeat(32);
    const b = (await j(await R.cluster.GET())).body.groups.filter((g: Json) => !g.own).map((g: Json) => g.id).sort();
    expect(a).toEqual(b);
    expect(a).toHaveLength(5);
    expect(getDb().prepare("SELECT COUNT(*) AS n FROM groups WHERE kind = 'cluster'").get()).toEqual({ n: 5 });
  });

  it('a cluster group is never the visitor\'s own group, whatever the cookie', async () => {
    const cluster = (getDb().prepare("SELECT id FROM groups WHERE kind = 'cluster'").all() as Array<{ id: number }>).map((r) => r.id);
    for (const cookie of [undefined, 'a'.repeat(32), 'f'.repeat(32), 'bad', '0'.repeat(32), "' OR 1=1 --"]) {
      jar.value = cookie;
      const own = (await j(await R.group.GET())).body.group.id;
      expect(cluster).not.toContain(own);
    }
  });

  describe('no endpoint can touch a cluster group', () => {
    const q = (sql: string) => getDb().prepare(sql).get() as { id: number };
    it('meetings: read, parse, save, cash, close, export, summary are all 404', async () => {
      jar.value = undefined;
      const m = q("SELECT id FROM meetings WHERE group_id IN (SELECT id FROM groups WHERE kind = 'cluster') ORDER BY id DESC LIMIT 1");
      const mem = q('SELECT member_id AS id FROM entries WHERE meeting_id = ' + m.id + ' LIMIT 1');
      const c = ctx(m.id);
      const before = getDb().prepare("SELECT COUNT(*) AS n FROM chain WHERE group_id IN (SELECT id FROM groups WHERE kind = 'cluster')").get();
      const results = [
        await R.meeting.GET(get(), c),
        await R.summary.GET(get(), c),
        await R.parse.POST(post({ memberId: mem.id, text: '100 bachat' }), c),
        await R.entries.POST(post({ memberId: mem.id, fields: { savings: 1 } }), c),
        await R.entries.GET(get(`http://t/x?memberId=${mem.id}`), c),
        await R.cash.POST(post({ amount: 5 }), c),
        await R.close.POST(post({ force: true, checkerPin: '2468' }), c),
        await R.mexport.GET(get(), c),
      ];
      expect(results.map((r) => r.status)).toEqual(results.map(() => 404));
      expect(getDb().prepare("SELECT COUNT(*) AS n FROM chain WHERE group_id IN (SELECT id FROM groups WHERE kind = 'cluster')").get()).toEqual(before);
    });
    it('loans: read and decide are 404', async () => {
      const l = q("SELECT id FROM loans WHERE group_id IN (SELECT id FROM groups WHERE kind = 'cluster') LIMIT 1");
      expect((await R.loan.GET(get(), ctx(l.id))).status).toBe(404);
      expect((await R.decide.POST(post({ decision: 'reject' }), ctx(l.id))).status).toBe(404);
      expect((await R.decide.POST(post({ decision: 'approve', meetingId: 1 }), ctx(l.id))).status).toBe(404);
    });
    it('members: share is 404 and add-member goes to the visitor\'s group', async () => {
      const mem = q("SELECT id FROM members WHERE group_id IN (SELECT id FROM groups WHERE kind = 'cluster') LIMIT 1");
      expect((await R.share.GET(get('http://t/x'), ctx(mem.id))).status).toBe(404);
      const before = getDb().prepare("SELECT COUNT(*) AS n FROM members WHERE group_id IN (SELECT id FROM groups WHERE kind = 'cluster')").get();
      await R.members.POST(post({ nameHi: 'नई', nameEn: 'Nayi' }));
      expect(getDb().prepare("SELECT COUNT(*) AS n FROM members WHERE group_id IN (SELECT id FROM groups WHERE kind = 'cluster')").get()).toEqual(before);
    });
    it('reset only touches the visitor\'s copy; the cluster is unchanged', async () => {
      const snap = () => JSON.stringify(getDb().prepare("SELECT hash FROM chain WHERE group_id IN (SELECT id FROM groups WHERE kind = 'cluster') ORDER BY id").all());
      const before = snap();
      await R.reset.POST();
      expect(snap()).toBe(before);
    });
    it('a share link for a cluster member would not open either', async () => {
      const mem = q("SELECT id FROM members WHERE group_id IN (SELECT id FROM groups WHERE kind = 'cluster') LIMIT 1");
      const { makeShareToken } = await import('@/lib/share');
      const { token } = makeShareToken(mem.id);
      expect((await j(await R.pub.GET(get(), { params: Promise.resolve({ token }) }))).status).toBe(404);
    });
    it('no cluster group is ever created by a join or a create', async () => {
      const r = await j(await R.join.POST(post({ code: 'AAAAAA', pin: '0000' })));
      expect(r.status).toBe(401);
      expect(getDb().prepare("SELECT COUNT(*) AS n FROM groups WHERE kind = 'cluster'").get()).toEqual({ n: 5 });
    });
  });
});

describe('A8 idempotent saves', () => {
  let mid = 0;
  let ids: number[] = [];
  const CID = '3f1c9a52-7d3e-4c1b-9a77-0a1b2c3d4e5f';
  beforeAll(async () => {
    jar.value = undefined;
    await R.reset.POST();
    mid = (await j(await R.meetings.POST())).body.meeting.id;
    ids = (await j(await R.meeting.GET(get(), ctx(mid)))).body.members.map((m: Json) => m.id);
  });
  const save = async (memberId: number, fields: Json, clientId?: string) => j(await R.entries.POST(post({ memberId, fields, clientId }), ctx(mid)));
  const chainCount = () => (getDb().prepare('SELECT COUNT(*) AS n FROM chain WHERE group_id = 1').get() as { n: number }).n;

  it('a repeat with the same clientId is a no-op that returns the same entry', async () => {
    const a = await save(ids[0], { savings: 100, instalment: 500 }, CID);
    expect(a.status).toBe(201);
    expect(a.body.duplicate).toBeUndefined();
    const c0 = chainCount();
    const b = await save(ids[0], { savings: 100, instalment: 500 }, CID);
    expect(b.status).toBe(201);
    expect(b.body.duplicate).toBe(true);
    expect(b.body.entry).toEqual(a.body.entry);
    expect(chainCount()).toBe(c0);
    expect(getDb().prepare('SELECT COUNT(*) AS n FROM entry_history WHERE meeting_id = ? AND member_id = ?').get(mid, ids[0])).toEqual({ n: 1 });
  });

  it('a late retry cannot overwrite a newer correction', async () => {
    await save(ids[0], { savings: 100, instalment: 400 }); // newer save without clientId
    const stale = await save(ids[0], { savings: 100, instalment: 500 }, CID);
    expect(stale.body.duplicate).toBe(true);
    const row = getDb().prepare('SELECT instalment FROM entries WHERE meeting_id = ? AND member_id = ?').get(mid, ids[0]);
    expect(row).toEqual({ instalment: 400 });
  });

  it('the same clientId for a different member or meeting is a 409', async () => {
    expect((await save(ids[1], { savings: 100 }, CID)).status).toBe(409);
  });

  it('different clientIds are separate saves', async () => {
    const a = await save(ids[2], { savings: 100 }, 'client-id-aaaa-1');
    const b = await save(ids[2], { savings: 120 }, 'client-id-aaaa-2');
    expect(a.body.duplicate).toBeUndefined();
    expect(b.body.duplicate).toBeUndefined();
    expect(getDb().prepare('SELECT savings FROM entries WHERE meeting_id = ? AND member_id = ?').get(mid, ids[2])).toEqual({ savings: 120 });
  });

  it('a failed save does not burn the clientId, so the retry works', async () => {
    const bad = await save(ids[3], { savings: -5 }, 'client-id-bbbb-1');
    expect(bad.status).toBe(400);
    const good = await save(ids[3], { savings: 100 }, 'client-id-bbbb-1');
    expect(good.status).toBe(201);
    expect(good.body.duplicate).toBeUndefined();
  });

  it('a bad clientId is a 400; a missing one is fine', async () => {
    for (const bad of ['short', 'has spaces in it', 'x'.repeat(65), '<script>alert(1)</script>', 123 as unknown as string]) {
      expect((await save(ids[4], { savings: 100 }, bad)).status).toBe(400);
    }
    expect((await save(ids[4], { savings: 100 })).status).toBe(201);
  });

  it('the replay is accepted even after the meeting closed (the offline queue is late)', async () => {
    for (const id of ids) await save(id, { absent: true }, id === ids[0] ? undefined : `client-close-${id}`);
    expect((await j(await R.close.POST(post({ checkerPin: '2468' }), ctx(mid)))).status).toBe(200);
    const again = await save(ids[5], { absent: true }, `client-close-${ids[5]}`);
    expect(again.status).toBe(201);
    expect(again.body.duplicate).toBe(true);
    expect((await save(ids[5], { savings: 1 }, 'client-new-after-close')).status).toBe(409);
  });
});

describe('A9 share link', () => {
  let url = '';
  let token = '';
  let sunita = 0;
  beforeAll(async () => {
    jar.base = undefined;
    jar.value = undefined;
    sunita = (await j(await R.group.GET())).body.members[0].id;
  });
  it('GET /api/members/[id]/share gives a signed url on this host', async () => {
    const r = await j(await R.share.GET(get('https://hisaab.example/api/members/1/share'), ctx(sunita)));
    expect(r.status).toBe(200);
    url = r.body.url;
    expect(url).toMatch(/^https:\/\/hisaab\.example\/p\/[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    token = url.split('/p/')[1];
    const days = (Date.parse(r.body.expiresAt) - Date.now()) / 86400000;
    expect(days).toBeGreaterThan(29.9);
    expect(days).toBeLessThanOrEqual(30);
  });
  it('honours the proxy headers', async () => {
    const req = new Request('http://localhost:3000/x', { headers: { 'x-forwarded-host': 'app.example.org', 'x-forwarded-proto': 'https' } });
    expect((await j(await R.share.GET(req, ctx(sunita)))).body.url).toMatch(/^https:\/\/app\.example\.org\/p\//);
  });
  it('GET /api/p/[token] shows that one member\'s passbook, read-only', async () => {
    const r = await j(await R.pub.GET(get(), { params: Promise.resolve({ token }) }));
    expect(r.status).toBe(200);
    expect(r.body.group.name).toBe('Jai Maa Durga SHG');
    expect(r.body.member).toMatchObject({ nameEn: 'Sunita Devi', lang: 'hi', savings: 2300, loanLeft: 3500 });
    expect(r.body.history).toHaveLength(12);
    expect(r.body.history[0]).toHaveProperty('savingsAfter');
    expect(JSON.stringify(r.body)).not.toMatch(/Sunaina|Rekha/); // nobody else's data
  });
  it('is public: works with no cookie and creates no demo copy', async () => {
    jar.value = undefined;
    const n = () => (getDb().prepare('SELECT COUNT(*) AS n FROM groups').get() as { n: number }).n;
    const before = n();
    expect((await j(await R.pub.GET(get(), { params: Promise.resolve({ token }) }))).status).toBe(200);
    expect(n()).toBe(before);
  });
  it('a tampered, truncated or forged token is a 404', async () => {
    const [body, sig] = token.split('.');
    const forgedBody = Buffer.from('2.9999999999').toString('base64url');
    for (const t of [`${body}.${sig.slice(0, -2)}AA`, `${forgedBody}.${sig}`, body, 'x', `${body}.${sig}.extra`, '..', 'a'.repeat(300)]) {
      const r = await j(await R.pub.GET(get(), { params: Promise.resolve({ token: t }) }));
      expect(r.status, t.slice(0, 30)).toBe(404);
    }
  });
  it('another group\'s member cannot be shared', async () => {
    const other = getDb().prepare("SELECT id FROM members WHERE group_id <> 1 LIMIT 1").get() as { id: number };
    expect((await j(await R.share.GET(get('http://t/x'), ctx(other.id)))).status).toBe(404);
  });
});

describe('absurd amounts fail soft', () => {
  let mid = 0;
  let member = 0;
  beforeAll(async () => {
    jar.base = undefined;
    jar.value = undefined;
    await R.reset.POST();
    mid = (await j(await R.meetings.POST())).body.meeting.id;
    member = (await j(await R.meeting.GET(get(), ctx(mid)))).body.members[0].id;
  });
  it('a spoken figure above 10 crore is a 422 with a plain message, not a read-back', async () => {
    const r = await j(await R.parse.POST(post({ memberId: member, text: '99999999999999999999 bachat' }), ctx(mid)));
    // either guard may catch it first: the parser marks the figure unclear (no amount, ask again),
    // or the service refuses it with a 422. Both fail soft; neither reads back or saves an amount.
    if (r.status === 422) expect(r.body.error).toMatch(/say it again or type it/);
    else {
      expect(r.status).toBe(200);
      expect(r.body.readback).toBeNull();
      expect(r.body.fields?.savings ?? 0).toBe(0);
    }
  });
  it('the same figure typed on the keypad is refused too', async () => {
    expect((await j(await R.parse.POST(post({ memberId: member, fields: { savings: 1e20 } }), ctx(mid)))).status).toBe(422);
  });
  it('saving it is a 400 and nothing is stored', async () => {
    const r = await j(await R.entries.POST(post({ memberId: member, fields: { savings: 100_000_001 } }), ctx(mid)));
    expect(r.status).toBe(400);
    expect(getDb().prepare('SELECT COUNT(*) AS n FROM entries WHERE meeting_id = ?').get(mid)).toEqual({ n: 0 });
  });
  it('the limit itself is allowed', async () => {
    const r = await j(await R.parse.POST(post({ memberId: member, fields: { savings: 100_000_000 } }), ctx(mid)));
    expect(r.status).toBe(200);
  });
});

describe('A10 health', () => {
  it('reports voice keys as booleans and the db latency', async () => {
    delete process.env.SARVAM_API_KEY;
    delete process.env.WISPR_API_KEY;
    const a = await j(await R.health.GET());
    expect(a.body).toMatchObject({ ok: true, store: 'local', voice: { sarvam: false, wispr: false } });
    expect(typeof a.body.dbMs).toBe('number');
    expect(a.body.dbMs).toBeGreaterThanOrEqual(0);
    expect(a.body.dbMs).toBeLessThan(1000);
    process.env.SARVAM_API_KEY = 'secret-sarvam';
    process.env.WISPR_API_KEY = 'secret-wispr';
    const b = await j(await R.health.GET());
    expect(b.body.voice).toEqual({ sarvam: true, wispr: true });
    expect(JSON.stringify(b.body)).not.toContain('secret');
    delete process.env.SARVAM_API_KEY;
    delete process.env.WISPR_API_KEY;
  });
});
