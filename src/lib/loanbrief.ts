/**
 * The loan brief: before the group votes on a loan, the phone reads out the facts the circle needs to decide fairly.
 *
 * Why: most members cannot read the register, so a vote is cast on trust or on who is asking. Loans go to the same
 * few (elite capture), repayment slips, the fund dries up and the group goes dormant. The brief says, from the book:
 *   1. her savings and what she still owes;
 *   2. her repayment record: how many of the last meetings she was late on an instalment;
 *   3. her turn: loans she already had, and how many members have had no loan in the window;
 *   4. what this loan means: the new weekly instalment and how many times her savings it is.
 * Deterministic, no language model. It never decides: it only warns, and the group still says "manzoor" itself.
 */
import type { DB } from './db';
import { loadScoreInput } from './groupscore';
import { totalInterest, weeklyPrincipal, type LoanView } from './loans';
import { formatIndian } from './readback';
import { lateInstalments, newestMeetings, WINDOW, type ScoreInput } from './score';

/**
 * Warn when a loan is more than this many times her savings. Mirrors the common 1:4 savings-to-credit norm for an
 * SHG's first bank linkage; a group can lend differently, so it is a warning, never a block.
 */
export const RATIO_WARN = 4;
/** Warn when she was late in at least this many of the counted meetings. */
export const LATE_WARN = 2;

export type BriefFlag = 'late' | 'owes' | 'ratio' | 'turn';

export interface BriefFacts {
  nameHi: string;
  nameEn: string;
  amount: number;
  savings: number;
  loanLeft: number;
  /** meetings (of `counted`) where an instalment was due and not paid in full */
  late: number;
  /** closed meetings looked at for `late` */
  counted: number;
  /** loans she was paid before (disbursed or closed) */
  pastLoans: number;
  /** other members with no loan running and none paid in the window: they are waiting for a turn */
  waiting: number;
  /** the new loan's regular weekly principal (what the vote card shows as "₹X a week") */
  weeklyPrincipal: number;
  /** the new loan's weekly interest */
  weeklyInterest: number;
}

export interface LoanBrief {
  facts: BriefFacts;
  flags: BriefFlag[];
  /** one line per fact, for the card */
  lines: Array<{ hi: string; en: string; warn: boolean }>;
  /** the whole brief as one spoken paragraph */
  speech: { hi: string; en: string };
}

/** "2.5" style ratio, one decimal, no trailing ".0". */
function ratioText(r: number): string {
  const t = (Math.round(r * 10) / 10).toFixed(1);
  return t.endsWith('.0') ? t.slice(0, -2) : t;
}

type Money = { hi: (n: number) => string; en: (n: number) => string };
/** for the ear: plain digits and the word, which every speech engine reads well */
const SPOKEN: Money = { hi: (n) => `${n} रुपये`, en: (n) => `${n} rupees` };
/** for the eye: ₹ and Indian grouping, like the rest of the app */
const WRITTEN: Money = { hi: (n) => `₹${formatIndian(n)}`, en: (n) => `₹${formatIndian(n)}` };

type Line = { hi: string; en: string; warn: boolean };

