/**
 * Real groups beyond the demo: create one (name, weekly saving, members, a 4-digit bookkeeper PIN) and get a
 * 6-character code; another device joins with code + PIN and receives the group's cookie token. Also adding a
 * member to the current group (by voice or form).
 *
 * The token is the same `hs_sb` cookie value the demo copies use (src/lib/sandbox-token.ts): it maps a browser to
 * its group. A real group's token never expires and the sweep never deletes the group.
 */
import { randomBytes } from 'node:crypto';
import type { DB } from './db';
import { insertMembers } from './db';
import { ServiceError } from './errors';
import { assertNotLocked, clearFailures, hashPin, isPin, newGroupCode, normalizeCode, recordFailure, verifyPin } from './auth';
import { createOpeningLoan, DEFAULT_LOAN_WEEKS, DEFAULT_RATE_PCT_MONTH, weeklyPrincipal, groupLoanConfig, checkTerms } from './loans';
import { localIso } from './dates';
import { getMember } from './service';
import { REGISTERED_LANGS } from './lang/registry';
import { localScriptLang } from './parse/normalize';
import type { RosterMember } from './types';

export const MAX_REAL_GROUPS = 2000;
export const MAX_MEMBERS = 60;
/** A member's language must be one that can be parsed and read back: the core five and the registered packs. */
const LANGS: string[] = REGISTERED_LANGS;
const MAX_MONEY = 10_000_000;
export const CHECKER_ROLES = ['president', 'treasurer'];

export interface NewMemberInput {
  nameHi: string;
  nameEn?: string;
  lang?: string;
  savings?: number;
  loanLeft?: number;
  usualInstalment?: number;
}

export interface CleanMember {
  nameHi: string;
  nameEn: string;
  lang: string;
  savings: number;
  loanLeft: number;
  usualInstalment: number;
}

function name(v: unknown, what: string): string {
  if (typeof v !== 'string') throw new ServiceError(400, `${what} is required`);
  const t = v.replace(/\s+/g, ' ').trim();
  if (!t || t.length > 60 || /[\u0000-\u001f<>]/.test(t)) throw new ServiceError(400, `${what} must be 1 to 60 characters`);
  return t;
}

function money(v: unknown, what: string): number {
  if (v === undefined || v === null || v === '') return 0;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > MAX_MONEY) throw new ServiceError(400, `${what} must be a whole number of rupees, 0 or more`);
  return v;
}

/** Validate one member from outside. usualInstalment defaults to the weekly principal of the group's loan terms. */
export function cleanMember(m: unknown, weeks = DEFAULT_LOAN_WEEKS, rate = DEFAULT_RATE_PCT_MONTH): CleanMember {
  if (!m || typeof m !== 'object') throw new ServiceError(400, 'member must be an object');
  const o = m as NewMemberInput;
  const nameHi = name(o.nameHi, 'nameHi');
  const nameEn = o.nameEn === undefined || o.nameEn === '' ? nameHi : name(o.nameEn, 'nameEn');
  // no language given: a name typed or heard in Kannada, Telugu ... script says which one she speaks
  const lang = o.lang === undefined ? (localScriptLang(nameHi) ?? 'hi') : o.lang;
  if (typeof lang !== 'string' || !LANGS.includes(lang)) throw new ServiceError(400, `lang must be one of ${LANGS.join(', ')}`);
  const loanLeft = money(o.loanLeft, 'loanLeft');
  const savings = money(o.savings, 'savings');
  let usualInstalment = o.usualInstalment === undefined ? 0 : money(o.usualInstalment, 'usualInstalment');
  if (loanLeft > 0 && usualInstalment === 0) usualInstalment = weeklyPrincipal(loanLeft, checkTerms(loanLeft, weeks, rate));
  if (loanLeft === 0) usualInstalment = 0;
  return { nameHi, nameEn, lang, savings, loanLeft, usualInstalment };
}

export interface CreateGroupInput {
  name: unknown;
  weeklySaving: unknown;
  pin: unknown;
  village?: unknown;
  members: unknown;
  interestPctMonth?: unknown;
  loanWeeks?: unknown;
  /** optional maker-checker: the checker's own 4-digit PIN (different from the bookkeeper's) and her role */
  checkerPin?: unknown;
  checkerRole?: unknown;
}

