/**
 * Per-browser demo groups. Each browser's sandbox token (set by src/proxy.ts) maps to its own copy of the demo
 * group, created on first use. Copies not seen for 7 days (1 day if the visitor never started a meeting) are deleted.
 * With no valid token (tests, cookies blocked) the default group is used.
 *
 * This is a demo isolation feature, not authentication: real groups need logins (Round 3 backlog).
 */
import { cookies } from 'next/headers';
import { backfillChain } from './chain';
import { dropGroups, getDb, getRealDb, seedDemo, type DB } from './db';
import { DEMO_PLAN } from './demo';
import { REAL_COOKIE, SANDBOX_COOKIE, isSandboxToken } from './sandbox-token';

const DAY = 24 * 60 * 60 * 1000;
const TOUCH_EVERY = 60 * 60 * 1000; // update last_seen at most hourly
const SWEEP_EVERY = 10 * 60 * 1000;
const MAX_SANDBOXES = 5000; // hard cap: the oldest copies go first

/** Past meetings every demo copy starts with: a copy with only these (and none open) was never used. */
const SEEDED_MEETINGS = DEMO_PLAN.weeks;

const state = globalThis as unknown as { __hisaabSweep?: number; __hisaabSealed?: WeakMap<DB, Set<number>> };

export function defaultGroupId(db: DB): number {
  const row = db.prepare("SELECT id FROM groups WHERE sandbox_token IS NULL AND kind = 'demo' ORDER BY id LIMIT 1").get() as { id: number } | undefined;
  return row ? row.id : seedDemo(db);
}

/** The group for a sandbox token, created from the demo data on first use. */
export function groupForToken(db: DB, token: string | undefined | null, now = Date.now()): number {
  if (!isSandboxToken(token)) return defaultGroupId(db);
  const row = db.prepare('SELECT id, last_seen FROM groups WHERE sandbox_token = ?').get(token) as { id: number; last_seen: string | null } | undefined;
  if (row) {
    if (!row.last_seen || now - Date.parse(row.last_seen) > TOUCH_EVERY) {
      db.prepare('UPDATE groups SET last_seen = ? WHERE id = ?').run(new Date(now).toISOString(), row.id);
    }
    return row.id;
  }
  sweep(db, now);
  return seedDemo(db, token);
}

/** Delete stale sandbox copies. Never touches the default group. */
export function sweep(db: DB, now = Date.now(), force = false): number {
  if (!force && state.__hisaabSweep && now - state.__hisaabSweep < SWEEP_EVERY) return 0;
  state.__hisaabSweep = now;
  const week = new Date(now - 7 * DAY).toISOString();
  const day = new Date(now - DAY).toISOString();
  const stale = db
    .prepare(
      `SELECT id FROM groups g WHERE kind = 'demo' AND sandbox_token IS NOT NULL AND (
         last_seen < ? OR (last_seen < ? AND NOT EXISTS (SELECT 1 FROM meetings m WHERE m.group_id = g.id AND m.status = 'open')
           AND (SELECT COUNT(*) FROM meetings m WHERE m.group_id = g.id) <= ?))`,
    )
    .all(week, day, SEEDED_MEETINGS) as Array<{ id: number }>;
  const ids = stale.map((r) => r.id);
  const count = (db.prepare("SELECT COUNT(*) AS n FROM groups WHERE kind = 'demo' AND sandbox_token IS NOT NULL").get() as { n: number }).n - ids.length;
  if (count >= MAX_SANDBOXES) {
    const extra = db
      .prepare(`SELECT id FROM groups WHERE kind = 'demo' AND sandbox_token IS NOT NULL ORDER BY last_seen ASC LIMIT ?`)
      .all(count - MAX_SANDBOXES + 1) as Array<{ id: number }>;
    for (const r of extra) if (!ids.includes(r.id)) ids.push(r.id);
  }
  dropGroups(db, ids);
  return ids.length;
}

export interface Scope {
  db: DB;
  groupId: number;
  /** true for a real group (code and PIN), which lives in the real store (Turso when configured) */
  real: boolean;
}

/** The real group a token names, if it is one. */
export function realGroupForToken(db: DB, token: string | undefined | null): number | null {
  if (!isSandboxToken(token)) return null;
  const row = db.prepare("SELECT id FROM groups WHERE sandbox_token = ? AND kind = 'real'").get(token) as { id: number } | undefined;
  return row ? row.id : null;
}

/**
 * The current request's store and group. A browser that opened a real group (hs_rg cookie) gets it from the real
 * store; every other browser gets its own demo copy from the local store (hs_sb cookie). The real store is opened only
 * for browsers that carry hs_rg, so a demo visitor never waits on the network.
 */
export async function currentScope(): Promise<Scope> {
  let sb: string | undefined;
  let rg: string | undefined;
  try {
    const jar = await cookies();
    sb = jar.get(SANDBOX_COOKIE)?.value;
    rg = jar.get(REAL_COOKIE)?.value;
  } catch {
    // outside a request (the API tests call route handlers directly): the default group
  }
  if (isSandboxToken(rg)) {
    const real = getRealDb();
    const id = realGroupForToken(real, rg);
    if (id !== null) {
      sealOnce(real, id);
      return { db: real, groupId: id, real: true };
    }
  }
  const db = getDb();
  return { db, groupId: groupForToken(db, sb), real: false };
}

/** Real groups saved before the book was sealed (Round 2) get their chain the first time they are opened. */
function sealOnce(db: DB, groupId: number): void {
  const map = (state.__hisaabSealed ??= new WeakMap());
  let done = map.get(db);
  if (!done) map.set(db, (done = new Set()));
  if (done.has(groupId)) return;
  backfillChain(db, groupId);
  done.add(groupId);
}
