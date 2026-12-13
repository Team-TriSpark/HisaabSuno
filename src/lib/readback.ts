/**
 * Read-back sentences. Built by code from the stored/parsed numbers, never by a model, so what she
 * hears is exactly what will be saved. Hindi, Marathi, Bengali, Kannada and English live here; every other language
 * brings its sentences in its language pack (src/lib/lang/packs). Only the non-zero parts are said.
 */
import type { CashCheck } from './ledger';
import type { ReadbackTemplates } from './lang/pack';
import { isCoreLang, packFor, SPEECH_TAGS } from './lang/registry';
import type { CoreLang, EntryFields, Lang, ProjectedBalances, RosterMember, Warning } from './types';

/** Indian digit grouping: 1234567 -> "12,34,567". */
export function formatIndian(n: number): string {
  const neg = n < 0;
  const s = String(Math.abs(Math.round(n)));
  let out: string;
  if (s.length <= 3) out = s;
  else {
    const last3 = s.slice(-3);
    const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    out = `${rest},${last3}`;
  }
  return neg ? `-${out}` : out;
}

/** Speech tag per language (Sarvam's spelling). Core languages are fixed; a pack language brings its own. */
export const SPEECH_LANG: Record<Lang, string> = SPEECH_TAGS;

/** The sentence set of one language; the shape is shared with the language packs (src/lib/lang/pack.ts). */
type Templates = ReadbackTemplates;

const hiFirst = (m: RosterMember) => m.nameHi.trim().split(/\s+/)[0];

const HI: Templates = {
  rupee: 'रुपये',
  savings: 'बचत',
  instalment: 'किस्त',
  interest: 'ब्याज',
  fine: 'जुर्माना',
  and: 'और',
  honorific: 'जी',
  question: 'सही है?',
  name: (m) => `${hiFirst(m)} जी`,
  deposit: (name, parts) => `${name}, आज आपने ${parts} जमा की।`,
  noDeposit: (name) => `${name}, आज आपने कुछ जमा नहीं किया।`,
  loanRequest: (amt) => `आपने ${amt} रुपये के लोन की मांग की।`,
  balances: (s, l, lt) =>
    l > 0 ? `अब आपकी कुल बचत ${s} रुपये और बाकी लोन ${lt} रुपये है।` : `अब आपकी कुल बचत ${s} रुपये है और कोई लोन बाकी नहीं है।`,
  absent: (name) => `${name} आज अनुपस्थित हैं।`,
  warnings: {
    instalment_differs: (p) => `आम तौर पर किस्त ${p.usual} रुपये होती है।`,
    instalment_exceeds_loan: (p) => `किस्त बाकी लोन ${p.loanLeft} रुपये से ज़्यादा है।`,
    savings_differs: (p) => `हफ्ते की बचत ${p.weekly} रुपये होती है।`,
    not_said: (p) => (p.what === 'both' ? 'बचत और किस्त नहीं बोली गई।' : p.what === 'savings' ? 'बचत नहीं बोली गई।' : 'किस्त नहीं बोली गई।'),
    instalment_no_loan: () => 'इनका कोई लोन बाकी नहीं है, फिर भी किस्त दर्ज हो रही है।',
    already_entered: () => 'इनकी एंट्री इस मीटिंग में पहले हो चुकी है, नई एंट्री पुरानी की जगह लेगी।',
    big_amount: (p) => `${p.amount} रुपये बड़ी रकम है, कृपया ध्यान से जाँचें।`,
    unknown_name: (p) => `नाम '${p.heard}' सूची में नहीं मिला, मौजूदा सदस्य की एंट्री मानी गई।`,
    multiple_members: () => 'एक बार में एक ही सदस्य की एंट्री बोलिए।',
    non_integer: () => 'रकम साफ़ नहीं समझ आई।',
    duplicate_field: () => 'एक ही चीज़ दो बार सुनाई दी, आख़िरी रकम ली गई।',
    loan_request_no_amount: () => 'लोन की रकम नहीं सुनाई दी।',
    extra_amount: (p) => `${p.amount} रुपये की रकम किसी चीज़ से नहीं जुड़ी, उसे छोड़ दिया गया।`,
    usual_no_saving: () => 'ग्रुप की हफ्ते की बचत तय नहीं है, इसलिए "हमेशा जैसा" नहीं लिखा। रकम बोलिए।',
  },
};

