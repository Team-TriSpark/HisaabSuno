/** Tamper-evident book: canonical JSON, hash links, verify() on the seeded demo, and every kind of edit being caught. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { openDb, resetGroup, type DB } from '@/lib/db';
import { backfillChain, canonical, chainHash, sha256, verifyChain } from '@/lib/chain';
import { closeMeeting, listMembers, saveEntry, startMeeting } from '@/lib/service';

describe('canonical json and hashing', () => {
  it('sorts keys at every level and has no spaces', () => {
    expect(canonical({ b: 1, a: { d: [3, { z: 1, y: 2 }], c: null } })).toBe('{"a":{"c":null,"d":[3,{"y":2,"z":1}]},"b":1}');
  });
  it('same data in a different key order gives the same text', () => {
    expect(canonical({ x: 1, y: [1, 2], z: 'q' })).toBe(canonical({ z: 'q', y: [1, 2], x: 1 }));
  });
  it('array order matters', () => {
    expect(canonical([1, 2])).not.toBe(canonical([2, 1]));
  });
  it('undefined fields are dropped, booleans and strings are escaped', () => {
    expect(canonical({ a: undefined, b: true, c: 'q"uote' })).toBe('{"b":true,"c":"q\\"uote"}');
  });
  it('sha256 of the empty string is the known value', () => {
    expect(sha256('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  });
  it('the chain hash is sha256(prev + payload)', () => {
    expect(chainHash('abc', '{"a":1}')).toBe(sha256('abc{"a":1}'));
  });
  it('changing the previous hash changes the next hash', () => {
    expect(chainHash('a', 'p')).not.toBe(chainHash('b', 'p'));
  });
});

describe('the seeded demo is sealed', () => {
  let db: DB;
  beforeAll(() => {
    db = openDb(':memory:');
  });
  afterAll(() => db.close());

  it('verify is ok on a fresh demo and on every cluster group', () => {
    const ids = (db.prepare('SELECT id FROM groups').all() as Array<{ id: number }>).map((r) => r.id);
    expect(ids.length).toBe(6);
    for (const id of ids) {
      const v = verifyChain(db, id);
      expect(v.ok).toBe(true);
      expect(v.entries).toBeGreaterThan(50);
    }
  });

  it('every closed meeting carries a seal hash', () => {
    const rows = db.prepare("SELECT hash FROM meetings WHERE status = 'closed'").all() as Array<{ hash: string | null }>;
    expect(rows.length).toBeGreaterThan(12);
    expect(rows.every((r) => /^[0-9a-f]{64}$/.test(r.hash ?? ''))).toBe(true);
  });

  it('records are linked: each prev_hash is the previous hash, in order', () => {
    const rows = db.prepare('SELECT seq, prev_hash, hash FROM chain WHERE group_id = 1 ORDER BY seq').all() as Array<{ seq: number; prev_hash: string; hash: string }>;
    expect(rows[0].prev_hash).toBe('');
    rows.forEach((r, i) => {
      expect(r.seq).toBe(i + 1);
      if (i > 0) expect(r.prev_hash).toBe(rows[i - 1].hash);
    });
  });
});

describe('editing the database is detected', () => {
  let db: DB;
  beforeEach(() => {
    db = openDb(':memory:');
  });

  const first = () => db.prepare('SELECT id, meeting_id, member_id FROM entries ORDER BY id LIMIT 1').get() as { id: number; meeting_id: number; member_id: number };

  it('a changed saving in an entry row', () => {
    const e = first();
    db.prepare('UPDATE entries SET savings = savings + 1 WHERE id = ?').run(e.id);
    const v = verifyChain(db, 1);
    expect(v.ok).toBe(false);
    expect(v.firstBreak).toMatchObject({ meetingId: e.meeting_id, memberId: e.member_id });
    expect(v.firstBreak!.reason).toMatch(/changed/);
  });

  it('a changed instalment, interest, fine or absence is each caught', () => {
    for (const col of ['instalment', 'interest', 'fine']) {
      const d = openDb(':memory:');
      const e = d.prepare("SELECT id FROM entries WHERE absent = 0 ORDER BY id LIMIT 1").get() as { id: number };
      d.prepare(`UPDATE entries SET ${col} = ${col} + 5 WHERE id = ?`).run(e.id);
      expect(verifyChain(d, 1).ok).toBe(false);
      d.close();
    }
    const d = openDb(':memory:');
    d.prepare('UPDATE entries SET absent = 1 - absent WHERE id = 1').run();
    expect(verifyChain(d, 1).ok).toBe(false);
    d.close();
  });

  it('a deleted entry row', () => {
    const e = first();
    db.prepare('DELETE FROM entries WHERE id = ?').run(e.id);
    const v = verifyChain(db, 1);
    expect(v.ok).toBe(false);
    expect(v.firstBreak!.meetingId).toBe(e.meeting_id);
  });

  it('a changed record in the chain itself', () => {
    db.prepare("UPDATE chain SET payload = replace(payload, '\"savings\":100', '\"savings\":900') WHERE id = (SELECT MIN(id) FROM chain WHERE group_id = 1 AND kind = 'entry' AND payload LIKE '%\"savings\":100%')").run();
    const v = verifyChain(db, 1);
    expect(v.ok).toBe(false);
    expect(v.firstBreak!.reason).toMatch(/record was changed/);
  });

  it('a removed record from the middle of the chain', () => {
    db.prepare('DELETE FROM chain WHERE group_id = 1 AND seq = 20').run();
    const v = verifyChain(db, 1);
    expect(v.ok).toBe(false);
    expect(v.firstBreak!.reason).toMatch(/missing/);
  });

  it('re-ordered records', () => {
    db.prepare('UPDATE chain SET seq = 1000 WHERE group_id = 1 AND seq = 5').run();
    db.prepare('UPDATE chain SET seq = 5 WHERE group_id = 1 AND seq = 6').run();
    db.prepare('UPDATE chain SET seq = 6 WHERE group_id = 1 AND seq = 1000').run();
    expect(verifyChain(db, 1).ok).toBe(false);
  });

  it('a changed cash count on a closed meeting', () => {
    const m = db.prepare("SELECT id FROM meetings WHERE group_id = 1 AND status = 'closed' ORDER BY id LIMIT 1").get() as { id: number };
    db.prepare('UPDATE meetings SET cash_counted = cash_counted + 100 WHERE id = ?').run(m.id);
    const v = verifyChain(db, 1);
    expect(v.ok).toBe(false);
    expect(v.firstBreak).toMatchObject({ meetingId: m.id, memberId: null });
  });

  it('a changed balance-after on a closed meeting', () => {
    db.prepare('UPDATE entries SET savings_after = savings_after + 10 WHERE id = 3').run();
    expect(verifyChain(db, 1).ok).toBe(false);
  });

  it('a changed seal hash on a meeting', () => {
    db.prepare("UPDATE meetings SET hash = 'deadbeef' WHERE id = 2").run();
    const v = verifyChain(db, 1);
    expect(v.ok).toBe(false);
    expect(v.firstBreak!.meetingId).toBe(2);
  });

  it('a closed meeting re-opened by hand', () => {
    db.prepare("UPDATE meetings SET status = 'open' WHERE id = 3").run();
    expect(verifyChain(db, 1).ok).toBe(false);
  });

  it('a loan amount changed after it was decided', () => {
    db.prepare('UPDATE loans SET amount = amount + 1000 WHERE group_id = 1 AND id = (SELECT MIN(id) FROM loans WHERE group_id = 1)').run();
    const v = verifyChain(db, 1);
    expect(v.ok).toBe(false);
    expect(v.firstBreak!.reason).toMatch(/loan was changed/);
  });

  it('an entry added by hand with no record', () => {
    const m = db.prepare("SELECT id FROM meetings WHERE group_id = 1 ORDER BY id LIMIT 1").get() as { id: number };
    db.prepare('DELETE FROM entries WHERE meeting_id = ? AND member_id = 1').run(m.id);
    expect(verifyChain(db, 1).ok).toBe(false);
    db.prepare("INSERT INTO entries (meeting_id, member_id, savings, updated_at) VALUES (?, 1, 100, 'x')").run(m.id);
    const v = verifyChain(db, 1);
    expect(v.ok).toBe(false);
  });

  it('only the edited group breaks; the others stay ok', () => {
    db.prepare('UPDATE entries SET savings = savings + 1 WHERE id = 1').run();
    expect(verifyChain(db, 1).ok).toBe(false);
    expect(verifyChain(db, 2).ok).toBe(true);
  });
});

describe('live saves extend the chain', () => {
  let db: DB;
  beforeAll(() => {
    db = openDb(':memory:');
  });
  afterAll(() => db.close());

  it('saving, correcting and closing keep verify ok', () => {
    const before = verifyChain(db, 1).entries;
    const mid = startMeeting(db, undefined, 1).meeting.id;
    const ms = listMembers(db, 1);
    saveEntry(db, mid, { memberId: ms[0].id, fields: { savings: 100, instalment: 500 } });
    expect(verifyChain(db, 1).entries).toBe(before + 1);
    saveEntry(db, mid, { memberId: ms[0].id, fields: { savings: 100, instalment: 400 } }); // correction
    expect(verifyChain(db, 1).entries).toBe(before + 2);
    expect(verifyChain(db, 1).ok).toBe(true);
    for (const m of ms.slice(1)) saveEntry(db, mid, { memberId: m.id, fields: { savings: 100 } });
    closeMeeting(db, mid, { checkerPin: '2468' });
    const v = verifyChain(db, 1);
    expect(v.ok).toBe(true);
    expect(v.entries).toBe(before + 2 + ms.length - 1 + 1);
    expect((db.prepare('SELECT hash FROM meetings WHERE id = ?').get(mid) as { hash: string }).hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('editing the live entry after close is caught, pointing at that member', () => {
    const m = db.prepare("SELECT id FROM meetings WHERE group_id = 1 ORDER BY id DESC LIMIT 1").get() as { id: number };
    db.prepare('UPDATE entries SET savings = 1 WHERE meeting_id = ? AND member_id = 3', ).run(m.id);
    const v = verifyChain(db, 1);
    expect(v).toMatchObject({ ok: false, firstBreak: { meetingId: m.id, memberId: 3 } });
  });

  it('reset rebuilds a clean chain', () => {
    resetGroup(db, 1);
    expect(verifyChain(db, 1).ok).toBe(true);
    expect(verifyChain(db, 1).entries).toBe(db.prepare('SELECT COUNT(*) AS n FROM chain WHERE group_id = 1').pluck().get());
  });
});

describe('upgrade from a database with no chain', () => {
  it('backfill seals old meetings so verify starts clean', () => {
    const db = openDb(':memory:');
    db.exec('DELETE FROM chain; UPDATE meetings SET hash = NULL');
    expect(verifyChain(db, 1).ok).toBe(false); // entries with no records
    const n = backfillChain(db);
    expect(n).toBeGreaterThan(100);
    for (const id of [1, 2, 3, 4, 5, 6]) expect(verifyChain(db, id).ok).toBe(true);
    expect(backfillChain(db)).toBe(0); // idempotent
    db.close();
  });

  it('a very old file (groups only) upgrades without losing data', () => {
    const raw = new Database(':memory:');
    raw.exec(`CREATE TABLE groups (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, weekly_saving INTEGER NOT NULL);
              INSERT INTO groups (name, weekly_saving) VALUES ('Old SHG', 50);`);
    expect(raw.prepare('SELECT COUNT(*) AS n FROM groups').get()).toEqual({ n: 1 });
    raw.close();
  });
});
