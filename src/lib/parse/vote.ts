/**
 * Loan vote by voice. At the summary the app reads each loan request ("रेखा जी ने 5000 रुपये का लोन माँगा है। मंज़ूर?")
 * and the group answers. parseVote turns the answer into approve / reject / null (null = not clear, ask again).
 *
 * The vote words of ALL five languages are accepted whatever the group's language is: a Marathi group answers "हाँ"
 * as often as "होय". Deterministic and pure; the decision itself still needs the bookkeeper's tap or a clear word.
 */
import { CONFIRM_WORDS, LOAN_WORDS, REJECT_WORDS, STOPWORDS } from './lexicon';
import { tokenize } from './normalize';
import { callName, formatIndian } from '../readback';
import { isCoreLang, packFor, packWords } from '../lang/registry';
import type { CoreLang, Lang, RosterMember } from '../types';

export type Vote = 'approve' | 'reject';

function words(list: string): Set<string> {
  const out = new Set<string>();
  for (const w of list.split(/\s+/).filter(Boolean)) for (const t of tokenize(w)) out.add(t);
  return out;
}

const STRONG_APPROVE = words(
    // hi / en
    'पास मंज़ूर मंजूर manzoor manjoor manzur approve approved approval pass passed granted sanction sanctioned accept accepted agreed agree ' +
      'dedo देदो dijiye दीजिए ' +
      // mr
      'मंजूर होय ' +
      // bn
      'মঞ্জুর অনুমোদন অনুমোদিত রাজি ' +
      // kn
      'ಮಂಜೂರು ಮಂಜೂರ್ ಒಪ್ಪಿಗೆ ಒಪ್ಪುತ್ತೇವೆ ಅನುಮೋದನೆ ' +
      // language packs
      packWords((w) => w.voteApprove),
  );
const APPROVE = new Set<string>([...CONFIRM_WORDS, ...STRONG_APPROVE]);
/** "de do" (give it): a yes only as the pair; a lone "do" or "de" is not a vote */
const DE = words('de दे');
const DO = words('do दो');

const STRONG_REJECT = words(
  // hi / en
  'नामंज़ूर नामंजूर namanzoor namanjoor namanzur reject rejected decline declined deny denied refuse refused cancel मना mana रद्द radd ' +
    // mr
    'नामंजूर ' +
    // bn
    'নামঞ্জুর বাতিল অগ্রাহ্য ' +
    // kn
    'ನಾಮಂಜೂರು ತಿರಸ್ಕಾರ ತಿರಸ್ಕರಿಸಿ ' +
    // language packs
    packWords((w) => w.voteReject),
);
const PLAIN_NO = words('mat मत नको না ಬೇಡ ಇಲ್ಲ');
const REJECT = new Set<string>([...REJECT_WORDS, ...STRONG_REJECT, ...PLAIN_NO]);
/** words that may sit around a vote without changing it: "loan nahi dena", "ji haan", "please approve" */
const VOTE_FILLER = words('loan loans lon लोन कर्ज karz dena देना karna करना karo करो kijiye कीजिए please plz hai है hain ji जी aap आप ye यह');
const NEGATION = words('nahi nahin नहीं नही na ना no not mat मत नको না ಇಲ್ಲ ಬೇಡ ' + packWords((w) => w.negation));
/** "न" + "मंज़ूर" spoken apart: "na manzoor" */
const NO_PREFIX = words('na ना no not');

/**
 * 'approve' | 'reject' | null.
 *  - "मंज़ूर", "हाँ", "pass", "approve", "ಮಂಜೂರು" -> approve
 *  - "नामंज़ूर", "नहीं", "reject", "ಇಲ್ಲ" -> reject
 *  - a no-word next to an approve word flips it: "na manzoor", "manzoor nahi" -> reject
 *  - both a yes and a no ("haan nahi"), or neither -> null: ask again, never guess
 * `lang` is accepted for symmetry with the other parsers; every language's words are understood in every group.
 */
export function parseVote(text: string, lang?: Lang): Vote | null {
  void lang;
  const tokens = tokenize(text);
  if (!tokens.length) return null;
  let yes = 0;
  let no = 0;
  let strong = false;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const prev = tokens[i - 1];
    const next = tokens[i + 1];
    if (DE.has(t) && next && DO.has(next)) {
      yes++;
      strong = true;
      i++;
    } else if (REJECT.has(t) && !APPROVE.has(t)) {
      no++;
      if (STRONG_REJECT.has(t)) strong = true;
    } else if (APPROVE.has(t)) {
      if (STRONG_APPROVE.has(t)) strong = true;
      // a no-word flips an explicit vote word ("manzoor nahi"); next to a plain "haan" it is a conflict ("haan nahi")
      const negated =
        STRONG_APPROVE.has(t) && ((prev && NEGATION.has(prev) && NO_PREFIX.has(prev)) || (next && NEGATION.has(next)));
      if (negated) no++;
      else yes++;
    } else if (NEGATION.has(t) && !REJECT.has(t)) {
      no++;
    }
  }
  // With only a plain yes/no word ("nahi"), every other word must be one we know: "pata nahi hai" (I don't know) is
  // not a no.
  const known = (t: string) => APPROVE.has(t) || REJECT.has(t) || NEGATION.has(t) || VOTE_FILLER.has(t) || STOPWORDS.has(t) || LOAN_WORDS.has(t);
  if (!strong && !tokens.every(known)) return null;
  if (yes > 0 && no === 0) return 'approve';
  if (no > 0 && yes === 0) return 'reject';
  return null;
}

