/**
 * Spoken ANSWERS to home questions ("सुनीता की बचत कितनी है", "आज कितना जमा हुआ", "किसकी एंट्री बाकी है").
 *
 * Pure code over stored numbers (homeOverview): no model, no arithmetic beyond reading the figures. A question about
 * one member is answered in HER language, like the read-backs; group questions in the screen language (hi or en).
 * `speech` has plain digits (no commas) so voices read them as numbers; `textHi` / `textEn` are for the screen.
 */
import type { AskWhat, HomeIntent } from './commands';
import type { MeetingTotals } from './ledger';
import { callName, formatIndian, passbookSpeech } from './readback';
import type { AnswerTemplates } from './lang/pack';
import { isCoreLang, packFor } from './lang/registry';
import type { CoreLang, Lang, RosterMember } from './types';

/** The part of homeOverview the answers read. */
export interface AnswerData {
  members: RosterMember[];
  totalSavings: number;
  loansOutstanding: number;
  openMeeting: { totals: MeetingTotals; expected: number } | null;
  afterToday: {
    totalSavings: number;
    loansOutstanding: number;
    members: Record<number, { savings: number; loanLeft: number }>;
    pendingIds: number[];
  } | null;
}

export type AskIntent = Extract<HomeIntent, { type: 'ask_balance' | 'ask_today' | 'ask_group_totals' | 'ask_pending' }>;

export interface Answer {
  textHi: string;
  textEn: string;
  /** what the voice says, in `lang`, digits without commas */
  speech: string;
  lang: Lang;
  /** set when the screen should offer these members as buttons ("which one?") */
  candidates?: number[];
  /** the question needs a name: ask_balance with `what` to repeat once a name is chosen */
  needsMember?: boolean;
}

type Fmt = (n: number) => string;
const plain: Fmt = (n) => String(Math.round(n));

const firstHi = (m: RosterMember) => m.nameHi.trim().split(/\s+/)[0];
const firstEn = (m: RosterMember) => m.nameEn.trim().split(/\s+/)[0];

// ---- one member, in her language ---------------------------------------------------------------------------------------
interface MemberT {
  savings: (name: string, s: string) => string;
  loan: (name: string, l: string, left: number) => string;
}
const MEMBER_T: Record<CoreLang, MemberT> = {
  hi: {
    savings: (n, s) => `${n}, आपकी कुल बचत ${s} रुपये है।`,
    loan: (n, l, left) => (left > 0 ? `${n}, आपका बाकी लोन ${l} रुपये है।` : `${n}, आपका कोई लोन बाकी नहीं है।`),
  },
  mr: {
    savings: (n, s) => `${n}, तुमची एकूण बचत ${s} रुपये आहे.`,
    loan: (n, l, left) => (left > 0 ? `${n}, तुमचे उरलेले कर्ज ${l} रुपये आहे.` : `${n}, तुमचे कोणतेही कर्ज उरलेले नाही.`),
  },
  bn: {
    savings: (n, s) => `${n}, আপনার মোট সঞ্চয় ${s} টাকা।`,
    loan: (n, l, left) => (left > 0 ? `${n}, আপনার বাকি ঋণ ${l} টাকা।` : `${n}, আপনার কোনো ঋণ বাকি নেই।`),
  },
  kn: {
    savings: (n, s) => `${n}, ನಿಮ್ಮ ಒಟ್ಟು ಉಳಿತಾಯ ${s} ರೂಪಾಯಿ.`,
    loan: (n, l, left) => (left > 0 ? `${n}, ನಿಮ್ಮ ಉಳಿದ ಸಾಲ ${l} ರೂಪಾಯಿ.` : `${n}, ನಿಮಗೆ ಯಾವುದೇ ಸಾಲ ಬಾಕಿ ಇಲ್ಲ.`),
  },
  en: {
    savings: (n, s) => `${n}, your total savings are ${s} rupees.`,
    loan: (n, l, left) => (left > 0 ? `${n}, your loan left is ${l} rupees.` : `${n}, you have no loan left.`),
  },
};

