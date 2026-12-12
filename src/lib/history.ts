/**
 * Seeded meeting history: twelve closed weekly meetings for a group, so the passbook, trends, score and the
 * tamper-evident book have data from the first tap. Deterministic: the same plan always builds the same book, and
 * the book ends exactly at the members' current balances.
 *
 * How the balances line up: a plan says who was absent, who saved less, who skipped an instalment, which weeks
 * had no meeting, and when a loan was paid out. buildHistory() works BACKWARDS from each member's current balance
 * (the numbers in demo.ts), so savings and loan left after the last meeting are exactly those numbers and the
 * balance before the first meeting is derived (and must not be negative; a plan that needs that throws).
 *
 * Loans: a member who owes money either has an "opening" loan (taken before the history starts; its amount is her
 * balance now plus everything she repaid in the history) or a loan paid out in a meeting (`loanStart`).
 *
 * insertHistory() writes everything in the caller's transaction, through the same chain code the live app uses,
 * so verify() is ok on a fresh demo.
 */
import type { DB } from './db';
import { appendChain, entryPayload, sealMeeting } from './chain';
import { addDays, localIso } from './dates';
import { generateSchedule, insertSchedule, loanPayload, type ScheduleRow } from './loans';

export interface HistoryMember {
  /** balance now (after the last seeded meeting) */
  savings: number;
  loanLeft: number;
  usualInstalment: number;
}

export interface WeekPlan {
  /** false = no meeting this week (default true) */
  held?: boolean;
  /** member indexes (0-based) absent this week */
  absent?: number[];
  /** index -> rupees saved instead of the weekly saving */
  shortSavings?: Record<number, number>;
  skipInstalment?: number[];
  /** pays two instalments (catching up) */
  doubleInstalment?: number[];
  fines?: Record<number, number>;
  /** no entry at all when the meeting was closed */
  missing?: number[];
  /** counted cash minus expected cash */
  cashDiff?: number;
  noCashCount?: boolean;
}

export interface HistoryPlan {
  weeks: number;
  /** member index -> first week she takes part in (default 0) */
  joinWeek?: Record<number, number>;
  /** member index -> week her loan is paid out (default: an opening loan from before the history) */
  loanStart?: Record<number, number>;
  week: Record<number, WeekPlan>;
}

export interface BuiltEntry {
  member: number;
  savings: number;
  instalment: number;
  interest: number;
  fine: number;
  loanRequest: number;
  absent: boolean;
  savingsAfter: number;
  loanAfter: number;
}

export interface BuiltLoan {
  member: number;
  amount: number;
  weeks: number;
  /** meeting week the loan was paid out, or null for an opening loan */
  startWeek: number | null;
  schedule: ScheduleRow[];
  weeklyInstalment: number;
  outstanding: number;
  /** week index -> principal and interest paid */
  payments: Array<{ week: number; amount: number; interest: number }>;
}

export interface BuiltMeeting {
  week: number;
  date: string;
  entries: BuiltEntry[];
  disbursed: number;
  expected: number;
  cashCounted: number | null;
  pendingAtClose: number;
}

export interface BuiltHistory {
  meetings: BuiltMeeting[];
  loans: BuiltLoan[];
  firstDate: string;
}

const RATE = 1; // percent a month, the group default

/** Savings a member pays over the plan (used to derive "balance now" when a plan is generated, not scripted). */
export function savingsPaid(plan: HistoryPlan, member: number, weeklySaving: number): number {
  let sum = 0;
  for (let w = joinOf(plan, member); w < plan.weeks; w++) {
    const wp = plan.week[w] ?? {};
    if (wp.held === false || wp.missing?.includes(member) || wp.absent?.includes(member)) continue;
    sum += wp.shortSavings?.[member] ?? weeklySaving;
  }
  return sum;
}

const joinOf = (plan: HistoryPlan, i: number) => plan.joinWeek?.[i] ?? 0;

