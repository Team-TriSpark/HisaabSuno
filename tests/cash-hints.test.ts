import { describe, expect, it } from 'vitest';
import {
  cashHintBodyEn,
  cashHintBodyHi,
  cashHintSpeechHi,
  cashHints,
  type HintEntry,
  type HintMember,
} from '@/lib/cash-hints';

const members: HintMember[] = [
  { id: 1, nameHi: 'कमला देवी', nameEn: 'Kamla Devi', usualInstalment: 450, loanLeft: 3000 },
  { id: 2, nameHi: 'सुनीता', nameEn: 'Sunita', usualInstalment: 500, loanLeft: 2000 },
  { id: 3, nameHi: 'रेखा', nameEn: 'Rekha', usualInstalment: 0, loanLeft: 0 },
  { id: 4, nameHi: 'मीना', nameEn: 'Meena', usualInstalment: 0, loanLeft: 0 },
];
const e = (memberId: number, p: Partial<HintEntry> = {}): HintEntry => ({
  memberId, savings: 0, instalment: 0, interest: 0, fine: 0, absent: false, ...p,
});

describe('cashHints', () => {
  it('returns nothing when the cash matches', () => {
    expect(cashHints([e(1, { savings: 100 })], members, 0, 100)).toEqual([]);
  });

  it('returns nothing when nothing matches', () => {
    expect(cashHints([e(1, { savings: 100, instalment: 450 })], members, -37, 100)).toEqual([]);
    expect(cashHints([], members, -50, 100)).toEqual([]);
  });

  it('exact match, short: maybe never paid', () => {
    const h = cashHints([e(3, { fine: 30 }), e(4, { fine: 20 })], members, -30);
    expect(h).toEqual([{ memberId: 3, field: 'fine', amount: 30, suggested: 0, reason: 'exact' }]);
  });

  it('exact match, extra: maybe paid double', () => {
    const h = cashHints([e(3, { interest: 40 })], members, 40);
    expect(h).toEqual([{ memberId: 3, field: 'interest', amount: 40, suggested: 80, reason: 'exact' }]);
  });

  it('slipped zero, short: 500 entered, 50 paid, box 450 short', () => {
    const h = cashHints([e(3, { savings: 500 })], members, -450);
    expect(h).toEqual([{ memberId: 3, field: 'savings', amount: 500, suggested: 50, reason: 'slipped_zero' }]);
  });

  it('slipped zero, extra: 50 entered, 500 paid, box 450 extra', () => {
    const h = cashHints([e(3, { savings: 50 })], members, 450);
    expect(h).toEqual([{ memberId: 3, field: 'savings', amount: 50, suggested: 500, reason: 'slipped_zero' }]);
  });

  it('usual instalment mismatch, short and extra', () => {
    const short = cashHints([e(1, { instalment: 500 })], members, -50);
    expect(short).toEqual([{ memberId: 1, field: 'instalment', amount: 500, suggested: 450, reason: 'usual' }]);
    const extra = cashHints([e(1, { instalment: 400 })], members, 50);
    expect(extra).toEqual([{ memberId: 1, field: 'instalment', amount: 400, suggested: 450, reason: 'usual' }]);
  });

  it('usual savings mismatch uses the weekly saving', () => {
    const h = cashHints([e(3, { savings: 150 })], members, -50, 100);
    expect(h).toEqual([{ memberId: 3, field: 'savings', amount: 150, suggested: 100, reason: 'usual' }]);
    expect(cashHints([e(3, { savings: 150 })], members, -50, 0)).toEqual([]);
  });

  it('ignores the usual instalment of a member with no loan', () => {
    const m: HintMember[] = [{ ...members[0], loanLeft: 0 }];
    expect(cashHints([e(1, { instalment: 500 })], m, -50)).toEqual([]);
  });

  it('duplicate: two identical entries, short by one of them', () => {
    const h = cashHints([e(3, { savings: 100, fine: 20 }), e(4, { savings: 100, fine: 20 })], members, -120);
    expect(h.map((x) => [x.memberId, x.reason, x.field, x.amount, x.suggested])).toEqual([
      [3, 'duplicate', 'savings', 120, 0],
      [4, 'duplicate', 'savings', 120, 0],
    ]);
  });

  it('no duplicate hint for different entries, or when extra', () => {
    expect(cashHints([e(3, { savings: 100, fine: 20 }), e(4, { savings: 120 })], members, -120).some((x) => x.reason === 'duplicate')).toBe(false);
    expect(cashHints([e(3, { savings: 100, fine: 20 }), e(4, { savings: 100, fine: 20 })], members, 120).some((x) => x.reason === 'duplicate')).toBe(false);
  });

  it('ranks exact before duplicate before slipped zero before usual, and caps at 3', () => {
    // short 450: Kamla's savings 450 exact; Sunita instalment 500 slipped zero (500 -> 50);
    // Rekha instalment 900, usual 450 -> usual
    const ms: HintMember[] = [
      { id: 1, nameHi: 'क', nameEn: 'K', usualInstalment: 0, loanLeft: 0 },
      { id: 2, nameHi: 'स', nameEn: 'S', usualInstalment: 0, loanLeft: 0 },
      { id: 3, nameHi: 'र', nameEn: 'R', usualInstalment: 450, loanLeft: 5000 },
      { id: 4, nameHi: 'म', nameEn: 'M', usualInstalment: 0, loanLeft: 0 },
    ];
    const h = cashHints(
      [e(4, { fine: 500 }), e(3, { instalment: 900 }), e(2, { instalment: 500 }), e(1, { savings: 450 })],
      ms,
      -450,
    );
    expect(h).toHaveLength(3);
    expect(h.map((x) => x.reason)).toEqual(['exact', 'slipped_zero', 'slipped_zero']);
    expect(h[0].memberId).toBe(1);
    // the usual-pattern hint (member 3) is ranked below all of them and cut by the cap
    expect(h.some((x) => x.memberId === 3)).toBe(false);
  });

  it('keeps one hint per member and field, the best ranked', () => {
    // 450 savings is exact for d=450; weekly 0 -> also nothing else. Instalment 500 slipped zero and usual 50.
    const ms: HintMember[] = [{ id: 1, nameHi: 'क', nameEn: 'K', usualInstalment: 50, loanLeft: 900 }];
    const h = cashHints([e(1, { instalment: 500 })], ms, -450);
    expect(h).toHaveLength(1);
    expect(h[0].reason).toBe('slipped_zero');
  });

  it('skips absent members and unknown member ids', () => {
    expect(cashHints([e(3, { absent: true, fine: 30 }), e(99, { fine: 30 })], members, -30)).toEqual([]);
  });

  it('never suggests a negative or unchanged amount', () => {
    const cases: Array<[HintEntry[], number]> = [
      [[e(1, { instalment: 100, savings: 100, fine: 100 }), e(2, { instalment: 450 })], -100],
      [[e(1, { instalment: 10 }), e(3, { savings: 5 })], 440],
      [[e(1, { instalment: 450 })], 450],
      [[e(2, { instalment: 0, savings: 20 })], 500],
      [[e(3, { fine: 10 })], -10],
    ];
    for (const [entries, diff] of cases) {
      for (const h of cashHints(entries, members, diff, 100)) {
        expect(h.suggested).toBeGreaterThanOrEqual(0);
        expect(h.suggested).not.toBe(h.amount);
      }
    }
  });

  it('rejects non-integer differences', () => {
    expect(cashHints([e(3, { fine: 30 })], members, -30.5)).toEqual([]);
    expect(cashHints([e(3, { fine: 30 })], members, NaN)).toEqual([]);
  });
});

describe('hint text', () => {
  const h = { memberId: 1, field: 'instalment' as const, amount: 500, suggested: 450, reason: 'usual' as const };
  it('says "maybe" and names the field and amounts', () => {
    expect(cashHintBodyHi(h, members[0])).toBe('कमला देवी, किस्त ₹500 (कहीं ₹450 तो नहीं?)');
    expect(cashHintBodyEn(h, members[0])).toBe('Kamla Devi, instalment ₹500 (maybe ₹450?)');
  });
  it('speech has no rupee sign', () => {
    expect(cashHintSpeechHi(h, members[0])).toBe('शायद इन्हें दोबारा देखें: कमला देवी, किस्त 500 रुपये (कहीं 450 रुपये तो नहीं?)');
  });
  it('suggested 0 reads as not paid', () => {
    expect(cashHintBodyHi({ ...h, suggested: 0, reason: 'exact' }, members[0])).toContain('दिया ही नहीं');
  });
});
