/** Seeded history: twelve closed weeks that end exactly on today's balances, fast, deterministic, and chained. */
import { describe, expect, it } from 'vitest';
import { openDb, seedDemo, resetGroup, ensureCluster } from '@/lib/db';
import { CLUSTER_GROUPS, DEMO_MEMBERS, DEMO_PLAN } from '@/lib/demo';
import { buildHistory, clusterFixture, savingsPaid } from '@/lib/history';
import { verifyChain } from '@/lib/chain';
import { groupScore } from '@/lib/groupscore';
import { homeOverview, listMembers, passbook, register } from '@/lib/service';

const NOW = new Date('2026-12-12T10:00:00Z');

describe('demo history', () => {
  const db = openDb(':memory:');
  const g = 1;

  it('has 9 members, one of them a Kannada speaker, and 12 closed weekly meetings', () => {
    const ms = listMembers(db, g);
    expect(ms).toHaveLength(9);
    expect(ms[8]).toMatchObject({ nameEn: 'Lakshmi Gowda', nameHi: 'लक्ष्मी गौड़ा', nameLocal: 'ಲಕ್ಷ್ಮಿ ಗೌಡ', lang: 'kn', savings: 1600, loanLeft: 3000, usualInstalment: 500 });
    const h = homeOverview(db, g);
    expect(h.pastMeetings).toHaveLength(12);
    expect(h.openMeeting).toBeNull();
  });

  it('meetings are one week apart, oldest first by id', () => {
    const rows = db.prepare('SELECT date FROM meetings WHERE group_id = 1 ORDER BY id').all() as Array<{ date: string }>;
    for (let i = 1; i < rows.length; i++) {
      expect((Date.parse(rows[i].date) - Date.parse(rows[i - 1].date)) / 86400000).toBe(7);
    }
  });

  it('ends exactly on the demo balances', () => {
    const ms = listMembers(db, g);
    DEMO_MEMBERS.forEach((d, i) => {
      expect(ms[i].savings).toBe(d.savings);
      expect(ms[i].loanLeft).toBe(d.loanLeft);
    });
    const last = db.prepare("SELECT id FROM meetings WHERE group_id = 1 ORDER BY id DESC LIMIT 1").get() as { id: number };
    const r = register(db, last.id);
    r.rows.forEach((row, i) => {
      expect(row.totalSavings).toBe(DEMO_MEMBERS[i].savings);
      expect(row.loanLeft).toBe(DEMO_MEMBERS[i].loanLeft);
    });
  });

  it("every member's balance is continuous from one meeting to the next", () => {
    for (const m of listMembers(db, g)) {
      const rows = db
        .prepare('SELECT e.savings, e.instalment, e.absent, e.savings_after AS sa, e.loan_after AS la FROM entries e JOIN meetings mt ON mt.id = e.meeting_id WHERE e.member_id = ? ORDER BY mt.id')
        .all(m.id) as Array<{ savings: number; instalment: number; absent: number; sa: number; la: number }>;
      for (let i = 1; i < rows.length; i++) {
        expect(rows[i].sa).toBe(rows[i - 1].sa + rows[i].savings);
        // loan: previous after + (a loan paid out this week) - instalment
        expect(rows[i].la).toBeLessThanOrEqual(rows[i - 1].la + 3000);
        expect(rows[i].la).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('has the realistic events: an absence, a fine, a late instalment, a short saving, a loan paid out', () => {
    const q = (sql: string) => db.prepare(sql).all() as Array<Record<string, number>>;
    expect(q('SELECT * FROM entries WHERE absent = 1 AND meeting_id <= 12')).toHaveLength(1);
    expect(q('SELECT * FROM entries WHERE fine > 0 AND meeting_id <= 12')).toHaveLength(1);
    expect(q('SELECT * FROM entries WHERE fine = 20 AND member_id = 4')).toHaveLength(1);
    expect(q("SELECT * FROM loans WHERE group_id = 1 AND disbursed_meeting_id IS NOT NULL")).toHaveLength(1);
    expect(q('SELECT * FROM entries WHERE loan_request = 3000 AND member_id = 9')).toHaveLength(1);
    // Shabnam skipped one instalment and paid double the next week
    const sh = q('SELECT e.instalment AS i FROM entries e JOIN meetings m ON m.id = e.meeting_id WHERE e.member_id = 7 ORDER BY m.id').map((r) => r.i);
    expect(sh).toContain(0);
    expect(sh).toContain(1000);
  });

  it('expected cash matches the counted cash in all but the two weeks with a difference', () => {
    const ids = (db.prepare('SELECT id FROM meetings WHERE group_id = 1 ORDER BY id').all() as Array<{ id: number }>).map((r) => r.id);
    const diffs = ids.map((id) => {
      const r = register(db, id);
      return r.cashCounted! - r.expected;
    });
    expect(diffs.filter((d) => d !== 0).sort((a, b) => a - b)).toEqual([-10, 5]);
    expect(diffs[11]).toBe(0);
  });

  it('the loan paid out in the newest meeting is subtracted from that meeting\'s expected cash', () => {
    const last = db.prepare("SELECT id FROM meetings WHERE group_id = 1 ORDER BY id DESC LIMIT 1").get() as { id: number };
    const r = register(db, last.id);
    expect(r.totals.disbursed).toBe(3000);
    expect(r.expected).toBeGreaterThan(0);
    expect(r.expected).toBe(r.totals.savings + r.totals.instalment + r.totals.interest + r.totals.fine - 3000);
  });

  it('the passbook of a member shows 12 past meetings, newest first', () => {
    const p = passbook(db, 1);
    expect(p.history).toHaveLength(12);
    expect(p.history[0].date > p.history[11].date).toBe(true);
  });

  it('Rani joined in week 4: 8 entries, the others 12', () => {
    expect(passbook(db, 6).history).toHaveLength(8);
    expect(passbook(db, 1).history).toHaveLength(12);
  });

  it('the demo scores as a good group with a fix about the books', () => {
    const s = groupScore(db, g);
    expect(s.grade).toBe('A');
    expect(s.meetingsCounted).toBe(12);
    expect(s.fix.en).toMatch(/matching cash/);
  });

  it('the chain is ok', () => {
    expect(verifyChain(db, g).ok).toBe(true);
  });
});

describe('seeding is deterministic and fast', () => {
  it('two databases seeded on the same day have identical chain hashes', () => {
    const a = openDb(':memory:');
    const b = openDb(':memory:');
    const hashes = (d: ReturnType<typeof openDb>) => (d.prepare('SELECT hash FROM chain ORDER BY id').all() as Array<{ hash: string }>).map((r) => r.hash);
    expect(hashes(a)).toEqual(hashes(b));
    expect(hashes(a).length).toBeGreaterThan(500);
  });

  it('a new demo copy takes well under 100 ms in one transaction', () => {
    const db = openDb(':memory:');
    const t0 = performance.now();
    for (let i = 0; i < 20; i++) seedDemo(db, String(i).padStart(32, 'a'));
    const per = (performance.now() - t0) / 20;
    expect(per).toBeLessThan(100);
  });

  it('a copy is isolated: three copies, three separate books, all verify', () => {
    const db = openDb(':memory:');
    const ids = [seedDemo(db, 'a'.repeat(32)), seedDemo(db, 'b'.repeat(32)), seedDemo(db, 'c'.repeat(32))];
    for (const id of ids) {
      expect(verifyChain(db, id).ok).toBe(true);
      expect(homeOverview(db, id).pastMeetings).toHaveLength(12);
    }
  });

  it('reset puts the history back', () => {
    const db = openDb(':memory:');
    db.prepare('DELETE FROM chain WHERE group_id = 1').run();
    resetGroup(db, 1);
    expect(homeOverview(db, 1).pastMeetings).toHaveLength(12);
    expect(verifyChain(db, 1).ok).toBe(true);
    expect(listMembers(db, 1)).toHaveLength(9);
  });

  it('the cluster is seeded once, not again on every open or reset', () => {
    const db = openDb(':memory:');
    const n = () => (db.prepare("SELECT COUNT(*) AS n FROM groups WHERE kind = 'cluster'").get() as { n: number }).n;
    expect(n()).toBe(5);
    ensureCluster(db);
    expect(n()).toBe(5);
    resetGroup(db, 1);
    expect(n()).toBe(5);
  });
});

describe('buildHistory', () => {
  it('every member ends on the balance now and never goes negative', () => {
    const h = buildHistory(DEMO_MEMBERS, 100, DEMO_PLAN, NOW);
    expect(h.meetings).toHaveLength(12);
    const last = h.meetings[11];
    last.entries.forEach((e) => {
      expect(e.savingsAfter).toBe(DEMO_MEMBERS[e.member].savings);
      expect(e.loanAfter).toBe(DEMO_MEMBERS[e.member].loanLeft);
    });
    for (const m of h.meetings) for (const e of m.entries) expect(Math.min(e.savingsAfter, e.loanAfter)).toBeGreaterThanOrEqual(0);
  });

  it('is deterministic for the same date', () => {
    expect(buildHistory(DEMO_MEMBERS, 100, DEMO_PLAN, NOW)).toEqual(buildHistory(DEMO_MEMBERS, 100, DEMO_PLAN, NOW));
  });

  it('the dates move with now but the money does not', () => {
    const a = buildHistory(DEMO_MEMBERS, 100, DEMO_PLAN, NOW);
    const b = buildHistory(DEMO_MEMBERS, 100, DEMO_PLAN, new Date('2027-03-01T10:00:00Z'));
    expect(a.meetings[0].date).not.toBe(b.meetings[0].date);
    expect(a.meetings.map((m) => m.expected)).toEqual(b.meetings.map((m) => m.expected));
  });

  it('a plan that would need a negative balance throws', () => {
    expect(() => buildHistory([{ savings: 100, loanLeft: 0, usualInstalment: 0 }], 100, { weeks: 12, week: {} }, NOW)).toThrow(/negative/);
  });

  it('a loan cannot start in a week the member was absent', () => {
    expect(() =>
      buildHistory([{ savings: 5000, loanLeft: 1000, usualInstalment: 500 }], 100, { weeks: 12, loanStart: { 0: 5 }, week: { 5: { absent: [0] } } }, NOW),
    ).toThrow(/cannot start a loan/);
  });

  it('a loan cannot be given to a member who owes nothing now', () => {
    expect(() => buildHistory([{ savings: 5000, loanLeft: 0, usualInstalment: 0 }], 100, { weeks: 12, loanStart: { 0: 5 }, week: {} }, NOW)).toThrow();
  });

  it('weeks with no meeting produce no meeting', () => {
    const plan = { weeks: 12, week: { 3: { held: false }, 4: { held: false } } };
    const h = buildHistory([{ savings: 5000, loanLeft: 0, usualInstalment: 0 }], 100, plan, NOW);
    expect(h.meetings).toHaveLength(10);
  });

  it('a missing member counts as pending at close', () => {
    const h = buildHistory([{ savings: 5000, loanLeft: 0, usualInstalment: 0 }, { savings: 5000, loanLeft: 0, usualInstalment: 0 }], 100, { weeks: 12, week: { 6: { missing: [1] } } }, NOW);
    expect(h.meetings[6].pendingAtClose).toBe(1);
    expect(h.meetings[6].entries).toHaveLength(1);
  });

  it('opening loan amount = balance now + everything repaid in the history', () => {
    const h = buildHistory([{ savings: 5000, loanLeft: 2000, usualInstalment: 500 }], 100, { weeks: 12, week: {} }, NOW);
    expect(h.loans[0].amount).toBe(2000 + 12 * 500);
    expect(h.loans[0].startWeek).toBeNull();
    expect(h.loans[0].payments.reduce((s, p) => s + p.amount, 0)).toBe(12 * 500);
  });

  it('savingsPaid skips absences and counts short weeks', () => {
    const plan = { weeks: 12, joinWeek: { 0: 4 }, week: { 5: { absent: [0] }, 6: { shortSavings: { 0: 40 } } } };
    expect(savingsPaid(plan, 0, 100)).toBe(8 * 100 - 100 - 60);
  });
});

describe('cluster fixtures', () => {
  it('five groups, each reproducible and in balance', () => {
    expect(CLUSTER_GROUPS).toHaveLength(5);
    for (const spec of CLUSTER_GROUPS) {
      const a = clusterFixture(spec);
      expect(clusterFixture(spec)).toEqual(a);
      expect(a.members).toHaveLength(spec.members);
      expect(() => buildHistory(a.members, spec.weeklySaving, a.plan, NOW)).not.toThrow();
    }
  });
  it('the cluster has names in Hindi and English and some Kannada speakers', () => {
    const all = CLUSTER_GROUPS.flatMap((s) => clusterFixture(s).members);
    expect(all.every((m) => /[ऀ-ॿ]/.test(m.nameHi) && /^[A-Za-z ]+$/.test(m.nameEn))).toBe(true);
    expect(all.some((m) => m.lang === 'kn')).toBe(true);
  });
});