const MR: Templates = {
  rupee: 'रुपये',
  savings: 'बचत',
  instalment: 'हप्ता',
  interest: 'व्याज',
  fine: 'दंड',
  and: 'आणि',
  honorific: 'ताई',
  question: 'बरोबर आहे का?',
  name: (m) => `${hiFirst(m)} ताई`,
  deposit: (name, parts) => `${name}, आज तुम्ही ${parts} जमा केले.`,
  noDeposit: (name) => `${name}, आज तुम्ही काही जमा केले नाही.`,
  loanRequest: (amt) => `तुम्ही ${amt} रुपये कर्जाची मागणी केली.`,
  balances: (s, l, lt) =>
    l > 0 ? `आता तुमची एकूण बचत ${s} रुपये आणि उरलेले कर्ज ${lt} रुपये आहे.` : `आता तुमची एकूण बचत ${s} रुपये आहे आणि कोणतेही कर्ज उरलेले नाही.`,
  absent: (name) => `${name} आज गैरहजर आहेत.`,
  warnings: {
    instalment_differs: (p) => `साधारणपणे हप्ता ${p.usual} रुपये असतो.`,
    instalment_exceeds_loan: (p) => `हप्ता उरलेल्या कर्जापेक्षा (${p.loanLeft} रुपये) जास्त आहे.`,
    savings_differs: (p) => `आठवड्याची बचत ${p.weekly} रुपये असते.`,
    not_said: (p) => (p.what === 'both' ? 'बचत आणि हप्ता सांगितले नाहीत.' : p.what === 'savings' ? 'बचत सांगितली नाही.' : 'हप्ता सांगितला नाही.'),
    instalment_no_loan: () => 'यांचे कर्ज उरलेले नाही, तरीही हप्ता नोंदवला जात आहे.',
    already_entered: () => 'यांची नोंद या मीटिंगमध्ये आधीच झाली आहे.',
    big_amount: (p) => `${p.amount} रुपये ही मोठी रक्कम आहे, कृपया तपासा.`,
  },
};

const BN: Templates = {
  rupee: 'টাকা',
  savings: 'সঞ্চয়',
  instalment: 'কিস্তি',
  interest: 'সুদ',
  fine: 'জরিমানা',
  and: 'এবং',
  honorific: 'দি',
  question: 'ঠিক আছে?',
  name: (m) => `${(m.nameLocal ?? hiFirst(m)).trim().split(/\s+/)[0]} দি`,
  deposit: (name, parts) => `${name}, আজ আপনি ${parts} জমা দিয়েছেন।`,
  noDeposit: (name) => `${name}, আজ আপনি কিছু জমা দেননি।`,
  loanRequest: (amt) => `আপনি ${amt} টাকা ঋণের আবেদন করেছেন।`,
  balances: (s, l, lt) =>
    l > 0 ? `এখন আপনার মোট সঞ্চয় ${s} টাকা এবং বাকি ঋণ ${lt} টাকা।` : `এখন আপনার মোট সঞ্চয় ${s} টাকা এবং কোনো ঋণ বাকি নেই।`,
  absent: (name) => `${name} আজ অনুপস্থিত।`,
  warnings: {
    instalment_differs: (p) => `সাধারণত কিস্তি ${p.usual} টাকা হয়।`,
    instalment_exceeds_loan: (p) => `কিস্তি বাকি ঋণ ${p.loanLeft} টাকার চেয়ে বেশি।`,
    savings_differs: (p) => `সাপ্তাহিক সঞ্চয় ${p.weekly} টাকা।`,
    not_said: (p) => (p.what === 'both' ? 'সঞ্চয় ও কিস্তি বলা হয়নি।' : p.what === 'savings' ? 'সঞ্চয় বলা হয়নি।' : 'কিস্তি বলা হয়নি।'),
    instalment_no_loan: () => 'কোনো ঋণ বাকি নেই, তবু কিস্তি লেখা হচ্ছে।',
    already_entered: () => 'এই মিটিংয়ে আগেই এন্ট্রি হয়েছে।',
    big_amount: (p) => `${p.amount} টাকা বড় অঙ্ক, অনুগ্রহ করে মিলিয়ে নিন।`,
  },
};

