/**
 * SMS balance slip: a short text a member without a smartphone can receive on any keypad phone.
 * Pure code, no provider. The bookkeeper opens it in her own SMS app (sms:?body=...), picks the member's contact
 * and sends from her own SIM. Members have no stored phone numbers, so no recipient is put in the link.
 *
 * Length: Indian-language SMS is Unicode (UCS-2): 70 characters in one segment, 67 each when joined. We keep
 * Indic slips within 2 segments (134) and English within one GSM-7 message (160). Optional parts go first:
 * this meeting's deposit, then the date, then the group name is shortened and finally dropped.
 */
import { callName, formatIndian } from './readback';
import { isCoreLang } from './lang/registry';
import type { CoreLang, Lang, RosterMember } from './types';

export const SMS_MAX_INDIC = 134;
export const SMS_MAX_EN = 160;
export const smsLimit = (lang: Lang): number => (lang === 'en' ? SMS_MAX_EN : SMS_MAX_INDIC);

export type SlipMember = Pick<RosterMember, 'nameHi' | 'nameEn' | 'nameLocal' | 'lang' | 'savings' | 'loanLeft'>;

export interface SlipOptions {
  groupName?: string;
  /** what she paid in this meeting (savings + instalment + interest + fine); left out when 0 or missing */
  deposit?: number;
  /** meeting date, 'YYYY-MM-DD' */
  date?: string;
}

interface Words {
  rs: string;
  deposit: string;
  savings: string;
  loan: string;
  noLoan: string;
}

// Words are the ones the read-back and passbook already use (savings, loan left, rupee).
const WORDS: Record<CoreLang, Words> = {
  hi: { rs: 'रु', deposit: 'आज जमा', savings: 'कुल बचत', loan: 'बाकी लोन', noLoan: 'लोन नहीं' },
  // needs native review: short forms for SMS
  mr: { rs: 'रु', deposit: 'आज जमा', savings: 'एकूण बचत', loan: 'उरलेले कर्ज', noLoan: 'कर्ज नाही' },
  // needs native review: short forms for SMS
  bn: { rs: 'টাকা', deposit: 'আজ জমা', savings: 'মোট সঞ্চয়', loan: 'বাকি ঋণ', noLoan: 'ঋণ নেই' },
  // needs native review: short forms for SMS
  kn: { rs: 'ರೂ', deposit: 'ಇಂದು ಜಮಾ', savings: 'ಒಟ್ಟು ಉಳಿತಾಯ', loan: 'ಉಳಿದ ಸಾಲ', noLoan: 'ಸಾಲ ಇಲ್ಲ' },
  en: { rs: 'Rs', deposit: 'Paid today', savings: 'Total savings', loan: 'Loan left', noLoan: 'No loan' },
};

const BRAND = 'HisaabSuno';
const MAX_NAME = 24;

const clip = (s: string, n: number) => (s.length <= n ? s : s.slice(0, Math.max(0, n - 1)).trimEnd() + '…');

/** 'YYYY-MM-DD' -> 'dd/mm/yy' (short, keeps the slip small); anything else is dropped. */
function shortDate(iso?: string): string {
  const m = iso && /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1].slice(2)}` : '';
}

function name(member: SlipMember, lang: Lang): string {
  // callName only needs these fields of a roster member
  return clip(callName(member as RosterMember, lang), MAX_NAME);
}

/** The slip text in the member's language (or the one asked for). Never longer than the SMS limit for that language. */
export function smsSlip(member: SlipMember, lang: Lang = member.lang, opts: SlipOptions = {}): string {
  // pack languages (te, ta, ...) have no reviewed SMS words yet: English words, her name in her script
  const w = isCoreLang(lang) ? WORDS[lang] : WORDS.en;
  const max = smsLimit(lang);
  const amt = (n: number) => `${w.rs} ${formatIndian(n)}`;
  const who = name(member, lang);
  const loan = member.loanLeft > 0 ? `${w.loan} ${amt(member.loanLeft)}` : w.noLoan;
  const savings = `${w.savings} ${amt(member.savings)}`;
  const paid = opts.deposit && opts.deposit > 0 ? `${w.deposit} ${amt(opts.deposit)}` : '';
  const date = shortDate(opts.date);
  const group = (opts.groupName ?? '').trim();

  const build = (groupText: string, withPaid: boolean, withDate: boolean) => {
    const head = groupText ? `${groupText}\n` : '';
    const body = [`${who}:`, withPaid && paid ? `${paid},` : '', `${savings},`, loan].filter(Boolean).join(' ');
    const tail = [withDate ? date : '', BRAND].filter(Boolean).join(' ');
    return `${head}${body}\n${tail}`;
  };

  const tries: Array<[string, boolean, boolean]> = [
    [group, true, true],
    [group, false, true],
    [group, false, false],
  ];
  for (const [g, p, d] of tries) {
    const t = build(g, p, d);
    if (t.length <= max) return t;
  }
  // still too long: shorten the group name to what fits, else drop it
  const bare = build('', false, false);
  const room = max - bare.length - 1; // the newline after the group name
  if (group && room >= 4) return build(clip(group, room), false, false);
  // last resort (an enormous name or amount): shorten her name
  return clip(bare, max);
}

/** sms: link with the text ready and no recipient; the bookkeeper picks the contact in her SMS app. */
export function smsHref(text: string): string {
  return `sms:?body=${encodeURIComponent(text)}`;
}
