/**
 * Fuzz: 2,000 random strings made of real tokens, digits and junk. The parser must never throw, and every amount it
 * returns must be traceable to the text: either the digits are in the text, or the text has number words that
 * produce that value. When the text has no number at all, no amount may appear.
 */
import { describe, expect, it } from 'vitest';
import { parseUtterance } from '@/lib/parse/entry';
import { asciiDigits, tokenize } from '@/lib/parse/normalize';
import { MAX_AMOUNT, findNumbers, isNumberToken } from '@/lib/parse/numbers';
import { MONEY_FIELDS } from '@/lib/types';
import { rosterWithLakshmi } from './voice-helpers';

/** Seeded PRNG (mulberry32) so a failure is reproducible. */
function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WORDS = [
  // categories
  'bachat', 'बचत', 'savings', 'kisht', 'किस्त', 'instalment', 'EMI', 'byaj', 'ब्याज', 'interest', 'fine', 'jurmana', 'जुर्माना',
  'loan', 'लोन', 'chahiye', 'चाहिए', 'karz', 'absent', 'nahi', 'aayi', 'नहीं', 'आई',
  // numbers
  'sau', 'सौ', 'paanch', 'पांच', 'hazaar', 'हज़ार', 'dedh', 'ढाई', 'saadhe', 'paune', 'sawa', 'do', 'दो', 'teen', 'bees', 'pachas',
  'hundred', 'thousand', 'five', 'twenty', 'lakh', 'crore', 'ek', 'एक', 'so', 'sau',
  'ನೂರು', 'ಐನೂರು', 'ಸಾವಿರ', 'ಉಳಿತಾಯ', 'ಕಂತು', 'ಒಂದೂವರೆ', 'ಗೈರು', 'ಲಕ್ಷ್ಮಿ',
  'পাঁচশো', 'হাজার', 'সঞ্চয়', 'কিস্তি', 'গীতা', 'দেড়',
  'पाचशे', 'हजार', 'हप्ता', 'मीना', 'दीड', 'नाही',
  // names
  'sunita', 'सुनीता', 'sunaina', 'rekha', 'kamla', 'rani', 'shabnam', 'geeta', 'meena', 'lakshmi',
  // filler and junk
  'ne', 'ka', 'ko', 'aaj', 'haan', 'ji', 'to', 'likho', 'rupaye', 'rs', '₹', 'the', 'and', 'umm', 'hello', 'agla', 'next', 'khatam', 'meeting',
  'x', '??', '!!', '---', '...', '/-', '😀', '​', '\t', 'ÅÄÖ', '漢字', 'null', 'undefined', '__proto__', 'constructor', '<b>', "'; drop table--",
];
const DIGITS = ['0', '1', '5', '9', '10', '25', '100', '500', '1200', '2,500', '5,000', '50000', '99999999999999999999', '1.5', '0.5', '१००', '५००', '০০১', '೫೦೦', '007', '1e5', '-5', '+5'];

function randomText(rnd: () => number): string {
  const n = 1 + Math.floor(rnd() * 12);
  const parts: string[] = [];
  for (let i = 0; i < n; i++) {
    const r = rnd();
    if (r < 0.55) parts.push(WORDS[Math.floor(rnd() * WORDS.length)]);
    else if (r < 0.85) parts.push(DIGITS[Math.floor(rnd() * DIGITS.length)]);
    else if (r < 0.9) parts.push(DIGITS[Math.floor(rnd() * DIGITS.length)] + WORDS[Math.floor(rnd() * WORDS.length)]); // glued
    else if (r < 0.95) parts.push(String.fromCharCode(32 + Math.floor(rnd() * 600))); // random character
    else parts.push(''.padEnd(Math.floor(rnd() * 4), ' '));
  }
  const sep = rnd() < 0.8 ? ' ' : rnd() < 0.5 ? ',' : '';
  return parts.join(sep);
}

