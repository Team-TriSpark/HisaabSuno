/** Loan brief: the facts read to the group before a loan vote (pure), then against a real database. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openDb, type DB } from '@/lib/db';
import { buildBrief, briefFacts, LATE_WARN, RATIO_WARN, withBriefs, type BriefFacts } from '@/lib/loanbrief';
import { listLoans } from '@/lib/loans';
import type { ScoreInput } from '@/lib/score';
import { listMembers, saveEntry, startMeeting } from '@/lib/service';

const base: BriefFacts = {
  nameHi: 'रेखा',
  nameEn: 'Rekha',
  amount: 2000,
  savings: 2400,
  loanLeft: 0,
  late: 0,
  counted: 12,
  pastLoans: 0,
  waiting: 0,
  weeklyPrincipal: 80,
  weeklyInterest: 9,
};

describe('buildBrief (pure)', () => {
  it('a clean first-time borrower gets no flags and a good-record close', () => {
    const b = buildBrief(base);
    expect(b.flags).toEqual([]);
    expect(b.lines.every((l) => !l.warn)).toBe(true);
    expect(b.speech.en).toContain('Never late on an instalment in the last 12 meetings.');
    expect(b.speech.en).toContain('This is her first loan.');
    expect(b.speech.en).toMatch(/Her record is good\.$/);
    expect(b.speech.hi).toMatch(/रिकॉर्ड ठीक है।$/);
  });

  it('a late payer is flagged and the group is asked to think', () => {
    const b = buildBrief({ ...base, late: LATE_WARN + 1, loanLeft: 1500 });
    expect(b.flags).toEqual(expect.arrayContaining(['late', 'owes']));
    expect(b.speech.en).toContain(`${LATE_WARN + 1} times in the last 12 meetings`);
    expect(b.speech.en).toContain('She still owes 1500 rupees');
    expect(b.speech.en).toMatch(/Please think before you decide\.$/);
  });

  it('one late meeting is said but not flagged', () => {
    const b = buildBrief({ ...base, late: 1 });
    expect(b.flags).not.toContain('late');
    expect(b.speech.en).toContain('1 time in the last');
  });

  it(`a loan above ${RATIO_WARN} times savings is flagged with the ratio`, () => {
    const b = buildBrief({ ...base, amount: 10000, savings: 2000 });
    expect(b.flags).toContain('ratio');
    expect(b.speech.en).toContain('5 times her savings');
    expect(b.speech.hi).toContain('5 गुना');
    expect(buildBrief({ ...base, amount: 8000, savings: 2000 }).flags).not.toContain('ratio'); // exactly 4x is fine
    expect(buildBrief({ ...base, amount: 5000, savings: 2000 }).speech.en).toContain('2.5 times');
  });

  it('no savings is said plainly and flagged', () => {
    const b = buildBrief({ ...base, savings: 0 });
    expect(b.flags).toContain('ratio');
    expect(b.speech.en).toContain('She has no savings yet.');
  });

  it('a repeat borrower while others wait is a turn warning', () => {
    const b = buildBrief({ ...base, pastLoans: 2, waiting: 6 });
    expect(b.flags).toContain('turn');
    expect(b.speech.en).toContain('She has had 2 loans before. 6 members have no loan yet.');
    expect(b.speech.hi).toContain('6 सदस्यों के पास अभी कोई लोन नहीं है');
    expect(buildBrief({ ...base, pastLoans: 0, waiting: 6 }).flags).not.toContain('turn'); // her first loan: her turn
  });

  it('the card writes ₹ with Indian grouping; the speech says plain rupees', () => {
    const b = buildBrief({ ...base, savings: 125000, weeklyPrincipal: 320, weeklyInterest: 18 });
    expect(b.lines[0].en).toContain('₹1,25,000');
    expect(b.lines[0].hi).toContain('₹1,25,000');
    expect(b.speech.en).toContain('has saved 125000 rupees');
    expect(b.speech.en).not.toContain('₹');
    expect(b.lines.at(-1)!.en).toContain('₹320 plus ₹18 interest');
    expect(b.speech.hi).toContain('320 रुपये किस्त और 18 रुपये ब्याज');
    expect(buildBrief({ ...base, weeklyPrincipal: 100, weeklyInterest: 0 }).speech.en).toContain('Each week 100 rupees.');
  });

  it('no closed meetings: the repayment line is left out, not invented', () => {
    const b = buildBrief({ ...base, counted: 0 });
    expect(b.speech.en).not.toMatch(/late|meetings/i);
  });

  it('every amount in the speech is a number from the facts', () => {
    const f = { ...base, amount: 7000, savings: 1234, loanLeft: 321, weeklyPrincipal: 280, weeklyInterest: 17, late: 3, pastLoans: 1, waiting: 4 };
    const nums = buildBrief(f).speech.en.match(/\d+(\.\d+)?/g)!.map(Number);
    const allowed = new Set([f.savings, f.loanLeft, f.late, f.counted, f.pastLoans, f.waiting, f.weeklyPrincipal, f.weeklyInterest, Math.round((f.amount / f.savings) * 10) / 10]);
    for (const n of nums) expect(allowed.has(n)).toBe(true);
  });
});

describe('briefFacts (pure)', () => {
  const input: ScoreInput = {
    today: '2026-12-13',
    weeklySaving: 100,
    members: [
      { id: 1, nameHi: 'रेखा', nameEn: 'Rekha', savings: 2000, loanLeft: 500 },
      { id: 2, nameHi: 'सुनैना', nameEn: 'Sunaina', savings: 1500, loanLeft: 0 },
      { id: 3, nameHi: 'गीता', nameEn: 'Geeta', savings: 1800, loanLeft: 0 },
      { id: 4, nameHi: 'मीना', nameEn: 'Meena', savings: 900, loanLeft: 0 },
    ],
    meetings: [
      { date: '2026-12-06', cashMatch: true, pending: 0, entries: [{ memberId: 1, absent: false, savings: 100, instalment: 0, due: 100 }] },
      { date: '2026-11-29', cashMatch: true, pending: 0, entries: [{ memberId: 1, absent: true, savings: 0, instalment: 0, due: 100 }] },
      { date: '2026-11-22', cashMatch: true, pending: 0, entries: [{ memberId: 1, absent: false, savings: 100, instalment: 100, due: 100 }] },
    ],
    borrowedInWindow: [4],
  };

  it('counts late meetings, past loans and members waiting', () => {
    const f = briefFacts({ id: 9, memberId: 1, amount: 5000, weeks: 25, ratePctMonth: 1 }, input, [
      { id: 3, memberId: 1, status: 'closed', outstanding: 0 },
      { id: 5, memberId: 1, status: 'disbursed', outstanding: 500 },
      { id: 6, memberId: 1, status: 'rejected', outstanding: 0 },
      { id: 9, memberId: 1, status: 'requested', outstanding: 5000 },
    ])!;
    expect(f).toMatchObject({ late: 2, counted: 3, pastLoans: 2, loanLeft: 500, savings: 2000 });
    expect(f.waiting).toBe(2); // Sunaina and Geeta; Meena borrowed in the window
    expect(f).toMatchObject({ weeklyPrincipal: 200, weeklyInterest: Math.floor(288 / 25) }); // 5000 over 25 weeks at 1%/month
  });

  it('an unknown member gives no brief', () => {
    expect(briefFacts({ id: 1, memberId: 99, amount: 100, weeks: 25, ratePctMonth: 1 }, input, [])).toBeNull();
  });
});

describe('withBriefs on a real database', () => {
  let db: DB;
  beforeAll(() => {
    db = openDb(':memory:');
  });
  afterAll(() => db.close());

  it('only requested loans carry a brief, and it names the borrower', () => {
    const meetingId = startMeeting(db, undefined, 1).meeting.id;
    const m = listMembers(db, 1)[1];
    saveEntry(db, meetingId, { memberId: m.id, fields: { savings: 100, loanRequest: 5000 } });
    const loans = withBriefs(db, 1, listLoans(db, 1));
    const req = loans.find((l) => l.status === 'requested')!;
    expect(req.brief).toBeDefined();
    expect(req.brief!.facts.amount).toBe(5000);
    expect(req.brief!.speech.hi).toContain(m.nameHi);
    expect(req.brief!.facts.counted).toBeGreaterThan(0); // the demo seeds past meetings
    for (const l of loans.filter((x) => x.status !== 'requested')) expect('brief' in l).toBe(false);
  });
});
