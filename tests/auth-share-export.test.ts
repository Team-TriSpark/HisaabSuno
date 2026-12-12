/** PIN hashing and the join lock, share tokens, and CSV escaping: the pure and small-database parts. */
import { afterEach, describe, expect, it } from 'vitest';
import { openDb } from '@/lib/db';
import { LOCK_MS, MAX_FAILS, assertNotLocked, clearFailures, hashPin, isPin, normalizeCode, randomCode, recordFailure, verifyPin } from '@/lib/auth';
import { createGroup, joinGroup, addMember, cleanMember } from '@/lib/groups';
import { SHARE_TTL_MS, makeShareToken, passbookByToken, readShareToken } from '@/lib/share';
import { csvCell, parseFormat, toCsv } from '@/lib/export';

describe('PIN hashing', () => {
  it('verifies the right PIN and rejects a wrong one', () => {
    const h = hashPin('4821');
    expect(verifyPin('4821', h)).toBe(true);
    expect(verifyPin('4822', h)).toBe(false);
    expect(verifyPin('', h)).toBe(false);
  });
  it('uses a random salt: the same PIN hashes differently each time', () => {
    expect(hashPin('1234')).not.toBe(hashPin('1234'));
  });
  it('the stored form is scrypt$salt$hash and never contains the PIN', () => {
    const h = hashPin('7777', Buffer.alloc(16, 1));
    expect(h).toBe(`scrypt$${'01'.repeat(16)}$${h.split('$')[2]}`);
    expect(h.split('$')[2]).toHaveLength(64);
  });
  it('a missing or malformed stored hash never verifies', () => {
    expect(verifyPin('1234', null)).toBe(false);
    expect(verifyPin('1234', '')).toBe(false);
    expect(verifyPin('1234', 'md5$aa$bb')).toBe(false);
    expect(verifyPin('1234', 'scrypt$zz')).toBe(false);
  });
  it('isPin accepts exactly four digits', () => {
    expect(['0000', '1234', '9999'].every(isPin)).toBe(true);
    for (const v of ['123', '12345', 'abcd', '12 4', '', 1234, null, undefined, '١٢٣٤']) expect(isPin(v)).toBe(false);
  });
});

describe('group codes', () => {
  it('are 6 characters from an alphabet with no look-alikes', () => {
    for (let i = 0; i < 200; i++) expect(randomCode()).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/);
  });
  it('normalise case, spaces and dashes; reject anything else', () => {
    expect(normalizeCode('ab3 xk-9')).toBe('AB3XK9');
    for (const v of ['abc', 'ABCDEFG', 'AB!DEF', '', null, 5, {}]) expect(normalizeCode(v)).toBeNull();
  });
});

