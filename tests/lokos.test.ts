/** LokOS handoff sheet: LokOS screen order, numbers straight from the book, totals that add up. */
import { describe, expect, it } from 'vitest';
import { openDb } from '@/lib/db';
import { LOKOS_HEADER, lokosRows, lokosSheet } from '@/lib/lokos';
import { closeMeeting, homeOverview, saveEntry, startMeeting, submitCash } from '@/lib/service';

function fixture() {
  const db = openDb(':memory:');
  const h = homeOverview(db);
  const [a, b, c] = h.members;
  const { meeting } = startMeeting(db, undefined, h.group.id);
  saveEntry(db, meeting.id, { memberId: a.id, fields: { savings: 100, instalment: 500, interest: 40 }, history: [] });
  saveEntry(db, meeting.id, { memberId: b.id, fields: { savings: 100, fine: 10 }, history: [] });
  saveEntry(db, meeting.id, { memberId: c.id, fields: { absent: true }, history: [] });
  return { db, h, meeting, a, b, c };
}

describe('lokosSheet', () => {
  it('follows the LokOS SHG Transaction screen order', () => {
    const { db, meeting } = fixture();
    expect(lokosSheet(db, meeting.id).steps.map((s) => s.screen)).toEqual([
      'Attendance', 'Compulsory savings', 'Voluntary savings', 'Loan repayment', 'Other receipts', 'Loan request', 'Disbursement', 'Member summary',
    ]);
  });

  it('takes every amount from the book and the totals add up', () => {
    const { db, h, meeting, a, b, c } = fixture();
    submitCash(db, meeting.id, { amount: 750 });
    closeMeeting(db, meeting.id, { force: true, checkerPin: '2468' });
    const s = lokosSheet(db, meeting.id);
    const step = (n: string) => s.steps.find((x) => x.screen === n)!;
    expect(step('Attendance').lines.find((l) => l.memberNo === c.rollNo)?.note).toBe('Absent');
    expect(step('Attendance').total).toBe(2);
    expect(step('Compulsory savings').lines.map((l) => [l.memberNo, l.amount])).toEqual([[a.rollNo, 100], [b.rollNo, 100]]);
    expect(step('Compulsory savings').total).toBe(200);
    expect(step('Voluntary savings').notTracked).toBe(true);
    expect(step('Loan repayment').total).toBe(540);
    expect(step('Loan repayment').lines[0].note).toBe('principal 500, interest 40');
    expect(step('Other receipts').total).toBe(10);
    expect(step('Member summary').total).toBe(h.totalSavings + 200);
    expect(s.cash).toEqual({ expected: 750, counted: 750 });
    expect(s.meeting.number).toBeGreaterThan(1);
    expect(s.meeting.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(s.sealOk).toBe(true);
  });

  it('as CSV rows: one row per line, a total per screen, then close-and-upload with cash', () => {
    const { db, meeting } = fixture();
    const rows = lokosRows(lokosSheet(db, meeting.id));
    expect(LOKOS_HEADER).toHaveLength(6);
    expect(rows.every((r) => r.length === 6)).toBe(true);
    expect(rows.filter((r) => r[3] === 'TOTAL')).toHaveLength(8);
    expect(rows.at(-1)?.[1]).toBe('Close and upload meeting');
  });
});