/** Built in, from the language pack, or Hindi when a pack is not registered. */
function memberT(lang: Lang): AnswerTemplates {
  return isCoreLang(lang) ? MEMBER_T[lang] : (packFor(lang)?.answers ?? MEMBER_T.hi);
}

function memberText(m: RosterMember, lang: Lang, what: AskWhat, fmt: Fmt): string {
  if (what === 'both') return passbookSpeech({ ...m, lang }, fmt === plain ? false : true);
  const name = callName(m, lang);
  return what === 'savings' ? memberT(lang).savings(name, fmt(m.savings)) : memberT(lang).loan(name, fmt(m.loanLeft), m.loanLeft);
}

function memberAnswer(data: AnswerData, id: number, what: AskWhat): Answer {
  const base = data.members.find((x) => x.id === id);
  if (!base) return unknownMember();
  // the balance as it will stand with today's entries, the same figure the passbook list shows
  const after = data.afterToday?.members[id];
  const m: RosterMember = after ? { ...base, savings: after.savings, loanLeft: after.loanLeft } : base;
  return {
    textHi: memberText(m, 'hi', what, formatIndian),
    textEn: memberText(m, 'en', what, formatIndian),
    speech: memberText(m, m.lang, what, plain),
    lang: m.lang,
  };
}

function unknownMember(): Answer {
  return {
    textHi: 'किसका हिसाब? नाम बताइए।',
    textEn: 'Whose balance? Please say a name.',
    speech: 'किसका हिसाब? नाम बताइए।',
    lang: 'hi',
    needsMember: true,
  };
}

function whichMember(data: AnswerData, ids: number[], ui: 'hi' | 'en'): Answer {
  const ms = ids.map((id) => data.members.find((m) => m.id === id)).filter(Boolean) as RosterMember[];
  const hi = ms.map((m) => m.nameHi).join(' या ');
  const en = ms.map((m) => m.nameEn).join(' or ');
  const textHi = `कई नाम मिलते हैं: ${hi}। किसका?`;
  const textEn = `More than one match: ${en}. Which one?`;
  return { textHi, textEn, speech: ui === 'en' ? textEn : textHi, lang: ui === 'en' ? 'en' : 'hi', candidates: ids, needsMember: true };
}

// ---- group answers, in the screen language -----------------------------------------------------------------------------
const noMeeting = (ui: 'hi' | 'en'): Answer => ({
  textHi: 'अभी कोई मीटिंग खुली नहीं है।',
  textEn: 'No meeting is open right now.',
  speech: ui === 'en' ? 'No meeting is open right now.' : 'अभी कोई मीटिंग खुली नहीं है।',
  lang: ui,
});

function listJoin(parts: string[], and: string): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} ${and} ${parts[parts.length - 1]}`;
}

function todayAnswer(data: AnswerData, ui: 'hi' | 'en'): Answer {
  if (!data.openMeeting) return noMeeting(ui);
  const { totals: t, expected } = data.openMeeting;
  const make = (lang: 'hi' | 'en', fmt: Fmt) => {
    const hi = lang === 'hi';
    const rs = hi ? 'रुपये' : 'rupees';
    const parts: string[] = [];
    if (t.savings) parts.push(`${hi ? 'बचत' : 'savings'} ${fmt(t.savings)} ${rs}`);
    if (t.instalment) parts.push(`${hi ? 'किस्त' : 'instalments'} ${fmt(t.instalment)} ${rs}`);
    if (t.interest) parts.push(`${hi ? 'ब्याज' : 'interest'} ${fmt(t.interest)} ${rs}`);
    if (t.fine) parts.push(`${hi ? 'जुर्माना' : 'fines'} ${fmt(t.fine)} ${rs}`);
    if (!parts.length) return hi ? 'आज अभी तक कुछ जमा नहीं हुआ।' : 'Nothing has been collected today yet.';
    return hi
      ? `आज की मीटिंग में ${listJoin(parts, 'और')} जमा हुई। कुल कैश ${fmt(expected)} रुपये होना चाहिए।`
      : `In today's meeting: ${listJoin(parts, 'and')} collected. Expected cash is ${fmt(expected)} rupees.`;
  };
  return {
    textHi: make('hi', formatIndian),
    textEn: make('en', formatIndian),
    speech: make(ui, plain),
    lang: ui,
  };
}