describe('join lock', () => {
  const db = openDb(':memory:');
  const T0 = 1_800_000_000_000;
  it('locks on the 5th failure, for 10 minutes', () => {
    for (let i = 0; i < MAX_FAILS - 1; i++) {
      recordFailure(db, 'ABC234', T0 + i);
      expect(() => assertNotLocked(db, 'ABC234', T0 + i)).not.toThrow();
    }
    recordFailure(db, 'ABC234', T0 + 10);
    expect(() => assertNotLocked(db, 'ABC234', T0 + 11)).toThrow(/too many wrong tries/);
    expect(() => assertNotLocked(db, 'ABC234', T0 + 10 + LOCK_MS - 1)).toThrow();
    expect(() => assertNotLocked(db, 'ABC234', T0 + 10 + LOCK_MS)).not.toThrow();
  });
  it('the lock error is a 429 with the seconds left', () => {
    try {
      assertNotLocked(db, 'ABC234', T0 + 20);
      throw new Error('should have thrown');
    } catch (e) {
      expect((e as { status: number }).status).toBe(429);
      expect((e as { extra: { retryAfterSec: number } }).extra.retryAfterSec).toBe(Math.ceil((10 + LOCK_MS - 20) / 1000));
    }
  });
  it('after a lock ends, the count starts again from 1', () => {
    recordFailure(db, 'ABC234', T0 + LOCK_MS + 100);
    expect(() => assertNotLocked(db, 'ABC234', T0 + LOCK_MS + 101)).not.toThrow();
    expect((db.prepare('SELECT fails FROM join_attempts WHERE key = ?').get('code:ABC234') as { fails: number }).fails).toBe(1);
  });
  it('a success clears the count; other codes are independent', () => {
    recordFailure(db, 'QQQ222', T0);
    recordFailure(db, 'QQQ222', T0);
    clearFailures(db, 'QQQ222');
    expect(db.prepare("SELECT COUNT(*) AS n FROM join_attempts WHERE key = 'code:QQQ222'").get()).toEqual({ n: 0 });
    expect(() => assertNotLocked(db, 'ZZZ999', T0)).not.toThrow();
  });
  it('joinGroup locks by the clock it is given, and unlocks later', () => {
    const { code } = createGroup(db, { name: 'G', weeklySaving: 10, pin: '4321', members: [{ nameHi: 'अ' }] });
    const t = T0;
    for (let i = 0; i < 5; i++) expect(() => joinGroup(db, code, '0000', t)).toThrow(/wrong code or PIN|too many/);
    expect(() => joinGroup(db, code, '4321', t + 1000)).toThrow(/too many wrong tries/);
    expect(joinGroup(db, code, '4321', t + LOCK_MS + 1000).groupId).toBeGreaterThan(0);
  });
});

describe('groups: member validation', () => {
  it('trims and collapses spaces, defaults English name and language', () => {
    expect(cleanMember({ nameHi: '  पूजा   शर्मा ' })).toEqual({ nameHi: 'पूजा शर्मा', nameEn: 'पूजा शर्मा', lang: 'hi', savings: 0, loanLeft: 0, usualInstalment: 0 });
  });
  it('a starting loan gets a weekly instalment from the group terms', () => {
    expect(cleanMember({ nameHi: 'अ', loanLeft: 5000 }).usualInstalment).toBe(200);
    expect(cleanMember({ nameHi: 'अ', loanLeft: 5000 }, 10).usualInstalment).toBe(500);
    expect(cleanMember({ nameHi: 'अ', loanLeft: 5000, usualInstalment: 300 }).usualInstalment).toBe(300);
    expect(cleanMember({ nameHi: 'अ', loanLeft: 0, usualInstalment: 300 }).usualInstalment).toBe(0);
  });
  it('every Round 3 language is accepted', () => {
    for (const lang of ['hi', 'mr', 'bn', 'kn', 'en']) expect(cleanMember({ nameHi: 'अ', lang }).lang).toBe(lang);
  });
  it('addMember keeps roll numbers running and caps a group at 60', () => {
    const db = openDb(':memory:');
    const { groupId } = createGroup(db, { name: 'Big', weeklySaving: 10, pin: '1111', members: [{ nameHi: 'सदस्य 1' }] });
    for (let i = 2; i <= 60; i++) expect(addMember(db, groupId, { nameHi: `सदस्य ${i}` }).rollNo).toBe(i);
    expect(() => addMember(db, groupId, { nameHi: 'एक और' })).toThrow(/at most 60/);
  });
});