const KN: Templates = {
  rupee: 'ರೂಪಾಯಿ',
  savings: 'ಉಳಿತಾಯ',
  instalment: 'ಕಂತು',
  interest: 'ಬಡ್ಡಿ',
  fine: 'ದಂಡ',
  and: 'ಮತ್ತು',
  honorific: 'ಅವರೇ',
  question: 'ಸರಿಯೇ?',
  name: (m) => `${(m.nameLocal ?? hiFirst(m)).trim().split(/\s+/)[0]} ಅವರೇ`,
  deposit: (name, parts) => `${name}, ಇಂದು ನೀವು ${parts} ಜಮಾ ಮಾಡಿದ್ದೀರಿ.`,
  noDeposit: (name) => `${name}, ಇಂದು ನೀವು ಏನೂ ಜಮಾ ಮಾಡಿಲ್ಲ.`,
  loanRequest: (amt) => `ನೀವು ${amt} ರೂಪಾಯಿ ಸಾಲ ಕೇಳಿದ್ದೀರಿ.`,
  balances: (s, l, lt) =>
    l > 0
      ? `ಈಗ ನಿಮ್ಮ ಒಟ್ಟು ಉಳಿತಾಯ ${s} ರೂಪಾಯಿ ಮತ್ತು ಉಳಿದ ಸಾಲ ${lt} ರೂಪಾಯಿ.`
      : `ಈಗ ನಿಮ್ಮ ಒಟ್ಟು ಉಳಿತಾಯ ${s} ರೂಪಾಯಿ, ಯಾವುದೇ ಸಾಲ ಬಾಕಿ ಇಲ್ಲ.`,
  absent: (name) => `${name} ಇಂದು ಗೈರುಹಾಜರಾಗಿದ್ದಾರೆ.`,
  warnings: {
    instalment_differs: (p) => `ಸಾಮಾನ್ಯವಾಗಿ ಕಂತು ${p.usual} ರೂಪಾಯಿ.`,
    instalment_exceeds_loan: (p) => `ಕಂತು ಉಳಿದ ಸಾಲ ${p.loanLeft} ರೂಪಾಯಿಗಿಂತ ಹೆಚ್ಚಾಗಿದೆ.`,
    savings_differs: (p) => `ವಾರದ ಉಳಿತಾಯ ${p.weekly} ರೂಪಾಯಿ.`,
    not_said: (p) => (p.what === 'both' ? 'ಉಳಿತಾಯ ಮತ್ತು ಕಂತು ಹೇಳಿಲ್ಲ.' : p.what === 'savings' ? 'ಉಳಿತಾಯ ಹೇಳಿಲ್ಲ.' : 'ಕಂತು ಹೇಳಿಲ್ಲ.'),
    instalment_no_loan: () => 'ಇವರಿಗೆ ಯಾವುದೇ ಸಾಲ ಬಾಕಿ ಇಲ್ಲ, ಆದರೂ ಕಂತು ದಾಖಲಾಗುತ್ತಿದೆ.',
    already_entered: () => 'ಈ ಮೀಟಿಂಗ್‌ನಲ್ಲಿ ಇವರ ನಮೂದು ಈಗಾಗಲೇ ಆಗಿದೆ, ಹೊಸದು ಹಳೆಯದರ ಜಾಗ ಪಡೆಯುತ್ತದೆ.',
    big_amount: (p) => `${p.amount} ರೂಪಾಯಿ ದೊಡ್ಡ ಮೊತ್ತ, ದಯವಿಟ್ಟು ಪರಿಶೀಲಿಸಿ.`,
    unknown_name: (p) => `'${p.heard}' ಹೆಸರು ಪಟ್ಟಿಯಲ್ಲಿ ಸಿಗಲಿಲ್ಲ, ಈಗಿನ ಸದಸ್ಯರ ನಮೂದು ಎಂದು ಪರಿಗಣಿಸಲಾಗಿದೆ.`,
    multiple_members: () => 'ಒಮ್ಮೆಗೆ ಒಬ್ಬ ಸದಸ್ಯರ ನಮೂದನ್ನು ಮಾತ್ರ ಹೇಳಿ.',
    non_integer: () => 'ಮೊತ್ತ ಸ್ಪಷ್ಟವಾಗಿ ಕೇಳಿಸಲಿಲ್ಲ.',
    duplicate_field: () => 'ಒಂದೇ ವಿಷಯ ಎರಡು ಬಾರಿ ಕೇಳಿಸಿತು, ಕೊನೆಯ ಮೊತ್ತ ತೆಗೆದುಕೊಳ್ಳಲಾಗಿದೆ.',
    loan_request_no_amount: () => 'ಸಾಲದ ಮೊತ್ತ ಕೇಳಿಸಲಿಲ್ಲ.',
    extra_amount: (p) => `${p.amount} ರೂಪಾಯಿ ಮೊತ್ತ ಯಾವುದಕ್ಕೂ ಸೇರಿಲ್ಲ, ಬಿಡಲಾಗಿದೆ.`,
  },
};