export function buildHistory(members: HistoryMember[], weeklySaving: number, plan: HistoryPlan, now: Date): BuiltHistory {
  const newest = addDays(localIso(now), -3);
  const dateOf = (w: number) => addDays(newest, -7 * (plan.weeks - 1 - w));
  const heldWeeks: number[] = [];
  for (let w = 0; w < plan.weeks; w++) if (plan.week[w]?.held !== false) heldWeeks.push(w);
  const ordinal = new Map(heldWeeks.map((w, k) => [w, k + 1]));

  const meetings = new Map<number, BuiltMeeting>(
    heldWeeks.map((w) => [w, { week: w, date: dateOf(w), entries: [], disbursed: 0, expected: 0, cashCounted: null, pendingAtClose: 0 }]),
  );
  const loans: BuiltLoan[] = [];

  members.forEach((m, i) => {
    const wps = (w: number) => plan.week[w] ?? {};
    const part = heldWeeks.filter((w) => w >= joinOf(plan, i) && !wps(w).missing?.includes(i));
    const absentAt = (w: number) => !!wps(w).absent?.includes(i);
    const startW = plan.loanStart?.[i];
    const hasLoan = m.loanLeft > 0;
    if (startW !== undefined && (!hasLoan || !part.includes(startW) || absentAt(startW))) {
      throw new Error(`history plan: member ${i} cannot start a loan in week ${startW}`);
    }
    const usual = m.usualInstalment;
    const inst = (w: number): number => {
      if (!hasLoan || absentAt(w) || (startW !== undefined && w <= startW)) return 0;
      if (wps(w).skipInstalment?.includes(i)) return 0;
      return wps(w).doubleInstalment?.includes(i) ? 2 * usual : usual;
    };
    const sav = (w: number) => (absentAt(w) ? 0 : (wps(w).shortSavings?.[i] ?? weeklySaving));
    const instTotal = part.reduce((s, w) => s + inst(w), 0);
    const amount = m.loanLeft + instTotal;

    let loan: BuiltLoan | null = null;
    if (hasLoan) {
      const weeks = Math.max(1, Math.ceil(amount / Math.max(1, usual)));
      const startDate = startW !== undefined ? dateOf(startW) : addDays(dateOf(part[0] ?? 0), -7);
      const schedule = generateSchedule({ amount, weeks, ratePctMonth: RATE, startDate });
      loan = { member: i, amount, weeks, startWeek: startW ?? null, schedule, weeklyInstalment: schedule[0].principal, outstanding: m.loanLeft, payments: [] };
      loans.push(loan);
    }

    // backwards from the balance now
    let sNow = m.savings;
    let lNow = m.loanLeft;
    for (let k = part.length - 1; k >= 0; k--) {
      const w = part[k];
      const i1 = inst(w);
      const loanBefore = lNow + i1 - (startW === w ? amount : 0);
      const absent = absentAt(w);
      let interest = 0;
      if (loan && i1 > 0) {
        if (startW === undefined) {
          if (ordinal.get(w)! % 4 === 0) interest = Math.round(loanBefore * (RATE / 100));
        } else {
          const d = part.filter((x) => x > startW && x <= w).length;
          interest = loan.schedule[Math.min(d, loan.schedule.length) - 1].interest;
        }
      }
      const disb = startW === w ? amount : 0;
      meetings.get(w)!.entries.push({
        member: i,
        savings: sav(w),
        instalment: i1,
        interest,
        fine: absent ? 0 : (wps(w).fines?.[i] ?? 0),
        loanRequest: disb,
        absent,
        savingsAfter: sNow,
        loanAfter: lNow,
      });
      if (loan && i1 > 0) loan.payments.unshift({ week: w, amount: i1, interest });
      sNow -= sav(w);
      lNow = loanBefore;
      if (sNow < 0 || lNow < 0) throw new Error(`history plan: member ${i} would go negative in week ${w}`);
    }
  });

  const out: BuiltMeeting[] = [];
  for (const w of heldWeeks) {
    const mt = meetings.get(w)!;
    mt.entries.sort((a, b) => a.member - b.member);
    const wp = plan.week[w] ?? {};
    mt.disbursed = loans.filter((l) => l.startWeek === w).reduce((s, l) => s + l.amount, 0);
    mt.expected = mt.entries.reduce((s, e) => (e.absent ? s : s + e.savings + e.instalment + e.interest + e.fine), 0) - mt.disbursed;
    mt.cashCounted = wp.noCashCount ? null : mt.expected + (wp.cashDiff ?? 0);
    mt.pendingAtClose = wp.missing?.length ?? 0;
    out.push(mt);
  }
  return { meetings: out, loans, firstDate: out[0]?.date ?? newest };
}

