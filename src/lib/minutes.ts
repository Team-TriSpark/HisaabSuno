/**
 * Meeting minutes (कार्यवाही), built from the meeting's numbers by a fixed template. No LLM: every figure printed here
 * is a figure from the ledger, so the minutes can be signed and filed.
 *
 * Pure function over plain inputs; the backend route gathers the data and calls buildMinutes().
 */
import { formatIndian } from './readback';

export interface MinutesMember {
  name: string;
  present: boolean;
  savings: number;
  instalment: number;
  interest: number;
  fine: number;
}

export interface MinutesLoan {
  memberName: string;
  amount: number;
  decision: 'approved' | 'rejected' | 'pending';
}

export interface MinutesInput {
  groupName: string;
  /** ISO date, "2026-12-12". Anything else is printed as given. */
  date: string;
  members: MinutesMember[];
  totals: { savings: number; instalment: number; interest: number; fine: number; disbursed: number };
  loans: MinutesLoan[];
  /** expected = what the ledger says should be in hand; counted = what she counted (null: not counted) */
  cash: { expected: number; counted: number | null };
}

export type MinutesLang = 'hi' | 'en';

const MONTHS: Record<MinutesLang, string[]> = {
  hi: ['जनवरी', 'फरवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्तूबर', 'नवंबर', 'दिसंबर'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};

export function formatMinutesDate(date: string, lang: MinutesLang): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  if (!m) return date;
  const month = Number(m[2]);
  if (month < 1 || month > 12) return date;
  return `${Number(m[3])} ${MONTHS[lang][month - 1]} ${m[1]}`;
}

function list(names: string[], and: string): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} ${and} ${names[names.length - 1]}`;
}

interface Words {
  title: (g: string) => string;
  date: (d: string) => string;
  attendance: (present: number, total: number) => string;
  absent: (names: string) => string;
  allPresent: string;
  collected: (parts: string) => string;
  nothingCollected: string;
  savings: string;
  instalment: string;
  interest: string;
  fine: string;
  total: (t: string) => string;
  fines: (parts: string) => string;
  loansNone: string;
  loanItem: (name: string, amount: string, d: MinutesLoan['decision']) => string;
  loans: (items: string) => string;
  disbursed: (amount: string) => string;
  cashMatch: (expected: string) => string;
  cashShort: (expected: string, counted: string, diff: string) => string;
  cashExtra: (expected: string, counted: string, diff: string) => string;
  cashNotCounted: (expected: string) => string;
  close: string;
  sign: string;
  and: string;
  /** how an amount is written */
  money: (n: string) => string;
}

const HI: Words = {
  title: (g) => `कार्यवाही: ${g}`,
  date: (d) => `तारीख: ${d}`,
  attendance: (p, t) => `उपस्थिति: ${t} में से ${p} सदस्य उपस्थित।`,
  absent: (n) => `अनुपस्थित: ${n}।`,
  allPresent: 'सभी सदस्य उपस्थित थे।',
  collected: (p) => `जमा: ${p}।`,
  nothingCollected: 'आज कोई रकम जमा नहीं हुई।',
  savings: 'बचत',
  instalment: 'किस्त',
  interest: 'ब्याज',
  fine: 'जुर्माना',
  total: (t) => `कुल जमा: ${t}।`,
  fines: (p) => `जुर्माना: ${p}।`,
  loansNone: 'इस बैठक में कोई लोन अनुरोध नहीं आया।',
  loanItem: (n, a, d) => `${n} का ${a} का लोन ${d === 'approved' ? 'मंज़ूर' : d === 'rejected' ? 'नामंज़ूर' : 'तय होना बाकी'}`,
  loans: (i) => `लोन: ${i}।`,
  disbursed: (a) => `कुल लोन दिया गया: ${a}।`,
  cashMatch: (e) => `नकद: अपेक्षित ${e}, गिनती में ${e}। हिसाब बराबर है।`,
  cashShort: (e, c, d) => `नकद: अपेक्षित ${e}, गिनती में ${c}। ${d} कम है।`,
  cashExtra: (e, c, d) => `नकद: अपेक्षित ${e}, गिनती में ${c}। ${d} ज़्यादा है।`,
  cashNotCounted: (e) => `नकद: अपेक्षित ${e}। नकद की गिनती नहीं हुई।`,
  close: 'बैठक समाप्त हुई।',
  sign: 'अध्यक्ष के हस्ताक्षर: __________    सचिव के हस्ताक्षर: __________',
  and: 'और',
  money: (n) => `₹${n}`,
};

const EN: Words = {
  title: (g) => `Minutes: ${g}`,
  date: (d) => `Date: ${d}`,
  attendance: (p, t) => `Attendance: ${p} of ${t} members present.`,
  absent: (n) => `Absent: ${n}.`,
  allPresent: 'All members were present.',
  collected: (p) => `Collected: ${p}.`,
  nothingCollected: 'Nothing was collected today.',
  savings: 'savings',
  instalment: 'instalments',
  interest: 'interest',
  fine: 'fines',
  total: (t) => `Total collected: ${t}.`,
  fines: (p) => `Fines: ${p}.`,
  loansNone: 'No loan requests in this meeting.',
  loanItem: (n, a, d) => `${n}'s loan of ${a} ${d === 'approved' ? 'approved' : d === 'rejected' ? 'rejected' : 'is still to be decided'}`,
  loans: (i) => `Loans: ${i}.`,
  disbursed: (a) => `Total loans given: ${a}.`,
  cashMatch: (e) => `Cash: expected ${e}, counted ${e}. The books match.`,
  cashShort: (e, c, d) => `Cash: expected ${e}, counted ${c}. ${d} short.`,
  cashExtra: (e, c, d) => `Cash: expected ${e}, counted ${c}. ${d} extra.`,
  cashNotCounted: (e) => `Cash: expected ${e}. The cash was not counted.`,
  close: 'The meeting ended.',
  sign: 'President signature: __________    Secretary signature: __________',
  and: 'and',
  money: (n) => `Rs ${n}`,
};

