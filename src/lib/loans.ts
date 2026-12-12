/**
 * Loans. The pure half (schedule maths) has no I/O; the database half records requests, decisions, instalment
 * payments and the cash paid out. Whole rupees only; every rounding remainder goes into the last instalment so a
 * schedule always sums to exactly the amount lent.
 *
 * Interest model: flat. Total interest = principal x rate per month x (weeks x 12 / 52) months, rounded to a whole
 * rupee, and spread over the weeks like the principal. Default 1% a month over 25 weeks (configurable per group).
 * `weeklyInstalment` is the principal part (it goes in "kisht" and lowers loan left); the interest part goes in
 * "byaj". Both are in the schedule.
 */
import type { DB } from './db';
import { addDays } from './dates';
import { appendChain } from './chain';
import { ServiceError } from './errors';

export const DEFAULT_RATE_PCT_MONTH = 1;
export const DEFAULT_LOAN_WEEKS = 25;
export const MAX_LOAN_AMOUNT = 10_000_000;
const MAX_WEEKS = 260;
const MAX_RATE = 10;

export interface ScheduleRow {
  week: number;
  /** due date, YYYY-MM-DD */
  due: string;
  principal: number;
  interest: number;
  /** principal + interest, what the member hands over that week */
  amount: number;
}

export interface LoanTerms {
  amount: number;
  weeks: number;
  ratePctMonth: number;
  /** the meeting date the loan is paid out; week 1 falls due 7 days later */
  startDate: string;
}

/** Check the terms; throws ServiceError(400) with a plain message. Returns the weeks actually used. */
export function checkTerms(amount: number, weeks: number, ratePctMonth: number): number {
  if (!Number.isInteger(amount) || amount <= 0 || amount > MAX_LOAN_AMOUNT) throw new ServiceError(400, 'loan amount must be a whole number of rupees above 0');
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > MAX_WEEKS) throw new ServiceError(400, `weeks must be a whole number from 1 to ${MAX_WEEKS}`);
  if (typeof ratePctMonth !== 'number' || !Number.isFinite(ratePctMonth) || ratePctMonth < 0 || ratePctMonth > MAX_RATE) {
    throw new ServiceError(400, `interest must be from 0 to ${MAX_RATE} percent a month`);
  }
  // never more weeks than rupees: a week with a 0 rupee instalment is meaningless
  return Math.min(weeks, amount);
}

/** Total flat interest in whole rupees. */
export function totalInterest(amount: number, weeks: number, ratePctMonth: number): number {
  return Math.round((amount * ratePctMonth * weeks * 12) / (100 * 52));
}

/** Split `total` into `n` whole parts as equal as possible; the last part takes the remainder. Sums exactly. */
export function splitEven(total: number, n: number): number[] {
  const base = Math.floor(total / n);
  const parts = Array<number>(n).fill(base);
  parts[n - 1] += total - base * n;
  return parts;
}

export function generateSchedule(t: LoanTerms): ScheduleRow[] {
  const weeks = checkTerms(t.amount, t.weeks, t.ratePctMonth);
  const principal = splitEven(t.amount, weeks);
  const interest = splitEven(totalInterest(t.amount, weeks, t.ratePctMonth), weeks);
  return principal.map((p, i) => ({
    week: i + 1,
    due: addDays(t.startDate, 7 * (i + 1)),
    principal: p,
    interest: interest[i],
    amount: p + interest[i],
  }));
}

/** The regular weekly principal instalment (all weeks but the last, which may differ by the remainder). */
export function weeklyPrincipal(amount: number, weeks: number): number {
  return Math.floor(amount / Math.min(weeks, amount));
}

// ---- database ---------------------------------------------------------------------------------------------------

export type LoanStatus = 'requested' | 'approved' | 'rejected' | 'disbursed' | 'closed';

export interface LoanView {
  id: number;
  memberId: number;
  memberName: string;
  memberNameEn: string;
  amount: number;
  status: LoanStatus;
  requestedMeetingId: number | null;
  disbursedMeetingId: number | null;
  weeks: number;
  ratePctMonth: number;
  weeklyInstalment: number;
  weeklyInterest: number;
  outstanding: number;
}

interface LoanRow {
  id: number;
  group_id: number;
  member_id: number;
  amount: number;
  status: LoanStatus;
  requested_meeting_id: number | null;
  disbursed_meeting_id: number | null;
  weeks: number;
  rate_pct_month: number;
  weekly_instalment: number;
  outstanding: number;
  name_hi: string;
  name_en: string;
}