function groupAnswer(data: AnswerData, what: AskWhat, ui: 'hi' | 'en'): Answer {
  const open = !!data.afterToday;
  const savings = data.afterToday?.totalSavings ?? data.totalSavings;
  const loans = data.afterToday?.loansOutstanding ?? data.loansOutstanding;
  const make = (lang: 'hi' | 'en', fmt: Fmt) => {
    if (lang === 'hi') {
      const pre = open ? 'आज की मीटिंग जोड़कर, ' : '';
      const s = `समूह की कुल बचत ${fmt(savings)} रुपये`;
      const l = loans > 0 ? `बाकी लोन ${fmt(loans)} रुपये` : 'कोई लोन बाकी नहीं';
      if (what === 'savings') return `${pre}${s} है।`;
      if (what === 'loan') return loans > 0 ? `${pre}समूह का कुल बाकी लोन ${fmt(loans)} रुपये है।` : `${pre}समूह में कोई लोन बाकी नहीं है।`;
      return `${pre}${s} है और ${l} है।`;
    }
    const pre = open ? "Including today's meeting, " : '';
    const s = `the group's total savings are ${fmt(savings)} rupees`;
    const lo = loans > 0 ? `the total loan left is ${fmt(loans)} rupees` : 'there is no loan left';
    const cap = (x: string) => (pre ? x : x.charAt(0).toUpperCase() + x.slice(1));
    if (what === 'savings') return `${pre}${cap(s)}.`;
    if (what === 'loan') return `${pre}${cap(lo)}.`;
    return `${pre}${cap(s)} and ${lo}.`;
  };
  return { textHi: make('hi', formatIndian), textEn: make('en', formatIndian), speech: make(ui, plain), lang: ui };
}

const MAX_NAMES = 6;

function pendingAnswer(data: AnswerData, ui: 'hi' | 'en'): Answer {
  if (!data.afterToday || !data.openMeeting) return noMeeting(ui);
  const ms = data.afterToday.pendingIds.map((id) => data.members.find((m) => m.id === id)).filter(Boolean) as RosterMember[];
  if (!ms.length) {
    return {
      textHi: 'सबकी एंट्री हो चुकी है।',
      textEn: 'Everyone has an entry.',
      speech: ui === 'en' ? 'Everyone has an entry.' : 'सबकी एंट्री हो चुकी है।',
      lang: ui,
    };
  }
  const shown = ms.slice(0, MAX_NAMES);
  const more = ms.length - shown.length;
  const make = (lang: 'hi' | 'en') => {
    const names = shown.map(lang === 'hi' ? firstHi : firstEn);
    if (lang === 'hi') {
      const list = more > 0 ? `${names.join(', ')} और ${more} अन्य` : listJoin(names, 'और');
      return `${list} की एंट्री बाकी है।`;
    }
    const list = more > 0 ? `${names.join(', ')} and ${more} more` : listJoin(names, 'and');
    return `${list} ${ms.length === 1 ? 'has' : 'have'} no entry yet.`;
  };
  return { textHi: make('hi'), textEn: make('en'), speech: make(ui), lang: ui };
}

/** The answer to a spoken question, from the stored numbers. `ui` is the screen language. */
export function answerQuestion(intent: AskIntent, data: AnswerData, ui: 'hi' | 'en' = 'hi'): Answer {
  switch (intent.type) {
    case 'ask_balance':
      if (intent.memberId !== null) return memberAnswer(data, intent.memberId, intent.what);
      if (intent.candidates?.length) return whichMember(data, intent.candidates, ui);
      return unknownMember();
    case 'ask_today':
      return todayAnswer(data, ui);
    case 'ask_group_totals':
      return groupAnswer(data, intent.what, ui);
    case 'ask_pending':
      return pendingAnswer(data, ui);
  }
}

/** A chosen candidate ("which one?" then a tap) is answered like a named member. */
export function answerForMember(memberId: number, what: AskWhat, data: AnswerData): Answer {
  return memberAnswer(data, memberId, what);
}
