/**
 * SQLite access, synchronous. Two backends, same SQL and the same API:
 * - default (docker compose, tests): better-sqlite3, one local file, no keys;
 * - hosted live link: when TURSO_DATABASE_URL and TURSO_AUTH_TOKEN are set, libsql opens an embedded replica of a
 *   Turso database, so data survives restarts on hosts with an ephemeral disk. Writes go to Turso; reads are local.
 * The schema is created on first open and the demo group is loaded when the database is empty.
 */
import Database from 'better-sqlite3';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { DEMO_GROUP, DEMO_MEMBERS } from './demo';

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
`;


/** Columns added after the first release: add them to databases created earlier. */
function migrate(db: DB): void {
  const cols = (db.pragma('table_info(groups)') as Array<{ name: string }>).map((c) => c.name);
  // sandbox_token: the browser that owns this copy of the demo group (null = the default group)
  if (!cols.includes('sandbox_token')) db.exec('ALTER TABLE groups ADD COLUMN sandbox_token TEXT');
  if (!cols.includes('last_seen')) db.exec('ALTER TABLE groups ADD COLUMN last_seen TEXT');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_groups_sandbox ON groups(sandbox_token)');
}

function init(db: DB): DB {
  db.exec(SCHEMA);
  migrate(db);
  const n = db.prepare('SELECT COUNT(*) AS n FROM groups').get() as { n: number };
  if (n.n === 0) seedDemo(db);
  return db;
}

export function openDb(file: string): DB {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  return init(db);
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
  return init(db);
}

/** Insert one copy of the demo group and its members. Returns the new group id. */
export function seedDemo(db: DB, sandboxToken: string | null = null): number {
  let id = 0;
  const tx = db.transaction(() => {
    const g = db
      .prepare('INSERT INTO groups (name, weekly_saving, sandbox_token, last_seen) VALUES (?, ?, ?, ?)')
      .run(DEMO_GROUP.name, DEMO_GROUP.weeklySaving, sandboxToken, new Date().toISOString());
    id = Number(g.lastInsertRowid);
    insertDemoMembers(db, id);
  });
  tx();
  return id;
}

function insertDemoMembers(db: DB, groupId: number): void {
  const ins = db.prepare(
    `INSERT INTO members (group_id, roll_no, name_hi, name_en, name_local, lang, savings, loan_left, usual_instalment)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  DEMO_MEMBERS.forEach((m, i) =>
    ins.run(groupId, i + 1, m.nameHi, m.nameEn, m.nameLocal ?? null, m.lang, m.savings, m.loanLeft, m.usualInstalment),
  );
}

/** Delete one group's meetings, entries and members, and the group row itself when dropGroup. */
function clearGroup(db: DB, groupId: number, dropGroup: boolean): void {
  const inGroup = 'SELECT id FROM meetings WHERE group_id = ?';
  db.prepare(`DELETE FROM entry_history WHERE meeting_id IN (${inGroup})`).run(groupId);
  db.prepare(`DELETE FROM entries WHERE meeting_id IN (${inGroup})`).run(groupId);
  db.prepare('DELETE FROM meetings WHERE group_id = ?').run(groupId);
  db.prepare('DELETE FROM members WHERE group_id = ?').run(groupId);
  if (dropGroup) db.prepare('DELETE FROM groups WHERE id = ?').run(groupId);
}

/** "Reset demo" for one browser's copy: back to the demo members, no meetings. Other copies are untouched. */
export function resetGroup(db: DB, groupId: number): void {
  const tx = db.transaction(() => {
    clearGroup(db, groupId, false);
    db.prepare('UPDATE groups SET name = ?, weekly_saving = ? WHERE id = ?').run(DEMO_GROUP.name, DEMO_GROUP.weeklySaving, groupId);
    insertDemoMembers(db, groupId);
  });
  tx();
}

/** Remove whole sandbox groups. */
export function dropGroups(db: DB, groupIds: number[]): void {
  if (!groupIds.length) return;
  const tx = db.transaction(() => groupIds.forEach((id) => clearGroup(db, id, true)));
  tx();
}

/** Wipe everything and load the demo group again (tests and the default group). */
export function resetDemo(db: DB): void {
  const tx = db.transaction(() => {
    db.exec('DELETE FROM entry_history; DELETE FROM entries; DELETE FROM meetings; DELETE FROM members; DELETE FROM groups;');
    db.exec("DELETE FROM sqlite_sequence WHERE name IN ('entry_history','entries','meetings','members','groups')");
    seedDemo(db);
  });
  tx();
}

export function dbPath(): string {
  return process.env.DATABASE_PATH || path.join(process.cwd(), 'data', 'hisaabsuno.db');
}

type Conn = { file: string; db: DB; kind: 'turso' | 'local' };
const g = globalThis as unknown as { __hisaabDb?: Conn };

/** Which store this process uses, for /api/health (never the URL or the token). */
export function storeKind(): 'turso' | 'local' {
  return g.__hisaabDb?.kind ?? 'local';
}

/** Process-wide connection. Re-opens if DATABASE_PATH changed (tests). */
export function getDb(): DB {
  const file = dbPath();
  if (!g.__hisaabDb || g.__hisaabDb.file !== file) {
    g.__hisaabDb?.db.close();
    g.__hisaabDb = open(file);
  }
  return g.__hisaabDb.db;
}

function open(file: string): Conn {
  const url = process.env.TURSO_DATABASE_URL;
  const token = process.env.TURSO_AUTH_TOKEN;
  if (url && token) {
    try {
      return { file, db: openTurso(file + '.replica', url, token), kind: 'turso' };
    } catch (e) {
      // never block the meeting: fall back to the local file, and say so in the logs and on /api/health
      console.error('Turso unavailable, using the local file (data will not survive a restart):', (e as Error).message);
    }
  }
  return { file, db: openDb(file), kind: 'local' };
}
