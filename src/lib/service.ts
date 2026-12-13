/**
 * Use cases on top of the database. Route handlers and pages call these; they call the pure modules
 * (parser, ledger, read-back) for every number. Money never passes through anything else.
 */
import { buildMinutes, minutesSpeech, type MinutesInput, type MinutesLang } from './minutes';
import type { DB } from './db';
import { resetDemo as dbResetDemo, resetGroup } from './db';
import { ServiceError } from './errors';
import { assertKeyNotLocked, clearKeyFailures, isPin, recordKeyFailure, verifyPin } from './auth';
import { appendChain, entryPayload, sealMeeting, verifyChain } from './chain';
import { receiptFromHash } from './receipt';
import { receiptsForMeeting, receiptsForMember } from './receipt-verify';
import { applyInstalments, disbursedIn, loansRequestedIn, syncLoanRequest } from './loans';
import { localIso } from './dates';
import {
  cashCheck,
  closeBalances,
  completeFields,
  entryWarnings,
  expectedCash,
  meetingTotals,
  pendingMembers,
  projectBalances,
  type CashCheck,
  type MeetingTotals,
  type StoredEntry,
} from './ledger';
import { mergeFields, parseUtterance, type ParseResult } from './parse/entry';
import { applyUsual } from './parse/usual';
import {
  buildReadback,
  cashDifferenceText,
  cashDifferenceTextEn,
  summarySpeech,
  warningText,
  warningTextEn,
  type Readback,
} from './readback';
import { MONEY_FIELDS, type EntryFields, type GroupInfo, type Lang, type ProjectedBalances, type RosterMember, type Warning } from './types';

export { ServiceError };

interface MemberRow {
  id: number;
  roll_no: number;
  name_hi: string;
  name_en: string;
  name_local: string | null;
  lang: string;
  savings: number;
  loan_left: number;
  usual_instalment: number;
}

const toMember = (r: MemberRow): RosterMember => ({
  id: r.id,
  rollNo: r.roll_no,
  nameHi: r.name_hi,
  nameEn: r.name_en,
  nameLocal: r.name_local,
  lang: (r.lang as Lang) ?? 'hi',
  savings: r.savings,
  loanLeft: r.loan_left,
  usualInstalment: r.usual_instalment,
});

/** One group; with no id, the first one (tests and single-group use). */
export function getGroup(db: DB, groupId?: number): GroupInfo {
  const g = (
    groupId === undefined
      ? db.prepare("SELECT id, name, weekly_saving AS weeklySaving FROM groups WHERE kind <> 'cluster' ORDER BY id LIMIT 1").get()
      : db.prepare('SELECT id, name, weekly_saving AS weeklySaving FROM groups WHERE id = ?').get(groupId)
  ) as GroupInfo | undefined;
  if (!g) throw new ServiceError(404, 'no group');
  return { id: g.id, name: g.name, weeklySaving: g.weeklySaving };
}

/** A meeting or member id from the URL must belong to the caller's group; otherwise it does not exist for them. */
export function assertMeetingInGroup(db: DB, meetingId: number, groupId: number): void {
  const m = db.prepare('SELECT group_id FROM meetings WHERE id = ?').get(meetingId) as { group_id: number } | undefined;
  if (!m || m.group_id !== groupId) throw new ServiceError(404, 'meeting not found');
}

export function assertMemberInGroup(db: DB, memberId: number, groupId: number): void {
  const m = db.prepare('SELECT group_id FROM members WHERE id = ?').get(memberId) as { group_id: number } | undefined;
  if (!m || m.group_id !== groupId) throw new ServiceError(404, 'member not found');
}

export function listMembers(db: DB, groupId: number): RosterMember[] {
  const rows = db.prepare('SELECT * FROM members WHERE group_id = ? ORDER BY roll_no').all(groupId) as MemberRow[];
  return rows.map(toMember);
}

