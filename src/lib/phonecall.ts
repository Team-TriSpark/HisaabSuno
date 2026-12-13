/**
 * Logic of the simulated phone-balance call (/phone): dial a roll number, hear the balance in her language.
 * Pure code so it can be tested. This is a demo; a real rollout would answer a phone line and match the caller's
 * registered number instead of a dialled roll number.
 */
import { passbookSpeech, SPEECH_LANG } from './readback';
import { isCoreLang } from './lang/registry';
import type { CoreLang, Lang, RosterMember } from './types';

export type PhoneMember = Pick<RosterMember, 'id' | 'rollNo' | 'nameHi' | 'nameEn' | 'savings' | 'loanLeft'> &
  Partial<Pick<RosterMember, 'nameLocal' | 'lang'>>;

export const MAX_DIGITS = 3;

/** Add a dialled digit; ignores anything but 0-9 and stops at MAX_DIGITS. */
export function dialDigit(digits: string, key: string): string {
  if (!/^[0-9]$/.test(key) || digits.length >= MAX_DIGITS) return digits;
  return digits + key;
}

export const backspace = (digits: string): string => digits.slice(0, -1);

/** The member with this roll number, or undefined (also for '', '0', '007'-style leading zeros are read as numbers). */
export function findByRoll<M extends Pick<PhoneMember, 'rollNo'>>(members: M[], digits: string): M | undefined {
  if (!/^[0-9]+$/.test(digits)) return undefined;
  const n = Number(digits);
  return n > 0 ? members.find((m) => m.rollNo === n) : undefined;
}

/** What a key does during a call: 1 repeats, 9 hangs up. */
export function inCallKey(key: string): 'repeat' | 'hangup' | null {
  return key === '1' ? 'repeat' : key === '9' ? 'hangup' : null;
}

export interface SpeechPart {
  text: string;
  /** BCP-47 tag for the speech engine */
  lang: string;
}

const GREETING: Record<CoreLang, string> = {
  hi: 'नमस्ते। हिसाब सुनो में आपका स्वागत है।',
  mr: 'नमस्कार. हिसाब सुनो मध्ये आपले स्वागत आहे.', // needs native review
  bn: 'নমস্কার। হিসাব সুনো-তে আপনাকে স্বাগত।', // needs native review
  kn: 'ನಮಸ್ಕಾರ. ಹಿಸಾಬ್ ಸುನೋಗೆ ಸ್ವಾಗತ.', // needs native review
  en: 'Hello. Welcome to HisaabSuno.',
};

const HOWTO: Record<CoreLang, string> = {
  hi: 'दोबारा सुनने के लिए 1 दबाइए, फोन रखने के लिए 9।',
  mr: 'पुन्हा ऐकण्यासाठी 1 दाबा, फोन ठेवण्यासाठी 9.', // needs native review
  bn: 'আবার শুনতে 1 চাপুন, ফোন রাখতে 9।', // needs native review
  kn: 'ಮತ್ತೆ ಕೇಳಲು 1 ಒತ್ತಿ, ಫೋನ್ ಇಡಲು 9.', // needs native review
  en: 'Press 1 to hear it again, 9 to hang up.',
};

/** Spoken when the roll number is not in the group: Hindi first, then English. */
export const NOT_FOUND_PARTS: SpeechPart[] = [
  { text: 'यह नंबर नहीं मिला। कृपया सही क्रमांक डालकर दोबारा कॉल कीजिए।', lang: 'hi-IN' },
  { text: 'Number not found. Please dial your roll number again.', lang: 'en-IN' },
];

/** Greeting + her balance in her own language + how to repeat. `found` is false for an unknown roll number. */
export function callScript(members: PhoneMember[], digits: string): { found: boolean; member?: PhoneMember; parts: SpeechPart[] } {
  const member = findByRoll(members, digits);
  if (!member) return { found: false, parts: NOT_FOUND_PARTS };
  const lang: Lang = member.lang ?? 'hi';
  const tag = SPEECH_LANG[lang];
  return {
    found: true,
    member,
    parts: [
      // pack languages (te, ta, ...) have no reviewed greeting yet: English words with an English voice
      isCoreLang(lang) ? { text: GREETING[lang], lang: tag } : { text: GREETING.en, lang: 'en-IN' },
      { text: passbookSpeech({ nameHi: member.nameHi, nameEn: member.nameEn, nameLocal: member.nameLocal ?? null, lang, savings: member.savings, loanLeft: member.loanLeft } as RosterMember, true), lang: tag },
      isCoreLang(lang) ? { text: HOWTO[lang], lang: tag } : { text: HOWTO.en, lang: 'en-IN' },
    ],
  };
}
