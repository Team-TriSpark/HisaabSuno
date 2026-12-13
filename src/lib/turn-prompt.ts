/**
 * Hands-free meeting: the line the app says to call the next member, in her language.
 * "सुनीता जी, आज कितना जमा कर रही हैं?" — then the app listens for her (or the bookkeeper's) answer.
 *
 * Only the five core languages have their own question. A language pack member is called in Hindi, because the
 * pack wording has not been reviewed by a native speaker and a wrong question confuses more than a Hindi one.
 * No money is in this line, so a Hindi fallback can never change an amount.
 */
import { callName } from './readback';
import type { Lang, RosterMember } from './types';

const QUESTION: Partial<Record<Lang, (name: string) => string>> = {
  hi: (n) => `${n}, आज कितना जमा कर रही हैं?`,
  mr: (n) => `${n}, आज किती पैसे भरताय?`,
  bn: (n) => `${n}, আজ কত টাকা জমা দিচ্ছেন?`,
  kn: (n) => `${n}, ಇವತ್ತು ಎಷ್ಟು ಕಟ್ಟುತ್ತೀರಿ?`,
  en: (n) => `${n}, how much are you paying today?`,
};

export interface TurnPrompt {
  text: string;
  /** the language the line is in (the member's, or Hindi for a pack language) */
  lang: Lang;
}

export function turnPrompt(member: RosterMember): TurnPrompt {
  const q = QUESTION[member.lang];
  if (q) return { text: q(callName(member)), lang: member.lang };
  return { text: QUESTION.hi!(callName(member, 'hi')), lang: 'hi' };
}