export function getMember(db: DB, memberId: number): RosterMember {
  const row = db.prepare('SELECT * FROM members WHERE id = ?').get(memberId) as MemberRow | undefined;
  if (!row) throw new ServiceError(404, 'member not found');
  return toMember(row);
}

interface MeetingRow {
  id: number;
  group_id: number;
  date: string;
  status: 'open' | 'closed';
  cash_counted: number | null;
  created_at: string;
  closed_at: string | null;
  hash: string | null;
  pending_at_close: number;
  approved_by: string | null;
}

export interface MeetingInfo {
  id: number;
  groupId: number;
  date: string;
  status: 'open' | 'closed';
  cashCounted: number | null;
  closedAt: string | null;
  /** seal of a closed meeting (the book's hash at close); null while open */
  hash: string | null;
  /** role that approved the close (maker-checker); null when the group has no checker */
  approvedBy: string | null;
}

const toMeeting = (r: MeetingRow): MeetingInfo => ({
  id: r.id,
  groupId: r.group_id,
  date: r.date,
  status: r.status,
  cashCounted: r.cash_counted,
  closedAt: r.closed_at,
  hash: r.hash ?? null,
  approvedBy: r.approved_by ?? null,
});

function getMeetingRow(db: DB, id: number): MeetingRow {
  const m = db.prepare('SELECT * FROM meetings WHERE id = ?').get(id) as MeetingRow | undefined;
  if (!m) throw new ServiceError(404, 'meeting not found');
  return m;
}

interface EntryRow {
  member_id: number;
  savings: number;
  instalment: number;
  interest: number;
  fine: number;
  loan_request: number;
  absent: number;
  savings_after: number | null;
  loan_after: number | null;
}

const toEntry = (r: EntryRow): StoredEntry & { savingsAfter: number | null; loanAfter: number | null } => ({
  memberId: r.member_id,
  savings: r.savings,
  instalment: r.instalment,
  interest: r.interest,
  fine: r.fine,
  loanRequest: r.loan_request,
  absent: r.absent === 1,
  savingsAfter: r.savings_after,
  loanAfter: r.loan_after,
});

export function listEntries(db: DB, meetingId: number) {
  const rows = db.prepare('SELECT * FROM entries WHERE meeting_id = ? ORDER BY member_id').all(meetingId) as EntryRow[];
  if (rows.length === 0) return [];
  const g = db.prepare('SELECT group_id FROM meetings WHERE id = ?').get(meetingId) as { group_id: number } | undefined;
  const receipts = g ? receiptsForMeeting(db, g.group_id, meetingId) : new Map<number, string>();
  return rows.map((r) => ({ ...toEntry(r), receipt: receipts.get(r.member_id) ?? null }));
}

const today = () => localIso(new Date());

// ---- home -------------------------------------------------------------------------------------------

export interface MeetingListItem extends MeetingInfo {
  totals: MeetingTotals;
  expected: number;
}

export function homeOverview(db: DB, groupId?: number) {
  const group = getGroup(db, groupId);
  const members = listMembers(db, group.id);
  const meetings = (db.prepare('SELECT * FROM meetings WHERE group_id = ? ORDER BY id DESC').all(group.id) as MeetingRow[]).map(toMeeting);
  const list: MeetingListItem[] = meetings.map((m) => {
    const totals = meetingTotals(listEntries(db, m.id), disbursedIn(db, m.id));
    return { ...m, totals, expected: expectedCash(totals) };
  });
  const openMeeting = list.find((m) => m.status === 'open') ?? null;
  return {
    group,
    members,
    totalSavings: members.reduce((s, m) => s + m.savings, 0),
    loansOutstanding: members.reduce((s, m) => s + m.loanLeft, 0),
    openMeeting,
    pastMeetings: list.filter((m) => m.status === 'closed'),
    afterToday: openMeeting ? afterOpenMeeting(members, listEntries(db, openMeeting.id)) : null,
  };
}

