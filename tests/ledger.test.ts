import { describe, expect, it } from 'vitest';
import {
  cashCheck,
  closeBalances,
  completeFields,
  entryWarnings,
  expectedCash,
  meetingTotals,
  nextPendingIndex,
  pendingMembers,
  projectBalances,
  stepIndex,
  type StoredEntry,
} from '@/lib/ledger';
import { roster } from './helpers';

const R = roster();
const sunita = R[0]; // savings 2300, loan 3500, usual 500
const sunaina = R[1]; // savings 1800, no loan
const group = { weeklySaving: 100 };
const codes = (w: { code: string }[]) => w.map((x) => x.code).sort();

describe('completeFields', () => {
  it('fills missing fields with 0 and rounds', () => {
    expect(completeFields({ savings: 100 })).toEqual({ savings: 100, instalment: 0, interest: 0, fine: 0, loanRequest: 0, absent: false });
  });
  it('drops negative and NaN values', () => {
    expect(completeFields({ savings: -5, fine: NaN }).savings).toBe(0);
    expect(completeFields({ savings: -5, fine: NaN }).fine).toBe(0);
  });
  it('absent zeroes everything', () => {
    expect(completeFields({ absent: true, savings: 100 })).toEqual({ savings: 0, instalment: 0, interest: 0, fine: 0, loanRequest: 0, absent: true });
  });
});

describe('projectBalances', () => {
  it('adds savings and subtracts the instalment (spec example)', () => {
    expect(projectBalances(sunita, completeFields({ savings: 100, instalment: 500 }))).toEqual({ savings: 2400, loanLeft: 3000 });
  });
  it('loan left never goes below 0', () => {
    expect(projectBalances(sunita, completeFields({ instalment: 9999 })).loanLeft).toBe(0);
  });
  it('interest, fine and loan request do not change the balances', () => {
    expect(projectBalances(sunita, completeFields({ interest: 35, fine: 50, loanRequest: 5000 }))).toEqual({ savings: 2300, loanLeft: 3500 });
  });
  it('absent changes nothing', () => {
    expect(projectBalances(sunita, completeFields({ absent: true }))).toEqual({ savings: 2300, loanLeft: 3500 });
  });
});

describe('warnings', () => {
  const w = (m: typeof sunita, f: Parameters<typeof completeFields>[0], extra = {}) =>
    entryWarnings(m, completeFields(f), { group, ...extra });

  it('a normal entry has none', () => {
    expect(w(sunita, { savings: 100, instalment: 500 })).toEqual([]);
  });
  it('instalment differs from the usual one', () => {
    const r = w(sunita, { savings: 100, instalment: 400 });
    expect(codes(r)).toEqual(['instalment_differs']);
    expect(r[0].params).toEqual({ usual: 500 });
  });
  it('an unsaid instalment is reported once as not_said, not as differs', () => {
    expect(w(sunita, { savings: 100 })).toEqual([{ code: 'not_said', params: { what: 'instalment' } }]);
  });
  it('a loan request alone reports both unsaid amounts in one warning', () => {
    expect(w(sunita, { loanRequest: 5000 })).toEqual([{ code: 'not_said', params: { what: 'both' } }]);
  });
  it('no loan and nothing said: only savings is reported missing', () => {
    expect(w(R[1], { fine: 50 })).toEqual([{ code: 'not_said', params: { what: 'savings' } }]);
  });
  it('instalment more than the loan left', () => {
    const rekha = R[2]; // loan 6000
    expect(codes(w({ ...rekha, loanLeft: 800 }, { savings: 100, instalment: 1000 }))).toEqual(['instalment_exceeds_loan']);
  });
  it('savings differ from the weekly amount', () => {
    expect(codes(w(sunita, { savings: 150, instalment: 500 }))).toEqual(['savings_differs']);
  });
  it('instalment with no loan', () => {
    expect(codes(w(sunaina, { savings: 100, instalment: 200 }))).toEqual(['instalment_no_loan']);
  });
  it('already entered in this meeting', () => {
    expect(codes(w(sunaina, { savings: 100 }, { alreadyEntered: true }))).toEqual(['already_entered']);
  });
  it('any single amount over 50,000 asks for confirmation', () => {
    const r = w(sunaina, { savings: 100, loanRequest: 60000 });
    expect(codes(r)).toEqual(['big_amount']);
    expect(r[0].params).toMatchObject({ amount: 60000, field: 'loanRequest' });
    expect(codes(w(sunaina, { savings: 50001 }))).toContain('big_amount');
    expect(codes(w(sunaina, { savings: 50000 }))).not.toContain('big_amount');
    expect(codes(w(sunaina, { savings: 100, fine: 50000 }))).toEqual([]);
  });
  it('absent has only the already-entered warning', () => {
    expect(w(sunita, { absent: true })).toEqual([]);
    expect(codes(w(sunita, { absent: true }, { alreadyEntered: true }))).toEqual(['already_entered']);
  });
});

