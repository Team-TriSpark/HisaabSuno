/**
 * Privacy before a balance is spoken aloud. A member's savings and loan are hers. Her own read-back at the meeting,
 * the group totals and her own shared passbook link are NOT covered; only the bookkeeper's Listen button on a
 * passbook and a spoken question about ONE named member ("सुनीता की बचत कितनी?") ask first.
 * Pure code: the answer, the stored choice and the spoken reply are all decided here, so they can be tested.
 */
import type { AskIntent } from './answers';
import { CONFIRM_WORDS, REJECT_WORDS } from './parse/lexicon';
import { tokenize } from './parse/normalize';

/** 'speak' = read aloud, 'screen' = show only. null = not asked yet in this browser session. */
export type PrivacyChoice = 'speak' | 'screen';

export const PRIVACY_KEY = 'hs-privacy-speak';

/** Does this answer carry one member's own savings or loan? Group totals, today's totals, pending lists and "which one?" do not. */
export function isPrivateAnswer(intent: AskIntent, answer: { needsMember?: boolean }): boolean {
  return intent.type === 'ask_balance' && intent.memberId !== null && !answer.needsMember;
}

/** The stored choice for this browser session, or null. Anything unknown counts as not asked. */
export function readChoice(storage: Pick<Storage, 'getItem'> | null | undefined): PrivacyChoice | null {
  try {
    const v = storage?.getItem(PRIVACY_KEY);
    return v === 'speak' || v === 'screen' ? v : null;
  } catch {
    return null; // storage blocked: ask every time (fail closed)
  }
}

export function writeChoice(storage: Pick<Storage, 'setItem'> | null | undefined, c: PrivacyChoice): void {
  try {
    storage?.setItem(PRIVACY_KEY, c);
  } catch {
    /* blocked storage: the prompt simply comes back */
  }
}

/** Ask only when the amount is private and no choice has been made yet this session. */
export function shouldAsk(isPrivate: boolean, choice: PrivacyChoice | null): boolean {
  return isPrivate && choice === null;
}

/** May the voice say it? Private amounts only with a 'speak' choice; everything else is spoken as before. */
export function maySpeak(isPrivate: boolean, choice: PrivacyChoice | null): boolean {
  return !isPrivate || choice === 'speak';
}

/** A spoken reply to the prompt, through the parser's own confirm/reject words. Reject wins a tie (fail closed). */
export function parsePrivacyReply(text: string): PrivacyChoice | null {
  const toks = tokenize(text);
  if (toks.some((t) => REJECT_WORDS.has(t))) return 'screen';
  if (toks.some((t) => CONFIRM_WORDS.has(t))) return 'speak';
  return null;
}
