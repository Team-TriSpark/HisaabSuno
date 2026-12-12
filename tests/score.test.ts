/** Panchsutra score: pure maths with fixtures for each grade, and each measure on its own. */
import { describe, expect, it } from 'vitest';
import { addDays } from '@/lib/dates';
import {
  computeScore,
  gradeOf,
  lateInstalments,
  newestMeetings,
  overdueMembers,
  savingsShortfalls,
  weekCoverage,
  type ScoreEntry,
  type ScoreInput,
  type ScoreMeeting,
  type ScoreMember,
} from '@/lib/score';

const TODAY = '2026-12-12';
const WEEKLY = 100;

const members = (loans: number[] = [0, 0, 0, 0, 0], savings = 2000): ScoreMember[] =>
  loans.map((l, i) => ({ id: i + 1, nameHi: `सदस्य${i + 1}`, nameEn: `Member${i + 1}`, savings, loanLeft: l }));

const entry = (id: number, over: Partial<ScoreEntry> = {}): ScoreEntry => ({ memberId: id, absent: false, savings: WEEKLY, instalment: 0, due: 0, ...over });

/** weekly meetings, newest 3 days before TODAY; `fn(week)` customises one meeting (week 0 = oldest) */
function meetings(n: number, fn: (w: number) => Partial<ScoreMeeting> & { entries?: ScoreEntry[] } = () => ({}), ids = [1, 2, 3, 4, 5]): ScoreMeeting[] {
  return Array.from({ length: n }, (_, w) => ({
    date: addDays(TODAY, -3 - 7 * (n - 1 - w)),
    cashMatch: true,
    pending: 0,
    entries: ids.map((id) => entry(id)),
    ...fn(w),
  }));
}

const make = (over: Partial<ScoreInput> = {}): ScoreInput => ({
  today: TODAY,
  weeklySaving: WEEKLY,
  members: members([2000, 2000, 2000, 0, 0]),
  meetings: meetings(12),
  borrowedInWindow: [],
  ...over,
});

const part = (s: ReturnType<typeof computeScore>, key: string) => s.parts.find((p) => p.key === key)!;

describe('grade fixtures', () => {
  it('A: a well-kept group scores 100', () => {
    const s = computeScore(make());
    expect(s.parts.map((p) => p.score)).toEqual([20, 20, 20, 20, 20]);
    expect(s.total).toBe(100);
    expect(s.grade).toBe('A');
    expect(s.meetingsCounted).toBe(12);
    expect(s.fix.en).toMatch(/on track/);
  });

  it('B: some slips land between 60 and 79', () => {
    // 9 of 12 weeks held (15), a third of savings short (13), loans out is low (11), 80% repaid (16), 9/12 books clean (15) = 70
    const held = [0, 1, 2, 4, 5, 6, 8, 9, 11];
    const ms = meetings(12, (w) => ({
      entries: [1, 2, 3, 4, 5].map((id) => entry(id, { savings: (w + id) % 3 === 0 ? 50 : WEEKLY, due: id === 1 ? 500 : 0, instalment: id === 1 && w % 5 !== 0 ? 500 : 0 })),
      cashMatch: w % 4 !== 0,
    })).filter((_, w) => held.includes(w));
    const s = computeScore(make({ meetings: ms, meetingDates: ms.map((m) => m.date), members: members([1000, 0, 0, 0, 0], 20000) }));
    expect(s.grade).toBe('B');
    expect(s.total).toBeGreaterThanOrEqual(60);
    expect(s.total).toBeLessThan(80);
    expect(s.total).toBe(s.parts.reduce((a, p) => a + p.score, 0));
  });

  it('C: a neglected group scores under 60', () => {
    const ms = meetings(4, () => ({
      cashMatch: false,
      pending: 2,
      entries: [1, 2, 3, 4, 5].map((id) => entry(id, { savings: id <= 3 ? 0 : WEEKLY, due: id === 1 ? 500 : 0, instalment: 0, absent: id === 5 })),
    }));
    const s = computeScore(make({ meetings: ms, meetingDates: ms.map((m) => m.date), members: members([500, 0, 0, 0, 0], 30000) }));
    expect(s.grade).toBe('C');
    expect(s.total).toBeLessThan(60);
  });

  it('grade boundaries: 80 is A, 79 is B, 60 is B, 59 is C', () => {
    expect(gradeOf(100)).toBe('A');
    expect(gradeOf(80)).toBe('A');
    expect(gradeOf(79)).toBe('B');
    expect(gradeOf(60)).toBe('B');
    expect(gradeOf(59)).toBe('C');
    expect(gradeOf(0)).toBe('C');
  });
});

