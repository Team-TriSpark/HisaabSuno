/**
 * End-to-end: a full meeting through the real route handlers on a temp SQLite file.
 * start -> 8 members (absentee, a correction, a name choice, a kisht-or-bachat choice) -> summary
 * -> cash mismatch -> close -> final balances -> lock -> register -> passbook -> reset.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hisaab-e2e-'));
process.env.DATABASE_PATH = path.join(tmp, 'e2e.db');

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any

let routes: {
  group: typeof import('@/app/api/group/route');
  reset: typeof import('@/app/api/reset/route');
  meetings: typeof import('@/app/api/meetings/route');
  meeting: typeof import('@/app/api/meetings/[id]/route');
  parse: typeof import('@/app/api/meetings/[id]/parse/route');
  entries: typeof import('@/app/api/meetings/[id]/entries/route');
  summary: typeof import('@/app/api/meetings/[id]/summary/route');
  cash: typeof import('@/app/api/meetings/[id]/cash/route');
  close: typeof import('@/app/api/meetings/[id]/close/route');
};

beforeAll(async () => {
  routes = {
    group: await import('@/app/api/group/route'),
    reset: await import('@/app/api/reset/route'),
    meetings: await import('@/app/api/meetings/route'),
    meeting: await import('@/app/api/meetings/[id]/route'),
    parse: await import('@/app/api/meetings/[id]/parse/route'),
    entries: await import('@/app/api/meetings/[id]/entries/route'),
    summary: await import('@/app/api/meetings/[id]/summary/route'),
    cash: await import('@/app/api/meetings/[id]/cash/route'),
    close: await import('@/app/api/meetings/[id]/close/route'),
  };
});

afterAll(async () => {
  const { getDb } = await import('@/lib/db');
  getDb().close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

const ctx = (id: number) => ({ params: Promise.resolve({ id: String(id) }) });
const post = (body: unknown) => new Request('http://test/api', { method: 'POST', body: JSON.stringify(body) });
async function read(res: Response): Promise<{ status: number; body: Json }> {
  return { status: res.status, body: await res.json() };
}

describe('full meeting', () => {
  let meetingId = 0;
  let ids: number[] = [];

  it('home: group, 9 members, 12 past meetings, totals, no open meeting', async () => {
    const { status, body } = await read(await routes.group.GET());
    expect(status).toBe(200);
    expect(body.group).toMatchObject({ name: 'Jai Maa Durga SHG', weeklySaving: 100 });
    expect(body.members).toHaveLength(9);
    expect(body.totalSavings).toBe(15600);
    expect(body.loansOutstanding).toBe(18500);
    expect(body.openMeeting).toBeNull();
    expect(body.pastMeetings).toHaveLength(12);
    ids = body.members.map((m: Json) => m.id);
  });

  it('start meeting; starting again resumes the same one', async () => {
    const a = await read(await routes.meetings.POST());
    expect(a.status).toBe(201);
    expect(a.body.resumed).toBe(false);
    meetingId = a.body.meeting.id;
    const b = await read(await routes.meetings.POST());
    expect(b.body.resumed).toBe(true);
    expect(b.body.meeting.id).toBe(meetingId);
  });

  const preview = async (memberId: number, extra: Json) =>
    (await read(await routes.parse.POST(post({ memberId, ...extra }), ctx(meetingId)))).body;
  const save = async (memberId: number, fields: Json, history: Json[] = []) =>
    read(await routes.entries.POST(post({ memberId, fields, history }), ctx(meetingId)));

  it('1 Sunita: spoken in Chrome style, read-back matches the spec, no warnings', async () => {
    const p = await preview(ids[0], { text: 'सुनीता 100 बचत 500 क़िस्त' });
    expect(p.memberId).toBe(ids[0]);
    expect(p.fields).toEqual({ savings: 100, instalment: 500, interest: 0, fine: 0, loanRequest: 0, absent: false });
    expect(p.projected).toEqual({ savings: 2400, loanLeft: 3000 });
    expect(p.warnings).toEqual([]);
    expect(p.readback.text).toBe(
      'सुनीता जी, आज आपने 100 रुपये बचत और 500 रुपये किस्त जमा की। अब आपकी कुल बचत 2,400 रुपये और बाकी लोन 3,000 रुपये है। सही है?',
    );
    expect((await save(ids[0], p.fields, [{ transcript: 'सुनीता 100 बचत 500 क़िस्त', fields: p.parse.fields }])).status).toBe(201);
  });

  it('2 Sunaina (sounds like Sunita): named by roman text while Sunita is highlighted', async () => {
    const p = await preview(ids[0], { text: 'Sunaina 100 bachat' });
    expect(p.memberId).toBe(ids[1]);
    expect(p.fields.savings).toBe(100);
    await save(p.memberId, p.fields);
  });

  it('3 Rekha: absent', async () => {
    const p = await preview(ids[2], { text: 'Rekha aaj nahi aayi' });
    expect(p.fields.absent).toBe(true);
    expect(p.readback.text).toBe('रेखा जी आज अनुपस्थित हैं। सही है?');
    await save(ids[2], p.fields);
  });

  it('4 Meena: read back in Marathi', async () => {
    const p = await preview(ids[3], { text: 'sau bachat' });
    expect(p.readback.lang).toBe('mr');
    expect(p.readback.text).toContain('मीना ताई');
    await save(ids[3], p.fields);
  });

  it('5 Kamla: wrong instalment, warning, voice correction, correction history kept', async () => {
    const first = await preview(ids[4], { text: '100 bachat 400 kisht' });
    expect(first.warnings.map((w: Json) => w.code)).toContain('instalment_differs');
    expect(first.readback.text).toContain('आम तौर पर किस्त 500 रुपये होती है');
    const fix = await preview(ids[4], { text: 'nahi kisht 500', base: first.fields });
    expect(fix.parse.intent).toBe('reject');
    expect(fix.fields).toMatchObject({ savings: 100, instalment: 500 });
    expect(fix.warnings).toEqual([]);
    await save(ids[4], fix.fields, [
      { transcript: '100 bachat 400 kisht', fields: first.parse.fields },
      { transcript: 'nahi kisht 500', fields: fix.parse.fields },
    ]);
    const h = (await read(await routes.entries.GET(new Request(`http://test/api?memberId=${ids[4]}`), ctx(meetingId)))).body;
    expect(h.map((x: Json) => x.kind)).toEqual(['spoken', 'spoken', 'saved']);
    expect(h[0].fields).toMatchObject({ instalment: 400 });
    expect(h[1].transcript).toBe('nahi kisht 500');
    expect(h[2].fields).toMatchObject({ savings: 100, instalment: 500 });
  });

  it('6 Rani: savings and a fine', async () => {
    const p = await preview(ids[5], { text: 'Rani ne 100 bachat 50 jurmana diya' });
    expect(p.fields).toMatchObject({ savings: 100, fine: 50 });
    await save(ids[5], p.fields);
  });

  it('7 Shabnam: "500 diye" asks kisht or bachat, then a loan request is added by correction', async () => {
    const p = await preview(ids[6], { text: '500 diye' });
    expect(p.needs).toBe('amount-category');
    expect(p.readback).toBeNull();
    expect(p.parse.ambiguousAmount).toEqual({ amount: 500, options: ['instalment', 'savings'] });
    const chosen = await preview(ids[6], { fields: { ...p.fields, instalment: 500 } });
    expect(chosen.needs).toBeNull();
    expect(chosen.warnings.map((w: Json) => w.code)).toEqual(['not_said']);
    const more = await preview(ids[6], { text: 'bachat 100 aur 5000 loan chahiye', base: chosen.fields });
    expect(more.fields).toMatchObject({ savings: 100, instalment: 500, loanRequest: 5000 });
    expect(more.warnings).toEqual([]);
    await save(ids[6], more.fields);
  });

  it('a mumbled name asks which member; nothing is read back yet', async () => {
    const p = await preview(ids[7], { text: 'Sunena 100 bachat' });
    expect(p.needs).toBe('name');
    expect(p.parse.nameMatch.candidates.sort()).toEqual([ids[0], ids[1]].sort());
    expect(p.readback).toBeNull();
  });

  it('summary with Geeta and Lakshmi still pending warns and refuses to close', async () => {
    const s = (await read(await routes.summary.GET(new Request('http://test'), ctx(meetingId)))).body;
    expect(s.pending.map((m: Json) => m.id)).toEqual([ids[7], ids[8]]);
    expect(s.absent.map((m: Json) => m.id)).toEqual([ids[2]]);
    const c = await read(await routes.close.POST(post({ checkerPin: '2468' }), ctx(meetingId)));
    expect(c.status).toBe(409);
    expect(c.body.pending).toHaveLength(2);
  });

  it('8 Geeta: Bengali read-back, saved', async () => {
    const p = await preview(ids[7], { text: 'Geeta 100 bachat' });
    expect(p.readback.lang).toBe('bn');
    expect(p.readback.text).toContain('গীতা দি');
    await save(ids[7], p.fields);
  });

  it('9 Lakshmi (Kannada speaker): saved with the keypad fields', async () => {
    const r = await save(ids[8], { savings: 100, instalment: 500 });
    expect(r.status).toBe(201);
  });

  let expected = 0;
  it('summary totals and expected cash', async () => {
    const s = (await read(await routes.summary.GET(new Request('http://test'), ctx(meetingId)))).body;
    expect(s.totals).toEqual({ savings: 800, instalment: 2000, interest: 0, fine: 50, loanRequest: 5000, present: 8, absent: 1, disbursed: 0 });
    expect(s.expected).toBe(2850);
    expect(s.loanRequests).toHaveLength(1); // Shabnam's 5000 waits for the vote
    expect(s.pending).toEqual([]);
    expect(s.cash).toBeNull();
    expected = s.expected;
  });

  it('cash short by 50, then extra by 50 after a recount, then short again', async () => {
    const a = await read(await routes.cash.POST(post({ text: 'do hazaar aath sau' }), ctx(meetingId)));
    expect(a.body.amount).toBe(2800);
    expect(a.body.check).toMatchObject({ expected, counted: 2800, difference: -50, status: 'short' });
    expect(a.body.textHi).toBe('₹50 कम है');
    const b = await read(await routes.cash.POST(post({ text: '2,900' }), ctx(meetingId)));
    expect(b.body.textHi).toBe('₹50 ज़्यादा है');
    const bad = await read(await routes.cash.POST(post({ text: 'pata nahi' }), ctx(meetingId)));
    expect(bad.status).toBe(422);
    const c = await read(await routes.cash.POST(post({ amount: 2800 }), ctx(meetingId)));
    expect(c.body.check.status).toBe('short');
  });

  it('close: balances update, meeting locks', async () => {
    const c = await read(await routes.close.POST(post({ checkerPin: '2468' }), ctx(meetingId)));
    expect(c.status).toBe(200);
    expect(c.body.meeting.status).toBe('closed');
    expect(c.body.cash).toMatchObject({ difference: -50 });

    const g = (await read(await routes.group.GET())).body;
    const bal = Object.fromEntries(g.members.map((m: Json) => [m.nameEn, [m.savings, m.loanLeft]]));
    expect(bal).toEqual({
      'Sunita Devi': [2400, 3000],
      'Sunaina Kumari': [1900, 0],
      'Rekha Yadav': [2000, 6000], // absent: unchanged
      'Meena Patil': [1600, 0],
      'Kamla Devi': [2700, 1500],
      'Rani Kumari': [1000, 0],
      'Shabnam Bano': [1800, 3500],
      'Geeta Mahato': [1300, 0],
      'Lakshmi Gowda': [1700, 2500],
    });
    expect(g.totalSavings).toBe(15600 + 800);
    expect(g.loansOutstanding).toBe(18500 - 2000);
    expect(g.openMeeting).toBeNull();
    expect(g.pastMeetings).toHaveLength(13);
    expect(g.pastMeetings[0]).toMatchObject({ id: meetingId, expected: 2850 });
  });

  it('a closed meeting is locked', async () => {
    expect((await save(ids[0], { savings: 100 })).status).toBe(409);
    expect((await read(await routes.close.POST(post({ checkerPin: '2468' }), ctx(meetingId)))).status).toBe(409);
    expect((await read(await routes.cash.POST(post({ amount: 1 }), ctx(meetingId)))).status).toBe(409);
    expect((await read(await routes.parse.POST(post({ memberId: ids[0], text: '100 bachat' }), ctx(meetingId)))).status).toBe(409);
  });

  it('register rows and totals', async () => {
    const { register } = await import('@/lib/service');
    const { getDb } = await import('@/lib/db');
    const r = register(getDb(), meetingId);
    expect(r.rows).toHaveLength(9);
    expect(r.rows[0]).toMatchObject({ sNo: 1, status: 'present', savings: 100, totalSavings: 2400, instalment: 500, loanLeft: 3000 });
    expect(r.rows[2]).toMatchObject({ status: 'absent', savings: 0, totalSavings: 2000, loanLeft: 6000 });
    expect(r.totals).toMatchObject({ savings: 800, instalment: 2000, fine: 50, totalSavings: 16400, loanLeft: 16500 });
    expect(r.cashCounted).toBe(2800);
    expect(r.seal.ok).toBe(true);
    expect(r.seal.hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('passbook shows the closed meeting', async () => {
    const { passbook } = await import('@/lib/service');
    const { getDb } = await import('@/lib/db');
    const p = passbook(getDb(), ids[0]);
    expect(p.member.savings).toBe(2400);
    expect(p.history).toHaveLength(13);
    expect(p.history[0]).toMatchObject({ savings: 100, instalment: 500, savingsAfter: 2400, loanAfter: 3000 });
  });

  it('bad ids and members are refused', async () => {
    expect((await read(await routes.meeting.GET(new Request('http://t'), ctx(9999)))).status).toBe(404);
    expect((await read(await routes.summary.GET(new Request('http://t'), ctx(-1)))).status).toBe(400);
  });

  it('reset demo restores the data', async () => {
    const r = await read(await routes.reset.POST());
    expect(r.status).toBe(200);
    const g = (await read(await routes.group.GET())).body;
    expect(g.totalSavings).toBe(15600);
    expect(g.pastMeetings).toHaveLength(12);
    expect(g.members).toHaveLength(9);
  });
});