/** All values an amount may legitimately have for this text: every number the number grammar finds from any start. */
function legitValues(text: string): Set<number> {
  const tokens = tokenize(text);
  const values = new Set<number>();
  for (let from = 0; from < tokens.length; from++) {
    for (const s of findNumbers(tokens.slice(from))) values.add(s.value);
  }
  // digits in the text, with commas and Indic digits normalised
  const digits = asciiDigits(text).replace(/(\d),(?=\d)/g, '$1');
  for (const m of digits.matchAll(/\d+(?:\.\d+)?/g)) values.add(Number(m[0]));
  return values;
}

describe('fuzz: 2,000 random strings', () => {
  const R = rosterWithLakshmi();
  const rnd = prng(20261212);
  const texts = Array.from({ length: 2000 }, () => randomText(rnd));

  it('never throws, and only returns amounts the text contains', () => {
    let withMoney = 0;
    let asked = 0;
    for (const text of texts) {
      const cur = R[Math.floor(rnd() * R.length)].id;
      let r;
      try {
        r = parseUtterance(text, { roster: R, currentMemberId: cur });
      } catch (e) {
        throw new Error(`parser threw on ${JSON.stringify(text)}: ${String(e)}`);
      }
      const legit = legitValues(text);
      const hasNumber = tokenize(text).some((t) => isNumberToken(t));
      const check = (label: string, v: number) => {
        expect(Number.isSafeInteger(v), `${label} ${v} must be a safe integer, text ${JSON.stringify(text)}`).toBe(true);
        expect(v >= 0 && v <= MAX_AMOUNT, `${label} ${v} in range, text ${JSON.stringify(text)}`).toBe(true);
        expect(legit.has(v), `${label} ${v} not found in ${JSON.stringify(text)}`).toBe(true);
        expect(hasNumber, `${label} ${v} but no number in ${JSON.stringify(text)}`).toBe(true);
      };
      for (const f of MONEY_FIELDS) {
        const v = r.fields[f];
        if (v !== undefined) check(f, v);
      }
      if (r.ambiguousAmount) {
        check('ambiguous', r.ambiguousAmount.amount);
        asked++;
      }
      if (MONEY_FIELDS.some((f) => r.fields[f] !== undefined)) withMoney++;
      // the member is always one of the roster (or null while a name choice is pending)
      expect(r.memberId === null || R.some((m) => m.id === r.memberId)).toBe(true);
      // a command or a yes/no never carries an invented amount
      if (r.intent === 'command' || r.intent === 'confirm') expect(Object.keys(r.fields)).toEqual([]);
      if (r.fields.absent) expect(Object.keys(r.fields)).toEqual(['absent']);
    }
    // the fuzzer must actually reach the money paths, or the test proves nothing
    expect(withMoney).toBeGreaterThan(300);
    expect(asked).toBeGreaterThan(50);
  });

  it('cash mode never throws and only returns an amount from the text', () => {
    for (const text of texts) {
      const r = parseUtterance(text, { roster: R, currentMemberId: R[0].id, mode: 'cash' });
      if (r.cashAmount !== undefined) {
        expect(Number.isSafeInteger(r.cashAmount)).toBe(true);
        expect(legitValues(text).has(r.cashAmount), `cash ${r.cashAmount} from ${JSON.stringify(text)}`).toBe(true);
      }
    }
  });

  it('is deterministic: the same text parses the same twice', () => {
    for (const text of texts.slice(0, 300)) {
      const a = parseUtterance(text, { roster: R, currentMemberId: R[0].id });
      const b = parseUtterance(text, { roster: R, currentMemberId: R[0].id });
      expect(b).toEqual(a);
    }
  });

  it('survives very long and pathological inputs', () => {
    const nasty = [
      'सौ '.repeat(5000),
      '9'.repeat(50000),
      'bachat 5 '.repeat(2000),
      ' '.repeat(100000),
      '\u0000\u0001\u0002 bachat 100',
      '१'.repeat(3000) + ' बचत',
      'a'.repeat(100000),
      '.'.repeat(5000) + '5' + ','.repeat(5000),
    ];
    for (const t of nasty) {
      const r = parseUtterance(t, { roster: R, currentMemberId: R[0].id });
      for (const f of MONEY_FIELDS) {
        const v = r.fields[f];
        if (v !== undefined) expect(v <= MAX_AMOUNT).toBe(true);
      }
    }
  });
});
