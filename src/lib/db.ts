/**
 * SQLite access, synchronous. Two backends, same SQL and the same API:
 * - default (docker compose, tests): better-sqlite3, one local file, no keys;
 * - hosted live link: when TURSO_DATABASE_URL and TURSO_AUTH_TOKEN are set, libsql opens an embedded replica of a
 *   Turso database, so data survives restarts on hosts with an ephemeral disk. Writes go to Turso; reads are local.
 * The schema is created on first open (older databases are upgraded by migrate()) and the demo group, with twelve
 * past meetings, is loaded when the database is empty. The shared cluster groups are loaded once.
 */
import Database from 'better-sqlite3';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { hashPin } from './auth';
import { CLUSTER_GROUPS, DEMO_CHECKER, DEMO_GROUP, DEMO_MEMBERS, DEMO_PLAN } from './demo';
import { backfillChain } from './chain';
import { buildHistory, clusterFixture, insertHistory } from './history';

export type DB = Database.Database;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS groups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  weekly_saving INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id INTEGER NOT NULL REFERENCES groups(id),
  roll_no INTEGER NOT NULL,
  name_hi TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_local TEXT,
  lang TEXT NOT NULL DEFAULT 'hi',
  savings INTEGER NOT NULL DEFAULT 0,
  loan_left INTEGER NOT NULL DEFAULT 0,
  usual_instalment INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS meetings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id INTEGER NOT NULL REFERENCES groups(id),
  date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  cash_counted INTEGER,
  created_at TEXT NOT NULL,
  closed_at TEXT
);
CREATE TABLE IF NOT EXISTS entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  meeting_id INTEGER NOT NULL REFERENCES meetings(id),
  member_id INTEGER NOT NULL REFERENCES members(id),
  savings INTEGER NOT NULL DEFAULT 0,
  instalment INTEGER NOT NULL DEFAULT 0,
  interest INTEGER NOT NULL DEFAULT 0,
  fine INTEGER NOT NULL DEFAULT 0,
  loan_request INTEGER NOT NULL DEFAULT 0,
  absent INTEGER NOT NULL DEFAULT 0,
  savings_after INTEGER,
  loan_after INTEGER,
  updated_at TEXT NOT NULL,
  UNIQUE (meeting_id, member_id)
);
CREATE TABLE IF NOT EXISTS entry_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  meeting_id INTEGER NOT NULL REFERENCES meetings(id),
  member_id INTEGER NOT NULL REFERENCES members(id),
  seq INTEGER NOT NULL,
  kind TEXT NOT NULL,
  transcript TEXT,
  fields_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_meetings_group ON meetings(group_id);
CREATE INDEX IF NOT EXISTS idx_entries_meeting ON entries(meeting_id);
CREATE INDEX IF NOT EXISTS idx_history_meeting_member ON entry_history(meeting_id, member_id);

CREATE TABLE IF NOT EXISTS loans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id INTEGER NOT NULL REFERENCES groups(id),
  member_id INTEGER NOT NULL REFERENCES members(id),
  amount INTEGER NOT NULL,
  status TEXT NOT NULL,
  requested_meeting_id INTEGER REFERENCES meetings(id),
  disbursed_meeting_id INTEGER REFERENCES meetings(id),
  weeks INTEGER NOT NULL,
  rate_pct_month REAL NOT NULL,
  weekly_instalment INTEGER NOT NULL,
  outstanding INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  decided_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_loans_group ON loans(group_id);
CREATE INDEX IF NOT EXISTS idx_loans_member ON loans(member_id);
CREATE INDEX IF NOT EXISTS idx_loans_meeting ON loans(requested_meeting_id);
CREATE TABLE IF NOT EXISTS loan_schedule (
  loan_id INTEGER NOT NULL REFERENCES loans(id),
  week INTEGER NOT NULL,
  due_date TEXT NOT NULL,
  principal INTEGER NOT NULL,
  interest INTEGER NOT NULL,
  PRIMARY KEY (loan_id, week)
);
CREATE TABLE IF NOT EXISTS loan_payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  loan_id INTEGER NOT NULL REFERENCES loans(id),
  meeting_id INTEGER NOT NULL REFERENCES meetings(id),
  member_id INTEGER NOT NULL REFERENCES members(id),
  amount INTEGER NOT NULL,
  interest INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_payments_loan ON loan_payments(loan_id);