const enFirst = (m: RosterMember) => m.nameEn.trim().split(/\s+/)[0];

/** English screen: the same template, in plain English (Indian English voice). */
const EN: Templates = {
  rupee: 'rupees',
  savings: 'savings',
  instalment: 'instalment',
  interest: 'interest',
  fine: 'fine',
  and: 'and',
  honorific: 'ji',
  question: 'Is this correct?',
  name: (m) => `${enFirst(m)} ji`,
  deposit: (name, parts) => `${name}, today you paid ${parts}.`,
  noDeposit: (name) => `${name}, today you paid nothing.`,
  loanRequest: (amt) => `You asked for a loan of ${amt} rupees.`,
  balances: (s, l, lt) =>
    l > 0 ? `Your total savings are now ${s} rupees and your loan left is ${lt} rupees.` : `Your total savings are now ${s} rupees and you have no loan left.`,
  absent: (name) => `${name} is absent today.`,
  warnings: {
    instalment_differs: (p) => `The usual instalment is ${p.usual} rupees.`,
    instalment_exceeds_loan: (p) => `The instalment is more than the loan left, ${p.loanLeft} rupees.`,
    savings_differs: (p) => `The weekly saving is ${p.weekly} rupees.`,
    not_said: (p) => (p.what === 'both' ? 'Savings and instalment were not said.' : p.what === 'savings' ? 'Savings were not said.' : 'The instalment was not said.'),
    instalment_no_loan: () => 'She has no loan left, but an instalment is being entered.',
    already_entered: () => 'She is already entered in this meeting; this replaces it.',
    big_amount: (p) => `${p.amount} rupees is a large amount, please check.`,
    unknown_name: (p) => `The name ${p.heard} is not in the list; the highlighted member is used.`,
    multiple_members: () => 'Please say one member at a time.',
    non_integer: () => 'The amount was not clear.',
    duplicate_field: () => 'The same item was heard twice; the last amount is used.',
    loan_request_no_amount: () => 'The loan amount was not heard.',
    extra_amount: (p) => `The amount ${p.amount} rupees was not attached to anything and was left out.`,
  },
};