describe('share tokens', () => {
  const NOW = 1_800_000_000_000;
  afterEach(() => {
    delete process.env.SHARE_SECRET;
  });
  it('round-trip: the member id and a 30-day expiry', () => {
    const { token, expiresAt } = makeShareToken(42, NOW);
    expect(expiresAt).toBe(Math.floor((NOW + SHARE_TTL_MS) / 1000) * 1000);
    expect(readShareToken(token, NOW + 1000)).toEqual({ memberId: 42, expiresAt, real: false });
  });
  it('valid until 30 days, then 410', () => {
    const { token } = makeShareToken(5, NOW);
    expect(() => readShareToken(token, NOW + 29 * 86400000)).not.toThrow();
    try {
      readShareToken(token, NOW + 31 * 86400000);
      throw new Error('should have thrown');
    } catch (e) {
      expect((e as { status: number }).status).toBe(410);
    }
  });
  it('a token for another member cannot be made by editing the id', () => {
    const { token } = makeShareToken(5, NOW);
    const [, sig] = token.split('.');
    const forged = `${Buffer.from(`6.${Math.floor((NOW + SHARE_TTL_MS) / 1000)}`).toString('base64url')}.${sig}`;
    expect(() => readShareToken(forged, NOW)).toThrow(/not valid/);
  });
  it('the expiry cannot be extended by editing it', () => {
    const { token } = makeShareToken(5, NOW);
    const [, sig] = token.split('.');
    const forged = `${Buffer.from(`5.${Math.floor((NOW + 400 * 86400000) / 1000)}`).toString('base64url')}.${sig}`;
    expect(() => readShareToken(forged, NOW)).toThrow(/not valid/);
  });
  it('a different SHARE_SECRET invalidates old links', () => {
    process.env.SHARE_SECRET = 'first-secret-value';
    const { token } = makeShareToken(5, NOW);
    expect(() => readShareToken(token, NOW)).not.toThrow();
    process.env.SHARE_SECRET = 'second-secret-value';
    expect(() => readShareToken(token, NOW)).toThrow(/not valid/);
  });
  it('without SHARE_SECRET a per-process secret is used and stays stable', () => {
    const a = makeShareToken(5, NOW).token;
    const b = makeShareToken(5, NOW).token;
    expect(a).toBe(b);
    expect(() => readShareToken(a, NOW)).not.toThrow();
  });
  it('a too-short SHARE_SECRET is ignored rather than used', () => {
    const { token } = makeShareToken(5, NOW);
    process.env.SHARE_SECRET = 'short';
    expect(() => readShareToken(token, NOW)).not.toThrow();
  });
  it('garbage never throws anything but a ServiceError', () => {
    for (const t of ['', '.', 'a.b', 'a.b.c', '%%%', 'e30.e30', 'x'.repeat(500), '\u0000']) {
      expect(() => readShareToken(t, NOW)).toThrow(/not valid/);
    }
  });
  it('passbookByToken returns a member who exists and is not in the cluster', () => {
    const db = openDb(':memory:');
    const { token } = makeShareToken(1);
    const p = passbookByToken(db, token);
    expect(p.member.nameEn).toBe('Sunita Devi');
    expect(p.history).toHaveLength(12);
    const gone = makeShareToken(99999).token;
    expect(() => passbookByToken(db, gone)).toThrow(/not valid/);
  });
});

describe('CSV', () => {
  it('quotes commas, quotes and newlines; leaves plain text and numbers alone', () => {
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell(12)).toBe('12');
    expect(csvCell(-5)).toBe('-5');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('two\nlines')).toBe('"two\nlines"');
    expect(csvCell(null)).toBe('');
    expect(csvCell(undefined)).toBe('');
  });
  it('defuses spreadsheet formulas in text cells only', () => {
    for (const f of ['=1+1', '+1', '-1+2', '@SUM(A1)', '\t=x', '\r=x']) expect(csvCell(f).replace(/"/g, '')).toMatch(/^'/);
    expect(csvCell(-1)).toBe('-1');
  });
  it('toCsv starts with a BOM, uses CRLF and ends with a newline', () => {
    const out = toCsv(['a', 'b'], [[1, 'x,y'], [2, 'z']]);
    expect(out).toBe('﻿a,b\r\n1,"x,y"\r\n2,z\r\n');
  });
  it('Hindi text passes through untouched', () => {
    expect(toCsv(['नाम'], [['सुनीता देवी']])).toContain('सुनीता देवी');
  });
  it('parseFormat defaults to csv and refuses unknown formats', () => {
    expect(parseFormat(null)).toBe('csv');
    expect(parseFormat('JSON')).toBe('json');
    expect(() => parseFormat('xlsx')).toThrow(/csv or json/);
    expect(() => parseFormat('json', ['csv'])).toThrow();
  });
});