const LOAN_SELECT = `SELECT l.*, m.name_hi AS name_hi, m.name_en AS name_en FROM loans l JOIN members m ON m.id = l.member_id`;

function toView(r: LoanRow): LoanView {
  const eff = Math.min(r.weeks, r.amount);
  return {
    id: r.id,
    memberId: r.member_id,
    memberName: r.name_hi,
    memberNameEn: r.name_en,
    amount: r.amount,
    status: r.status,
    requestedMeetingId: r.requested_meeting_id,
    disbursedMeetingId: r.disbursed_meeting_id,
    weeks: r.weeks,
    ratePctMonth: r.rate_pct_month,
    weeklyInstalment: r.weekly_instalment,
    weeklyInterest: Math.floor(totalInterest(r.amount, eff, r.rate_pct_month) / eff),
    outstanding: r.outstanding,
  };
}

interface GroupCfg {
  interest_pct_month: number;
  loan_weeks: number;
}

export function groupLoanConfig(db: DB, groupId: number): GroupCfg {
  const g = db.prepare('SELECT interest_pct_month, loan_weeks FROM groups WHERE id = ?').get(groupId) as GroupCfg | undefined;
  return g ?? { interest_pct_month: DEFAULT_RATE_PCT_MONTH, loan_weeks: DEFAULT_LOAN_WEEKS };
}

/**
 * Called when an entry is saved. A loan request in the entry becomes (or updates) a `requested` loan for that
 * meeting and member. A request already decided cannot be changed (fails closed); setting it back to 0 removes a
 * still-undecided request.
 */
export function syncLoanRequest(db: DB, groupId: number, meetingId: number, memberId: number, amount: number): void {
  const existing = db
    .prepare('SELECT id, status, amount FROM loans WHERE requested_meeting_id = ? AND member_id = ?')
    .get(meetingId, memberId) as { id: number; status: LoanStatus; amount: number } | undefined;
  if (existing && existing.status !== 'requested') {
    if (existing.amount !== amount) {
      throw new ServiceError(409, `the loan of ${existing.amount} was already ${existing.status === 'rejected' ? 'rejected' : 'approved'}; it cannot be changed here`);
    }
    return;
  }
  if (amount <= 0) {
    if (existing) db.prepare('DELETE FROM loans WHERE id = ?').run(existing.id);
    return;
  }
  if (amount > MAX_LOAN_AMOUNT) throw new ServiceError(400, 'loan request is too large');
  const cfg = groupLoanConfig(db, groupId);
  const weeks = checkTerms(amount, cfg.loan_weeks, cfg.interest_pct_month);
  const weekly = weeklyPrincipal(amount, weeks);
  if (existing) {
    db.prepare('UPDATE loans SET amount = ?, weeks = ?, rate_pct_month = ?, weekly_instalment = ?, outstanding = ? WHERE id = ?').run(
      amount, cfg.loan_weeks, cfg.interest_pct_month, weekly, amount, existing.id,
    );
  } else {
    db.prepare(
      `INSERT INTO loans (group_id, member_id, amount, status, requested_meeting_id, weeks, rate_pct_month, weekly_instalment, outstanding, created_at)
       VALUES (?, ?, ?, 'requested', ?, ?, ?, ?, ?, ?)`,
    ).run(groupId, memberId, amount, meetingId, cfg.loan_weeks, cfg.interest_pct_month, weekly, amount, new Date().toISOString());
  }
}

export function listLoans(db: DB, groupId: number): LoanView[] {
  const rows = db.prepare(`${LOAN_SELECT} WHERE l.group_id = ? ORDER BY l.id DESC`).all(groupId) as LoanRow[];
  return rows.map(toView);
}

/** Loans asked for in one meeting (the summary shows them for the vote). */
export function loansRequestedIn(db: DB, meetingId: number): LoanView[] {
  const rows = db.prepare(`${LOAN_SELECT} WHERE l.requested_meeting_id = ? ORDER BY l.id`).all(meetingId) as LoanRow[];
  return rows.map(toView);
}

export interface PaymentRow {
  meetingId: number;
  date: string;
  amount: number;
  interest: number;
}