const CORE_T: Record<CoreLang, Templates> = { hi: HI, mr: MR, bn: BN, kn: KN, en: EN };
/** Sentences of a language: built in, from its language pack, or Hindi when a pack is not registered (never a crash). */
function templatesFor(lang: Lang): Templates {
  return isCoreLang(lang) ? CORE_T[lang] : (packFor(lang)?.readback ?? HI);
}

function join(parts: string[], and: string): string {
  if (parts.length <= 1) return parts.join('');
  if (parts.length === 2) return `${parts[0]} ${and} ${parts[1]}`;
  return `${parts.slice(0, -1).join(', ')} ${and} ${parts[parts.length - 1]}`;
}

/** How the app calls a member in her language: "सुनीता जी", "মীনা দি", "ಲಕ್ಷ್ಮಿ ಅವರೇ", "Rekha ji". */
export function callName(member: RosterMember, lang?: Lang): string {
  return templatesFor(lang ?? member.lang).name(member);
}

export interface ReadbackInput {
  member: RosterMember;
  entry: EntryFields;
  projected: ProjectedBalances;
  warnings?: Warning[];
  /** override the member's language */
  lang?: Lang;
}

export interface Readback {
  /** for the screen, with Indian digit grouping */
  text: string;
  /** for the speech engine, digits without commas so voices read them as numbers */
  speech: string;
  lang: Lang;
}

function render(input: ReadbackInput, fmt: (n: number) => string): string {
  const lang = input.lang ?? input.member.lang;
  const t = templatesFor(lang);
  const { member, entry } = input;
  const name = t.name(member);
  if (entry.absent) return `${t.absent(name)} ${t.question}`;

  const amt = (n: number) => fmt(n);
  const parts: string[] = [];
  if (entry.savings > 0) parts.push(`${amt(entry.savings)} ${t.rupee} ${t.savings}`);
  if (entry.instalment > 0) parts.push(`${amt(entry.instalment)} ${t.rupee} ${t.instalment}`);
  if (entry.interest > 0) parts.push(`${amt(entry.interest)} ${t.rupee} ${t.interest}`);
  if (entry.fine > 0) parts.push(`${amt(entry.fine)} ${t.rupee} ${t.fine}`);

  const sentences: string[] = [];
  const hasDeposit = parts.length > 0;
  if (hasDeposit) sentences.push(t.deposit(name, join(parts, t.and)));
  if (entry.loanRequest > 0) {
    const lr = t.loanRequest(amt(entry.loanRequest));
    sentences.push(hasDeposit ? lr : `${name}, ${lr}`);
  } else if (!hasDeposit) {
    sentences.push(t.noDeposit(name));
  }
  if (hasDeposit || (!hasDeposit && entry.loanRequest === 0)) {
    sentences.push(t.balances(amt(input.projected.savings), input.projected.loanLeft, amt(input.projected.loanLeft)));
  }
  for (const w of input.warnings ?? []) {
    const f = t.warnings[w.code] ?? HI.warnings[w.code];
    if (f) sentences.push(f(formatParams(w.params ?? {}, fmt)));
  }
  sentences.push(t.question);
  return sentences.join(' ');
}

function formatParams(p: Record<string, number | string>, fmt: (n: number) => string): Record<string, number | string> {
  const out: Record<string, number | string> = {};
  for (const [k, v] of Object.entries(p)) out[k] = typeof v === 'number' ? fmt(v) : v;
  return out;
}

/** The sentence she hears and sees. Fixed template, only non-zero parts, warnings before the question. */
export function buildReadback(input: ReadbackInput): Readback {
  const lang = input.lang ?? input.member.lang;
  return {
    text: render(input, formatIndian),
    speech: render(input, (n) => String(Math.round(n))),
    lang,
  };
}