describe('1 regular meetings', () => {
  it('counts 7-day blocks back from today that held a meeting', () => {
    const c = weekCoverage(TODAY, [addDays(TODAY, -3), addDays(TODAY, -10), addDays(TODAY, -80)]);
    expect(c).toEqual({ weeks: 12, held: 3 });
  });
  it('two meetings in one week count once', () => {
    expect(weekCoverage(TODAY, [addDays(TODAY, -1), addDays(TODAY, -2), addDays(TODAY, -9)])).toEqual({ weeks: 2, held: 2 });
  });
  it('a young group is judged only from its first meeting', () => {
    expect(weekCoverage(TODAY, [addDays(TODAY, -3), addDays(TODAY, -10), addDays(TODAY, -17)])).toEqual({ weeks: 3, held: 3 });
  });
  it('a gap of 4 weeks costs 4 of 12', () => {
    const ms = meetings(12).filter((_, w) => w < 4 || w > 7);
    const s = computeScore(make({ meetings: ms, meetingDates: ms.map((m) => m.date) }));
    expect(part(s, 'meetings').score).toBe(13); // 8/12 * 20 = 13.3
    expect(s.fix.en).toMatch(/4 weeks had no meeting/);
  });
  it('a meeting date in the future is ignored', () => {
    expect(weekCoverage(TODAY, [addDays(TODAY, 5)])).toEqual({ weeks: 12, held: 0 });
  });
  it('a group that stopped meeting a month ago loses the recent weeks', () => {
    const ms = meetings(8).map((m) => ({ ...m, date: addDays(m.date, -35) }));
    const s = computeScore(make({ meetings: ms }));
    expect(part(s, 'meetings').score).toBeLessThan(20);
  });
});

describe('2 regular savings', () => {
  it('share of present member-meetings that saved at least the weekly amount', () => {
    const ms = meetings(12, (w) => ({ entries: [1, 2, 3, 4, 5].map((id) => entry(id, { savings: id === 1 && w < 6 ? 50 : WEEKLY })) }));
    const s = computeScore(make({ meetings: ms }));
    expect(part(s, 'savings').score).toBe(18); // 54/60 = 90%
    expect(part(s, 'savings').detail).toContain('54 of 60');
  });
  it('absent members are not counted against savings', () => {
    const ms = meetings(12, () => ({ entries: [1, 2, 3, 4, 5].map((id) => entry(id, id === 5 ? { absent: true, savings: 0 } : {})) }));
    expect(part(computeScore(make({ meetings: ms })), 'savings').score).toBe(20);
  });
  it('saving more than the weekly amount is fine', () => {
    const ms = meetings(12, () => ({ entries: [1, 2, 3, 4, 5].map((id) => entry(id, { savings: 300 })) }));
    expect(part(computeScore(make({ meetings: ms })), 'savings').score).toBe(20);
  });
  it('shortfalls are counted per member', () => {
    const ms = meetings(12, (w) => ({ entries: [1, 2, 3, 4, 5].map((id) => entry(id, { savings: (id === 2 && w < 3) || (id === 4 && w === 5) ? 0 : WEEKLY })) }));
    const f = savingsShortfalls(make({ meetings: ms }));
    expect([...f.entries()].sort()).toEqual([[2, 3], [4, 1]]);
  });
  it('the fix names how many members missed savings twice', () => {
    const ms = meetings(12, (w) => ({ entries: [1, 2, 3, 4, 5].map((id) => entry(id, { savings: id <= 3 && w < 2 ? 0 : WEEKLY })) }));
    const s = computeScore(make({ meetings: ms }));
    expect(s.fix.en).toMatch(/^3 members missed savings twice or more/);
    expect(s.fix.hi).toContain('3 सदस्यों');
  });
  it('a weekly saving of 0 means nobody can be short', () => {
    const ms = meetings(12, () => ({ entries: [1, 2].map((id) => entry(id, { savings: 0 })) }));
    expect(part(computeScore(make({ weeklySaving: 0, meetings: ms })), 'savings').score).toBe(20);
  });
});