export interface ScheduleView extends ScheduleRow {
  /** true once the principal paid so far covers this week's principal */
  paid: boolean;
}

export function getLoan(db: DB, groupId: number, loanId: number) {
  const row = db.prepare(`${LOAN_SELECT} WHERE l.id = ? AND l.group_id = ?`).get(loanId, groupId) as LoanRow | undefined;
  if (!row) throw new ServiceError(404, 'loan not found');
  const sched = db
    .prepare('SELECT week, due_date AS due, principal, interest FROM loan_schedule WHERE loan_id = ? ORDER BY week')
    .all(loanId) as Array<{ week: number; due: string; principal: number; interest: number }>;
  const payments = db
    .prepare(
      `SELECT p.meeting_id AS meetingId, mt.date AS date, p.amount AS amount, p.interest AS interest
       FROM loan_payments p JOIN meetings mt ON mt.id = p.meeting_id WHERE p.loan_id = ? ORDER BY mt.date, p.id`,
    )
    .all(loanId) as PaymentRow[];
  const paidPrincipal = row.amount - row.outstanding;
  let cum = 0;
  const schedule: ScheduleView[] = sched.map((s) => {
    cum += s.principal;
    return { ...s, amount: s.principal + s.interest, paid: paidPrincipal >= cum };
  });
  return { loan: toView(row), schedule, payments };
}

export interface DecideInput {
  decision: 'approve' | 'reject';
  /** the open meeting the cash goes out in; needed to approve */
  meetingId?: number;
  weeks?: number;
  ratePctMonth?: number;
}

/**
 * The group's vote. Approve: the loan is disbursed now, the member's loan left goes up by the amount, the
 * schedule is written, her usual weekly instalment grows by the loan's weekly instalment, and the cash paid out is
 * counted against this meeting (expected cash goes down). Reject: the request is closed. Both are chained.
 */
export function decideLoan(db: DB, groupId: number, loanId: number, input: DecideInput) {
  if (input.decision !== 'approve' && input.decision !== 'reject') throw new ServiceError(400, 'decision must be approve or reject');
  const tx = db.transaction(() => {
    const row = db.prepare(`${LOAN_SELECT} WHERE l.id = ? AND l.group_id = ?`).get(loanId, groupId) as LoanRow | undefined;
    if (!row) throw new ServiceError(404, 'loan not found');
    if (row.status !== 'requested') throw new ServiceError(409, `this loan was already ${row.status}`);
    const now = new Date().toISOString();
    if (input.decision === 'reject') {
      db.prepare("UPDATE loans SET status = 'rejected', decided_at = ? WHERE id = ?").run(now, loanId);
      appendChain(db, groupId, 'loan', row.requested_meeting_id, row.member_id, loanPayload(row, 'rejected', row.requested_meeting_id));
      return;
    }
    const meetingId = input.meetingId;
    if (typeof meetingId !== 'number' || !Number.isInteger(meetingId)) throw new ServiceError(400, 'meetingId is required to approve a loan');
    const meeting = db.prepare('SELECT id, group_id, status, date FROM meetings WHERE id = ?').get(meetingId) as
      | { id: number; group_id: number; status: string; date: string }
      | undefined;
    if (!meeting || meeting.group_id !== groupId) throw new ServiceError(404, 'meeting not found');
    if (meeting.status !== 'open') throw new ServiceError(409, 'the meeting is closed; start a new meeting to pay out this loan');
    const rate = input.ratePctMonth ?? row.rate_pct_month;
    const asked = input.weeks ?? row.weeks;
    const weeks = checkTerms(row.amount, asked, rate);
    const schedule = generateSchedule({ amount: row.amount, weeks, ratePctMonth: rate, startDate: meeting.date });
    const weekly = schedule[0].principal;
    db.prepare(
      "UPDATE loans SET status = 'disbursed', disbursed_meeting_id = ?, weeks = ?, rate_pct_month = ?, weekly_instalment = ?, decided_at = ? WHERE id = ?",
    ).run(meetingId, weeks, rate, weekly, now, loanId);
    insertSchedule(db, loanId, schedule);
    db.prepare('UPDATE members SET loan_left = loan_left + ?, usual_instalment = usual_instalment + ? WHERE id = ?').run(row.amount, weekly, row.member_id);
    appendChain(db, groupId, 'loan', meetingId, row.member_id, loanPayload(row, 'disbursed', meetingId));
  });
  tx();
  const { loan, schedule } = getLoan(db, groupId, loanId);
  return loan.status === 'disbursed' ? { loan, schedule } : { loan };
}