/** Warning text for the screen (Hindi) and an English line under it. */
export function warningText(w: Warning, lang: Lang = 'hi'): string {
  const params = formatParams(w.params ?? {}, formatIndian);
  const f = templatesFor(lang).warnings[w.code] ?? HI.warnings[w.code];
  return f ? f(params) : w.code;
}

const WARNING_EN: Record<Warning['code'], (p: Record<string, number | string>) => string> = {
  instalment_differs: (p) => `Usual instalment is ${p.usual}`,
  instalment_exceeds_loan: (p) => `Instalment is more than the loan left (${p.loanLeft})`,
  savings_differs: (p) => `Weekly saving is ${p.weekly}`,
  not_said: (p) => (p.what === 'both' ? 'Savings and instalment not said' : p.what === 'savings' ? 'Savings not said' : 'Instalment not said'),
  instalment_no_loan: () => 'Instalment entered but she has no loan',
  already_entered: () => 'Already entered in this meeting; this replaces it',
  big_amount: (p) => `Large amount: ${p.amount}. Please check`,
  unknown_name: (p) => `Name "${p.heard}" is not in the roster; using the highlighted member`,
  multiple_members: () => 'Several members in one phrase. Say one member at a time',
  non_integer: () => 'Amount not clear',
  duplicate_field: () => 'Same item heard twice; last amount used',
  loan_request_no_amount: () => 'Loan amount not heard',
  extra_amount: (p) => `Amount ${p.amount} was not attached to anything and was ignored`,
  usual_no_saving: () => 'The group weekly saving is not set, so "same as usual" was not used. Please say the amounts',
};

export function warningTextEn(w: Warning): string {
  return WARNING_EN[w.code](formatParams(w.params ?? {}, formatIndian));
}

// ---- summary and cash -------------------------------------------------------------------------

/** "₹100 कम है" / "₹100 ज़्यादा है" / "हिसाब बराबर है". */
export function cashDifferenceText(c: CashCheck, forSpeech = false): string {
  const fmt = forSpeech ? (n: number) => String(n) : formatIndian;
  if (c.status === 'match') return 'हिसाब बराबर है';
  const amount = fmt(Math.abs(c.difference));
  return c.status === 'short' ? `₹${amount} कम है` : `₹${amount} ज़्यादा है`;
}

export function cashDifferenceTextEn(c: CashCheck): string {
  if (c.status === 'match') return 'Cash matches';
  const a = formatIndian(Math.abs(c.difference));
  return c.status === 'short' ? `₹${a} short` : `₹${a} extra`;
}

export const CASH_QUESTION_HI = 'हाथ में कितना कैश है?';

/** Spoken total before asking for the cash count. */
export function summarySpeech(t: { savings: number; instalment: number; interest: number; fine: number }, expected: number): string {
  const parts: string[] = [];
  if (t.savings) parts.push(`बचत ${t.savings} रुपये`);
  if (t.instalment) parts.push(`किस्त ${t.instalment} रुपये`);
  if (t.interest) parts.push(`ब्याज ${t.interest} रुपये`);
  if (t.fine) parts.push(`जुर्माना ${t.fine} रुपये`);
  return `आज की मीटिंग में ${join(parts, 'और') || 'कुछ नहीं'}। कुल कैश ${expected} रुपये होना चाहिए। ${CASH_QUESTION_HI}`;
}

/** Passbook "Listen": her current balances in her language. */
export function passbookSpeech(member: Pick<RosterMember, 'nameHi' | 'nameLocal' | 'lang' | 'savings' | 'loanLeft'>, grouped = false): string {
  const m = member as RosterMember;
  const t = templatesFor(m.lang);
  const fmt = grouped ? formatIndian : (n: number) => String(n);
  const name = t.name(m);
  const bal = t.balances(fmt(m.savings), m.loanLeft, fmt(m.loanLeft));
  return `${name}, ${bal}`;
}