/** Members who have no entry in the meeting yet. Pure; answers "किसकी एंट्री बाकी है". */
export function pendingMemberIds(members: Pick<RosterMember, 'id'>[], entries: Pick<StoredEntry, 'memberId'>[]): number[] {
  const done = new Set(entries.map((e) => e.memberId));
  return members.filter((m) => !done.has(m.id)).map((m) => m.id);
}

/**
 * Balances as they will stand when the open meeting closes. Members' stored balances post only at close (like ruling
 * off the paper register), so without this the home page and passbook list look frozen while she speaks entries.
 * Uses closeBalances, the same function close uses, so the preview always equals what close will write.
 */
function afterOpenMeeting(members: RosterMember[], entries: StoredEntry[]) {
  const after = closeBalances(members, entries);
  return {
    totalSavings: after.reduce((s, b) => s + b.savings, 0),
    loansOutstanding: after.reduce((s, b) => s + b.loanLeft, 0),
    members: Object.fromEntries(after.map((b) => [b.memberId, { savings: b.savings, loanLeft: b.loanLeft }])) as Record<number, { savings: number; loanLeft: number }>,
    /** members with no entry (not even "absent") in the open meeting yet, in roll order */
    pendingIds: pendingMemberIds(members, entries),
  };
}

// ---- meeting ----------------------------------------------------------------------------------------

/** Start a meeting. If one is already open, that one is returned (she resumes it). */
export function startMeeting(db: DB, date?: string, groupId?: number): { meeting: MeetingInfo; resumed: boolean } {
  const group = getGroup(db, groupId);
  const open = db.prepare("SELECT * FROM meetings WHERE group_id = ? AND status = 'open' ORDER BY id DESC LIMIT 1").get(group.id) as MeetingRow | undefined;
  if (open) return { meeting: toMeeting(open), resumed: true };
  const now = new Date().toISOString();
  const r = db.prepare('INSERT INTO meetings (group_id, date, status, created_at) VALUES (?, ?, ?, ?)').run(group.id, date ?? today(), 'open', now);
  return { meeting: toMeeting(getMeetingRow(db, Number(r.lastInsertRowid))), resumed: false };
}

export function meetingState(db: DB, meetingId: number) {
  const meeting = toMeeting(getMeetingRow(db, meetingId));
  const group = getGroup(db, meeting.groupId);
  const members = listMembers(db, meeting.groupId);
  const entries = listEntries(db, meetingId);
  return { meeting, group, members, entries };
}

// ---- parse preview ----------------------------------------------------------------------------------------

export interface PreviewInput {
  memberId: number;
  /** free text from voice or the typed box */
  text?: string;
  /** a draft to merge corrections onto (same member only) */
  base?: Partial<EntryFields>;
  /** explicit fields (name choice, kisht-or-bachat choice, keypad): bypass the parser, no merge */
  fields?: Partial<EntryFields>;
  /** screen language: 'en' makes the read-back English; otherwise the member's own language */
  uiLang?: 'hi' | 'en';
}

export interface PreviewResult {
  parse: ParseResult | null;
  memberId: number | null;
  member: RosterMember | null;
  fields: EntryFields | null;
  projected: ProjectedBalances | null;
  warnings: Warning[];
  warningTexts: Array<{ hi: string; en: string }>;
  readback: Readback | null;
  /** what is still needed before a read-back can be spoken */
  needs: 'name' | 'amount-category' | 'excess-instalment' | null;
  /**
   * Set with needs = 'excess-instalment': the spoken instalment is more than her loan left, so the extra
   * money would vanish from her record while still counting as cash. The bookkeeper must choose where it goes.
   * toSavings / capped are the two resolved field sets the client sends back (as `fields`) after the choice.
   */
  excess?: { amount: number; loanLeft: number; instalment: number; toSavings: EntryFields; capped: EntryFields };
}