const W: Record<MinutesLang, Words> = { hi: HI, en: EN };

function build(input: MinutesInput, lang: MinutesLang, fmt: (n: number) => string, speech: boolean): { text: string; lines: string[] } {
  const w = W[lang];
  const money = (n: number) => (speech ? (lang === 'hi' ? `${fmt(n)} रुपये` : `${fmt(n)} rupees`) : w.money(fmt(n)));
  const lines: string[] = [];

  lines.push(w.title(input.groupName));
  lines.push(w.date(formatMinutesDate(input.date, lang)));

  // attendance
  const total = input.members.length;
  const present = input.members.filter((m) => m.present).length;
  const absentNames = input.members.filter((m) => !m.present).map((m) => m.name);
  lines.push(w.attendance(present, total));
  lines.push(absentNames.length ? w.absent(list(absentNames, w.and)) : w.allPresent);

  // money collected
  const t = input.totals;
  const parts: string[] = [];
  if (t.savings > 0) parts.push(`${w.savings} ${money(t.savings)}`);
  if (t.instalment > 0) parts.push(`${w.instalment} ${money(t.instalment)}`);
  if (t.interest > 0) parts.push(`${w.interest} ${money(t.interest)}`);
  if (t.fine > 0) parts.push(`${w.fine} ${money(t.fine)}`);
  if (parts.length) {
    lines.push(w.collected(parts.join(', ')));
    lines.push(w.total(money(t.savings + t.instalment + t.interest + t.fine)));
  } else {
    lines.push(w.nothingCollected);
  }

  // fines, by member
  const fined = input.members.filter((m) => m.fine > 0).map((m) => `${m.name} ${money(m.fine)}`);
  if (fined.length) lines.push(w.fines(fined.join(', ')));

  // loans
  if (input.loans.length === 0) {
    lines.push(w.loansNone);
  } else {
    lines.push(w.loans(input.loans.map((l) => w.loanItem(l.memberName, money(l.amount), l.decision)).join('; ')));
    if (t.disbursed > 0) lines.push(w.disbursed(money(t.disbursed)));
  }

  // cash
  const c = input.cash;
  if (c.counted === null) {
    lines.push(w.cashNotCounted(money(c.expected)));
  } else {
    const diff = c.counted - c.expected;
    if (diff === 0) lines.push(w.cashMatch(money(c.expected)));
    else if (diff < 0) lines.push(w.cashShort(money(c.expected), money(c.counted), money(-diff)));
    else lines.push(w.cashExtra(money(c.expected), money(c.counted), money(diff)));
  }

  lines.push(w.close);
  if (!speech) lines.push(w.sign);
  return { text: lines.join('\n'), lines };
}

/** Minutes for the screen and for printing (Indian digit grouping, ₹ sign, signature line). */
export function buildMinutes(input: MinutesInput, lang: MinutesLang): { text: string; lines: string[] } {
  return build(input, lang, formatIndian, false);
}

/** The same minutes for the speech engine: plain digits, "रुपये" in words, no signature line. */
export function minutesSpeech(input: MinutesInput, lang: MinutesLang): string {
  return build(input, lang, (n) => String(Math.round(n)), true).lines.join(' ');
}