CREATE TABLE IF NOT EXISTS chain (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id INTEGER NOT NULL REFERENCES groups(id),
  seq INTEGER NOT NULL,
  kind TEXT NOT NULL,
  meeting_id INTEGER,
  member_id INTEGER,
  payload TEXT NOT NULL,
  prev_hash TEXT NOT NULL,
  hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (group_id, seq)
);
CREATE TABLE IF NOT EXISTS client_saves (
  client_id TEXT PRIMARY KEY,
  group_id INTEGER NOT NULL,
  meeting_id INTEGER NOT NULL,
  member_id INTEGER NOT NULL,
  entry_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_client_saves_group ON client_saves(group_id);
CREATE TABLE IF NOT EXISTS join_attempts (
  key TEXT PRIMARY KEY,
  fails INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0
);
`;

/** Columns added after the first release: add them to databases created earlier. */
function migrate(db: DB): void {
  const has = (table: string) => (db.pragma(`table_info(${table})`) as Array<{ name: string }>).map((c) => c.name);
  const add = (table: string, col: string, ddl: string) => {
    if (!has(table).includes(col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${ddl}`);
  };
  // sandbox_token: the browser that owns this copy of the demo group (null = the default group)
  add('groups', 'sandbox_token', 'TEXT');
  add('groups', 'last_seen', 'TEXT');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_groups_sandbox ON groups(sandbox_token)');
  // Round 3: kind is 'demo' (a browser's copy, or the default), 'cluster' (shared, read-only) or 'real'
  add('groups', 'kind', "TEXT NOT NULL DEFAULT 'demo'");
  add('groups', 'village', 'TEXT');
  add('groups', 'code', 'TEXT');
  add('groups', 'pin_hash', 'TEXT');
  add('groups', 'interest_pct_month', 'REAL NOT NULL DEFAULT 1');
  add('groups', 'loan_weeks', 'INTEGER NOT NULL DEFAULT 25');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_groups_code ON groups(code)');
  add('meetings', 'hash', 'TEXT');
  add('meetings', 'pending_at_close', 'INTEGER NOT NULL DEFAULT 0');
  // maker-checker close: the checker (president or treasurer) has her own PIN; the meeting records which role approved
  add('groups', 'checker_pin_hash', 'TEXT');
  add('groups', 'checker_role', 'TEXT');
  add('meetings', 'approved_by', 'TEXT');
}

/**
 * Schema and column upgrades only: a handful of statements. The hosted Turso store opens with just this, because every
 * statement there is a network round trip and the client is synchronous (it blocks the whole server while it runs).
 */
function initSchema(db: DB): DB {
  db.exec(SCHEMA);
  migrate(db);
  return db;
}

/** Local store: schema, then the demo group, the shared CRP demo groups and the sealed book (fast on a local file). */
function init(db: DB): DB {
  initSchema(db);
  const n = db.prepare('SELECT COUNT(*) AS n FROM groups').get() as { n: number };
  if (n.n === 0) seedDemo(db);
  ensureCluster(db);
  backfillChain(db);
  return db;
}

export function openDb(file: string): DB {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  return init(db);
}

/** A local file with the schema only (no demo data): how the real store starts. Tests use it to stand in for Turso. */
export function openSchemaOnly(file: string): DB {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma('foreign_keys = ON');
  return initSchema(db);
}

type Replica = DB & { sync(): unknown };

/** Hosted mode: an embedded replica of a Turso database (libsql has the better-sqlite3 API). */
function openTurso(file: string, url: string, authToken: string): DB {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // loaded at run time only, so the default path (docker compose, tests) never needs it
  const Libsql = createRequire(import.meta.url)('libsql') as new (f: string, o: object) => Replica;
  const db = new Libsql(file, { syncUrl: url, authToken, syncPeriod: 60, readYourWrites: true });
  db.sync();
  try {
    db.pragma('foreign_keys = ON');
  } catch {
    /* a replica may refuse pragmas; every write path checks group ownership itself */
  }
  // schema only: no demo seed, no CRP groups, no chain backfill here (thousands of round trips; see getRealDb)
  return initSchema(db);
}

/**
 * Insert one copy of the demo group, its members and twelve closed past meetings (one transaction, deterministic).
 * Returns the new group id. `now` only moves the dates.
 */
