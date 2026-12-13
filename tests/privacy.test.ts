import { describe, expect, it } from 'vitest';
import type { AskIntent } from '@/lib/answers';
import { isPrivateAnswer, maySpeak, parsePrivacyReply, PRIVACY_KEY, readChoice, shouldAsk, writeChoice } from '@/lib/privacy';

const mem: AskIntent = { type: 'ask_balance', memberId: 3, what: 'savings' };
const store = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('isPrivateAnswer', () => {
  it('is private for one named member', () => {
    expect(isPrivateAnswer(mem, {})).toBe(true);
    expect(isPrivateAnswer({ ...mem, what: 'loan' }, {})).toBe(true);
  });
  it('is not private for "which one?", unknown names, group totals, today, pending', () => {
    expect(isPrivateAnswer({ type: 'ask_balance', memberId: null, what: 'both', candidates: [1, 2] }, { needsMember: true })).toBe(false);
    expect(isPrivateAnswer({ type: 'ask_balance', memberId: null, what: 'both' }, { needsMember: true })).toBe(false);
    expect(isPrivateAnswer({ type: 'ask_group_totals', what: 'both' } as AskIntent, {})).toBe(false);
    expect(isPrivateAnswer({ type: 'ask_today' } as AskIntent, {})).toBe(false);
    expect(isPrivateAnswer({ type: 'ask_pending' } as AskIntent, {})).toBe(false);
  });
});

describe('session choice', () => {
  it('is null until written, then remembered', () => {
    const s = store();
    expect(readChoice(s)).toBeNull();
    writeChoice(s, 'speak');
    expect(readChoice(s)).toBe('speak');
    writeChoice(s, 'screen');
    expect(readChoice(s)).toBe('screen');
  });
  it('ignores junk and blocked storage', () => {
    const s = store();
    s.setItem(PRIVACY_KEY, 'maybe');
    expect(readChoice(s)).toBeNull();
    expect(readChoice(null)).toBeNull();
    const bad = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(readChoice(bad)).toBeNull();
    expect(() => writeChoice(bad, 'speak')).not.toThrow();
  });
});

describe('decisions', () => {
  it('asks only for private amounts with no choice yet', () => {
    expect(shouldAsk(true, null)).toBe(true);
    expect(shouldAsk(true, 'speak')).toBe(false);
    expect(shouldAsk(true, 'screen')).toBe(false);
    expect(shouldAsk(false, null)).toBe(false);
  });
  it('speaks private amounts only on "speak"; non-private always', () => {
    expect(maySpeak(true, null)).toBe(false);
    expect(maySpeak(true, 'screen')).toBe(false);
    expect(maySpeak(true, 'speak')).toBe(true);
    expect(maySpeak(false, null)).toBe(true);
    expect(maySpeak(false, 'screen')).toBe(true);
  });
});

describe('parsePrivacyReply', () => {
  it.each(['हाँ', 'haan', 'yes', 'हाँ सुनाओ', 'ji'])('%s -> speak', (t) => expect(parsePrivacyReply(t)).toBe('speak'));
  it.each(['नहीं', 'nahi', 'no', 'नहीं नहीं', 'haan nahi'])('%s -> screen (reject wins)', (t) => expect(parsePrivacyReply(t)).toBe('screen'));
  it.each(['', 'सुनीता की पासबुक', 'स्कोर बताओ'])('"%s" -> null', (t) => expect(parsePrivacyReply(t)).toBeNull());
});