const entry = (memberId: number, f: Parameters<typeof completeFields>[0]): StoredEntry => ({ memberId, ...completeFields(f) });

describe('meeting totals and cash', () => {
  const entries = [
    entry(1, { savings: 100, instalment: 500 }),
    entry(2, { savings: 100 }),
    entry(3, { absent: true }),
    entry(5, { savings: 100, fine: 50, interest: 35 }),
    entry(7, { savings: 100, instalment: 500, loanRequest: 5000 }),
  ];
  it('sums per field and counts present and absent', () => {
    expect(meetingTotals(entries)).toEqual({ savings: 400, instalment: 1000, interest: 35, fine: 50, loanRequest: 5000, present: 4, absent: 1, disbursed: 0 });
  });
  it('expected cash = savings + instalments + interest + fines (loan requests excluded)', () => {
    expect(expectedCash(meetingTotals(entries))).toBe(400 + 1000 + 35 + 50);
  });
  it('cash check short / extra / match', () => {
    expect(cashCheck(1485, 1385)).toEqual({ expected: 1485, counted: 1385, difference: -100, status: 'short' });
    expect(cashCheck(1485, 1585)).toMatchObject({ difference: 100, status: 'extra' });
    expect(cashCheck(1485, 1485)).toMatchObject({ difference: 0, status: 'match' });
  });
  it('pending members are those with no entry', () => {
    expect(pendingMembers(R, entries).map((m) => m.id)).toEqual([4, 6, 8, 9]);
  });
});

describe('closeBalances', () => {
  it('savings += savings; loan -= instalment (floored at 0); others unchanged', () => {
    const entries = [
      entry(1, { savings: 100, instalment: 500 }),
      entry(2, { savings: 100 }),
      entry(3, { absent: true }),
      entry(5, { savings: 100, instalment: 9000 }),
    ];
    const out = closeBalances(R, entries);
    const by = Object.fromEntries(out.map((b) => [b.memberId, b]));
    expect(by[1]).toEqual({ memberId: 1, savings: 2400, loanLeft: 3000 });
    expect(by[2]).toEqual({ memberId: 2, savings: 1900, loanLeft: 0 });
    expect(by[3]).toEqual({ memberId: 3, savings: 2000, loanLeft: 6000 });
    expect(by[4]).toEqual({ memberId: 4, savings: 1500, loanLeft: 0 }); // pending: untouched
    expect(by[5]).toEqual({ memberId: 5, savings: 2700, loanLeft: 0 });
  });
});

describe('navigation', () => {
  it('stepIndex clamps at both ends', () => {
    expect(stepIndex(8, 0, -1)).toBe(0);
    expect(stepIndex(8, 7, 1)).toBe(7);
    expect(stepIndex(8, 3, 1)).toBe(4);
    expect(stepIndex(8, 3, -1)).toBe(2);
  });
  it('nextPendingIndex skips done members and wraps', () => {
    const done = [{ memberId: 1 }, { memberId: 2 }, { memberId: 4 }];
    expect(nextPendingIndex(R, done, 0)).toBe(2);
    expect(nextPendingIndex(R, done, 2)).toBe(4);
    expect(nextPendingIndex(R, [{ memberId: 1 }, { memberId: 2 }], 8)).toBe(2);
  });
  it('nextPendingIndex is null when everybody is done', () => {
    expect(nextPendingIndex(R, R.map((m) => ({ memberId: m.id })), 3)).toBeNull();
  });
});