/** The fact lines, worded once, with money written for the ear or the eye. */
function factLines(f: BriefFacts, r: Money): { lines: Line[]; flags: BriefFlag[] } {
  const flags: BriefFlag[] = [];
  const lines: Line[] = [];
  const hi = f.nameHi;
  const en = f.nameEn || f.nameHi;

  lines.push({
    hi: `${hi} जी की बचत ${r.hi(f.savings)}।` + (f.loanLeft > 0 ? ` पुराना लोन ${r.hi(f.loanLeft)} बाकी है।` : ' कोई लोन बाकी नहीं।'),
    en: `${en} has saved ${r.en(f.savings)}.` + (f.loanLeft > 0 ? ` She still owes ${r.en(f.loanLeft)} on a loan.` : ' She owes nothing.'),
    warn: f.loanLeft > 0,
  });
  if (f.loanLeft > 0) flags.push('owes');

  if (f.counted > 0) {
    const lateWarn = f.late >= LATE_WARN;
    if (lateWarn) flags.push('late');
    lines.push(
      f.late === 0
        ? { hi: `पिछली ${f.counted} मीटिंग में किस्त कभी देर से नहीं दी।`, en: `Never late on an instalment in the last ${f.counted} meetings.`, warn: false }
        : {
            hi: `पिछली ${f.counted} मीटिंग में ${f.late} बार किस्त पूरी नहीं दी।`,
            en: `Missed or short on an instalment ${f.late} ${f.late === 1 ? 'time' : 'times'} in the last ${f.counted} meetings.`,
            warn: lateWarn,
          },
    );
  }

  const turnWarn = f.pastLoans > 0 && f.waiting > 0;
  if (turnWarn) flags.push('turn');
  lines.push({
    hi:
      (f.pastLoans > 0 ? `पहले ${f.pastLoans} लोन ले चुकी हैं।` : 'यह उनका पहला लोन है।') +
      (f.waiting > 0 ? ` ${f.waiting} सदस्यों के पास अभी कोई लोन नहीं है।` : ''),
    en:
      (f.pastLoans > 0 ? `She has had ${f.pastLoans} ${f.pastLoans === 1 ? 'loan' : 'loans'} before.` : 'This is her first loan.') +
      (f.waiting > 0 ? ` ${f.waiting} ${f.waiting === 1 ? 'member has' : 'members have'} no loan yet.` : ''),
    warn: turnWarn,
  });

  const ratio = f.savings > 0 ? f.amount / f.savings : Infinity;
  const ratioWarn = ratio > RATIO_WARN;
  if (ratioWarn) flags.push('ratio');
  // principal and interest named apart, so the line agrees with the "₹X a week" (principal) on the vote card
  const weekHi = f.weeklyInterest > 0 ? `${r.hi(f.weeklyPrincipal)} किस्त और ${r.hi(f.weeklyInterest)} ब्याज` : r.hi(f.weeklyPrincipal);
  const weekEn = f.weeklyInterest > 0 ? `${r.en(f.weeklyPrincipal)} plus ${r.en(f.weeklyInterest)} interest` : r.en(f.weeklyPrincipal);
  lines.push({
    hi: `हर हफ़्ते ${weekHi}।` + (f.savings > 0 ? ` लोन उनकी बचत का ${ratioText(ratio)} गुना है।` : ' उनकी कोई बचत नहीं है।'),
    en: `Each week ${weekEn}.` + (f.savings > 0 ? ` The loan is ${ratioText(ratio)} times her savings.` : ' She has no savings yet.'),
    warn: ratioWarn,
  });
  return { lines, flags };
}

/** Pure: the brief from the facts. */
export function buildBrief(f: BriefFacts): LoanBrief {
  const { lines, flags } = factLines(f, WRITTEN);
  const spoken = factLines(f, SPOKEN).lines;
  const caution = flags.includes('late') || flags.includes('ratio') || flags.includes('turn');
  const close = caution
    ? { hi: 'सोचकर फ़ैसला कीजिए।', en: 'Please think before you decide.' }
    : { hi: 'रिकॉर्ड ठीक है।', en: 'Her record is good.' };
  return {
    facts: f,
    flags,
    lines,
    speech: {
      hi: [...spoken.map((l) => l.hi), close.hi].join(' '),
      en: [...spoken.map((l) => l.en), close.en].join(' '),
    },
  };
}

/** Pure: the facts for one requested loan from the score input and the group's loans. */
export function briefFacts(loan: Pick<LoanView, 'id' | 'memberId' | 'amount' | 'weeks' | 'ratePctMonth'>, input: ScoreInput, loans: Array<Pick<LoanView, 'id' | 'memberId' | 'status' | 'outstanding'>>): BriefFacts | null {
  const me = input.members.find((m) => m.id === loan.memberId);
  if (!me) return null;
  const counted = Math.min(newestMeetings(input).length, WINDOW);
  const late = lateInstalments(input).get(me.id) ?? 0;
  const pastLoans = loans.filter((l) => l.memberId === me.id && l.id !== loan.id && (l.status === 'disbursed' || l.status === 'closed')).length;
  const borrowed = new Set(input.borrowedInWindow);
  const waiting = input.members.filter((m) => m.id !== me.id && m.loanLeft <= 0 && !borrowed.has(m.id)).length;
  const eff = Math.min(loan.weeks, loan.amount);
  return {
    nameHi: me.nameHi, nameEn: me.nameEn, amount: loan.amount, savings: me.savings, loanLeft: me.loanLeft, late, counted, pastLoans, waiting,
    // same formulas as LoanView (weeklyInstalment, weeklyInterest), so the brief and the card agree
    weeklyPrincipal: weeklyPrincipal(loan.amount, eff),
    weeklyInterest: Math.floor(totalInterest(loan.amount, eff, loan.ratePctMonth) / eff),
  };
}

/** Adds `brief` to every requested loan (others are returned unchanged). One score-input load per call. */
export function withBriefs<L extends LoanView>(db: DB, groupId: number, loans: L[]): Array<L & { brief?: LoanBrief }> {
  if (!loans.some((l) => l.status === 'requested')) return loans;
  const input = loadScoreInput(db, groupId);
  return loans.map((l) => {
    if (l.status !== 'requested') return l;
    const f = briefFacts(l, input, loans);
    return f ? { ...l, brief: buildBrief(f) } : l;
  });
}
