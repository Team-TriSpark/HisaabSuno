import { describe, expect, it } from 'vitest';
import { parseAmount, parseNumberWords } from '@/lib/parse/numbers';
import { kannadaJoin } from '@/lib/parse/numbers-indic';
import { parseUtterance } from '@/lib/parse/entry';
import { buildReadback, SPEECH_LANG } from '@/lib/readback';
import { judgeName } from '@/lib/parse/names';
import { LAKSHMI, SUNITA, rosterWithLakshmi } from './voice-helpers';
import type { EntryFields } from '@/lib/types';

const R = rosterWithLakshmi();
const parse = (text: string, current = LAKSHMI) => parseUtterance(text, { roster: R, currentMemberId: current });

describe('Kannada number words', () => {
  const cases: Array<[string, number]> = [
    ['ಒಂದು', 1],
    ['ಎರಡು', 2],
    ['ಮೂರು', 3],
    ['ನಾಲ್ಕು', 4],
    ['ಐದು', 5],
    ['ಆರು', 6],
    ['ಏಳು', 7],
    ['ಎಂಟು', 8],
    ['ಒಂಬತ್ತು', 9],
    ['ಹತ್ತು', 10],
    ['ಹನ್ನೊಂದು', 11],
    ['ಹನ್ನೆರಡು', 12],
    ['ಹದಿನೈದು', 15],
    ['ಹತ್ತೊಂಬತ್ತು', 19],
    ['ಇಪ್ಪತ್ತು', 20],
    ['ಇಪ್ಪತ್ತೈದು', 25],
    ['ಮೂವತ್ತೈದು', 35],
    ['ನಲವತ್ತೆರಡು', 42],
    ['ಐವತ್ತು', 50],
    ['ಅರವತ್ತಾರು', 66],
    ['ಎಪ್ಪತ್ತೊಂದು', 71],
    ['ಎಂಬತ್ತೆಂಟು', 88],
    ['ತೊಂಬತ್ತೊಂಬತ್ತು', 99],
    ['ನೂರು', 100],
    ['ನೂರಾ ಐವತ್ತು', 150],
    ['ಇನ್ನೂರು', 200],
    ['ಮುನ್ನೂರು', 300],
    ['ನಾನೂರು', 400],
    ['ಐನೂರು', 500],
    ['ಐದು ನೂರು', 500],
    ['ಆರುನೂರು', 600],
    ['ಏಳುನೂರು', 700],
    ['ಎಂಟುನೂರು', 800],
    ['ಒಂಬೈನೂರು', 900],
    ['ಐನೂರು ಐವತ್ತು', 550],
    ['ಇನ್ನೂರು ಇಪ್ಪತ್ತೈದು', 225],
    ['ಸಾವಿರ', 1000],
    ['ಒಂದು ಸಾವಿರ', 1000],
    ['ಎರಡು ಸಾವಿರ', 2000],
    ['ಐದು ಸಾವಿರ', 5000],
    ['ಹತ್ತು ಸಾವಿರ', 10000],
    ['ಒಂದೂವರೆ ಸಾವಿರ', 1500],
    ['ಎರಡೂವರೆ ಸಾವಿರ', 2500],
    ['ಎರಡು ಸಾವಿರ ಐನೂರು', 2500],
    ['ಸಾವಿರದ ಐನೂರು', 1500],
    ['ಎರಡು ಸಾವಿರದ ಐನೂರು', 2500],
    ['ಒಂದು ಸಾವಿರ ಇನ್ನೂರು', 1200],
    ['ಲಕ್ಷ', 100000],
    ['ಎರಡು ಲಕ್ಷ', 200000],
    ['ಒಂದೂವರೆ ನೂರು', 150],
    ['೫೦೦', 500],
    ['೧೨೦೦', 1200],
  ];
  for (const [text, value] of cases) {
    it(`${text} = ${value}`, () => expect(parseAmount(text)).toBe(value));
  }

  it('two plain numbers in a row are two numbers, not one', () => {
    expect(parseNumberWords('ಐದು ಆರು')?.value).toBe(5);
  });

  it('every 21..99 compound joins with the right sandhi', () => {
    expect(kannadaJoin('ಇಪ್ಪತ್ತು', 'ಒಂದು')).toBe('ಇಪ್ಪತ್ತೊಂದು');
    expect(kannadaJoin('ಇಪ್ಪತ್ತು', 'ಎರಡು')).toBe('ಇಪ್ಪತ್ತೆರಡು');
    expect(kannadaJoin('ಇಪ್ಪತ್ತು', 'ಮೂರು')).toBe('ಇಪ್ಪತ್ತಮೂರು');
    expect(kannadaJoin('ಇಪ್ಪತ್ತು', 'ಐದು')).toBe('ಇಪ್ಪತ್ತೈದು');
    expect(kannadaJoin('ಇಪ್ಪತ್ತು', 'ಆರು')).toBe('ಇಪ್ಪತ್ತಾರು');
    expect(kannadaJoin('ಇಪ್ಪತ್ತು', 'ಏಳು')).toBe('ಇಪ್ಪತ್ತೇಳು');
    expect(kannadaJoin('ಇಪ್ಪತ್ತು', 'ಎಂಟು')).toBe('ಇಪ್ಪತ್ತೆಂಟು');
    expect(kannadaJoin('ತೊಂಬತ್ತು', 'ಒಂಬತ್ತು')).toBe('ತೊಂಬತ್ತೊಂಬತ್ತು');
  });
});