export function seedDemo(db: DB, sandboxToken: string | null = null, now: Date = new Date()): number {
  let id = 0;
  const tx = db.transaction(() => {
    const g = db
      .prepare("INSERT INTO groups (name, weekly_saving, village, kind, sandbox_token, last_seen) VALUES (?, ?, ?, 'demo', ?, ?)")
      .run(DEMO_GROUP.name, DEMO_GROUP.weeklySaving, DEMO_GROUP.village, sandboxToken, now.toISOString());
    id = Number(g.lastInsertRowid);
    seedDemoBook(db, id, now);
    seedDemoChecker(db, id);
  });
  tx();
  return id;
}

let demoCheckerHash: string | null = null;
/** The demo group's checker PIN (fixed salt, hashed once per process: tests open many databases). */
function seedDemoChecker(db: DB, groupId: number): void {
  demoCheckerHash ??= hashPin(DEMO_CHECKER.pin, Buffer.alloc(16, 3));
  db.prepare('UPDATE groups SET checker_pin_hash = ?, checker_role = ? WHERE id = ?').run(demoCheckerHash, DEMO_CHECKER.role, groupId);
}

/** Members and past meetings of the demo group (caller's transaction). */
function seedDemoBook(db: DB, groupId: number, now: Date): void {
  const ids = insertMembers(db, groupId, DEMO_MEMBERS);
  insertHistory(db, groupId, ids, buildHistory(DEMO_MEMBERS, DEMO_GROUP.weeklySaving, DEMO_PLAN, now));
}

export interface NewMemberRow {
  nameHi: string;
  nameEn: string;
  nameLocal?: string | null;
  lang: string;
  savings: number;
  loanLeft: number;
  usualInstalment: number;
}