export function previewEntry(db: DB, meetingId: number, input: PreviewInput): PreviewResult {
  const { group, members, entries, meeting } = meetingState(db, meetingId);
  if (meeting.status !== 'open') throw new ServiceError(409, 'meeting is closed');
  const current = members.find((m) => m.id === input.memberId);
  if (!current) throw new ServiceError(400, 'unknown member');

  let parse: ParseResult | null = null;
  let targetId: number | null = current.id;
  let spoken: Partial<EntryFields>;
  let base = input.base;
  let needs: PreviewResult['needs'] = null;
  const extraWarnings: Warning[] = [];

  if (input.fields) {
    spoken = input.fields;
    base = undefined;
  } else {
    parse = parseUtterance(input.text ?? '', { roster: members, currentMemberId: current.id });
    if (parse.intent !== 'entry' && parse.intent !== 'reject') {
      return emptyPreview(parse, current);
    }
    targetId = parse.memberId;
    spoken = parse.fields;
    extraWarnings.push(...parse.warnings);
    if (parse.nameMatch.status === 'ambiguous') needs = 'name';
    else if (parse.ambiguousAmount) needs = 'amount-category';
    // "same as usual": the parser only flags it; the group's weekly saving and her usual instalment are filled here
    if (parse.usual && parse.intent === 'entry' && !needs && targetId !== null) {
      const u = applyUsual(spoken, members.find((m) => m.id === targetId) ?? current, group);
      if (!u.ok) return { ...emptyPreview(parse, current), warnings: [...extraWarnings, u.warning], warningTexts: warningTexts([...extraWarnings, u.warning]) };
      spoken = u.fields;
    }
    // a draft only carries over when the entry is still about the same member
    if (targetId !== current.id) base = undefined;
    if (parse.intent === 'reject' && !Object.keys(spoken).length) return emptyPreview(parse, current);
    if (parse.intent === 'entry' && !Object.keys(spoken).length && !needs) return emptyPreview(parse, current);
  }

  const merged = input.fields ? spoken : mergeFields(base, spoken);
  const fields = completeFields(merged);
  // an absurd figure is a mis-hearing (or a joke): ask again rather than read it back or offer to save it
  if (MONEY_FIELDS.some((k) => fields[k] > MAX_AMOUNT)) {
    throw new ServiceError(422, `that amount is more than ${MAX_AMOUNT.toLocaleString('en-IN')} rupees; please say it again or type it`);
  }
  if (needs || targetId === null) {
    return { ...emptyPreview(parse, current), memberId: targetId, fields, needs, warnings: extraWarnings, warningTexts: warningTexts(extraWarnings) };
  }
  const member = members.find((m) => m.id === targetId) ?? current;
  if (!fields.absent && fields.instalment > member.loanLeft) {
    const amount = fields.instalment - member.loanLeft;
    const capped = { ...fields, instalment: member.loanLeft };
    const toSavings = { ...capped, savings: fields.savings + amount };
    const w: Warning[] = [...extraWarnings, member.loanLeft > 0
      ? { code: 'instalment_exceeds_loan', params: { loanLeft: member.loanLeft } }
      : { code: 'instalment_no_loan' }];
    return {
      ...emptyPreview(parse, member), memberId: member.id, fields, needs: 'excess-instalment',
      warnings: w, warningTexts: warningTexts(w),
      excess: { amount, loanLeft: member.loanLeft, instalment: fields.instalment, toSavings, capped },
    };
  }
  const projected = projectBalances(member, fields);
  const warnings = [
    ...extraWarnings,
    ...entryWarnings(member, fields, { group, alreadyEntered: entries.some((e) => e.memberId === member.id) }),
  ];
  const readback = buildReadback({ member, entry: fields, projected, warnings, lang: input.uiLang === 'en' ? 'en' : undefined });
  return { parse, memberId: member.id, member, fields, projected, warnings, warningTexts: warningTexts(warnings), readback, needs: null };
}

function warningTexts(ws: Warning[]) {
  return ws.map((w) => ({ hi: warningText(w), en: warningTextEn(w) }));
}

function emptyPreview(parse: ParseResult | null, current: RosterMember): PreviewResult {
  return {
    parse,
    memberId: current.id,
    member: current,
    fields: null,
    projected: null,
    warnings: parse?.warnings ?? [],
    warningTexts: warningTexts(parse?.warnings ?? []),
    readback: null,
    needs: null,
  };
}

