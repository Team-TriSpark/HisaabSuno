/**
 * SQLite access (better-sqlite3, synchronous). One file, no external database.
 * The schema is created on first open and the demo group is loaded when the database is empty.
 */
import Database from 'better-sqlite3';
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
CREATE INDEX IF NOT EXISTS idx_entries_meeting ON entries(meeting_id);
CREATE INDEX IF NOT EXISTS idx_history_meeting_member ON entry_history(meeting_id, member_id);
`;

export function openDb(file: string): DB {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);
  const n = db.prepare('SELECT COUNT(*) AS n FROM groups').get() as { n: number };
  if (n.n === 0) seedDemo(db);
  return db;
}

/** Insert the demo group and members. Assumes empty tables. */
export function seedDemo(db: DB): void {
  const tx = db.transaction(() => {
    const g = db.prepare('INSERT INTO groups (name, weekly_saving) VALUES (?, ?)').run(DEMO_GROUP.name, DEMO_GROUP.weeklySaving);
    const ins = db.prepare(
      `INSERT INTO members (group_id, roll_no, name_hi, name_en, name_local, lang, savings, loan_left, usual_instalment)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    DEMO_MEMBERS.forEach((m, i) =>
      ins.run(g.lastInsertRowid, i + 1, m.nameHi, m.nameEn, m.nameLocal ?? null, m.lang, m.savings, m.loanLeft, m.usualInstalment),
    );
  });
  tx();
}

/** "Reset demo": wipe everything and load the demo group again. */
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

const g = globalThis as unknown as { __hisaabDb?: { file: string; db: DB } };

/** Process-wide connection. Re-opens if DATABASE_PATH changed (tests). */
export function getDb(): DB {
  const file = dbPath();
  if (!g.__hisaabDb || g.__hisaabDb.file !== file) {
    g.__hisaabDb?.db.close();
    g.__hisaabDb = { file, db: openDb(file) };
  }
  return g.__hisaabDb.db;
}