/** Write a built history for a group whose member rows already exist (`memberIds` in member-index order). */
export function insertHistory(db: DB, groupId: number, memberIds: number[], h: BuiltHistory): void {
  const insLoan = db.prepare(
    `INSERT INTO loans (group_id, member_id, amount, status, requested_meeting_id, disbursed_meeting_id, weeks, rate_pct_month,
       weekly_instalment, outstanding, created_at, decided_at) VALUES (?, ?, ?, 'disbursed', ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const loanIds = new Map<BuiltLoan, number>();
  const addLoan = (l: BuiltLoan, meetingId: number | null, at: string) => {
    const r = insLoan.run(groupId, memberIds[l.member], l.amount, meetingId, meetingId, l.weeks, RATE, l.weeklyInstalment, l.amount, at, at);
    const id = Number(r.lastInsertRowid);
    loanIds.set(l, id);
    insertSchedule(db, id, l.schedule);
    appendChain(db, groupId, 'loan', meetingId, memberIds[l.member], loanPayload({ id, member_id: memberIds[l.member], amount: l.amount }, 'disbursed', meetingId));
  };
  for (const l of h.loans) if (l.startWeek === null) addLoan(l, null, `${addDays(h.firstDate, -7)}T09:00:00.000Z`);

  const insMeeting = db.prepare(
    `INSERT INTO meetings (group_id, date, status, cash_counted, created_at, closed_at, pending_at_close) VALUES (?, ?, 'closed', ?, ?, ?, ?)`,
  );
  const insEntry = db.prepare(
    `INSERT INTO entries (meeting_id, member_id, savings, instalment, interest, fine, loan_request, absent, savings_after, loan_after, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const insPay = db.prepare('INSERT INTO loan_payments (loan_id, meeting_id, member_id, amount, interest, created_at) VALUES (?, ?, ?, ?, ?, ?)');
  const setOut = db.prepare("UPDATE loans SET outstanding = ?, status = ? WHERE id = ?");

  for (const mt of h.meetings) {
    const at = `${mt.date}T10:00:00.000Z`;
    const r = insMeeting.run(groupId, mt.date, mt.cashCounted, `${mt.date}T09:00:00.000Z`, `${mt.date}T12:00:00.000Z`, mt.pendingAtClose);
    const meetingId = Number(r.lastInsertRowid);
    for (const e of mt.entries) {
      insEntry.run(meetingId, memberIds[e.member], e.savings, e.instalment, e.interest, e.fine, e.loanRequest, e.absent ? 1 : 0, e.savingsAfter, e.loanAfter, at);
      appendChain(db, groupId, 'entry', meetingId, memberIds[e.member], entryPayload(meetingId, memberIds[e.member], e));
    }
    for (const l of h.loans) if (l.startWeek === mt.week) addLoan(l, meetingId, at);
    for (const l of h.loans) {
      for (const p of l.payments) if (p.week === mt.week) insPay.run(loanIds.get(l), meetingId, memberIds[l.member], p.amount, p.interest, at);
    }
    sealMeeting(db, groupId, meetingId);
  }
  for (const l of h.loans) setOut.run(l.outstanding, l.outstanding === 0 ? 'closed' : 'disbursed', loanIds.get(l));
}

// ---- generated groups for the CRP cluster view -----------------------------------------------------------------

export interface ClusterSpec {
  name: string;
  village: string;
  weeklySaving: number;
  seed: number;
  /** A = well kept, B = some slips, C = needs a visit */
  quality: 'A' | 'B' | 'C';
  members: number;
  /** where in the name pool this group's members start */
  nameOffset: number;
}

const POOL: Array<[string, string, 'hi' | 'kn']> = [
  ['सावित्री बाई', 'Savitri Bai', 'hi'], ['पार्वती देवी', 'Parvati Devi', 'hi'], ['गंगा बाई', 'Ganga Bai', 'hi'], ['रुक्मिणी', 'Rukmini', 'hi'],
  ['सरोजा', 'Saroja', 'kn'], ['यशोदा', 'Yashoda', 'hi'], ['नागम्मा', 'Nagamma', 'kn'], ['शारदा', 'Sharada', 'hi'], ['पद्मा', 'Padma', 'hi'],
  ['कविता', 'Kavita', 'hi'], ['अनीता', 'Anita', 'hi'], ['सुमित्रा', 'Sumitra', 'hi'], ['भाग्यम्मा', 'Bhagyamma', 'kn'], ['जयम्मा', 'Jayamma', 'kn'],
  ['लता', 'Lata', 'hi'], ['हसीना', 'Haseena', 'hi'], ['फातिमा', 'Fatima', 'hi'], ['मंजुला', 'Manjula', 'kn'], ['उषा', 'Usha', 'hi'],
  ['दुर्गा', 'Durga', 'hi'], ['राधा', 'Radha', 'hi'], ['तारा', 'Tara', 'hi'], ['शांता', 'Shanta', 'hi'], ['कमलम्मा', 'Kamalamma', 'kn'],
  ['वसंता', 'Vasanta', 'hi'], ['मल्लम्मा', 'Mallamma', 'kn'], ['निर्मला', 'Nirmala', 'hi'], ['इंदिरा', 'Indira', 'hi'], ['सीता', 'Sita', 'hi'],
  ['गौरी', 'Gouri', 'hi'], ['अन्नपूर्णा', 'Annapurna', 'hi'], ['लक्ष्मम्मा', 'Lakshmamma', 'kn'], ['सुशीला', 'Sushila', 'hi'], ['रेशमा', 'Reshma', 'hi'],
  ['पूर्णिमा', 'Purnima', 'hi'],
];

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const QUALITY = {
  A: { held: 0.99, absent: 0.04, short: 0.02, skip: 0.03, cash: 0.06, missing: 0 },
  B: { held: 0.8, absent: 0.16, short: 0.16, skip: 0.2, cash: 0.45, missing: 0.03 },
  C: { held: 0.62, absent: 0.25, short: 0.25, skip: 0.32, cash: 0.55, missing: 0.05 },
} as const;

export interface ClusterFixture {
  members: Array<{ nameHi: string; nameEn: string; lang: 'hi' | 'kn'; savings: number; loanLeft: number; usualInstalment: number }>;
  plan: HistoryPlan;
}

/** A generated group: same spec, same book. Quality sets how often things slip. */
export function clusterFixture(spec: ClusterSpec, weeks = 12): ClusterFixture {
  const r = rng(spec.seed);
  const q = QUALITY[spec.quality];
  const n = spec.members;
  const plan: HistoryPlan = { weeks, week: {}, loanStart: {} };
  const picks = (p: number) => Array.from({ length: n }, (_, i) => i).filter(() => r() < p);
  const heldWeeks: number[] = [];
  for (let w = 0; w < weeks; w++) {
    const held = spec.quality === 'C' && w >= weeks - 2 ? false : w >= weeks - 2 ? true : r() < q.held;
    const wp: WeekPlan = { held };
    if (held) {
      heldWeeks.push(w);
      wp.absent = picks(q.absent);
      wp.skipInstalment = picks(q.skip);
      wp.missing = r() < q.missing * 4 ? picks(0.2).slice(0, 1) : [];
      wp.shortSavings = {};
      for (const i of picks(q.short)) wp.shortSavings[i] = Math.max(0, spec.weeklySaving - 10 * (1 + Math.floor(r() * 4)));
      if (r() < q.cash) wp.cashDiff = (r() < 0.5 ? -1 : 1) * 5 * (1 + Math.floor(r() * 8));
      if (spec.quality === 'C' && r() < 0.2) wp.noCashCount = true;
    }
    plan.week[w] = wp;
  }
  const members: ClusterFixture['members'] = [];
  for (let i = 0; i < n; i++) {
    const [nameHi, nameEn, lang] = POOL[(spec.nameOffset + i) % POOL.length];
    const hasLoan = i % 3 === 0 || (i % 3 === 1 && r() < 0.3);
    const usual = r() < 0.5 ? 250 : 500;
    const loanLeft = hasLoan ? usual * (2 + Math.floor(r() * 8)) : 0;
    if (hasLoan && r() < 0.35) {
      const ok = heldWeeks.filter((w) => w > 1 && w < weeks - 2 && !plan.week[w].absent?.includes(i) && !plan.week[w].missing?.includes(i));
      if (ok.length) plan.loanStart![i] = ok[Math.floor(r() * ok.length)];
    }
    members.push({ nameHi, nameEn, lang, savings: 0, loanLeft, usualInstalment: hasLoan ? usual : 0 });
  }
  // a loan paid out in a meeting is not repaid in that meeting
  for (let i = 0; i < n; i++) {
    const start = plan.loanStart![i];
    if (start !== undefined) {
      const wp = plan.week[start];
      wp.skipInstalment = (wp.skipInstalment ?? []).filter((x) => x !== i);
      if (wp.shortSavings) delete wp.shortSavings[i];
    }
    members[i].savings = 100 * Math.floor(r() * 8) + savingsPaid(plan, i, spec.weeklySaving);
  }
  return { members, plan };
}