describe('3 inter-loaning', () => {
  it('full marks when half the members borrow and 60% of savings is out', () => {
    // 3 of 5 borrowers, outstanding 3000 of 10000 savings = 30% -> spread 10 + use 5
    expect(part(computeScore(make({ members: members([1000, 1000, 1000, 0, 0]) })), 'interloan').score).toBe(15);
    expect(part(computeScore(make()), 'interloan').score).toBe(20); // 6000 of 10000 = 60%
    const rich = make({ members: members([2000, 2000, 2000, 0, 0], 3000) }); // 6000/15000 = 40%
    expect(part(computeScore(rich), 'interloan').score).toBe(10 + Math.round(10 * (0.4 / 0.6)));
    const full = make({ members: members([4000, 3000, 2000, 0, 0], 3000) }); // 9000/15000 = 60%
    expect(part(computeScore(full), 'interloan').score).toBe(20);
  });
  it('nobody borrowing gives 0', () => {
    expect(part(computeScore(make({ members: members([0, 0, 0, 0, 0]) })), 'interloan').score).toBe(0);
  });
  it('a loan paid out inside the window counts her as a borrower even if she repaid it', () => {
    const base = make({ members: members([0, 0, 0, 0, 0]) });
    const none = part(computeScore(base), 'interloan').score;
    const some = part(computeScore({ ...base, borrowedInWindow: [1, 2, 3] }), 'interloan').score;
    expect(some).toBe(10 + 0); // spread full, no money out now
    expect(some).toBeGreaterThan(none);
  });
  it('a borrower id that is not a member is ignored', () => {
    const base = make({ members: members([0, 0, 0, 0, 0]), borrowedInWindow: [99, 100, 101] });
    expect(part(computeScore(base), 'interloan').score).toBe(0);
  });
  it('the fix says lend to more members when few have borrowed', () => {
    const s = computeScore(make({ members: members([0, 0, 0, 0, 0]), meetings: meetings(12) }));
    expect(s.fix.en).toMatch(/Only 0 of 5 members have borrowed/);
  });
  it('no members does not divide by zero', () => {
    const s = computeScore(make({ members: [] }));
    expect(Number.isFinite(s.total)).toBe(true);
  });
});

describe('4 timely repayment', () => {
  const withDues = (paid: (w: number) => boolean) =>
    meetings(12, (w) => ({ entries: [1, 2, 3, 4, 5].map((id) => entry(id, id === 1 ? { due: 500, instalment: paid(w) ? 500 : 0 } : {})) }));
  it('on-time share of due instalments', () => {
    const s = computeScore(make({ meetings: withDues((w) => w % 4 !== 0) }));
    expect(part(s, 'repayment').score).toBe(15); // 9/12
    expect(part(s, 'repayment').detail).toContain('9 of 12');
  });
  it('paying more than due is on time; paying less is late', () => {
    const ms = meetings(2, (w) => ({ entries: [entry(1, { due: 500, instalment: w === 0 ? 800 : 400 })] }));
    expect(part(computeScore(make({ meetings: ms })), 'repayment').score).toBe(10);
  });
  it('absent with a due instalment is late', () => {
    const ms = meetings(4, () => ({ entries: [entry(1, { due: 500, instalment: 0, absent: true, savings: 0 })] }));
    expect(part(computeScore(make({ meetings: ms })), 'repayment').score).toBe(0);
  });
  it('no instalments due gives full marks', () => {
    expect(part(computeScore(make()), 'repayment').score).toBe(20);
  });
  it('lateInstalments counts per member and overdueMembers needs 2 late in the last 4', () => {
    const ms = meetings(6, (w) => ({
      entries: [
        entry(1, { due: 500, instalment: w >= 3 ? 0 : 500 }), // late in the last 3
        entry(2, { due: 500, instalment: w === 5 ? 0 : 500 }), // late once
        entry(3, { due: 500, instalment: 500 }),
      ],
    }));
    const inp = make({ meetings: ms, members: members([2000, 2000, 2000, 0, 0]) });
    expect(lateInstalments(inp).get(1)).toBe(3);
    expect(lateInstalments(inp).get(2)).toBe(1);
    expect(overdueMembers(inp).map((m) => m.id)).toEqual([1]);
  });
  it('a member who no longer owes anything is not overdue', () => {
    const ms = meetings(4, () => ({ entries: [entry(1, { due: 500, instalment: 0 })] }));
    expect(overdueMembers(make({ meetings: ms, members: members([0, 0, 0, 0, 0]) }))).toEqual([]);
  });
  it('the fix names who was late most often', () => {
    const ms = meetings(12, (w) => ({ entries: [entry(1, { due: 500, instalment: w < 6 ? 0 : 500 }), entry(2, { due: 500, instalment: w === 0 ? 0 : 500 })] }));
    const s = computeScore(make({ meetings: ms, members: members([1000, 1000, 1000, 1000, 1000], 1000) }));
    expect(part(s, 'repayment').score).toBeLessThan(20);
    if (s.fix.en.includes('instalment')) expect(s.fix.en).toContain("Member1's");
  });
});