interface VoiceTemplates {
  /** "<name> asked for a loan of <amount>. Approve?" */
  question: (name: string, amount: string) => string;
  approved: (name: string, amount: string) => string;
  rejected: (name: string, amount: string) => string;
  unclear: string;
}

const V: Record<CoreLang, VoiceTemplates> = {
  hi: {
    question: (n, a) => `${n} ने ${a} रुपये का लोन माँगा है। मंज़ूर?`,
    approved: (n, a) => `${n} का ${a} रुपये का लोन मंज़ूर हुआ।`,
    rejected: (n, a) => `${n} का ${a} रुपये का लोन नामंज़ूर हुआ।`,
    unclear: 'समझ नहीं आया। मंज़ूर या नामंज़ूर बोलिए।',
  },
  mr: {
    question: (n, a) => `${n} यांनी ${a} रुपयांचे कर्ज मागितले आहे. मंजूर?`,
    approved: (n, a) => `${n} यांचे ${a} रुपयांचे कर्ज मंजूर झाले.`,
    rejected: (n, a) => `${n} यांचे ${a} रुपयांचे कर्ज नामंजूर झाले.`,
    unclear: 'समजले नाही. मंजूर किंवा नामंजूर म्हणा.',
  },
  bn: {
    question: (n, a) => `${n} ${a} টাকা ঋণ চেয়েছেন। মঞ্জুর?`,
    approved: (n, a) => `${n}-র ${a} টাকার ঋণ মঞ্জুর হয়েছে।`,
    rejected: (n, a) => `${n}-র ${a} টাকার ঋণ নামঞ্জুর হয়েছে।`,
    unclear: 'বোঝা গেল না। মঞ্জুর বা নামঞ্জুর বলুন।',
  },
  kn: {
    question: (n, a) => `${n} ${a} ರೂಪಾಯಿ ಸಾಲ ಕೇಳಿದ್ದಾರೆ. ಮಂಜೂರು?`,
    approved: (n, a) => `${n} ಅವರ ${a} ರೂಪಾಯಿ ಸಾಲ ಮಂಜೂರಾಯಿತು.`,
    rejected: (n, a) => `${n} ಅವರ ${a} ರೂಪಾಯಿ ಸಾಲ ನಾಮಂಜೂರಾಯಿತು.`,
    unclear: 'ಅರ್ಥವಾಗಲಿಲ್ಲ. ಮಂಜೂರು ಅಥವಾ ನಾಮಂಜೂರು ಎಂದು ಹೇಳಿ.',
  },
  en: {
    question: (n, a) => `${n} has asked for a loan of ${a} rupees. Approve?`,
    approved: (n, a) => `${n}'s loan of ${a} rupees is approved.`,
    rejected: (n, a) => `${n}'s loan of ${a} rupees is rejected.`,
    unclear: 'I did not catch that. Please say approve or reject.',
  },
};

/** Built in, from the language pack, or Hindi when a pack is not registered. */
function voteT(lang: Lang): VoiceTemplates {
  return isCoreLang(lang) ? V[lang] : (packFor(lang)?.vote ?? V.hi);
}

export interface VoteText {
  /** for the screen, with Indian digit grouping */
  text: string;
  /** for the speech engine, plain digits */
  speech: string;
  lang: Lang;
}

function both(lang: Lang, f: (t: VoiceTemplates, amt: string) => string, amount: number): VoteText {
  const t = voteT(lang);
  return { text: f(t, formatIndian(amount)), speech: f(t, String(Math.round(amount))), lang };
}

/** "रेखा जी ने 5000 रुपये का लोन माँगा है। मंज़ूर?" in her language (or the one passed). */
export function voteQuestion(member: RosterMember, amount: number, lang?: Lang): VoteText {
  const l = lang ?? member.lang;
  const name = callName(member, l);
  return both(l, (t, a) => t.question(name, a), amount);
}

/** The line spoken after the group has decided. */
export function voteResult(member: RosterMember, amount: number, vote: Vote, lang?: Lang): VoteText {
  const l = lang ?? member.lang;
  const name = callName(member, l);
  return both(l, (t, a) => (vote === 'approve' ? t.approved(name, a) : t.rejected(name, a)), amount);
}

/** Said when the answer was not clear. */
export function voteUnclear(lang: Lang): string {
  return voteT(lang).unclear;
}
