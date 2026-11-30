/**
 * Per-browser demo groups: two judges on the live link must never see or reset each other's entries.
 */
import Database from 'better-sqlite3';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openDb, type DB } from '@/lib/db';
import { defaultGroupId, groupForToken, sweep } from '@/lib/sandbox';
import {
  assertMeetingInGroup,
  assertMemberInGroup,
  homeOverview,
  listMembers,
  previewEntry,
  resetDemoData,
  saveEntry,
  startMeeting,
} from '@/lib/service';

const A = 'a'.repeat(32);
const B = 'b'.repeat(32);
let db: DB;
let tmp: string;

beforeAll(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hisaab-sandbox-'));
  db = openDb(path.join(tmp, 't.db'));
});
afterAll(() => {
  db.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe('sandbox groups', () => {
  it('each token gets its own copy of the demo group, and the same token gets the same copy', () => {
    const ga = groupForToken(db, A);
    const gb = groupForToken(db, B);
    expect(ga).not.toBe(gb);
    expect(groupForToken(db, A)).toBe(ga);
    expect(listMembers(db, ga)).toHaveLength(8);
    expect(listMembers(db, gb)).toHaveLength(8);
    expect(ga).not.toBe(defaultGroupId(db));
  });

  it('an invalid or missing token uses the default group', () => {
    const d = defaultGroupId(db);
    expect(groupForToken(db, undefined)).toBe(d);
    expect(groupForToken(db, 'not-a-token')).toBe(d);
    expect(groupForToken(db, "' OR 1=1 --")).toBe(d);
  });

  it("A's entries are invisible to B, and B's reset does not touch A", () => {
    const ga = groupForToken(db, A);
    const gb = groupForToken(db, B);
    const mA = startMeeting(db, undefined, ga).meeting.id;
    const sunitaA = listMembers(db, ga)[0];
    const p = previewEntry(db, mA, { memberId: sunitaA.id, text: 'सौ बचत पांच सौ किस्त' });
    saveEntry(db, mA, { memberId: sunitaA.id, fields: p.fields! });

    expect(homeOverview(db, gb).openMeeting).toBeNull();
    expect(homeOverview(db, ga).openMeeting?.id).toBe(mA);

    resetDemoData(db, gb);
    expect(homeOverview(db, ga).openMeeting?.id).toBe(mA);

    resetDemoData(db, ga);
    expect(homeOverview(db, ga).openMeeting).toBeNull();
    expect(listMembers(db, ga)[0].savings).toBe(2300);
  });

  it("a meeting or member id from another group is 'not found'", () => {
    const ga = groupForToken(db, A);
    const gb = groupForToken(db, B);
    const mB = startMeeting(db, undefined, gb).meeting.id;
    expect(() => assertMeetingInGroup(db, mB, ga)).toThrow(/meeting not found/);
    expect(() => assertMeetingInGroup(db, mB, gb)).not.toThrow();
    const memberB = listMembers(db, gb)[0].id;
    expect(() => assertMemberInGroup(db, memberB, ga)).toThrow(/member not found/);
  });

  it('sweep drops stale copies (7 days; 1 day if no meeting) and never the default group', () => {
    const now = Date.now();
    const C = 'c'.repeat(32);
    const gc = groupForToken(db, C); // no meeting
    const old = new Date(now - 2 * 24 * 3600 * 1000).toISOString();
    db.prepare('UPDATE groups SET last_seen = ? WHERE id = ?').run(old, gc);
    const gb = groupForToken(db, B); // has a meeting, seen 2 days ago: kept
    db.prepare('UPDATE groups SET last_seen = ? WHERE id = ?').run(old, gb);
    const d = defaultGroupId(db);
    db.prepare('UPDATE groups SET last_seen = ? WHERE id = ?').run(new Date(now - 30 * 24 * 3600 * 1000).toISOString(), d);

    expect(sweep(db, now, true)).toBe(1);
    const ids = (db.prepare('SELECT id FROM groups').all() as Array<{ id: number }>).map((r) => r.id);
    expect(ids).not.toContain(gc);
    expect(ids).toContain(gb);
    expect(ids).toContain(d);
    expect(listMembers(db, gc)).toHaveLength(0);
  });
});

describe('migration', () => {
  it('a database from before sandboxes gains the new columns and keeps its data', () => {
    const file = path.join(tmp, 'old.db');
    const raw = new Database(file);
    raw.exec(`CREATE TABLE groups (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, weekly_saving INTEGER NOT NULL);
              INSERT INTO groups (name, weekly_saving) VALUES ('Old SHG', 50);`);
    raw.close();
    const db2 = openDb(file);
    const cols = (db2.pragma('table_info(groups)') as Array<{ name: string }>).map((c) => c.name);
    expect(cols).toEqual(expect.arrayContaining(['sandbox_token', 'last_seen']));
    expect(defaultGroupId(db2)).toBe(1);
    db2.close();
  });
});

describe('English screen', () => {
  it('uiLang en gives an English read-back with en-IN speech; default stays the member language', () => {
    const g = groupForToken(db, 'e'.repeat(32));
    const mId = startMeeting(db, undefined, g).meeting.id;
    const sunita = listMembers(db, g)[0];
    const en = previewEntry(db, mId, { memberId: sunita.id, text: '100 savings 500 instalment', uiLang: 'en' });
    expect(en.readback?.lang).toBe('en');
    expect(en.readback?.text).toBe(
      'Sunita ji, today you paid 100 rupees savings and 500 rupees instalment. Your total savings are now 2,400 rupees and your loan left is 3,000 rupees. Is this correct?',
    );
    const hi = previewEntry(db, mId, { memberId: sunita.id, text: '100 savings 500 instalment' });
    expect(hi.readback?.lang).toBe('hi');
    expect(hi.fields).toEqual(en.fields);
  });
});
