/**
 * Ledger maths. Plain TypeScript, no I/O. Every rupee figure the app shows or speaks comes from here.
 * Whole rupees only.
 */
import { BIG_AMOUNT } from './parse/lexicon';
import {
  EMPTY_FIELDS,
  MONEY_FIELDS,
  type EntryFields,
  type GroupInfo,
  type ProjectedBalances,
  type RosterMember,
  type Warning,
} from './types';

/** Fill unspoken fields with 0; an absent member has no money. */
export function completeFields(partial: Partial<EntryFields> | undefined): EntryFields {
  const f: EntryFields = { ...EMPTY_FIELDS, ...(partial ?? {}) };
  for (const k of MONEY_FIELDS) {
    const v = f[k];
    f[k] = Number.isFinite(v) && v > 0 ? Math.round(v) : 0;
  }
  if (f.absent) return { ...EMPTY_FIELDS, absent: true };
  return f;
}

/** Balances after this entry. Loan left never goes below 0. */
export function projectBalances(
  member: Pick<RosterMember, 'savings' | 'loanLeft'>,
  entry: EntryFields,
): ProjectedBalances {
  if (entry.absent) return { savings: member.savings, loanLeft: member.loanLeft };
  return {
    savings: member.savings + entry.savings,
    loanLeft: Math.max(0, member.loanLeft - entry.instalment),
  };
}

export interface WarningContext {
  group: Pick<GroupInfo, 'weeklySaving'>;
  /** this member already has an entry in this meeting */
  alreadyEntered?: boolean;
}

/** Warnings for one entry. Shown in orange and spoken before the question. */
export function entryWarnings(
  member: Pick<RosterMember, 'loanLeft' | 'usualInstalment'>,
  entry: EntryFields,
  ctx: WarningContext,
): Warning[] {
  const out: Warning[] = [];
  if (ctx.alreadyEntered) out.push({ code: 'already_entered' });
  if (entry.absent) return out;

  if (entry.instalment > 0 && member.loanLeft === 0) {
    out.push({ code: 'instalment_no_loan' });
  } else if (member.loanLeft > 0) {
    // only an amount actually said can "differ"; an unsaid one is reported once as not_said below
    if (member.usualInstalment > 0 && entry.instalment > 0 && entry.instalment !== member.usualInstalment) {
      out.push({ code: 'instalment_differs', params: { usual: member.usualInstalment } });
    }
    if (entry.instalment > member.loanLeft) {
      out.push({ code: 'instalment_exceeds_loan', params: { loanLeft: member.loanLeft } });
    }
  }
  if (ctx.group.weeklySaving > 0 && entry.savings > 0 && entry.savings !== ctx.group.weeklySaving) {
    out.push({ code: 'savings_differs', params: { weekly: ctx.group.weeklySaving } });
  }
  const missSavings = ctx.group.weeklySaving > 0 && entry.savings === 0;
  const missInstalment = member.loanLeft > 0 && member.usualInstalment > 0 && entry.instalment === 0;
  if (missSavings || missInstalment) {
    const what = missSavings && missInstalment ? 'both' : missSavings ? 'savings' : 'instalment';
    out.push({ code: 'not_said', params: { what } });
  }
  for (const k of MONEY_FIELDS) {
    if (entry[k] > BIG_AMOUNT) out.push({ code: 'big_amount', params: { amount: entry[k], field: k } });
  }
  return out;
}

export interface MeetingTotals {
  savings: number;
  instalment: number;
  interest: number;
  fine: number;
  loanRequest: number;
  present: number;
  absent: number;
  /** cash paid out as loans in this meeting (counts against expected cash) */
  disbursed: number;
}

export interface StoredEntry extends EntryFields {
  memberId: number;
}

export function meetingTotals(entries: StoredEntry[], disbursed = 0): MeetingTotals {
  const t: MeetingTotals = { savings: 0, instalment: 0, interest: 0, fine: 0, loanRequest: 0, present: 0, absent: 0, disbursed };
  for (const e of entries) {
    if (e.absent) {
      t.absent++;
      continue;
    }
    t.present++;
    t.savings += e.savings;
    t.instalment += e.instalment;
    t.interest += e.interest;
    t.fine += e.fine;
    t.loanRequest += e.loanRequest;
  }
  return t;
}

/**
 * Cash that should be in hand after the meeting: savings + instalments + interest + fines, minus loans paid out
 * in it. A loan request is not cash; only an approved, paid-out loan is. It can be negative when a loan was paid
 * from cash carried over from earlier meetings.
 */
export function expectedCash(t: Pick<MeetingTotals, 'savings' | 'instalment' | 'interest' | 'fine'> & { disbursed?: number }): number {
  return t.savings + t.instalment + t.interest + t.fine - (t.disbursed ?? 0);
}

export interface CashCheck {
  expected: number;
  counted: number;
  /** counted - expected: negative = short, positive = extra */
  difference: number;
  status: 'short' | 'extra' | 'match';
}

export function cashCheck(expected: number, counted: number): CashCheck {
  const difference = counted - expected;
  return { expected, counted, difference, status: difference < 0 ? 'short' : difference > 0 ? 'extra' : 'match' };
}

/** Members with no entry yet. */
export function pendingMembers<T extends { id: number }>(members: T[], entries: Array<{ memberId: number }>): T[] {
  const done = new Set(entries.map((e) => e.memberId));
  return members.filter((m) => !done.has(m.id));
}

export interface ClosedBalance {
  memberId: number;
  savings: number;
  loanLeft: number;
}

/** New balances for every member when the meeting closes. Members without an entry stay as they are. */
export function closeBalances(members: RosterMember[], entries: StoredEntry[]): ClosedBalance[] {
  const byMember = new Map(entries.map((e) => [e.memberId, e]));
  return members.map((m) => {
    const e = byMember.get(m.id);
    const p = e ? projectBalances(m, e) : { savings: m.savings, loanLeft: m.loanLeft };
    return { memberId: m.id, savings: p.savings, loanLeft: p.loanLeft };
  });
}

/** Next (dir=1) or previous (dir=-1) member index in roll order, skipping nobody: plain navigation. */
export function stepIndex(count: number, from: number, dir: 1 | -1): number {
  if (count <= 0) return 0;
  return Math.min(count - 1, Math.max(0, from + dir));
}

/** After saving, move to the next member with no entry, scanning forward from `from` and wrapping once. */
export function nextPendingIndex(
  members: Array<{ id: number }>,
  entries: Array<{ memberId: number }>,
  from: number,
): number | null {
  const done = new Set(entries.map((e) => e.memberId));
  for (let k = 1; k <= members.length; k++) {
    const i = (from + k) % members.length;
    if (!done.has(members[i].id)) return i;
  }
  return null;
}