describe('Kannada entries', () => {
  const cases: Array<[string, Partial<EntryFields>]> = [
    ['ನೂರು ಉಳಿತಾಯ ಐನೂರು ಕಂತು', { savings: 100, instalment: 500 }],
    ['ಉಳಿತಾಯ ನೂರು ಕಂತು ಐನೂರು', { savings: 100, instalment: 500 }],
    ['ಲಕ್ಷ್ಮಿ ನೂರು ಉಳಿತಾಯ ಐನೂರು ಕಂತು', { savings: 100, instalment: 500 }],
    ['100 ಉಳಿತಾಯ 500 ಕಂತು', { savings: 100, instalment: 500 }],
    ['೧೦೦ ಉಳಿತಾಯ ೫೦೦ ಕಂತು', { savings: 100, instalment: 500 }],
    ['ಉಳಿತಾಯ 100 ಕಂತು 500', { savings: 100, instalment: 500 }],
    ['ನೂರು ರೂಪಾಯಿ ಉಳಿತಾಯ', { savings: 100 }],
    ['ಬಡ್ಡಿ ಮೂವತ್ತೈದು', { interest: 35 }],
    ['ಇಂದು ಲಕ್ಷ್ಮಿ ಐವತ್ತು ದಂಡ ಕೊಟ್ಟರು', { fine: 50 }],
    ['ಒಂದೂವರೆ ಸಾವಿರ ಕಂತು', { instalment: 1500 }],
    ['ಎರಡು ಸಾವಿರ ಉಳಿತಾಯ', { savings: 2000 }],
    ['ನೂರು ಉಳಿತಾಯ ಐವತ್ತು ಬಡ್ಡಿ ಇಪ್ಪತ್ತು ದಂಡ', { savings: 100, interest: 50, fine: 20 }],
    ['ಲಕ್ಷ್ಮಿ ಅವರು ಐನೂರು ಕಂತು ಕಟ್ಟಿದರು', { instalment: 500 }],
  ];
  for (const [text, fields] of cases) {
    it(text, () => {
      const r = parse(text);
      expect(r.intent).toBe('entry');
      expect(r.fields).toEqual(fields);
      expect(r.memberId).toBe(LAKSHMI);
    });
  }

  it('ಲಕ್ಷ್ಮಿ ಗೈರು = absent', () => {
    const r = parse('ಲಕ್ಷ್ಮಿ ಗೈರು');
    expect(r.fields).toEqual({ absent: true });
    expect(r.memberId).toBe(LAKSHMI);
  });
  it('ಬಂದಿಲ್ಲ = did not come', () => expect(parse('ಇಂದು ಲಕ್ಷ್ಮಿ ಬಂದಿಲ್ಲ').fields).toEqual({ absent: true }));
  it('ಬರಲಿಲ್ಲ = did not come', () => expect(parse('ಲಕ್ಷ್ಮಿ ಬರಲಿಲ್ಲ').fields).toEqual({ absent: true }));

  it('ಸಾಲ ಬೇಕು is a loan request, ಸಾಲ alone is not', () => {
    expect(parse('ಲಕ್ಷ್ಮಿಗೆ ಐದು ಸಾವಿರ ಸಾಲ ಬೇಕು').fields).toEqual({ loanRequest: 5000 });
    expect(parse('ಸಾಲ ಬೇಕು ಐದು ಸಾವಿರ').fields).toEqual({ loanRequest: 5000 });
    const r = parse('ಸಾಲ 500');
    expect(r.fields.loanRequest).toBeUndefined();
  });

  it('an amount with no category and no loan is savings', () => {
    expect(parse('ನೂರು').fields).toEqual({ savings: 100 });
  });

  it('names another member in Kannada script against her Devanagari name', () => {
    const r = parse('ಸುನೀತಾ ನೂರು ಉಳಿತಾಯ');
    expect(r.memberId).toBe(SUNITA);
  });
});

