/**
 * Bookkeeper PIN and join rate limit. The PIN is 4 digits, so the PIN alone is weak; the strength is in the limit:
 * 5 wrong tries on one group code lock that code for 10 minutes (stored in the database, so a restart does not
 * reset it), and a code that does not exist is limited the same way and answers the same, so codes cannot be
 * probed. The PIN is stored as scrypt with a random salt, compared in constant time.
 */
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { DB } from './db';
import { ServiceError } from './errors';

export const MAX_FAILS = 5;
export const LOCK_MS = 10 * 60 * 1000;
const SCRYPT = { N: 16384, r: 8, p: 1 } as const;
const KEYLEN = 32;

export const isPin = (v: unknown): v is string => typeof v === 'string' && /^\d{4}$/.test(v);

export function hashPin(pin: string, salt: Buffer = randomBytes(16)): string {
  const h = scryptSync(pin, salt, KEYLEN, SCRYPT);
  return `scrypt$${salt.toString('hex')}$${h.toString('hex')}`;
}

export function verifyPin(pin: string, stored: string | null): boolean {
  if (!stored) return false;
  const [kind, saltHex, hashHex] = stored.split('$');
  if (kind !== 'scrypt' || !saltHex || !hashHex) return false;
  const want = Buffer.from(hashHex, 'hex');
  const got = scryptSync(pin, Buffer.from(saltHex, 'hex'), want.length, SCRYPT);
  return want.length === got.length && timingSafeEqual(want, got);
}

// no 0/O, 1/I/L: a code is read aloud and written on paper
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function randomCode(): string {
  const bytes = randomBytes(6);
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

/** Upper-case, drop spaces and dashes. Returns null when it cannot be a code. */
export function normalizeCode(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const c = v.toUpperCase().replace(/[\s-]/g, '');
  return /^[A-Z0-9]{6}$/.test(c) ? c : null;
}

export function newGroupCode(db: DB): string {
  for (let i = 0; i < 20; i++) {
    const c = randomCode();
    if (!db.prepare('SELECT 1 FROM groups WHERE code = ?').get(c)) return c;
  }
  throw new ServiceError(503, 'could not make a group code, try again');
}

interface Attempt {
  fails: number;
  locked_until: number;
}

/** Throws 429 while this code is locked. */
export const assertNotLocked = (db: DB, code: string, now = Date.now()): void => assertKeyNotLocked(db, `code:${code}`, now);
export const recordFailure = (db: DB, code: string, now = Date.now()): void => recordKeyFailure(db, `code:${code}`, now);
export const clearFailures = (db: DB, code: string): void => clearKeyFailures(db, `code:${code}`);

/** The same lock on any key (the checker PIN uses `checker:<groupId>`, so it never shares a counter with join). */
export function assertKeyNotLocked(db: DB, key: string, now = Date.now()): void {
  const a = db.prepare('SELECT fails, locked_until FROM join_attempts WHERE key = ?').get(key) as Attempt | undefined;
  if (a && a.locked_until > now) {
    const retryAfterSec = Math.ceil((a.locked_until - now) / 1000);
    throw new ServiceError(429, `too many wrong tries; try again in ${Math.ceil(retryAfterSec / 60)} minutes`, { retryAfterSec });
  }
}

export function recordKeyFailure(db: DB, key: string, now = Date.now()): void {
  const a = db.prepare('SELECT fails, locked_until FROM join_attempts WHERE key = ?').get(key) as Attempt | undefined;
  // a finished lock starts a fresh count
  const base = a && a.locked_until > 0 && a.locked_until <= now ? 0 : (a?.fails ?? 0);
  const fails = base + 1;
  const lockedUntil = fails >= MAX_FAILS ? now + LOCK_MS : 0;
  db.prepare('INSERT INTO join_attempts (key, fails, locked_until) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET fails = excluded.fails, locked_until = excluded.locked_until').run(
    key, fails, lockedUntil,
  );
}

export function clearKeyFailures(db: DB, key: string): void {
  db.prepare('DELETE FROM join_attempts WHERE key = ?').run(key);
}