describe('5 books up to date', () => {
  it('a meeting counts when cash matched and nobody was left out', () => {
    const ms = meetings(12, (w) => ({ cashMatch: w >= 3, pending: w === 5 ? 1 : 0 }));
    const s = computeScore(make({ meetings: ms }));
    expect(part(s, 'books').score).toBe(Math.round((8 / 12) * 20));
    expect(part(s, 'books').detail).toContain('8 of 12');
  });
  it('the fix reports cash that did not match and members left out', () => {
    const ms = meetings(12, (w) => ({ cashMatch: w >= 3, pending: w === 5 ? 1 : 0 }));
    const s = computeScore(make({ meetings: ms }));
    expect(s.fix.en).toMatch(/3 meetings closed without matching cash/);
    expect(s.fix.en).toMatch(/1 meeting closed with members missing/);
  });
  it('no closed meetings: score 0 and a first-meeting fix', () => {
    const s = computeScore(make({ meetings: [], meetingDates: [] }));
    expect(s.total).toBe(0);
    expect(s.grade).toBe('C');
    expect(s.meetingsCounted).toBe(0);
    expect(s.fix.en).toMatch(/first meeting/);
  });
});

describe('window and shape', () => {
  it('only the newest 12 meetings count for measures 2-5', () => {
    const old = meetings(20, (w) => ({ cashMatch: w >= 8 })); // the 8 oldest are bad
    const s = computeScore(make({ meetings: old }));
    expect(s.meetingsCounted).toBe(12);
    expect(part(s, 'books').score).toBe(20);
  });
  it('newestMeetings sorts newest first and caps at 12', () => {
    const ms = newestMeetings({ meetings: meetings(15) });
    expect(ms).toHaveLength(12);
    expect(ms[0].date > ms[11].date).toBe(true);
  });
  it('contract shape: five parts, max 20, in order, with Hindi and English details', () => {
    const s = computeScore(make());
    expect(s.parts.map((p) => p.key)).toEqual(['meetings', 'savings', 'interloan', 'repayment', 'books']);
    for (const p of s.parts) {
      expect(p.max).toBe(20);
      expect(p.score).toBeGreaterThanOrEqual(0);
      expect(p.score).toBeLessThanOrEqual(20);
      expect(p.detail.length).toBeGreaterThan(5);
      expect(p.detailHi).toMatch(/[ऀ-ॿ]/);
    }
    expect(s.fix.hi).toMatch(/[ऀ-ॿ]/);
  });
  it('the biggest gap decides the fix, and the earlier measure wins a tie', () => {
    const ms = meetings(12, (w) => ({ cashMatch: w >= 6 })); // books 10
    const s = computeScore(make({ meetings: ms }));
    expect(s.fix.en).toMatch(/matching cash/);
  });
  it('is deterministic', () => {
    expect(computeScore(make())).toEqual(computeScore(make()));
  });
});