describe('Kannada yes/no and commands', () => {
  for (const w of ['ಹೌದು', 'ಸರಿ', 'ಆಯ್ತು', 'ಸರಿಯಾಗಿದೆ', 'ಹೌದು ಸರಿ']) {
    it(`${w} = confirm`, () => expect(parse(w).intent).toBe('confirm'));
  }
  for (const w of ['ಇಲ್ಲ', 'ತಪ್ಪು', 'ಬೇಡ', 'ಸರಿ ಇಲ್ಲ']) {
    it(`${w} = reject`, () => expect(parse(w).intent).toBe('reject'));
  }
  it('ಇಲ್ಲ, ಕಂತು 400 corrects only the instalment', () => {
    const r = parse('ಇಲ್ಲ ಕಂತು ನಾನೂರು');
    expect(r.intent).toBe('reject');
    expect(r.fields).toEqual({ instalment: 400 });
  });
  const cmds: Array<[string, string]> = [
    ['ಮುಂದೆ', 'next'],
    ['ಮುಂದಿನ ಸದಸ್ಯ', 'next'],
    ['ಹಿಂದೆ', 'back'],
    ['ಹಿಂದಿನ', 'back'],
    ['ಮೀಟಿಂಗ್ ಮುಗಿಯಿತು', 'end'],
    ['ಮುಗಿಯಿತು', 'end'],
  ];
  for (const [t, c] of cmds) {
    it(`${t} = ${c}`, () => {
      const r = parse(t);
      expect(r.intent).toBe('command');
      expect(r.command).toBe(c);
    });
  }
});

describe('Kannada names', () => {
  const R2 = rosterWithLakshmi();
  it('matches ಲಕ್ಷ್ಮಿ to nameLocal', () => {
    const v = judgeName('ಲಕ್ಷ್ಮಿ', R2);
    expect(v).toMatchObject({ status: 'matched', memberId: LAKSHMI });
  });
  it('matches the Devanagari spelling too', () => {
    expect(judgeName('लक्ष्मी', R2)).toMatchObject({ status: 'matched', memberId: LAKSHMI });
  });
  it('matches the roman spelling', () => {
    expect(judgeName('lakshmi', R2)).toMatchObject({ status: 'matched', memberId: LAKSHMI });
  });
  it('a long-vowel spelling variant still matches', () => {
    expect(judgeName('ಲಕ್ಷ್ಮೀ', R2)).toMatchObject({ status: 'matched', memberId: LAKSHMI });
  });
  it('a stranger is not matched', () => {
    expect(judgeName('ಪಾರ್ವತಿ', R2).status).toBe('none');
  });
});