export function insertSchedule(db: DB, loanId: number, rows: ScheduleRow[]): void {
  const ins = db.prepare('INSERT INTO loan_schedule (loan_id, week, due_date, principal, interest) VALUES (?, ?, ?, ?, ?)');
  for (const r of rows) ins.run(loanId, r.week, r.due, r.principal, r.interest);
}

/** What the chain remembers about a loan decision (compared with the loans table by verify). */
export function loanPayload(row: { id: number; member_id: number; amount: number }, status: 'rejected' | 'disbursed', meetingId: number | null) {
  return { kind: 'loan', loanId: row.id, memberId: row.member_id, amount: row.amount, status, meetingId };
}

/** Cash paid out as loans in this meeting. */
export function disbursedIn(db: DB, meetingId: number): number {
  const r = db
    .prepare("SELECT COALESCE(SUM(amount), 0) AS n FROM loans WHERE disbursed_meeting_id = ? AND status IN ('disbursed', 'closed')")
    .get(meetingId) as { n: number };
  return r.n;
}

/** Per-member cash paid out in a meeting. */
export function disbursedByMember(db: DB, meetingId: number): Map<number, number> {
  const rows = db
    .prepare("SELECT member_id, SUM(amount) AS n FROM loans WHERE disbursed_meeting_id = ? AND status IN ('disbursed', 'closed') GROUP BY member_id")
    .all(meetingId) as Array<{ member_id: number; n: number }>;
  return new Map(rows.map((r) => [r.member_id, r.n]));
}

/**
 * When a meeting closes, each member's instalment is applied to her open loans, oldest first. Interest she paid
 * is recorded on the first payment. Anything left over (an old balance with no loan record) is not attached.
 */
export function applyInstalments(
  db: DB,
  groupId: number,
  meetingId: number,
  entries: Array<{ memberId: number; instalment: number; interest: number; absent: boolean }>,
): void {
  const open = db.prepare("SELECT id, outstanding FROM loans WHERE member_id = ? AND group_id = ? AND status = 'disbursed' ORDER BY id");
  const pay = db.prepare('INSERT INTO loan_payments (loan_id, meeting_id, member_id, amount, interest, created_at) VALUES (?, ?, ?, ?, ?, ?)');
  const upd = db.prepare('UPDATE loans SET outstanding = ?, status = ? WHERE id = ?');
  const now = new Date().toISOString();
  for (const e of entries) {
    if (e.absent || (e.instalment <= 0 && e.interest <= 0)) continue;
    let left = e.instalment;
    let interest = e.interest;
    for (const l of open.all(e.memberId, groupId) as Array<{ id: number; outstanding: number }>) {
      const take = Math.min(left, l.outstanding);
      if (take <= 0 && interest <= 0) break;
      pay.run(l.id, meetingId, e.memberId, take, interest, now);
      interest = 0;
      left -= take;
      const rest = l.outstanding - take;
      upd.run(rest, rest === 0 ? 'closed' : 'disbursed', l.id);
      if (left <= 0) break;
    }
  }
}

/** A loan with no meeting behind it: the balance a group brought into the book (created with a real group). */
export function createOpeningLoan(db: DB, groupId: number, memberId: number, amount: number, startDate: string): number {
  const cfg = groupLoanConfig(db, groupId);
  const weeks = checkTerms(amount, cfg.loan_weeks, cfg.interest_pct_month);
  const schedule = generateSchedule({ amount, weeks, ratePctMonth: cfg.interest_pct_month, startDate });
  const now = new Date().toISOString();
  const r = db
    .prepare(
      `INSERT INTO loans (group_id, member_id, amount, status, weeks, rate_pct_month, weekly_instalment, outstanding, created_at, decided_at)
       VALUES (?, ?, ?, 'disbursed', ?, ?, ?, ?, ?, ?)`,
    )
    .run(groupId, memberId, amount, weeks, cfg.interest_pct_month, schedule[0].principal, amount, now, now);
  const id = Number(r.lastInsertRowid);
  insertSchedule(db, id, schedule);
  appendChain(db, groupId, 'loan', null, memberId, loanPayload({ id, member_id: memberId, amount }, 'disbursed', null));
  return id;
}
