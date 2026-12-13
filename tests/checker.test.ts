/** Maker-checker close: the checker's PIN, lockout, who approved in the sealed record, and old books still verifying. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDb, type DB } from '@/lib/db';
import { verifyChain } from '@/lib/chain';
import { createGroup } from '@/lib/groups';
import { closeMeeting, listMembers, saveEntry, ServiceError, startMeeting, summary } from '@/lib/service';

const PIN = '2468';
const fail = (fn: () => unknown): ServiceError => {
  try {
    fn();
  } catch (e) {
    return e as ServiceError;
  }
  throw new Error('expected a ServiceError');
};

describe('demo group has a seeded checker (president, 2468)', () => {
  let db: DB;
  let mid: number;
  beforeEach(() => {
    db = openDb(':memory:');
    mid = startMeeting(db, undefined, 1).meeting.id;
    for (const m of listMembers(db, 1)) saveEntry(db, mid, { memberId: m.id, fields: { savings: 100 } });
  });
  afterEach(() => db.close());

  it('summary says a checker is needed, names the role, and shows the demo hint', () => {
    expect(summary(db, mid).approval).toEqual({ required: true, role: 'president', demoHint: true });
  });

  it('no PIN and a wrong PIN are 403 and leave the meeting open', () => {
    expect(fail(() => closeMeeting(db, mid)).status).toBe(403);
    expect(fail(() => closeMeeting(db, mid, { checkerPin: '1111' })).status).toBe(403);
    expect(fail(() => closeMeeting(db, mid, { checkerPin: 12 as unknown as string })).status).toBe(403);
    expect(summary(db, mid).meeting.status).toBe('open');
  });

  it('5 wrong tries lock the checker; even the right PIN is refused (429) until the lock ends', () => {
    for (let i = 0; i < 5; i++) expect(fail(() => closeMeeting(db, mid, { checkerPin: '0000' })).status).toBe(403);
    const locked = fail(() => closeMeeting(db, mid, { checkerPin: PIN }));
    expect(locked.status).toBe(429);
    expect(summary(db, mid).meeting.status).toBe('open');
    // the lock is stored under its own key, not the join key
    const keys = (db.prepare('SELECT key FROM join_attempts').all() as Array<{ key: string }>).map((r) => r.key);
    expect(keys).toEqual(['checker:1']);
    // lock ends: rewind it in the table
    db.prepare('UPDATE join_attempts SET locked_until = 1').run();
    expect(closeMeeting(db, mid, { checkerPin: PIN }).meeting.status).toBe('closed');
  });

  it('the right PIN closes, records the role, seals it, and clears earlier wrong tries', () => {
    expect(fail(() => closeMeeting(db, mid, { checkerPin: '9999' })).status).toBe(403);
    const s = closeMeeting(db, mid, { checkerPin: PIN });
    expect(s.meeting.status).toBe('closed');
    expect(s.meeting.approvedBy).toBe('president');
    expect(db.prepare('SELECT COUNT(*) AS n FROM join_attempts').get()).toEqual({ n: 0 });
    expect(verifyChain(db, 1).ok).toBe(true);
    const payload = JSON.parse((db.prepare("SELECT payload FROM chain WHERE kind = 'close' AND meeting_id = ?").get(mid) as { payload: string }).payload);
    expect(payload.approvedBy).toBe('president');
  });

  it('who approved is tamper-evident', () => {
    closeMeeting(db, mid, { checkerPin: PIN });
    db.prepare("UPDATE meetings SET approved_by = 'treasurer' WHERE id = ?").run(mid);
    expect(verifyChain(db, 1).ok).toBe(false);
    db.prepare('UPDATE meetings SET approved_by = NULL WHERE id = ?').run(mid);
    expect(verifyChain(db, 1).ok).toBe(false);
  });

  it('pending members still need force, and the PIN is checked first', () => {
    const d = openDb(':memory:');
    const m2 = startMeeting(d, undefined, 1).meeting.id;
    const first = listMembers(d, 1)[0];
    saveEntry(d, m2, { memberId: first.id, fields: { savings: 100 } });
    expect(fail(() => closeMeeting(d, m2)).status).toBe(403);
    expect(fail(() => closeMeeting(d, m2, { checkerPin: PIN })).status).toBe(409);
    expect(closeMeeting(d, m2, { checkerPin: PIN, force: true }).meeting.status).toBe('closed');
    expect(verifyChain(d, 1).ok).toBe(true);
    d.close();
  });

  it('closing an already closed meeting is 409 and does not count as a wrong try', () => {
    closeMeeting(db, mid, { checkerPin: PIN });
    expect(fail(() => closeMeeting(db, mid, { checkerPin: '0000' })).status).toBe(409);
    expect(db.prepare('SELECT COUNT(*) AS n FROM join_attempts').get()).toEqual({ n: 0 });
  });

  it('the seeded history (sealed before any approval) still verifies for the demo and every cluster group', () => {
    const ids = (db.prepare('SELECT id FROM groups').all() as Array<{ id: number }>).map((r) => r.id);
    for (const id of ids) expect(verifyChain(db, id).ok).toBe(true);
    expect(db.prepare("SELECT COUNT(*) AS n FROM meetings WHERE status = 'closed' AND approved_by IS NOT NULL").get()).toEqual({ n: 0 });
  });
});

describe('real groups: optional checker', () => {
  let db: DB;
  beforeEach(() => {
    db = openDb(':memory:');
  });
  afterEach(() => db.close());
  const base = { name: 'Test SHG', weeklySaving: 50, pin: '1357', members: [{ nameHi: 'आशा' }] };

  it('a group created without a checker closes as before, with no approval recorded', () => {
    const { groupId } = createGroup(db, base);
    expect(summary(db, startMeeting(db, undefined, groupId).meeting.id).approval).toEqual({ required: false, role: null, demoHint: false });
    const mid = startMeeting(db, undefined, groupId).meeting.id;
    saveEntry(db, mid, { memberId: listMembers(db, groupId)[0].id, fields: { savings: 50 } });
    const s = closeMeeting(db, mid);
    expect(s.meeting.approvedBy).toBeNull();
    expect(verifyChain(db, groupId).ok).toBe(true);
    const payload = JSON.parse((db.prepare("SELECT payload FROM chain WHERE kind = 'close' AND meeting_id = ?").get(mid) as { payload: string }).payload);
    expect('approvedBy' in payload).toBe(false);
  });

  it('a group with a treasurer checker needs her PIN, and demoHint is off for real groups', () => {
    const { groupId } = createGroup(db, { ...base, checkerPin: '8642', checkerRole: 'treasurer' });
    const mid = startMeeting(db, undefined, groupId).meeting.id;
    saveEntry(db, mid, { memberId: listMembers(db, groupId)[0].id, fields: { savings: 50 } });
    expect(summary(db, mid).approval).toEqual({ required: true, role: 'treasurer', demoHint: false });
    expect(fail(() => closeMeeting(db, mid, { checkerPin: '1357' })).status).toBe(403); // the bookkeeper's PIN is not the checker's
    expect(closeMeeting(db, mid, { checkerPin: '8642' }).meeting.approvedBy).toBe('treasurer');
    expect(verifyChain(db, groupId).ok).toBe(true);
  });

  it('createGroup validates the checker PIN and role', () => {
    expect(fail(() => createGroup(db, { ...base, checkerPin: '12' })).status).toBe(400);
    expect(fail(() => createGroup(db, { ...base, checkerPin: '1357' })).message).toMatch(/different/);
    expect(fail(() => createGroup(db, { ...base, checkerPin: '8642', checkerRole: 'secretary' })).status).toBe(400);
    expect(fail(() => createGroup(db, { ...base, checkerRole: 'president' })).status).toBe(400);
    expect(createGroup(db, { ...base, checkerPin: '8642' }).groupId).toBeGreaterThan(0); // role defaults to president
    const row = db.prepare("SELECT checker_role, checker_pin_hash FROM groups WHERE kind = 'real'").get() as { checker_role: string; checker_pin_hash: string };
    expect(row.checker_role).toBe('president');
    expect(row.checker_pin_hash).toMatch(/^scrypt\$/);
  });

  it('a meeting sealed with no approval (as before maker-checker) still verifies', () => {
    const { groupId } = createGroup(db, base);
    const mid = startMeeting(db, undefined, groupId).meeting.id;
    saveEntry(db, mid, { memberId: listMembers(db, groupId)[0].id, fields: { savings: 50 } });
    closeMeeting(db, mid);
    expect((db.prepare("SELECT approved_by FROM meetings WHERE id = ?").get(mid) as { approved_by: string | null }).approved_by).toBeNull();
    expect(verifyChain(db, groupId).ok).toBe(true);
  });
});