describe('Kannada read-back', () => {
  const lakshmi = rosterWithLakshmi().find((m) => m.id === LAKSHMI)!;
  it('speech tag', () => expect(SPEECH_LANG.kn).toBe('kn-IN'));
  it('savings and instalment with a loan left', () => {
    const rb = buildReadback({
      member: lakshmi,
      entry: { savings: 100, instalment: 500, interest: 0, fine: 0, loanRequest: 0, absent: false },
      projected: { savings: 1300, loanLeft: 800 },
    });
    expect(rb.lang).toBe('kn');
    expect(rb.text).toBe(
      'ಲಕ್ಷ್ಮಿ ಅವರೇ, ಇಂದು ನೀವು 100 ರೂಪಾಯಿ ಉಳಿತಾಯ ಮತ್ತು 500 ರೂಪಾಯಿ ಕಂತು ಜಮಾ ಮಾಡಿದ್ದೀರಿ. ಈಗ ನಿಮ್ಮ ಒಟ್ಟು ಉಳಿತಾಯ 1,300 ರೂಪಾಯಿ ಮತ್ತು ಉಳಿದ ಸಾಲ 800 ರೂಪಾಯಿ. ಸರಿಯೇ?',
    );
    expect(rb.speech).toContain('1300');
  });
  it('no loan left', () => {
    const rb = buildReadback({
      member: lakshmi,
      entry: { savings: 100, instalment: 0, interest: 0, fine: 0, loanRequest: 0, absent: false },
      projected: { savings: 1300, loanLeft: 0 },
    });
    expect(rb.text).toContain('ಯಾವುದೇ ಸಾಲ ಬಾಕಿ ಇಲ್ಲ');
  });
  it('absent', () => {
    const rb = buildReadback({
      member: lakshmi,
      entry: { savings: 0, instalment: 0, interest: 0, fine: 0, loanRequest: 0, absent: true },
      projected: { savings: 1300, loanLeft: 0 },
    });
    expect(rb.text).toBe('ಲಕ್ಷ್ಮಿ ಅವರೇ ಇಂದು ಗೈರುಹಾಜರಾಗಿದ್ದಾರೆ. ಸರಿಯೇ?');
  });
  it('loan request and warnings are spoken in Kannada', () => {
    const rb = buildReadback({
      member: lakshmi,
      entry: { savings: 0, instalment: 0, interest: 0, fine: 0, loanRequest: 5000, absent: false },
      projected: { savings: 1200, loanLeft: 0 },
      warnings: [{ code: 'big_amount', params: { amount: 60000 } }],
    });
    expect(rb.text).toContain('ಸಾಲ ಕೇಳಿದ್ದೀರಿ');
    expect(rb.text).toContain('ದೊಡ್ಡ ಮೊತ್ತ');
  });
  it('no Latin or Devanagari letters leak into a Kannada sentence (names aside)', () => {
    const rb = buildReadback({
      member: lakshmi,
      entry: { savings: 100, instalment: 200, interest: 30, fine: 50, loanRequest: 0, absent: false },
      projected: { savings: 1300, loanLeft: 800 },
    });
    expect(rb.text.replace(/[0-9,]/g, '')).not.toMatch(/[A-Za-zऀ-ॿ]/);
  });
});

describe('Kannada helpers sanity', () => {
  it('the roster has exactly one Lakshmi, with the fixed test figures', () => {
    const l = rosterWithLakshmi().filter((m) => m.nameEn === 'Lakshmi Gowda');
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ id: 9, savings: 1200, loanLeft: 0 });
  });
});