/** Insert members in roll order; returns their ids in the same order. */
export function insertMembers(db: DB, groupId: number, members: NewMemberRow[], firstRoll = 1): number[] {
  const ins = db.prepare(
    `INSERT INTO members (group_id, roll_no, name_hi, name_en, name_local, lang, savings, loan_left, usual_instalment)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  return members.map((m, i) =>
    Number(ins.run(groupId, firstRoll + i, m.nameHi, m.nameEn, m.nameLocal ?? null, m.lang, m.savings, m.loanLeft, m.usualInstalment).lastInsertRowid),
  );
}

/** The five shared read-only cluster groups, once: when none exist yet. They belong to no browser. */
export function ensureCluster(db: DB, now: Date = new Date()): void {
  const have = db.prepare("SELECT COUNT(*) AS n FROM groups WHERE kind = 'cluster'").get() as { n: number };
  if (have.n > 0) return;
  const tx = db.transaction(() => {
    for (const spec of CLUSTER_GROUPS) {
      const g = db
        .prepare("INSERT INTO groups (name, weekly_saving, village, kind, sandbox_token, last_seen) VALUES (?, ?, ?, 'cluster', NULL, ?)")
        .run(spec.name, spec.weeklySaving, spec.village, now.toISOString());
      const id = Number(g.lastInsertRowid);
      const fx = clusterFixture(spec);
      const ids = insertMembers(db, id, fx.members);
      insertHistory(db, id, ids, buildHistory(fx.members, spec.weeklySaving, fx.plan, now));
    }
  });
  tx();
}

/** Delete one group's loans, book, meetings, entries and members, and the group row itself when dropGroup. */
function clearGroup(db: DB, groupId: number, dropGroup: boolean): void {
  const inGroup = 'SELECT id FROM meetings WHERE group_id = ?';
  const loans = 'SELECT id FROM loans WHERE group_id = ?';
  db.prepare(`DELETE FROM loan_payments WHERE loan_id IN (${loans})`).run(groupId);
  db.prepare(`DELETE FROM loan_schedule WHERE loan_id IN (${loans})`).run(groupId);
  db.prepare('DELETE FROM loans WHERE group_id = ?').run(groupId);
  db.prepare('DELETE FROM chain WHERE group_id = ?').run(groupId);
  db.prepare('DELETE FROM client_saves WHERE group_id = ?').run(groupId);
  db.prepare(`DELETE FROM entry_history WHERE meeting_id IN (${inGroup})`).run(groupId);
  db.prepare(`DELETE FROM entries WHERE meeting_id IN (${inGroup})`).run(groupId);
  db.prepare('DELETE FROM meetings WHERE group_id = ?').run(groupId);
  db.prepare('DELETE FROM members WHERE group_id = ?').run(groupId);
  if (dropGroup) db.prepare('DELETE FROM groups WHERE id = ?').run(groupId);
}

/** "Reset demo" for one browser's copy: back to the demo members and their twelve past meetings. Other copies are untouched. */
export function resetGroup(db: DB, groupId: number, now: Date = new Date()): void {
  const tx = db.transaction(() => {
    clearGroup(db, groupId, false);
    db.prepare('UPDATE groups SET name = ?, weekly_saving = ?, village = ? WHERE id = ?').run(DEMO_GROUP.name, DEMO_GROUP.weeklySaving, DEMO_GROUP.village, groupId);
    seedDemoBook(db, groupId, now);
    seedDemoChecker(db, groupId);
  });
  tx();
}

/** Remove whole sandbox groups. */
export function dropGroups(db: DB, groupIds: number[]): void {
  if (!groupIds.length) return;
  const tx = db.transaction(() => groupIds.forEach((id) => clearGroup(db, id, true)));
  tx();
}

/** Wipe everything and load the demo group and the cluster again (tests and the default group). */
export function resetDemo(db: DB): void {
  const tx = db.transaction(() => {
    db.exec(
      `DELETE FROM client_saves; DELETE FROM join_attempts; DELETE FROM chain; DELETE FROM loan_payments; DELETE FROM loan_schedule; DELETE FROM loans;
       DELETE FROM entry_history; DELETE FROM entries; DELETE FROM meetings; DELETE FROM members; DELETE FROM groups;`,
    );
    db.exec(
      "DELETE FROM sqlite_sequence WHERE name IN ('entry_history','entries','meetings','members','groups','loans','loan_payments','chain')",
    );
    seedDemo(db);
    ensureCluster(db);
  });
  tx();
}

export function dbPath(): string {
  return process.env.DATABASE_PATH || path.join(process.cwd(), 'data', 'hisaabsuno.db');
}

type Conn = { file: string; db: DB; kind: 'turso' | 'local' };
const g = globalThis as unknown as { __hisaabDb?: Conn; __hisaabReal?: Conn };

/**
 * Two stores (Round 3, after the hosted deploy froze on start-up):
 * - getDb(): the local SQLite file. Demo copies (one per browser), the default demo group and the shared CRP demo
 *   groups live here. Seeding a demo copy is about 550 statements: milliseconds on a local file.
 * - getRealDb(): real groups (created with a code and PIN). With TURSO_* set it is an embedded replica of a Turso
 *   database, opened lazily with the schema only, so data people enter survives restarts. Without TURSO_* it is the
 *   same local file. On a host with a wiped disk (Render free) the demo store resets on restart, which the demo allows.
 */
export function tursoConfigured(): boolean {
  return !!(process.env.TURSO_DATABASE_URL && process.env.TURSO_AUTH_TOKEN);
}

/** Which store keeps real groups, for /api/health (never the URL or the token). Does not open Turso. */
export function storeKind(): 'turso' | 'local' {
  if (g.__hisaabReal) return g.__hisaabReal.kind;
  return tursoConfigured() ? 'turso' : 'local';
}

/** The local store (demo copies, CRP demo groups). Re-opens if DATABASE_PATH changed (tests). */
export function getDb(): DB {
  const file = dbPath();
  if (!g.__hisaabDb || g.__hisaabDb.file !== file) {
    g.__hisaabDb?.db.close();
    if (g.__hisaabReal && g.__hisaabReal.kind === 'local') g.__hisaabReal = undefined;
    g.__hisaabDb = { file, db: openDb(file), kind: 'local' };
  }
  return g.__hisaabDb.db;
}

/** The store for real groups: Turso when configured (opened on first use), else the local store. */
export function getRealDb(): DB {
  if (!tursoConfigured()) return getDb();
  const file = dbPath();
  if (!g.__hisaabReal || g.__hisaabReal.file !== file) {
    if (g.__hisaabReal?.kind === 'turso') g.__hisaabReal.db.close();
    g.__hisaabReal = openReal(file);
  }
  return g.__hisaabReal.db;
}

function openReal(file: string): Conn {
  try {
    return { file, db: openTurso(file + '.replica', process.env.TURSO_DATABASE_URL!, process.env.TURSO_AUTH_TOKEN!), kind: 'turso' };
  } catch (e) {
    // never block the meeting: fall back to the local file, and say so in the logs and on /api/health
    console.error('Turso unavailable, real groups use the local file (data will not survive a restart):', (e as Error).message);
    return { file, db: getDb(), kind: 'local' };
  }
}