export function createGroup(db: DB, input: CreateGroupInput, today: string = localIso(new Date())): { groupId: number; code: string; token: string } {
  const gname = name(input.name, 'name');
  const weekly = money(input.weeklySaving, 'weeklySaving');
  if (!isPin(input.pin)) throw new ServiceError(400, 'pin must be exactly 4 digits');
  const village = input.village === undefined || input.village === '' ? null : name(input.village, 'village');
  const rate = input.interestPctMonth === undefined ? DEFAULT_RATE_PCT_MONTH : Number(input.interestPctMonth);
  const weeks = input.loanWeeks === undefined ? DEFAULT_LOAN_WEEKS : Number(input.loanWeeks);
  checkTerms(1000, weeks, rate); // validates both
  if (!Array.isArray(input.members) || input.members.length < 1 || input.members.length > MAX_MEMBERS) {
    throw new ServiceError(400, `give 1 to ${MAX_MEMBERS} members`);
  }
  const members = input.members.map((m) => cleanMember(m, weeks, rate));
  const n = db.prepare("SELECT COUNT(*) AS n FROM groups WHERE kind = 'real'").get() as { n: number };
  if (n.n >= MAX_REAL_GROUPS) throw new ServiceError(503, 'this server cannot hold more groups right now');

  const noChecker = input.checkerPin === undefined || input.checkerPin === null || input.checkerPin === '';
  let checkerHash: string | null = null;
  let checkerRole: string | null = null;
  if (!noChecker) {
    if (!isPin(input.checkerPin)) throw new ServiceError(400, 'checkerPin must be exactly 4 digits');
    if (input.checkerPin === input.pin) throw new ServiceError(400, 'the checker PIN must be different from the bookkeeper PIN');
    checkerRole = input.checkerRole === undefined || input.checkerRole === '' ? 'president' : String(input.checkerRole);
    if (!CHECKER_ROLES.includes(checkerRole)) throw new ServiceError(400, `checkerRole must be one of ${CHECKER_ROLES.join(', ')}`);
    checkerHash = hashPin(input.checkerPin);
  } else if (input.checkerRole !== undefined && input.checkerRole !== '' && input.checkerRole !== null) {
    throw new ServiceError(400, 'checkerRole needs a checkerPin');
  }

  const pinHash = hashPin(input.pin);
  const token = randomBytes(16).toString('hex');
  let groupId = 0;
  let code = '';
  const tx = db.transaction(() => {
    code = newGroupCode(db);
    const r = db
      .prepare(
        `INSERT INTO groups (name, weekly_saving, village, kind, sandbox_token, last_seen, code, pin_hash, interest_pct_month, loan_weeks, checker_pin_hash, checker_role)
         VALUES (?, ?, ?, 'real', ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(gname, weekly, village, token, new Date().toISOString(), code, pinHash, rate, weeks, checkerHash, checkerRole);
    groupId = Number(r.lastInsertRowid);
    const ids = insertMembers(db, groupId, members);
    members.forEach((m, i) => {
      if (m.loanLeft > 0) createOpeningLoan(db, groupId, ids[i], m.loanLeft, today);
    });
  });
  tx();
  return { groupId, code, token };
}

/**
 * Join from another device. Wrong code and wrong PIN answer the same way (401), so codes cannot be probed;
 * 5 wrong tries on a code lock it for 10 minutes.
 */
export function joinGroup(db: DB, codeIn: unknown, pin: unknown, now = Date.now()): { groupId: number; token: string; name: string } {
  const code = normalizeCode(codeIn);
  if (!code || !isPin(pin)) throw new ServiceError(400, 'give the 6-character group code and the 4-digit PIN');
  assertNotLocked(db, code, now);
  const g = db.prepare("SELECT id, name, sandbox_token, pin_hash FROM groups WHERE code = ? AND kind = 'real'").get(code) as
    | { id: number; name: string; sandbox_token: string; pin_hash: string }
    | undefined;
  // verify against a dummy hash when the code is unknown, so the time taken does not tell the two cases apart
  const ok = g ? verifyPin(pin, g.pin_hash) : (verifyPin(pin, DUMMY_HASH), false);
  if (!g || !ok) {
    recordFailure(db, code, now);
    throw new ServiceError(401, 'wrong code or PIN');
  }
  clearFailures(db, code);
  return { groupId: g.id, token: g.sandbox_token, name: g.name };
}

const DUMMY_HASH = hashPin('0000', Buffer.alloc(16, 7));

/** Add a member to a group (roll number = next free). A starting loan becomes an opening loan record. */
export function addMember(db: DB, groupId: number, input: unknown, today: string = localIso(new Date())): RosterMember {
  const cfg = groupLoanConfig(db, groupId);
  const m = cleanMember(input, cfg.loan_weeks, cfg.interest_pct_month);
  let id = 0;
  const tx = db.transaction(() => {
    const c = db.prepare('SELECT COUNT(*) AS n, COALESCE(MAX(roll_no), 0) AS r FROM members WHERE group_id = ?').get(groupId) as { n: number; r: number };
    if (c.n >= MAX_MEMBERS) throw new ServiceError(409, `a group can have at most ${MAX_MEMBERS} members`);
    const dup = db.prepare('SELECT 1 FROM members WHERE group_id = ? AND name_hi = ? AND name_en = ?').get(groupId, m.nameHi, m.nameEn);
    if (dup) throw new ServiceError(409, 'a member with this name is already in the group');
    [id] = insertMembers(db, groupId, [m], c.r + 1);
    if (m.loanLeft > 0) createOpeningLoan(db, groupId, id, m.loanLeft, today);
  });
  tx();
  return getMember(db, id);
}
