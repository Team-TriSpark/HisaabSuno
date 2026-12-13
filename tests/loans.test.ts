/** Loans: schedule maths (pure), then request -> vote -> payout -> repayment against a real database. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openDb, type DB } from '@/lib/db';
import { verifyChain } from '@/lib/chain';
import {
  checkTerms,
  decideLoan,
  disbursedIn,
  generateSchedule,
  getLoan,
  listLoans,
  splitEven,
  totalInterest,
  weeklyPrincipal,
} from '@/lib/loans';
import { closeMeeting, listMembers, saveEntry, startMeeting, summary } from '@/lib/service';

describe('schedule maths', () => {
  it('splitEven sums exactly and puts the remainder in the last part', () => {
    expect(splitEven(1000, 3)).toEqual([333, 333, 334]);
    expect(splitEven(10, 4)).toEqual([2, 2, 2, 4]);
    expect(splitEven(7, 7)).toEqual([1, 1, 1, 1, 1, 1, 1]);
    expect(splitEven(0, 3)).toEqual([0, 0, 0]);
  });

  it('principal always sums to exactly the amount lent', () => {
    for (const amount of [1, 2, 99, 100, 1234, 5000, 5001, 9999, 20000, 123457]) {
      for (const weeks of [1, 3, 7, 25, 26, 52, 260]) {
        const s = generateSchedule({ amount, weeks, ratePctMonth: 1, startDate: '2026-12-12' });
        expect(s.reduce((a, r) => a + r.principal, 0)).toBe(amount);
        expect(s.reduce((a, r) => a + r.interest, 0)).toBe(totalInterest(amount, Math.min(weeks, amount), 1));
        expect(s.every((r) => r.principal >= 0 && r.amount === r.principal + r.interest)).toBe(true);
      }
    }
  });

  it('default 1% a month over 25 weeks on 5000', () => {
    const s = generateSchedule({ amount: 5000, weeks: 25, ratePctMonth: 1, startDate: '2026-12-12' });
    expect(s).toHaveLength(25);
    expect(s[0].principal).toBe(200);
    expect(s[24].principal).toBe(200);
    // 5000 * 1% * (25 * 12 / 52) months = 288.46 -> 288
    expect(totalInterest(5000, 25, 1)).toBe(288);
    expect(s.reduce((a, r) => a + r.interest, 0)).toBe(288);
  });

  it('a remainder goes in the last instalment', () => {
    const s = generateSchedule({ amount: 1000, weeks: 3, ratePctMonth: 0, startDate: '2026-12-12' });
    expect(s.map((r) => r.principal)).toEqual([333, 333, 334]);
    expect(s.map((r) => r.interest)).toEqual([0, 0, 0]);
  });

  it('due dates are weekly after the payout date', () => {
    const s = generateSchedule({ amount: 700, weeks: 7, ratePctMonth: 1, startDate: '2026-12-28' });
    expect(s[0].due).toBe('2027-01-04');
    expect(s[6].due).toBe('2027-02-15');
    expect(s.map((r) => r.week)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('weeks are capped at the amount so no instalment is 0 rupees', () => {
    const s = generateSchedule({ amount: 10, weeks: 25, ratePctMonth: 1, startDate: '2026-12-12' });
    expect(s).toHaveLength(10);
    expect(s.every((r) => r.principal === 1)).toBe(true);
    expect(weeklyPrincipal(10, 25)).toBe(1);
    expect(weeklyPrincipal(5000, 25)).toBe(200);
  });

  it('zero interest is allowed; fractional rates work', () => {
    expect(totalInterest(1000, 25, 0)).toBe(0);
    expect(totalInterest(10000, 26, 1.5)).toBe(Math.round((10000 * 1.5 * 26 * 12) / 5200));
  });

  it('bad terms fail with a 400', () => {
    for (const [a, w, r] of [[0, 25, 1], [-5, 25, 1], [100.5, 25, 1], [100, 0, 1], [100, 2.5, 1], [100, 9999, 1], [100, 25, -1], [100, 25, 11], [100, 25, NaN], [1e9, 25, 1]] as const) {
      expect(() => checkTerms(a, w, r)).toThrow();
    }
    try {
      checkTerms(0, 25, 1);
    } catch (e) {
      expect((e as { status: number }).status).toBe(400);
    }
  });
});

describe('loan lifecycle', () => {
  let db: DB;
  beforeAll(() => {
    db = openDb(':memory:');
  });
  afterAll(() => db.close());

  const GROUP = 1;
  let meetingId = 0;
  let loanId = 0;
  let rekha = 0;

  it('a loan request in a saved entry becomes a requested loan', () => {
    meetingId = startMeeting(db, undefined, GROUP).meeting.id;
    rekha = listMembers(db, GROUP)[1].id; // Sunaina, no loan yet
    saveEntry(db, meetingId, { memberId: rekha, fields: { savings: 100, loanRequest: 5000 } });
    const { loans } = { loans: listLoans(db, GROUP) };
    const l = loans.find((x) => x.status === 'requested')!;
    expect(l).toMatchObject({ memberId: rekha, amount: 5000, requestedMeetingId: meetingId, weeks: 25, ratePctMonth: 1, weeklyInstalment: 200, outstanding: 5000 });
    loanId = l.id;
  });

  it('saving the entry again updates the request instead of adding another', () => {
    saveEntry(db, meetingId, { memberId: rekha, fields: { savings: 100, loanRequest: 6000 } });
    const reqs = listLoans(db, GROUP).filter((x) => x.status === 'requested');
    expect(reqs).toHaveLength(1);
    expect(reqs[0].amount).toBe(6000);
  });

  it('a request does not move any money: no cash out, no balance change', () => {
    expect(disbursedIn(db, meetingId)).toBe(0);
    expect(listMembers(db, GROUP)[1].loanLeft).toBe(0);
  });

  it('the summary lists the request for the vote', () => {
    const s = summary(db, meetingId);
    expect(s.loanRequests.map((l) => l.id)).toEqual([loanId]);
  });

  it('approve without a meeting is refused', () => {
    expect(() => decideLoan(db, GROUP, loanId, { decision: 'approve' })).toThrow(/meetingId is required/);
  });

  it('an unknown decision is refused', () => {
    expect(() => decideLoan(db, GROUP, loanId, { decision: 'maybe' as 'approve', meetingId })).toThrow(/approve or reject/);
  });

  it('approve pays out: loan left up, schedule written, cash out counted in this meeting', () => {
    const before = summary(db, meetingId).expected;
    const r = decideLoan(db, GROUP, loanId, { decision: 'approve', meetingId });
    expect(r.loan.status).toBe('disbursed');
    expect(r.loan.disbursedMeetingId).toBe(meetingId);
    expect(r.schedule).toHaveLength(25);
    expect(r.schedule!.reduce((a, s) => a + s.principal, 0)).toBe(6000);
    const m = listMembers(db, GROUP)[1];
    expect(m.loanLeft).toBe(6000);
    expect(m.usualInstalment).toBe(240);
    expect(disbursedIn(db, meetingId)).toBe(6000);
    const s = summary(db, meetingId);
    expect(s.totals.disbursed).toBe(6000);
    expect(s.expected).toBe(before - 6000);
  });

  it('cannot be decided twice', () => {
    expect(() => decideLoan(db, GROUP, loanId, { decision: 'reject', meetingId })).toThrow(/already disbursed/);
    expect(() => decideLoan(db, GROUP, loanId, { decision: 'approve', meetingId })).toThrow(/already disbursed/);
  });

  it('a decided request cannot be changed by editing the entry', () => {
    expect(() => saveEntry(db, meetingId, { memberId: rekha, fields: { savings: 100, loanRequest: 7000 } })).toThrow(/already approved/);
    expect(() => saveEntry(db, meetingId, { memberId: rekha, fields: { savings: 100 } })).toThrow(/already approved/);
    // the same amount is fine
    expect(() => saveEntry(db, meetingId, { memberId: rekha, fields: { savings: 100, loanRequest: 6000 } })).not.toThrow();
  });

  it('closing the meeting keeps the new loan and seals the book', () => {
    const members = listMembers(db, GROUP);
    for (const m of members) {
      if (m.id !== rekha) saveEntry(db, meetingId, { memberId: m.id, fields: { savings: 100 } });
    }
    const out = closeMeeting(db, meetingId, { checkerPin: '2468' });
    expect(out.meeting.status).toBe('closed');
    expect(listMembers(db, GROUP)[1].loanLeft).toBe(6000);
    expect(verifyChain(db, GROUP).ok).toBe(true);
  });

  it('the next meeting: an instalment is applied to the loan and shortens it', () => {
    const m2 = startMeeting(db, undefined, GROUP).meeting.id;
    saveEntry(db, m2, { memberId: rekha, fields: { savings: 100, instalment: 240, interest: 12 } });
    for (const m of listMembers(db, GROUP)) if (m.id !== rekha) saveEntry(db, m2, { memberId: m.id, fields: { absent: true } });
    closeMeeting(db, m2, { checkerPin: '2468' });
    const d = getLoan(db, GROUP, loanId);
    expect(d.loan.outstanding).toBe(5760);
    expect(d.payments).toEqual([{ meetingId: m2, date: expect.any(String), amount: 240, interest: 12 }]);
    expect(d.schedule.filter((s) => s.paid)).toHaveLength(1);
    expect(listMembers(db, GROUP)[1].loanLeft).toBe(5760);
    expect(verifyChain(db, GROUP).ok).toBe(true);
  });

  it('paying the last rupee closes the loan', () => {
    const m3 = startMeeting(db, undefined, GROUP).meeting.id;
    saveEntry(db, m3, { memberId: rekha, fields: { instalment: 5760 } });
    for (const m of listMembers(db, GROUP)) if (m.id !== rekha) saveEntry(db, m3, { memberId: m.id, fields: { absent: true } });
    closeMeeting(db, m3, { checkerPin: '2468' });
    const d = getLoan(db, GROUP, loanId);
    expect(d.loan.status).toBe('closed');
    expect(d.loan.outstanding).toBe(0);
    expect(d.schedule.every((s) => s.paid)).toBe(true);
    expect(listMembers(db, GROUP)[1].loanLeft).toBe(0);
  });

  it('an instalment above the loan left still fails closed', () => {
    const m4 = startMeeting(db, undefined, GROUP).meeting.id;
    expect(() => saveEntry(db, m4, { memberId: rekha, fields: { instalment: 100 } })).toThrow(/more than the loan left/);
  });

  it('reject closes the request with no money moved', () => {
    const m4 = startMeeting(db, undefined, GROUP).meeting.id; // resumes the open one
    const meena = listMembers(db, GROUP)[3].id;
    saveEntry(db, m4, { memberId: meena, fields: { savings: 100, loanRequest: 3000 } });
    const l = listLoans(db, GROUP).find((x) => x.status === 'requested')!;
    const r = decideLoan(db, GROUP, l.id, { decision: 'reject', meetingId: m4 });
    expect(r.loan.status).toBe('rejected');
    expect('schedule' in r).toBe(false);
    expect(listMembers(db, GROUP)[3].loanLeft).toBe(0);
    expect(disbursedIn(db, m4)).toBe(0);
    expect(() => saveEntry(db, m4, { memberId: meena, fields: { savings: 100, loanRequest: 4000 } })).toThrow(/rejected/);
  });

  it('setting an undecided request back to 0 removes it', () => {
    const m4 = startMeeting(db, undefined, GROUP).meeting.id;
    const rani = listMembers(db, GROUP)[5].id;
    saveEntry(db, m4, { memberId: rani, fields: { loanRequest: 1000 } });
    expect(listLoans(db, GROUP).some((l) => l.memberId === rani && l.status === 'requested')).toBe(true);
    saveEntry(db, m4, { memberId: rani, fields: { loanRequest: 0 } });
    expect(listLoans(db, GROUP).some((l) => l.memberId === rani && l.status === 'requested')).toBe(false);
  });

  it('marking her absent drops a pending request', () => {
    const m4 = startMeeting(db, undefined, GROUP).meeting.id;
    const geeta = listMembers(db, GROUP)[7].id;
    saveEntry(db, m4, { memberId: geeta, fields: { loanRequest: 1000 } });
    saveEntry(db, m4, { memberId: geeta, fields: { absent: true } });
    expect(listLoans(db, GROUP).some((l) => l.memberId === geeta && l.status === 'requested')).toBe(false);
  });

  it('approving into a closed meeting is refused', () => {
    const m4 = startMeeting(db, undefined, GROUP).meeting.id;
    const lakshmi = listMembers(db, GROUP)[8].id;
    saveEntry(db, m4, { memberId: lakshmi, fields: { loanRequest: 2000 } });
    const l = listLoans(db, GROUP).find((x) => x.memberId === lakshmi && x.status === 'requested')!;
    expect(() => decideLoan(db, GROUP, l.id, { decision: 'approve', meetingId: loanId })).toThrow(/not found|closed/);
    const closedId = (db.prepare("SELECT id FROM meetings WHERE group_id = ? AND status = 'closed' ORDER BY id LIMIT 1").get(GROUP) as { id: number }).id;
    expect(() => decideLoan(db, GROUP, l.id, { decision: 'approve', meetingId: closedId })).toThrow(/closed/);
  });

  it('a loan of another group is not found', () => {
    const other = (db.prepare("SELECT id FROM groups WHERE kind = 'cluster' LIMIT 1").get() as { id: number }).id;
    expect(() => getLoan(db, other, loanId)).toThrow(/not found/);
    expect(() => decideLoan(db, other, loanId, { decision: 'reject' })).toThrow(/not found/);
  });

  it('custom weeks and rate on approval change the schedule', () => {
    const m4 = startMeeting(db, undefined, GROUP).meeting.id;
    const l = listLoans(db, GROUP).find((x) => x.status === 'requested' && x.amount === 2000)!;
    const r = decideLoan(db, GROUP, l.id, { decision: 'approve', meetingId: m4, weeks: 10, ratePctMonth: 2 });
    expect(r.schedule).toHaveLength(10);
    expect(r.loan.weeks).toBe(10);
    expect(r.loan.ratePctMonth).toBe(2);
    expect(r.schedule!.reduce((a, s) => a + s.interest, 0)).toBe(totalInterest(2000, 10, 2));
  });
});