// ---- save ---------------------------------------------------------------------------------------------

export interface HistoryItem {
  transcript?: string;
  kind?: string;
  fields?: Partial<EntryFields>;
}

export interface SaveInput {
  memberId: number;
  fields: Partial<EntryFields>;
  history?: HistoryItem[];
  /** a uuid from the client's offline queue: a repeat with the same id changes nothing and returns the first result */
  clientId?: string;
}

/** Largest rupee figure one entry field may hold (the cash count has the same limit). */
export const MAX_AMOUNT = 100_000_000;

const CLIENT_ID = /^[A-Za-z0-9_-]{8,64}$/;

export function saveEntry(db: DB, meetingId: number, input: SaveInput) {
  const meeting = getMeetingRow(db, meetingId);
  if (input.clientId !== undefined) {
    if (typeof input.clientId !== 'string' || !CLIENT_ID.test(input.clientId)) throw new ServiceError(400, 'clientId must be 8-64 letters, digits, - or _');
    const seen = db.prepare('SELECT group_id, meeting_id, member_id, entry_json FROM client_saves WHERE client_id = ?').get(input.clientId) as
      | { group_id: number; meeting_id: number; member_id: number; entry_json: string }
      | undefined;
    if (seen) {
      if (seen.group_id !== meeting.group_id || seen.meeting_id !== meetingId || seen.member_id !== input.memberId) {
        throw new ServiceError(409, 'this clientId was already used for a different entry');
      }
      const first = JSON.parse(seen.entry_json) as { receipt?: string };
      const entries = listEntries(db, meetingId);
      // the receipt of the first save (kept with the replay record); older rows fall back to the latest one
      const receipt = first.receipt ?? entries.find((e) => e.memberId === input.memberId)?.receipt ?? null;
      const { receipt: _r, ...entry } = first;
      void _r;
      return { entry, receipt, entries, duplicate: true };
    }
  }
  if (meeting.status !== 'open') throw new ServiceError(409, 'meeting is closed');
  const member = db.prepare('SELECT id, loan_left FROM members WHERE id = ? AND group_id = ?').get(input.memberId, meeting.group_id) as
    | { id: number; loan_left: number }
    | undefined;
  if (!member) throw new ServiceError(400, 'unknown member');
  for (const [k, v] of Object.entries(input.fields ?? {})) {
    if (k === 'absent') continue;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || !Number.isInteger(v) || v > MAX_AMOUNT) {
      throw new ServiceError(400, `invalid amount for ${k}`);
    }
  }
  const f = completeFields(input.fields);
  // Fail closed: an instalment above the loan left would silently drop money from her record
  // (the loan cannot go below 0) while the cash total still counts it.
  if (!f.absent && f.instalment > member.loan_left) {
    throw new ServiceError(400, `instalment ${f.instalment} is more than the loan left ${member.loan_left}`);
  }
  const now = new Date().toISOString();
  let receipt = '';
  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO entries (meeting_id, member_id, savings, instalment, interest, fine, loan_request, absent, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (meeting_id, member_id) DO UPDATE SET
         savings = excluded.savings, instalment = excluded.instalment, interest = excluded.interest,
         fine = excluded.fine, loan_request = excluded.loan_request, absent = excluded.absent, updated_at = excluded.updated_at`,
    ).run(meetingId, input.memberId, f.savings, f.instalment, f.interest, f.fine, f.loanRequest, f.absent ? 1 : 0, now);
    const last = db.prepare('SELECT COALESCE(MAX(seq), 0) AS s FROM entry_history WHERE meeting_id = ? AND member_id = ?').get(meetingId, input.memberId) as { s: number };
    let seq = last.s;
    const ins = db.prepare('INSERT INTO entry_history (meeting_id, member_id, seq, kind, transcript, fields_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
    for (const h of input.history ?? []) {
      ins.run(meetingId, input.memberId, ++seq, h.kind ?? 'spoken', h.transcript ?? null, JSON.stringify(h.fields ?? {}), now);
    }
    ins.run(meetingId, input.memberId, ++seq, 'saved', null, JSON.stringify(f), now);
    // the book: this save is chained, and a loan request becomes a loan waiting for the group's vote
    receipt = receiptFromHash(appendChain(db, meeting.group_id, 'entry', meetingId, input.memberId, entryPayload(meetingId, input.memberId, f)));
    syncLoanRequest(db, meeting.group_id, meetingId, input.memberId, f.absent ? 0 : f.loanRequest);
    if (input.clientId !== undefined) {
      db.prepare('INSERT INTO client_saves (client_id, group_id, meeting_id, member_id, entry_json, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
        input.clientId, meeting.group_id, meetingId, input.memberId, JSON.stringify({ memberId: input.memberId, ...f, receipt }), now,
      );
    }
  });
  tx();
  return { entry: { memberId: input.memberId, ...f }, receipt, entries: listEntries(db, meetingId) };
}

export function entryHistory(db: DB, meetingId: number, memberId: number) {
  const rows = db
    .prepare('SELECT seq, kind, transcript, fields_json, created_at FROM entry_history WHERE meeting_id = ? AND member_id = ? ORDER BY seq')
    .all(meetingId, memberId) as Array<{ seq: number; kind: string; transcript: string | null; fields_json: string; created_at: string }>;
  return rows.map((r) => ({ seq: r.seq, kind: r.kind, transcript: r.transcript, fields: JSON.parse(r.fields_json), at: r.created_at }));
}

// ---- summary, cash, close ------------------------------------------------------------------------------------

export function summary(db: DB, meetingId: number) {
  const { meeting, group, members, entries } = meetingState(db, meetingId);
  const totals = meetingTotals(entries, disbursedIn(db, meetingId));
  const expected = expectedCash(totals);
  const pending = pendingMembers(members, entries);
  const absent = members.filter((m) => entries.some((e) => e.memberId === m.id && e.absent));
  const cash: CashCheck | null = meeting.cashCounted === null ? null : cashCheck(expected, meeting.cashCounted);
  const ck = db.prepare('SELECT checker_pin_hash, checker_role, kind FROM groups WHERE id = ?').get(meeting.groupId) as
    | { checker_pin_hash: string | null; checker_role: string | null; kind: string }
    | undefined;
  return {
    meeting,
    group,
    /** maker-checker: does closing need a checker's PIN, and from whom; demoHint only on the demo group */
    approval: { required: !!ck?.checker_pin_hash, role: ck?.checker_role ?? null, demoHint: ck?.kind === 'demo' && !!ck.checker_pin_hash },
    members,
    entries,
    totals,
    expected,
    pending,
    absent,
    cash,
    loanRequests: loansRequestedIn(db, meetingId),
    cashTextHi: cash ? cashDifferenceText(cash) : null,
    cashTextEn: cash ? cashDifferenceTextEn(cash) : null,
    speech: summarySpeech(totals, expected),
  };
}

export function submitCash(db: DB, meetingId: number, input: { text?: string; amount?: number }) {
  const meeting = getMeetingRow(db, meetingId);
  if (meeting.status !== 'open') throw new ServiceError(409, 'meeting is closed');
  let amount = input.amount;
  if (amount === undefined) {
    const { members } = meetingState(db, meetingId);
    const r = parseUtterance(input.text ?? '', { roster: members, currentMemberId: members[0]?.id ?? 0, mode: 'cash' });
    if (r.intent !== 'cash' || r.cashAmount === undefined) throw new ServiceError(422, 'amount not understood');
    amount = r.cashAmount;
  }
  if (!Number.isInteger(amount) || amount < 0 || amount > 100_000_000) throw new ServiceError(400, 'invalid amount');
  db.prepare('UPDATE meetings SET cash_counted = ? WHERE id = ?').run(amount, meetingId);
  const s = summary(db, meetingId);
  const check = s.cash!;
  return {
    amount,
    check,
    textHi: cashDifferenceText(check),
    textEn: cashDifferenceTextEn(check),
    speech: cashDifferenceText(check, true),
  };
}

/** Wrong-PIN counter key for a group's checker; distinct from the join key (`code:<code>`). */
const checkerKey = (groupId: number) => `checker:${groupId}`;

/**
 * Maker-checker: when the group has a checker PIN, the close needs it (the bookkeeper is the maker, the president or
 * treasurer the checker). Wrong PIN = 403; 5 wrong tries lock the checker for 10 minutes (429), stored in the database.
 * Runs before the close transaction so a failure is recorded even though the close is refused. Returns the approving role.
 */
function checkApproval(db: DB, meeting: MeetingRow, checkerPin: unknown, now = Date.now()): string | null {
  const g = db.prepare('SELECT checker_pin_hash, checker_role FROM groups WHERE id = ?').get(meeting.group_id) as
    | { checker_pin_hash: string | null; checker_role: string | null }
    | undefined;
  if (!g?.checker_pin_hash) return null;
  const key = checkerKey(meeting.group_id);
  assertKeyNotLocked(db, key, now);
  if (!isPin(checkerPin) || !verifyPin(checkerPin, g.checker_pin_hash)) {
    recordKeyFailure(db, key, now);
    throw new ServiceError(403, `the ${g.checker_role ?? 'checker'} PIN is needed to close the meeting, and it was missing or wrong`, { needsChecker: true });
  }
  clearKeyFailures(db, key);
  return g.checker_role ?? 'president';
}

export function closeMeeting(db: DB, meetingId: number, opts: { force?: boolean; checkerPin?: unknown } = {}) {
  const pre = getMeetingRow(db, meetingId);
  // an already-closed meeting answers 409 without costing the checker a try
  const approvedBy = pre.status === 'open' ? checkApproval(db, pre, opts.checkerPin) : null;
  const tx = db.transaction(() => {
    const meeting = getMeetingRow(db, meetingId);
    if (meeting.status !== 'open') throw new ServiceError(409, 'meeting already closed');
    const members = listMembers(db, meeting.group_id);
    const entries = listEntries(db, meetingId);
    const pending = pendingMembers(members, entries);
    if (pending.length && !opts.force) {
      throw new ServiceError(409, 'members pending', { pending: pending.map((m) => ({ id: m.id, nameHi: m.nameHi, nameEn: m.nameEn })) });
    }
    const balances = closeBalances(members, entries);
    applyInstalments(db, meeting.group_id, meetingId, entries);
    const upMember = db.prepare('UPDATE members SET savings = ?, loan_left = ? WHERE id = ?');
    const upEntry = db.prepare('UPDATE entries SET savings_after = ?, loan_after = ? WHERE meeting_id = ? AND member_id = ?');
    for (const b of balances) {
      upMember.run(b.savings, b.loanLeft, b.memberId);
      upEntry.run(b.savings, b.loanLeft, meetingId, b.memberId);
    }
    db.prepare("UPDATE meetings SET status = 'closed', closed_at = ?, pending_at_close = ?, approved_by = ? WHERE id = ?").run(new Date().toISOString(), pending.length, approvedBy, meetingId);
    sealMeeting(db, meeting.group_id, meetingId);
  });
  tx();
  return summary(db, meetingId);
}

// ---- register and passbook -------------------------------------------------------------------------------------

export function register(db: DB, meetingId: number) {
  const { meeting, group, members, entries } = meetingState(db, meetingId);
  const byMember = new Map(entries.map((e) => [e.memberId, e]));
  const rows = members.map((m) => {
    const e = byMember.get(m.id);
    const f = e ? completeFields(e) : null;
    // after close the stored balances are final; while open, show the projection
    const after = meeting.status === 'closed' && e && e.savingsAfter !== null ? { savings: e.savingsAfter, loanLeft: e.loanAfter ?? m.loanLeft } : f ? projectBalances(m, f) : { savings: m.savings, loanLeft: m.loanLeft };
    return {
      member: m,
      sNo: m.rollNo,
      status: !e ? ('pending' as const) : e.absent ? ('absent' as const) : ('present' as const),
      savings: f?.savings ?? 0,
      totalSavings: after.savings,
      instalment: f?.instalment ?? 0,
      interest: f?.interest ?? 0,
      fine: f?.fine ?? 0,
      loanLeft: after.loanLeft,
    };
  });
  const totals = meetingTotals(entries, disbursedIn(db, meetingId));
  const book = verifyChain(db, meeting.groupId);
  return {
    meeting,
    group,
    rows,
    /** "the book is sealed": the whole group book re-checked now; `meeting` carries this meeting's own seal hash */
    seal: { ok: book.ok, hash: meeting.hash, firstBreak: book.firstBreak ?? null },
    totals: {
      ...totals,
      totalSavings: rows.reduce((s, r) => s + r.totalSavings, 0),
      loanLeft: rows.reduce((s, r) => s + r.loanLeft, 0),
    },
    expected: expectedCash(totals),
    cashCounted: meeting.cashCounted,
  };
}

const memberGroupId = (db: DB, memberId: number): number => (db.prepare('SELECT group_id FROM members WHERE id = ?').get(memberId) as { group_id: number }).group_id;

export function passbook(db: DB, memberId: number) {
  const row = db.prepare('SELECT * FROM members WHERE id = ?').get(memberId) as MemberRow | undefined;
  if (!row) throw new ServiceError(404, 'member not found');
  const member = toMember(row);
  const hist = db
    .prepare(
      `SELECT e.*, m.date AS date, m.id AS meeting_id FROM entries e JOIN meetings m ON m.id = e.meeting_id
       WHERE e.member_id = ? AND m.status = 'closed' ORDER BY m.id DESC`,
    )
    .all(memberId) as Array<EntryRow & { date: string; meeting_id: number }>;
  const receipts = receiptsForMember(db, memberGroupId(db, memberId), memberId);
  return {
    member,
    history: hist.map((h) => ({ meetingId: h.meeting_id, date: h.date, ...toEntry(h), receipt: receipts.get(h.meeting_id) ?? null })),
  };
}

/** Reset demo: one group back to the demo data (with no id: wipe everything, for tests). */
export function resetDemoData(db: DB, groupId?: number) {
  if (groupId === undefined) dbResetDemo(db);
  else resetGroup(db, groupId);
}

// ---- minutes ------------------------------------------------------------------------------------------------

/** The meeting's minutes (कार्यवाही), built by the deterministic template in minutes.ts. No model writes them. */
export function meetingMinutes(db: DB, meetingId: number, lang: MinutesLang) {
  const s = summary(db, meetingId);
  const name = (m: { nameHi: string; nameEn: string }) => (lang === 'en' ? m.nameEn : m.nameHi);
  const input: MinutesInput = {
    groupName: s.group.name,
    date: s.meeting.date,
    members: s.members.map((m) => {
      const e = s.entries.find((x) => x.memberId === m.id);
      return {
        name: name(m),
        present: !!e && !e.absent,
        savings: e?.savings ?? 0,
        instalment: e?.instalment ?? 0,
        interest: e?.interest ?? 0,
        fine: e?.fine ?? 0,
      };
    }),
    totals: { savings: s.totals.savings, instalment: s.totals.instalment, interest: s.totals.interest, fine: s.totals.fine, disbursed: s.totals.disbursed },
    loans: s.loanRequests.map((l) => ({
      memberName: lang === 'en' ? l.memberNameEn : l.memberName,
      amount: l.amount,
      decision: l.status === 'rejected' ? 'rejected' : l.status === 'requested' ? 'pending' : 'approved',
    })),
    cash: { expected: s.expected, counted: s.meeting.cashCounted },
  };
  return { ...buildMinutes(input, lang), speech: minutesSpeech(input, lang) };
}
