/**
 * While a meeting is open, the home page and passbook list show balances after today's entries (homeOverview.afterToday).
 * Stored balances post only at close; the preview must equal what close writes. Found by the team: "I said 100 saving
 * and 500 instalment and the dashboard did not change."
 */
import { describe, expect, it } from 'vitest';
import { openDb } from '@/lib/db';
import { closeMeeting, homeOverview, saveEntry, startMeeting } from '@/lib/service';

describe('homeOverview.afterToday', () => {
  it('is null with no open meeting', () => {
    const db = openDb(':memory:');
    expect(homeOverview(db).afterToday).toBeNull();
  });

  it('shows a saved entry at once, and equals the balances close writes', () => {
    const db = openDb(':memory:');
    const before = homeOverview(db);
    const sunita = before.members.find((m) => m.loanLeft >= 500)!;
    const { meeting } = startMeeting(db, undefined, before.group.id);
    saveEntry(db, meeting.id, { memberId: sunita.id, fields: { savings: 100, instalment: 500 }, history: [] });

    const open = homeOverview(db, before.group.id);
    expect(open.totalSavings).toBe(before.totalSavings); // stored: unchanged until close
    expect(open.afterToday).not.toBeNull();
    expect(open.afterToday!.totalSavings).toBe(before.totalSavings + 100);
    expect(open.afterToday!.loansOutstanding).toBe(before.loansOutstanding - 500);
    expect(open.afterToday!.members[sunita.id]).toEqual({ savings: sunita.savings + 100, loanLeft: sunita.loanLeft - 500 });
    expect(open.afterToday!.pendingIds).toEqual(before.members.filter((m) => m.id !== sunita.id).map((m) => m.id));

    closeMeeting(db, meeting.id, { force: true, checkerPin: '2468' });
    const closed = homeOverview(db, before.group.id);
    expect(closed.afterToday).toBeNull();
    expect(closed.totalSavings).toBe(open.afterToday!.totalSavings);
    expect(closed.loansOutstanding).toBe(open.afterToday!.loansOutstanding);
    const m = closed.members.find((x) => x.id === sunita.id)!;
    expect({ savings: m.savings, loanLeft: m.loanLeft }).toEqual(open.afterToday!.members[sunita.id]);
  });

  it('an absent member keeps her balance', () => {
    const db = openDb(':memory:');
    const h = homeOverview(db);
    const m = h.members[1];
    const { meeting } = startMeeting(db, undefined, h.group.id);
    saveEntry(db, meeting.id, { memberId: m.id, fields: { absent: true }, history: [] });
    expect(homeOverview(db, h.group.id).afterToday!.members[m.id]).toEqual({ savings: m.savings, loanLeft: m.loanLeft });
  });
});
